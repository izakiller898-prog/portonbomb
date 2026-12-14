-- =============================================================================
-- Migration 003: Business Functions & Secure RPCs
-- Atomic state transitions, threshold updates, and automated audit logging
-- =============================================================================

-- -----------------------------------------------------------------------------
-- RPC: Acknowledge Alert (Tomar / Marcar en atención)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.acknowledge_alert_rpc(
    p_alert_id UUID,
    p_comment TEXT DEFAULT NULL
)
RETURNS public.alerts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_alert public.alerts;
    v_company_id UUID;
    v_role TEXT;
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado: Se requiere inicio de sesión.';
    END IF;

    v_company_id := public.get_auth_company_id();
    v_role := public.get_auth_role();

    SELECT * INTO v_alert FROM public.alerts WHERE id = p_alert_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Alerta no encontrada: %', p_alert_id;
    END IF;

    IF v_alert.company_id <> v_company_id THEN
        RAISE EXCEPTION 'Acceso denegado: La alerta pertenece a otra empresa.';
    END IF;

    IF v_role NOT IN ('admin', 'technician') THEN
        RAISE EXCEPTION 'Acceso denegado: Solo administradores y técnicos pueden tomar alertas.';
    END IF;

    IF v_role = 'technician' AND v_alert.gate_id IS NOT NULL THEN
        IF NOT public.is_technician_assigned_to_gate(v_alert.gate_id) THEN
            RAISE EXCEPTION 'Acceso denegado: El técnico no tiene asignado este portón.';
        END IF;
    END IF;

    IF v_alert.status <> 'OPEN' THEN
        RAISE EXCEPTION 'Operación inválida: Solo se pueden tomar alertas en estado Pendiente (OPEN). Estado actual: %', v_alert.status;
    END IF;

    -- Update alert
    UPDATE public.alerts
    SET status = 'ACKNOWLEDGED',
        acknowledged_by = v_user_id,
        acknowledged_at = now(),
        assigned_to = COALESCE(v_alert.assigned_to, v_user_id),
        updated_at = now()
    WHERE id = p_alert_id
    RETURNING * INTO v_alert;

    -- Insert event in immutable timeline
    INSERT INTO public.alert_events (
        alert_id,
        actor_id,
        from_status,
        to_status,
        comment
    ) VALUES (
        p_alert_id,
        v_user_id,
        'OPEN',
        'ACKNOWLEDGED',
        COALESCE(p_comment, 'Alerta tomada en atención por el usuario')
    );

    -- Record in audit log
    INSERT INTO public.audit_logs (
        company_id,
        user_id,
        action,
        entity_type,
        entity_id,
        details
    ) VALUES (
        v_company_id,
        v_user_id,
        'ACKNOWLEDGE_ALERT',
        'alert',
        p_alert_id::TEXT,
        jsonb_build_object(
            'from_status', 'OPEN',
            'to_status', 'ACKNOWLEDGED',
            'comment', p_comment,
            'alert_type', v_alert.alert_type,
            'gate_id', v_alert.gate_id
        )
    );

    RETURN v_alert;
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC: Resolve Alert (Resolver Alerta con nota obligatoria)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_alert_rpc(
    p_alert_id UUID,
    p_resolution_notes TEXT
)
RETURNS public.alerts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_alert public.alerts;
    v_company_id UUID;
    v_role TEXT;
    v_user_id UUID;
    v_from_status TEXT;
    v_remaining_critical_count INT;
    v_remaining_warning_count INT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado: Se requiere inicio de sesión.';
    END IF;

    IF p_resolution_notes IS NULL OR trim(p_resolution_notes) = '' THEN
        RAISE EXCEPTION 'Validación fallida: La nota de resolución es obligatoria.';
    END IF;

    v_company_id := public.get_auth_company_id();
    v_role := public.get_auth_role();

    SELECT * INTO v_alert FROM public.alerts WHERE id = p_alert_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Alerta no encontrada: %', p_alert_id;
    END IF;

    IF v_alert.company_id <> v_company_id THEN
        RAISE EXCEPTION 'Acceso denegado: La alerta pertenece a otra empresa.';
    END IF;

    IF v_role NOT IN ('admin', 'technician') THEN
        RAISE EXCEPTION 'Acceso denegado: Solo administradores y técnicos pueden resolver alertas.';
    END IF;

    IF v_role = 'technician' AND v_alert.gate_id IS NOT NULL THEN
        IF NOT public.is_technician_assigned_to_gate(v_alert.gate_id) THEN
            RAISE EXCEPTION 'Acceso denegado: El técnico no tiene asignado este portón.';
        END IF;
    END IF;

    IF v_alert.status = 'RESOLVED' THEN
        RAISE EXCEPTION 'Operación inválida: Esta alerta ya se encuentra resuelta.';
    END IF;

    v_from_status := v_alert.status;

    -- Update alert
    UPDATE public.alerts
    SET status = 'RESOLVED',
        resolved_by = v_user_id,
        resolved_at = now(),
        resolution_notes = trim(p_resolution_notes),
        updated_at = now()
    WHERE id = p_alert_id
    RETURNING * INTO v_alert;

    -- Insert event in immutable timeline
    INSERT INTO public.alert_events (
        alert_id,
        actor_id,
        from_status,
        to_status,
        comment
    ) VALUES (
        p_alert_id,
        v_user_id,
        v_from_status,
        'RESOLVED',
        trim(p_resolution_notes)
    );

    -- Record in audit log
    INSERT INTO public.audit_logs (
        company_id,
        user_id,
        action,
        entity_type,
        entity_id,
        details
    ) VALUES (
        v_company_id,
        v_user_id,
        'RESOLVE_ALERT',
        'alert',
        p_alert_id::TEXT,
        jsonb_build_object(
            'from_status', v_from_status,
            'to_status', 'RESOLVED',
            'resolution_notes', trim(p_resolution_notes),
            'alert_type', v_alert.alert_type,
            'gate_id', v_alert.gate_id
        )
    );

    -- Reconcile gate status if associated with gate
    IF v_alert.gate_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_remaining_critical_count
        FROM public.alerts
        WHERE gate_id = v_alert.gate_id AND status IN ('OPEN', 'ACKNOWLEDGED') AND severity = 'CRITICAL';

        SELECT COUNT(*) INTO v_remaining_warning_count
        FROM public.alerts
        WHERE gate_id = v_alert.gate_id AND status IN ('OPEN', 'ACKNOWLEDGED') AND severity = 'WARNING';

        IF v_remaining_critical_count > 0 THEN
            UPDATE public.gates SET operational_status = 'critical', updated_at = now() WHERE id = v_alert.gate_id;
        ELSIF v_remaining_warning_count > 0 THEN
            UPDATE public.gates SET operational_status = 'warning', updated_at = now() WHERE id = v_alert.gate_id;
        ELSE
            UPDATE public.gates SET operational_status = 'normal', updated_at = now() WHERE id = v_alert.gate_id;
        END IF;
    END IF;

    RETURN v_alert;
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC: Update Gate Thresholds (Admin only, audited)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_gate_thresholds_rpc(
    p_gate_id UUID,
    p_max_current NUMERIC,
    p_min_voltage NUMERIC,
    p_max_voltage NUMERIC,
    p_max_temp NUMERIC,
    p_consecutive_readings INT,
    p_debounce_sec INT,
    p_cooldown_sec INT
)
RETURNS public.gate_thresholds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_gate public.gates;
    v_existing public.gate_thresholds;
    v_result public.gate_thresholds;
    v_company_id UUID;
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No autenticado: Se requiere inicio de sesión.';
    END IF;

    IF public.get_auth_role() <> 'admin' THEN
        RAISE EXCEPTION 'Acceso denegado: Solo los administradores pueden modificar umbrales operativos.';
    END IF;

    v_company_id := public.get_auth_company_id();

    SELECT * INTO v_gate FROM public.gates WHERE id = p_gate_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Portón no encontrado: %', p_gate_id;
    END IF;

    IF v_gate.company_id <> v_company_id THEN
        RAISE EXCEPTION 'Acceso denegado: El portón pertenece a otra empresa.';
    END IF;

    -- Range validations
    IF p_max_current <= 0 OR p_max_current > 50.0 THEN
        RAISE EXCEPTION 'Validación fallida: La corriente máxima debe estar entre 0.1 y 50.0 Amperes.';
    END IF;
    IF p_min_voltage < 50.0 OR p_min_voltage >= p_max_voltage THEN
        RAISE EXCEPTION 'Validación fallida: El voltaje mínimo debe ser mayor a 50V y menor al voltaje máximo.';
    END IF;
    IF p_max_voltage > 350.0 THEN
        RAISE EXCEPTION 'Validación fallida: El voltaje máximo no puede superar 350V.';
    END IF;
    IF p_max_temp <= 0 OR p_max_temp > 120.0 THEN
        RAISE EXCEPTION 'Validación fallida: La temperatura máxima debe estar entre 1 y 120 °C.';
    END IF;
    IF p_consecutive_readings < 1 OR p_consecutive_readings > 20 THEN
        RAISE EXCEPTION 'Validación fallida: Las lecturas consecutivas deben ser entre 1 y 20.';
    END IF;
    IF p_debounce_sec < 0 OR p_debounce_sec > 3600 THEN
        RAISE EXCEPTION 'Validación fallida: El debounce debe estar entre 0 y 3600 segundos.';
    END IF;
    IF p_cooldown_sec < 0 OR p_cooldown_sec > 86400 THEN
        RAISE EXCEPTION 'Validación fallida: El cooldown debe estar entre 0 y 86400 segundos.';
    END IF;

    SELECT * INTO v_existing FROM public.gate_thresholds WHERE gate_id = p_gate_id;

    INSERT INTO public.gate_thresholds (
        company_id,
        gate_id,
        max_current_amps,
        min_voltage_volts,
        max_voltage_volts,
        max_temperature_celsius,
        consecutive_readings_to_alert,
        debounce_seconds,
        cooldown_seconds,
        updated_by,
        updated_at
    ) VALUES (
        v_company_id,
        p_gate_id,
        p_max_current,
        p_min_voltage,
        p_max_voltage,
        p_max_temp,
        p_consecutive_readings,
        p_debounce_sec,
        p_cooldown_sec,
        v_user_id,
        now()
    )
    ON CONFLICT (gate_id) DO UPDATE SET
        max_current_amps = EXCLUDED.max_current_amps,
        min_voltage_volts = EXCLUDED.min_voltage_volts,
        max_voltage_volts = EXCLUDED.max_voltage_volts,
        max_temperature_celsius = EXCLUDED.max_temperature_celsius,
        consecutive_readings_to_alert = EXCLUDED.consecutive_readings_to_alert,
        debounce_seconds = EXCLUDED.debounce_seconds,
        cooldown_seconds = EXCLUDED.cooldown_seconds,
        updated_by = v_user_id,
        updated_at = now()
    RETURNING * INTO v_result;

    -- Audit log with old and new values
    INSERT INTO public.audit_logs (
        company_id,
        user_id,
        action,
        entity_type,
        entity_id,
        details
    ) VALUES (
        v_company_id,
        v_user_id,
        'UPDATE_THRESHOLDS',
        'gate_thresholds',
        v_result.id::TEXT,
        jsonb_build_object(
            'gate_id', p_gate_id,
            'previous_values', CASE WHEN v_existing.id IS NOT NULL THEN to_jsonb(v_existing) ELSE NULL END,
            'new_values', to_jsonb(v_result)
        )
    );

    RETURN v_result;
END;
$$;

