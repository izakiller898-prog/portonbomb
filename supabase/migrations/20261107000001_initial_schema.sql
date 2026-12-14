-- =============================================================================
-- Migration 001: Initial Schema
-- Monorepo: IoT Gate Monitoring Platform
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Companies (Tenants)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    rut TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. Profiles (Extends auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL CHECK (role IN ('admin', 'technician', 'auditor')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_company ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- -----------------------------------------------------------------------------
-- 3. Sites (Sedes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    address TEXT,
    description TEXT,
    timezone TEXT NOT NULL DEFAULT 'America/Santiago',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sites_company ON public.sites(company_id);

-- -----------------------------------------------------------------------------
-- 4. Gates (Portones)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    site_id UUID NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    location TEXT,
    motor_model TEXT,
    notes TEXT,
    operational_status TEXT NOT NULL DEFAULT 'no_data' 
        CHECK (operational_status IN ('normal', 'warning', 'critical', 'offline', 'no_data')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_gates_company_code UNIQUE (company_id, code)
);

CREATE INDEX IF NOT EXISTS idx_gates_company ON public.gates(company_id);
CREATE INDEX IF NOT EXISTS idx_gates_site ON public.gates(site_id);
CREATE INDEX IF NOT EXISTS idx_gates_status ON public.gates(operational_status);

-- -----------------------------------------------------------------------------
-- 5. Devices (Dispositivos ESP32)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    device_uid TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'offline'
        CHECK (status IN ('online', 'offline', 'maintenance', 'error')),
    firmware_version TEXT,
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_devices_company ON public.devices(company_id);
CREATE INDEX IF NOT EXISTS idx_devices_uid ON public.devices(device_uid);
CREATE INDEX IF NOT EXISTS idx_devices_status ON public.devices(status);

-- -----------------------------------------------------------------------------
-- 6. Device Tokens (Autenticación individual por hash seguro con pepper)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    token_hint TEXT NOT NULL, -- e.g. "tok_...3f9a"
    is_revoked BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_hash ON public.device_tokens(token_hash) WHERE is_revoked = false;
CREATE INDEX IF NOT EXISTS idx_device_tokens_device ON public.device_tokens(device_id);

-- -----------------------------------------------------------------------------
-- 7. Device Installations (Historial de asociación Dispositivo <-> Portón)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.device_installations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
    gate_id UUID NOT NULL REFERENCES public.gates(id) ON DELETE RESTRICT,
    installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ,
    installed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    removed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dev_inst_company ON public.device_installations(company_id);
CREATE INDEX IF NOT EXISTS idx_dev_inst_device ON public.device_installations(device_id);
CREATE INDEX IF NOT EXISTS idx_dev_inst_gate ON public.device_installations(gate_id);
-- Ensure only one active installation per device and per gate at a given time
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_device_installation 
    ON public.device_installations(device_id) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_gate_device 
    ON public.device_installations(gate_id) WHERE removed_at IS NULL;

-- -----------------------------------------------------------------------------
-- 8. Gate Assignments (Asignación N:M Técnicos <-> Portones)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gate_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    gate_id UUID NOT NULL REFERENCES public.gates(id) ON DELETE RESTRICT,
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    unassigned_at TIMESTAMPTZ,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    unassigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gate_assign_company ON public.gate_assignments(company_id);
CREATE INDEX IF NOT EXISTS idx_gate_assign_gate ON public.gate_assignments(gate_id);
CREATE INDEX IF NOT EXISTS idx_gate_assign_profile ON public.gate_assignments(profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_gate_technician
    ON public.gate_assignments(gate_id, profile_id) WHERE unassigned_at IS NULL;

-- -----------------------------------------------------------------------------
-- 9. Gate Thresholds (Umbrales de telemetría y reglas de confirmación)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gate_thresholds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    gate_id UUID NOT NULL REFERENCES public.gates(id) ON DELETE RESTRICT UNIQUE,
    max_current_amps NUMERIC(5,2) NOT NULL DEFAULT 8.00,
    min_voltage_volts NUMERIC(5,2) NOT NULL DEFAULT 198.00,
    max_voltage_volts NUMERIC(5,2) NOT NULL DEFAULT 242.00,
    max_temperature_celsius NUMERIC(5,2) NOT NULL DEFAULT 65.00,
    consecutive_readings_to_alert INT NOT NULL DEFAULT 2,
    debounce_seconds INT NOT NULL DEFAULT 30,
    cooldown_seconds INT NOT NULL DEFAULT 300,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gate_thresh_company ON public.gate_thresholds(company_id);

-- -----------------------------------------------------------------------------
-- 10. Telemetry (Lecturas de sensores y métricas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.telemetry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    gate_id UUID REFERENCES public.gates(id) ON DELETE SET NULL,
    device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
    device_event_id TEXT NOT NULL,
    voltage NUMERIC(6,2),
    current NUMERIC(6,2),
    temperature NUMERIC(6,2),
    battery_percent NUMERIC(5,2),
    wifi_rssi INT,
    digital_inputs JSONB DEFAULT '{}'::jsonb,
    device_recorded_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw_payload JSONB,
    CONSTRAINT uq_telemetry_device_event UNIQUE (device_id, device_event_id)
);

CREATE INDEX IF NOT EXISTS idx_telemetry_company_received ON public.telemetry(company_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_gate_received ON public.telemetry(gate_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_device_received ON public.telemetry(device_id, received_at DESC);

-- -----------------------------------------------------------------------------
-- 11. Alerts (Alertas e incidencias de portones)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    gate_id UUID REFERENCES public.gates(id) ON DELETE SET NULL,
    device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
    alert_type TEXT NOT NULL, -- e.g. OVERCURRENT, UNDERVOLTAGE, OVERVOLTAGE, OVERHEAT, OFFLINE, SENSOR_FAULT
    severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    message TEXT NOT NULL,
    raw_payload JSONB,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    deduplication_key TEXT NOT NULL,
    assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    acknowledged_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    resolution_notes TEXT,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_company_created ON public.alerts(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_gate ON public.alerts(gate_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON public.alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON public.alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_dedup ON public.alerts(company_id, deduplication_key, status) WHERE status = 'OPEN';

-- -----------------------------------------------------------------------------
-- 12. Alert Events (Bitácora inmutable de transiciones de alertas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alert_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID NOT NULL REFERENCES public.alerts(id) ON DELETE RESTRICT,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    from_status TEXT CHECK (from_status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    to_status TEXT NOT NULL CHECK (to_status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alert_events_alert ON public.alert_events(alert_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 13. Work Orders (Órdenes de trabajo para mantenimiento y fallas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.work_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    order_number TEXT NOT NULL,
    gate_id UUID NOT NULL REFERENCES public.gates(id) ON DELETE RESTRICT,
    alert_id UUID REFERENCES public.alerts(id) ON DELETE SET NULL,
    assigned_technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    title TEXT NOT NULL,
    description TEXT,
    diagnosis TEXT,
    root_cause TEXT,
    solution TEXT,
    parts_replaced TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_work_orders_company_number UNIQUE (company_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_work_orders_company ON public.work_orders(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_work_orders_gate ON public.work_orders(gate_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_technician ON public.work_orders(assigned_technician_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON public.work_orders(status);

-- -----------------------------------------------------------------------------
-- 14. Audit Logs (Registro inmutable append-only de operaciones sensibles)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details JSONB DEFAULT '{}'::jsonb,
    ip_address TEXT,
    user_agent TEXT,
    correlation_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company ON public.audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id);

-- -----------------------------------------------------------------------------
-- 15. Notification Deliveries (Bitácora de envíos e intentos)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    alert_id UUID REFERENCES public.alerts(id) ON DELETE SET NULL,
    channel TEXT NOT NULL, -- email, whatsapp, webhook, in_app
    recipient TEXT NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    attempts INT NOT NULL DEFAULT 0,
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notif_deliveries_company ON public.notification_deliveries(company_id);
CREATE INDEX IF NOT EXISTS idx_notif_deliveries_alert ON public.notification_deliveries(alert_id);

-- -----------------------------------------------------------------------------
-- Validation Triggers: Cross-tenant Foreign Key Integrity
-- Ensures related foreign key records belong to the exact same company_id
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_cross_tenant_consistency()
RETURNS TRIGGER AS $$
BEGIN
    -- Gate site check
    IF TG_TABLE_NAME = 'gates' THEN
        IF (SELECT company_id FROM public.sites WHERE id = NEW.site_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: site_id no pertenece a la misma empresa.';
        END IF;
    END IF;

    -- Device installation check
    IF TG_TABLE_NAME = 'device_installations' THEN
        IF (SELECT company_id FROM public.devices WHERE id = NEW.device_id) <> NEW.company_id OR
           (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: device o gate no pertenecen a la misma empresa.';
        END IF;
    END IF;

    -- Gate assignment check
    IF TG_TABLE_NAME = 'gate_assignments' THEN
        IF (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id OR
           (SELECT company_id FROM public.profiles WHERE id = NEW.profile_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: gate o profile no pertenecen a la misma empresa.';
        END IF;
    END IF;

    -- Gate thresholds check
    IF TG_TABLE_NAME = 'gate_thresholds' THEN
        IF (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: gate_id no pertenece a la misma empresa.';
        END IF;
    END IF;

    -- Telemetry check
    IF TG_TABLE_NAME = 'telemetry' THEN
        IF (SELECT company_id FROM public.devices WHERE id = NEW.device_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: device_id no pertenece a la misma empresa.';
        END IF;
        IF NEW.gate_id IS NOT NULL AND (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: gate_id no pertenece a la misma empresa.';
        END IF;
    END IF;

    -- Alert check
    IF TG_TABLE_NAME = 'alerts' THEN
        IF (SELECT company_id FROM public.devices WHERE id = NEW.device_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: device_id no pertenece a la misma empresa.';
        END IF;
        IF NEW.gate_id IS NOT NULL AND (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: gate_id no pertenece a la misma empresa.';
        END IF;
    END IF;

    -- Work order check
    IF TG_TABLE_NAME = 'work_orders' THEN
        IF (SELECT company_id FROM public.gates WHERE id = NEW.gate_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: gate_id no pertenece a la misma empresa.';
        END IF;
        IF NEW.alert_id IS NOT NULL AND (SELECT company_id FROM public.alerts WHERE id = NEW.alert_id) <> NEW.company_id THEN
            RAISE EXCEPTION 'Violación de multi-inquilino: alert_id no pertenece a la misma empresa.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_gates_tenant_check
    BEFORE INSERT OR UPDATE ON public.gates
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_dev_inst_tenant_check
    BEFORE INSERT OR UPDATE ON public.device_installations
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_gate_assign_tenant_check
    BEFORE INSERT OR UPDATE ON public.gate_assignments
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_gate_thresh_tenant_check
    BEFORE INSERT OR UPDATE ON public.gate_thresholds
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_telemetry_tenant_check
    BEFORE INSERT OR UPDATE ON public.telemetry
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_alerts_tenant_check
    BEFORE INSERT OR UPDATE ON public.alerts
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

CREATE TRIGGER trg_work_orders_tenant_check
    BEFORE INSERT OR UPDATE ON public.work_orders
    FOR EACH ROW EXECUTE FUNCTION public.check_cross_tenant_consistency();

-- -----------------------------------------------------------------------------
-- Generic updated_at trigger function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_companies_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_sites_updated_at BEFORE UPDATE ON public.sites FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_gates_updated_at BEFORE UPDATE ON public.gates FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_devices_updated_at BEFORE UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_gate_thresholds_updated_at BEFORE UPDATE ON public.gate_thresholds FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_alerts_updated_at BEFORE UPDATE ON public.alerts FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_work_orders_updated_at BEFORE UPDATE ON public.work_orders FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

