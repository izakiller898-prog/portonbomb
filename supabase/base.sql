-- =============================================================================
-- PortonBomb — base.sql
-- Archivo ÚNICO de base de datos: esquema, seguridad (RLS), funciones,
-- tiempo real y datos de demostración. Reemplaza a supabase/migrations/.
--
-- Cómo usarlo: Supabase -> SQL Editor -> pegar TODO este archivo -> Run.
-- Es re-ejecutable: la sección 0 borra lo anterior y lo vuelve a crear.
-- =============================================================================

-- =============================================================================
-- 0. LIMPIEZA (deja la base en blanco para que este archivo sea re-ejecutable)
--    ATENCIÓN: borra TODAS las tablas de PortonBomb y los usuarios demo.
-- =============================================================================
DO $$
BEGIN
    BEGIN
        ALTER PUBLICATION supabase_realtime DROP TABLE public.alerts, public.devices, public.gates, public.telemetry;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
END;
$$;

DROP TABLE IF EXISTS
    public.notification_deliveries,
    public.audit_logs,
    public.work_orders,
    public.alert_events,
    public.alerts,
    public.telemetry,
    public.gate_thresholds,
    public.gate_assignments,
    public.device_installations,
    public.device_tokens,
    public.devices,
    public.gates,
    public.sites,
    public.profiles,
    public.companies
CASCADE;

DROP FUNCTION IF EXISTS public.mark_stale_devices_offline(INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.update_gate_thresholds_rpc CASCADE;
DROP FUNCTION IF EXISTS public.resolve_alert_rpc CASCADE;
DROP FUNCTION IF EXISTS public.acknowledge_alert_rpc CASCADE;
DROP FUNCTION IF EXISTS public.prevent_profile_self_escalation() CASCADE;
DROP FUNCTION IF EXISTS public.is_technician_assigned_to_device(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.is_technician_assigned_to_gate(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.get_auth_role() CASCADE;
DROP FUNCTION IF EXISTS public.get_auth_company_id() CASCADE;
DROP FUNCTION IF EXISTS public.check_cross_tenant_consistency() CASCADE;
DROP FUNCTION IF EXISTS public.handle_updated_at() CASCADE;

DO $$
BEGIN
    DELETE FROM auth.users WHERE id IN (
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        'cccccccc-cccc-cccc-cccc-cccccccccccc'
    );
EXCEPTION WHEN undefined_table THEN NULL;
END;
$$;


-- #############################################################################
-- 1. ESQUEMA
-- #############################################################################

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
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
    gate_id UUID REFERENCES public.gates(id) ON DELETE SET NULL,
    device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
    device_event_id TEXT NOT NULL,
    seq INTEGER CHECK (seq IS NULL OR seq >= 0),
    event_code TEXT NOT NULL DEFAULT 'OK' CHECK (char_length(event_code) <= 50),
    voltage NUMERIC(5,1),
    current NUMERIC(5,2),
    temperature NUMERIC(4,1),
    battery_percent SMALLINT CHECK (battery_percent IS NULL OR battery_percent BETWEEN 0 AND 100),
    wifi_rssi SMALLINT,
    digital_inputs JSONB DEFAULT '{}'::jsonb,
    device_recorded_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw_frame TEXT CHECK (raw_frame IS NULL OR char_length(raw_frame) <= 200),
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

-- #############################################################################
-- 2. SEGURIDAD: ROW LEVEL SECURITY
-- #############################################################################

-- =============================================================================
-- Migration 002: Row Level Security (RLS) Policies
-- Comprehensive multi-tenant and role-based access control
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enable RLS on all exposed tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_thresholds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Helper Functions with SECURE search_path
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_auth_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT company_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.get_auth_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT role 
    FROM public.profiles 
    WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_technician_assigned_to_gate(p_gate_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 
        FROM public.gate_assignments 
        WHERE gate_id = p_gate_id 
          AND profile_id = auth.uid() 
          AND unassigned_at IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION public.is_technician_assigned_to_device(p_device_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 
        FROM public.device_installations di
        JOIN public.gate_assignments ga ON ga.gate_id = di.gate_id
        WHERE di.device_id = p_device_id 
          AND di.removed_at IS NULL
          AND ga.profile_id = auth.uid() 
          AND ga.unassigned_at IS NULL
    );
$$;

-- -----------------------------------------------------------------------------
-- Policies: Companies
-- -----------------------------------------------------------------------------
CREATE POLICY "Users can view their own company"
    ON public.companies FOR SELECT
    TO authenticated
    USING (id = public.get_auth_company_id());

CREATE POLICY "Admins can update their own company"
    ON public.companies FOR UPDATE
    TO authenticated
    USING (id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (id = public.get_auth_company_id());

-- -----------------------------------------------------------------------------
-- Policies: Profiles
-- -----------------------------------------------------------------------------
CREATE POLICY "Users can view profiles in their company"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (company_id = public.get_auth_company_id());

CREATE POLICY "Admins can insert profiles in their company"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

CREATE POLICY "Admins can update profiles in their company"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id());

-- Users can update non-sensitive fields in their own profile (e.g., name, phone)
-- Roles, company_id, and is_active are protected by trigger below
CREATE POLICY "Users can update own profile non-sensitive fields"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid() AND company_id = public.get_auth_company_id());

-- Guard against self-escalation or company hopping in profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_self_escalation()
RETURNS TRIGGER AS $$
BEGIN
    IF auth.uid() = NEW.id AND public.get_auth_role() <> 'admin' THEN
        IF NEW.role <> OLD.role OR NEW.company_id <> OLD.company_id OR NEW.is_active <> OLD.is_active THEN
            RAISE EXCEPTION 'Acción denegada: No tiene permisos para modificar su propio rol, empresa o estado activo.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_prevent_profile_self_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_self_escalation();

-- -----------------------------------------------------------------------------
-- Policies: Sites
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view company sites"
    ON public.sites FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            EXISTS (
                SELECT 1 FROM public.gates g
                JOIN public.gate_assignments ga ON ga.gate_id = g.id
                WHERE g.site_id = sites.id 
                  AND ga.profile_id = auth.uid() 
                  AND ga.unassigned_at IS NULL
            )
        )
    );

CREATE POLICY "Admins manage sites"
    ON public.sites FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Gates
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view gates based on role/assignment"
    ON public.gates FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            public.is_technician_assigned_to_gate(id)
        )
    );

CREATE POLICY "Admins manage gates"
    ON public.gates FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Devices
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view devices based on role/assignment"
    ON public.devices FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            public.is_technician_assigned_to_device(id)
        )
    );

CREATE POLICY "Admins manage devices"
    ON public.devices FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Device Tokens (Admin only or Backend Service Role)
-- -----------------------------------------------------------------------------
CREATE POLICY "Only admins view device tokens metadata"
    ON public.device_tokens FOR SELECT
    TO authenticated
    USING (
        public.get_auth_role() = 'admin' AND
        EXISTS (
            SELECT 1 FROM public.devices d 
            WHERE d.id = device_tokens.device_id AND d.company_id = public.get_auth_company_id()
        )
    );

CREATE POLICY "Only admins manage device tokens"
    ON public.device_tokens FOR ALL
    TO authenticated
    USING (
        public.get_auth_role() = 'admin' AND
        EXISTS (
            SELECT 1 FROM public.devices d 
            WHERE d.id = device_tokens.device_id AND d.company_id = public.get_auth_company_id()
        )
    )
    WITH CHECK (
        public.get_auth_role() = 'admin' AND
        EXISTS (
            SELECT 1 FROM public.devices d 
            WHERE d.id = device_tokens.device_id AND d.company_id = public.get_auth_company_id()
        )
    );

-- -----------------------------------------------------------------------------
-- Policies: Device Installations
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view device installations"
    ON public.device_installations FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            public.is_technician_assigned_to_gate(gate_id)
        )
    );

CREATE POLICY "Admins manage device installations"
    ON public.device_installations FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Gate Assignments
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view gate assignments"
    ON public.gate_assignments FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            profile_id = auth.uid()
        )
    );

CREATE POLICY "Admins manage gate assignments"
    ON public.gate_assignments FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Gate Thresholds
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view gate thresholds"
    ON public.gate_thresholds FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            public.is_technician_assigned_to_gate(gate_id)
        )
    );

CREATE POLICY "Admins manage gate thresholds"
    ON public.gate_thresholds FOR ALL
    TO authenticated
    USING (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin')
    WITH CHECK (company_id = public.get_auth_company_id() AND public.get_auth_role() = 'admin');

-- -----------------------------------------------------------------------------
-- Policies: Telemetry
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view telemetry"
    ON public.telemetry FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            (gate_id IS NOT NULL AND public.is_technician_assigned_to_gate(gate_id))
        )
    );

-- -----------------------------------------------------------------------------
-- Policies: Alerts
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view alerts"
    ON public.alerts FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            (gate_id IS NOT NULL AND public.is_technician_assigned_to_gate(gate_id))
        )
    );

-- Technicians and admins can update alerts (e.g. acknowledge, resolve)
CREATE POLICY "Admins and assigned technicians can update alerts"
    ON public.alerts FOR UPDATE
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() = 'admin' OR
            (public.get_auth_role() = 'technician' AND gate_id IS NOT NULL AND public.is_technician_assigned_to_gate(gate_id))
        )
    )
    WITH CHECK (
        company_id = public.get_auth_company_id()
    );

-- -----------------------------------------------------------------------------
-- Policies: Alert Events (Append-only)
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view alert events"
    ON public.alert_events FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.alerts a
            WHERE a.id = alert_events.alert_id 
              AND a.company_id = public.get_auth_company_id()
              AND (
                  public.get_auth_role() IN ('admin', 'auditor') OR
                  (a.gate_id IS NOT NULL AND public.is_technician_assigned_to_gate(a.gate_id))
              )
        )
    );

CREATE POLICY "Admins and technicians can insert alert events"
    ON public.alert_events FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.alerts a
            WHERE a.id = alert_events.alert_id 
              AND a.company_id = public.get_auth_company_id()
              AND (
                  public.get_auth_role() = 'admin' OR
                  (public.get_auth_role() = 'technician' AND a.gate_id IS NOT NULL AND public.is_technician_assigned_to_gate(a.gate_id))
              )
        )
    );

-- Notice: NO UPDATE OR DELETE POLICY ON alert_events (Immutable append-only)

-- -----------------------------------------------------------------------------
-- Policies: Work Orders
-- -----------------------------------------------------------------------------
CREATE POLICY "Users view work orders"
    ON public.work_orders FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() IN ('admin', 'auditor') OR
            (public.get_auth_role() = 'technician' AND (
                assigned_technician_id = auth.uid() OR 
                public.is_technician_assigned_to_gate(gate_id)
            ))
        )
    );

CREATE POLICY "Admins can create work orders"
    ON public.work_orders FOR INSERT
    TO authenticated
    WITH CHECK (
        company_id = public.get_auth_company_id() AND 
        public.get_auth_role() = 'admin'
    );

CREATE POLICY "Admins and assigned technicians can update work orders"
    ON public.work_orders FOR UPDATE
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND (
            public.get_auth_role() = 'admin' OR
            (public.get_auth_role() = 'technician' AND (
                assigned_technician_id = auth.uid() OR 
                public.is_technician_assigned_to_gate(gate_id)
            ))
        )
    )
    WITH CHECK (
        company_id = public.get_auth_company_id()
    );

-- -----------------------------------------------------------------------------
-- Policies: Audit Logs (Append-only, Admin & Auditor view only)
-- -----------------------------------------------------------------------------
CREATE POLICY "Admins and auditors view audit logs"
    ON public.audit_logs FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND 
        public.get_auth_role() IN ('admin', 'auditor')
    );

CREATE POLICY "Authenticated users can record audit logs"
    ON public.audit_logs FOR INSERT
    TO authenticated
    WITH CHECK (
        company_id = public.get_auth_company_id()
    );

-- Notice: NO UPDATE OR DELETE POLICY ON audit_logs (Strictly append-only)

-- -----------------------------------------------------------------------------
-- Policies: Notification Deliveries (Admin & Auditor view only)
-- -----------------------------------------------------------------------------
CREATE POLICY "Admins and auditors view notification deliveries"
    ON public.notification_deliveries FOR SELECT
    TO authenticated
    USING (
        company_id = public.get_auth_company_id() AND 
        public.get_auth_role() IN ('admin', 'auditor')
    );

-- #############################################################################
-- 3. FUNCIONES Y RPC
-- #############################################################################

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

-- =============================================================================
-- Detección de nodos fuera de línea (RF-030)
-- El backend la ejecuta periódicamente con la service_role.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.mark_stale_devices_offline(p_after_seconds INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    IF p_after_seconds IS NULL OR p_after_seconds < 60 THEN
        RAISE EXCEPTION 'p_after_seconds debe ser >= 60';
    END IF;

    WITH stale AS (
        UPDATE public.devices
           SET status = 'offline'
         WHERE status = 'online'
           AND (last_seen_at IS NULL OR last_seen_at < now() - make_interval(secs => p_after_seconds))
        RETURNING id
    ), gates_off AS (
        UPDATE public.gates g
           SET operational_status = 'offline'
          FROM public.device_installations di
         WHERE di.device_id IN (SELECT id FROM stale)
           AND di.removed_at IS NULL
           AND di.gate_id = g.id
           AND g.operational_status IN ('normal', 'no_data')
        RETURNING g.id
    )
    SELECT count(*) INTO v_count FROM stale;

    RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_stale_devices_offline(INTEGER) FROM PUBLIC;
DO $$
BEGIN
    EXECUTE 'REVOKE ALL ON FUNCTION public.mark_stale_devices_offline(INTEGER) FROM anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_stale_devices_offline(INTEGER) TO service_role';
EXCEPTION
    WHEN undefined_object THEN
        RAISE NOTICE 'Roles de Supabase no presentes; se omiten permisos';
END;
$$;

-- #############################################################################
-- 4. TIEMPO REAL
-- #############################################################################

-- =============================================================================
-- Migration 004: Realtime Setup
-- Enable Supabase Realtime publication on monitored operational entities
-- =============================================================================

-- Ensure replica identity allows full row payload on updates
ALTER TABLE public.alerts REPLICA IDENTITY FULL;
ALTER TABLE public.devices REPLICA IDENTITY FULL;
ALTER TABLE public.gates REPLICA IDENTITY FULL;

-- Add tables to the supabase_realtime publication
-- Supabase enforces RLS policies on realtime postgres_changes for authenticated clients
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'alerts'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'devices'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.devices;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'gates'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.gates;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Publication supabase_realtime not present or already configured: %', SQLERRM;
END;
$$;

-- Telemetría en vivo: el panel recibe cada lectura nueva sin recargar la página (RF-088).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'telemetry'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.telemetry;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'No se pudo agregar telemetry a supabase_realtime: %', SQLERRM;
END;
$$;

-- #############################################################################
-- 5. DATOS DE DEMOSTRACIÓN [DEMO]
-- #############################################################################

-- =============================================================================
-- Seed Data: IoT Gate Monitoring Platform (DEMO DATA)
-- Datos de demostración claramente identificados como [DEMO]
-- =============================================================================

DO $$
DECLARE
    v_company_id UUID := '11111111-1111-1111-1111-111111111111';
    v_admin_id UUID := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    v_tech_id UUID := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    v_auditor_id UUID := 'cccccccc-cccc-cccc-cccc-cccccccccccc';

    v_site_santiago UUID := '22222222-2222-2222-2222-222222222221';
    v_site_pudahuel UUID := '22222222-2222-2222-2222-222222222222';
    v_site_quilicura UUID := '22222222-2222-2222-2222-222222222223';

    v_gate_1 UUID := '33333333-3333-3333-3333-333333333331';
    v_gate_2 UUID := '33333333-3333-3333-3333-333333333332';
    v_gate_3 UUID := '33333333-3333-3333-3333-333333333333';
    v_gate_4 UUID := '33333333-3333-3333-3333-333333333334';
    v_gate_5 UUID := '33333333-3333-3333-3333-333333333335';
    v_gate_6 UUID := '33333333-3333-3333-3333-333333333336';

    v_dev_1 UUID := '44444444-4444-4444-4444-444444444441';
    v_dev_2 UUID := '44444444-4444-4444-4444-444444444442';
    v_dev_3 UUID := '44444444-4444-4444-4444-444444444443';
    v_dev_4 UUID := '44444444-4444-4444-4444-444444444444';
    v_dev_5 UUID := '44444444-4444-4444-4444-444444444445';
    v_dev_old UUID := '44444444-4444-4444-4444-444444444449';

    v_alert_1 UUID := '55555555-5555-5555-5555-555555555551';
    v_alert_2 UUID := '55555555-5555-5555-5555-555555555552';
    v_alert_3 UUID := '55555555-5555-5555-5555-555555555553';
BEGIN
    -- 1. Create Demo Company
    INSERT INTO public.companies (id, name, rut, is_active, created_at, updated_at)
    VALUES (
        v_company_id,
        '[DEMO] Industrias Protec Chile SpA',
        '76.543.210-K',
        true,
        now() - INTERVAL '60 days',
        now()
    ) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

    -- 2. Create Auth Users if auth schema is present (Standard Supabase Auth)
    BEGIN
        -- Las columnas de token van en '' (no NULL): Supabase Auth falla al iniciar
        -- sesión con usuarios insertados por SQL si quedan en NULL.
        INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                                confirmation_token, recovery_token, email_change_token_new, email_change,
                                raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        VALUES
        (v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@protec-demo.cl', crypt('AdminDemo2026!', gen_salt('bf')), now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"first_name":"Carlos","last_name":"Mendoza"}', now(), now()),
        (v_tech_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tecnico@protec-demo.cl', crypt('TecnicoDemo2026!', gen_salt('bf')), now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"first_name":"Ana","last_name":"Valenzuela"}', now(), now()),
        (v_auditor_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'auditor@protec-demo.cl', crypt('AuditorDemo2026!', gen_salt('bf')), now(), '', '', '', '', '{"provider":"email","providers":["email"]}', '{"first_name":"Roberto","last_name":"Soto"}', now(), now())
        ON CONFLICT (id) DO NOTHING;

        -- Identidad 'email' requerida por Supabase Auth para el inicio de sesión con contraseña
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        SELECT u.id::text, u.id,
               jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
               'email', now(), now(), now()
          FROM auth.users u
         WHERE u.id IN (v_admin_id, v_tech_id, v_auditor_id)
        ON CONFLICT (provider_id, provider) DO NOTHING;
    EXCEPTION
        WHEN undefined_table THEN
            RAISE NOTICE 'auth.users not present; continuing with profiles';
    END;

    -- 3. Create Profiles
    INSERT INTO public.profiles (id, company_id, first_name, last_name, email, phone, role, is_active, created_at, updated_at)
    VALUES
    (v_admin_id, v_company_id, 'Carlos', 'Mendoza', 'admin@protec-demo.cl', '+56 9 9123 4567', 'admin', true, now() - INTERVAL '60 days', now()),
    (v_tech_id, v_company_id, 'Ana', 'Valenzuela', 'tecnico@protec-demo.cl', '+56 9 8234 5678', 'technician', true, now() - INTERVAL '55 days', now()),
    (v_auditor_id, v_company_id, 'Roberto', 'Soto', 'auditor@protec-demo.cl', '+56 9 7345 6789', 'auditor', true, now() - INTERVAL '50 days', now())
    ON CONFLICT (id) DO UPDATE SET 
        role = EXCLUDED.role,
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name;

    -- 4. Sites (Sedes)
    INSERT INTO public.sites (id, company_id, name, address, description, timezone, is_active, created_at, updated_at)
    VALUES
    (v_site_santiago, v_company_id, '[DEMO] Sede Central Santiago', 'Av. Providencia 1240, Providencia', 'Edificio corporativo y oficinas centrales', 'America/Santiago', true, now() - INTERVAL '60 days', now()),
    (v_site_pudahuel, v_company_id, '[DEMO] Planta Logística Pudahuel', 'Camino San Pedro 400, Pudahuel', 'Centro de distribución y patio de camiones pesados', 'America/Santiago', true, now() - INTERVAL '50 days', now()),
    (v_site_quilicura, v_company_id, '[DEMO] Centro de Distribución Quilicura', 'Panamericana Norte Km 14, Quilicura', 'Bodegas principales de repuestos e insumos', 'America/Santiago', true, now() - INTERVAL '40 days', now())
    ON CONFLICT (id) DO NOTHING;

    -- 5. Gates (Portones)
    INSERT INTO public.gates (id, company_id, site_id, code, name, location, motor_model, notes, operational_status, is_active, created_at, updated_at)
    VALUES
    (v_gate_1, v_company_id, v_site_santiago, 'PORT-001', '[DEMO] Portón Acceso Principal Vehicular', 'Acceso Calle A, Portón corredizo doble', 'FAAC 746 ER Z16 (230V, 650W)', 'Portón de alto tránsito de empleados y visitas', 'normal', true, now() - INTERVAL '50 days', now()),
    (v_gate_2, v_company_id, v_site_pudahuel, 'PORT-002', '[DEMO] Portón Carga y Descarga Camiones', 'Sector Andenes de Carga', 'BFT Deimos Ultra BT A600 (24V, 70W)', 'Tránsito continuo de camiones de alto tonelaje', 'warning', true, now() - INTERVAL '45 days', now()),
    (v_gate_3, v_company_id, v_site_pudahuel, 'PORT-003', '[DEMO] Portón Andén Norte Patio Maniobras', 'Acceso Norte a patio de maniobras', 'Nice Robus 600 (24V, 515W)', 'Registró alzas térmicas y sobreconsumo en horario punta', 'critical', true, now() - INTERVAL '40 days', now()),
    (v_gate_4, v_company_id, v_site_santiago, 'PORT-004', '[DEMO] Portón Estacionamiento Subterráneo', 'Rampa Subterráneo Nivel -1', 'Rossi DZ4 Turbo VIP (220V, 500W)', 'Portón levadizo rápido con semáforo sincronizado', 'normal', true, now() - INTERVAL '30 days', now()),
    (v_gate_5, v_company_id, v_site_quilicura, 'PORT-005', '[DEMO] Portón Perimetral Bodega Oriente', 'Perímetro Este de almacenamiento', 'BFT ICARO Smart AC A2000 (230V, 750W)', 'Sin comunicación con nodo IoT hace más de 12 horas', 'offline', true, now() - INTERVAL '25 days', now()),
    (v_gate_6, v_company_id, v_site_quilicura, 'PORT-006', '[DEMO] Portón Salida Emergencias Sur', 'Salida evacuación Sur', 'FAAC 844 ER CAT (380V Trifásico)', 'En proceso de alta de nuevo dispositivo ESP32', 'no_data', true, now() - INTERVAL '10 days', now())
    ON CONFLICT (id) DO NOTHING;

    -- 6. Gate Thresholds
    INSERT INTO public.gate_thresholds (company_id, gate_id, max_current_amps, min_voltage_volts, max_voltage_volts, max_temperature_celsius, consecutive_readings_to_alert, debounce_seconds, cooldown_seconds, updated_by, updated_at)
    VALUES
    (v_company_id, v_gate_1, 7.50, 198.00, 242.00, 60.00, 2, 30, 300, v_admin_id, now() - INTERVAL '30 days'),
    (v_company_id, v_gate_2, 8.00, 195.00, 245.00, 65.00, 2, 30, 300, v_admin_id, now() - INTERVAL '30 days'),
    (v_company_id, v_gate_3, 8.50, 198.00, 242.00, 58.00, 3, 20, 180, v_admin_id, now() - INTERVAL '20 days'),
    (v_company_id, v_gate_4, 6.00, 200.00, 240.00, 55.00, 2, 30, 300, v_admin_id, now() - INTERVAL '15 days'),
    (v_company_id, v_gate_5, 10.00, 195.00, 245.00, 70.00, 2, 45, 300, v_admin_id, now() - INTERVAL '10 days'),
    (v_company_id, v_gate_6, 12.00, 360.00, 415.00, 65.00, 2, 30, 300, v_admin_id, now() - INTERVAL '5 days')
    ON CONFLICT (gate_id) DO NOTHING;

    -- 7. Devices (ESP32 Nodes)
    INSERT INTO public.devices (id, company_id, device_uid, name, status, firmware_version, last_seen_at, created_at, updated_at)
    VALUES
    (v_dev_1, v_company_id, 'ESP32-PORT-001', '[DEMO] Nodo ESP32 Acceso Principal', 'online', 'v1.2.4', now() - INTERVAL '2 minutes', now() - INTERVAL '50 days', now()),
    (v_dev_2, v_company_id, 'ESP32-PORT-002', '[DEMO] Nodo ESP32 Carga Camiones', 'online', 'v1.2.4', now() - INTERVAL '1 minute', now() - INTERVAL '45 days', now()),
    (v_dev_3, v_company_id, 'ESP32-PORT-003', '[DEMO] Nodo ESP32 Andén Norte', 'online', 'v1.2.3', now() - INTERVAL '30 seconds', now() - INTERVAL '40 days', now()),
    (v_dev_4, v_company_id, 'ESP32-PORT-004', '[DEMO] Nodo ESP32 Subterráneo', 'online', 'v1.2.4', now() - INTERVAL '4 minutes', now() - INTERVAL '30 days', now()),
    (v_dev_5, v_company_id, 'ESP32-PORT-005', '[DEMO] Nodo ESP32 Bodega Oriente', 'offline', 'v1.1.9', now() - INTERVAL '18 hours', now() - INTERVAL '25 days', now()),
    (v_dev_old, v_company_id, 'ESP32-PORT-002-OLD', '[DEMO] Nodo ESP32 Retirado por falla', 'offline', 'v1.0.0', now() - INTERVAL '42 days', now() - INTERVAL '60 days', now())
    ON CONFLICT (id) DO NOTHING;

    -- 8. Device Tokens
    -- No se insertan aquí: el backend guarda SHA-256(token + ':' + DEVICE_TOKEN_PEPPER)
    -- y el pepper es secreto, por lo que no puede ir en este archivo.
    -- Generarlos con:  npm run provision:tokens   (ver simulador/README.md)

    -- 9. Device Installations (Preserves historical replacement!)
    -- Old device on PORT-002 removed and replaced by v_dev_2
    INSERT INTO public.device_installations (company_id, device_id, gate_id, installed_at, removed_at, installed_by, removed_by, notes)
    VALUES
    (v_company_id, v_dev_old, v_gate_2, now() - INTERVAL '60 days', now() - INTERVAL '45 days', v_admin_id, v_admin_id, 'Nodo inicial sustituido por daño en antena Wi-Fi'),
    (v_company_id, v_dev_1, v_gate_1, now() - INTERVAL '50 days', NULL, v_admin_id, NULL, 'Instalación operativa inicial'),
    (v_company_id, v_dev_2, v_gate_2, now() - INTERVAL '45 days', NULL, v_admin_id, NULL, 'Reemplazo de nodo antiguo por hardware v2'),
    (v_company_id, v_dev_3, v_gate_3, now() - INTERVAL '40 days', NULL, v_admin_id, NULL, 'Instalación con transformador toroidal'),
    (v_company_id, v_dev_4, v_gate_4, now() - INTERVAL '30 days', NULL, v_admin_id, NULL, 'Instalación operativa'),
    (v_company_id, v_dev_5, v_gate_5, now() - INTERVAL '25 days', NULL, v_admin_id, NULL, 'Instalación perimetral con panel solar')
    ON CONFLICT DO NOTHING;

    -- 10. Gate Assignments (Technician assigned to PORT-001, PORT-002, PORT-003)
    INSERT INTO public.gate_assignments (company_id, gate_id, profile_id, assigned_at, unassigned_at, assigned_by, notes)
    VALUES
    (v_company_id, v_gate_1, v_tech_id, now() - INTERVAL '40 days', NULL, v_admin_id, 'Técnico principal asignado a sede central'),
    (v_company_id, v_gate_2, v_tech_id, now() - INTERVAL '40 days', NULL, v_admin_id, 'Asignación zona logística Pudahuel'),
    (v_company_id, v_gate_3, v_tech_id, now() - INTERVAL '35 days', NULL, v_admin_id, 'Asignación zona logística Pudahuel')
    ON CONFLICT DO NOTHING;

    -- 11. Alerts
    -- Alert 1: OPEN CRITICAL (PORT-003)
    INSERT INTO public.alerts (id, company_id, gate_id, device_id, alert_type, severity, message, raw_payload, status, deduplication_key, created_at, updated_at)
    VALUES (
        v_alert_1,
        v_company_id,
        v_gate_3,
        v_dev_3,
        'OVERCURRENT',
        'CRITICAL',
        '[DEMO] Consumo eléctrico de 9.4A supera el límite de 8.5A en ciclo de apertura',
        '{"current": 9.42, "voltage": 218.4, "temperature": 61.2, "limit_open": true}'::jsonb,
        'OPEN',
        'DEDUP-PORT003-OVERCURRENT-20261107',
        now() - INTERVAL '25 minutes',
        now() - INTERVAL '25 minutes'
    ) ON CONFLICT (id) DO NOTHING;

    -- Alert 2: ACKNOWLEDGED WARNING (PORT-002)
    INSERT INTO public.alerts (id, company_id, gate_id, device_id, alert_type, severity, message, raw_payload, status, deduplication_key, acknowledged_by, acknowledged_at, assigned_to, created_at, updated_at)
    VALUES (
        v_alert_2,
        v_company_id,
        v_gate_2,
        v_dev_2,
        'OVERHEAT',
        'WARNING',
        '[DEMO] Temperatura del bobinado de 67.8°C supera umbral de 65°C por ciclos intensos',
        '{"temperature": 67.8, "voltage": 221.0, "current": 7.1}'::jsonb,
        'ACKNOWLEDGED',
        'DEDUP-PORT002-OVERHEAT-20261107',
        v_tech_id,
        now() - INTERVAL '45 minutes',
        v_tech_id,
        now() - INTERVAL '2 hours',
        now() - INTERVAL '45 minutes'
    ) ON CONFLICT (id) DO NOTHING;

    -- Alert 3: RESOLVED WARNING (PORT-001)
    INSERT INTO public.alerts (id, company_id, gate_id, device_id, alert_type, severity, message, raw_payload, status, deduplication_key, acknowledged_by, acknowledged_at, resolved_by, resolved_at, resolution_notes, created_at, updated_at)
    VALUES (
        v_alert_3,
        v_company_id,
        v_gate_1,
        v_dev_1,
        'UNDERVOLTAGE',
        'WARNING',
        '[DEMO] Caída momentánea de tensión de alimentación a 191V',
        '{"voltage": 191.2, "current": 5.4, "temperature": 42.1}'::jsonb,
        'RESOLVED',
        'DEDUP-PORT001-UNDERVOLTAGE-20261106',
        v_tech_id,
        now() - INTERVAL '1 day 3 hours',
        v_tech_id,
        now() - INTERVAL '1 day',
        'Se verificó conexión del tablero general de distribución. Falla originada por fluctuación en red de media tensión de la distribuidora.',
        now() - INTERVAL '1 day 4 hours',
        now() - INTERVAL '1 day'
    ) ON CONFLICT (id) DO NOTHING;

    -- 12. Alert Events Timeline
    INSERT INTO public.alert_events (alert_id, actor_id, from_status, to_status, comment, created_at)
    VALUES
    (v_alert_1, NULL, NULL, 'OPEN', 'Evento originado por nodo IoT ESP32 al detectar corriente de 9.42A', now() - INTERVAL '25 minutes'),
    (v_alert_2, NULL, NULL, 'OPEN', 'Alerta disparada por sensor termistor NTC', now() - INTERVAL '2 hours'),
    (v_alert_2, v_tech_id, 'OPEN', 'ACKNOWLEDGED', 'Técnico Ana Valenzuela en camino a revisar ventilación forzada del gabinete', now() - INTERVAL '45 minutes'),
    (v_alert_3, NULL, NULL, 'OPEN', 'Disparo por lectura inferior a 198V', now() - INTERVAL '1 day 4 hours'),
    (v_alert_3, v_tech_id, 'OPEN', 'ACKNOWLEDGED', 'Revisión en terreno con multímetro TrueRMS', now() - INTERVAL '1 day 3 hours'),
    (v_alert_3, v_tech_id, 'ACKNOWLEDGED', 'RESOLVED', 'Se verificó conexión del tablero general de distribución. Falla originada por fluctuación externa resuelta.', now() - INTERVAL '1 day')
    ON CONFLICT DO NOTHING;

    -- 13. Work Orders
    INSERT INTO public.work_orders (company_id, order_number, gate_id, alert_id, assigned_technician_id, status, priority, title, description, diagnosis, root_cause, solution, parts_replaced, started_at, completed_at, created_by, created_at, updated_at)
    VALUES
    (
        v_company_id,
        'OT-2026-0042',
        v_gate_3,
        v_alert_1,
        v_tech_id,
        'IN_PROGRESS',
        'HIGH',
        '[DEMO] Reparación de sobreesfuerzo mecánico en Andén Norte',
        'Inspeccionar atasco mecánico en riel y consumo excesivo de corriente del motor Nice Robus 600',
        'Riel perimetral con acumulación de gravilla y deformación leve de cremallera metálica en tramo intermedio',
        'Desalineación de rodamientos guía tras choque de transpaleta',
        'En curso: alineación de bastidor y lubricación con grasa grafitada de alta temperatura',
        'Cremallera módulo 4 (1 metro)',
        now() - INTERVAL '20 minutes',
        NULL,
        v_admin_id,
        now() - INTERVAL '24 minutes',
        now()
    ),
    (
        v_company_id,
        'OT-2026-0041',
        v_gate_1,
        v_alert_3,
        v_tech_id,
        'COMPLETED',
        'MEDIUM',
        '[DEMO] Mantenimiento preventivo y verificación de caída de tensión',
        'Calibrar finales de carrera magnéticos y revisar torque del embrague electrónico',
        'Tensión estable en 222V tras normalización del suministro eléctrico. Desgaste normal en fotocélula de seguridad.',
        'Fluctuación externa en la red y suciedad en lente reflectivo óptico',
        'Limpieza con alcohol isopropílico de ópticas de seguridad y apriete de bornes de alimentación.',
        'Fusible cerámico 5x20mm 10A de respaldo',
        now() - INTERVAL '1 day 3 hours',
        now() - INTERVAL '1 day',
        v_admin_id,
        now() - INTERVAL '1 day 4 hours',
        now() - INTERVAL '1 day'
    ) ON CONFLICT (company_id, order_number) DO NOTHING;

    -- 14. Telemetry Records (Realistic series for gates)
    INSERT INTO public.telemetry (company_id, gate_id, device_id, device_event_id, voltage, current, temperature, battery_percent, wifi_rssi, digital_inputs, device_recorded_at, received_at)
    VALUES
    -- PORT-001 Series
    (v_company_id, v_gate_1, v_dev_1, 'evt_001_01', 222.1, 4.20, 38.5, 98.0, -58, '{"limit_open":false,"limit_closed":true,"beam_interrupted":false}', now() - INTERVAL '60 minutes', now() - INTERVAL '60 minutes'),
    (v_company_id, v_gate_1, v_dev_1, 'evt_001_02', 221.8, 5.10, 39.2, 98.0, -57, '{"limit_open":false,"limit_closed":false,"beam_interrupted":false}', now() - INTERVAL '45 minutes', now() - INTERVAL '45 minutes'),
    (v_company_id, v_gate_1, v_dev_1, 'evt_001_03', 220.5, 4.80, 40.1, 97.0, -58, '{"limit_open":true,"limit_closed":false,"beam_interrupted":false}', now() - INTERVAL '30 minutes', now() - INTERVAL '30 minutes'),
    (v_company_id, v_gate_1, v_dev_1, 'evt_001_04', 221.0, 0.40, 39.0, 97.0, -59, '{"limit_open":true,"limit_closed":false,"beam_interrupted":false}', now() - INTERVAL '15 minutes', now() - INTERVAL '15 minutes'),
    (v_company_id, v_gate_1, v_dev_1, 'evt_001_05', 221.4, 0.35, 38.2, 97.0, -58, '{"limit_open":true,"limit_closed":false,"beam_interrupted":false}', now() - INTERVAL '2 minutes', now() - INTERVAL '2 minutes'),

    -- PORT-002 Series
    (v_company_id, v_gate_2, v_dev_2, 'evt_002_01', 220.0, 6.80, 58.2, 92.0, -66, '{"limit_open":false,"limit_closed":true}', now() - INTERVAL '90 minutes', now() - INTERVAL '90 minutes'),
    (v_company_id, v_gate_2, v_dev_2, 'evt_002_02', 219.5, 7.20, 64.0, 91.0, -65, '{"limit_open":false,"limit_closed":false}', now() - INTERVAL '70 minutes', now() - INTERVAL '70 minutes'),
    (v_company_id, v_gate_2, v_dev_2, 'evt_002_03', 221.0, 7.10, 67.8, 90.0, -65, '{"limit_open":true,"limit_closed":false}', now() - INTERVAL '45 minutes', now() - INTERVAL '45 minutes'),
    (v_company_id, v_gate_2, v_dev_2, 'evt_002_04', 220.8, 2.10, 63.4, 90.0, -66, '{"limit_open":true,"limit_closed":false}', now() - INTERVAL '15 minutes', now() - INTERVAL '15 minutes'),
    (v_company_id, v_gate_2, v_dev_2, 'evt_002_05', 221.2, 0.20, 59.1, 90.0, -65, '{"limit_open":true,"limit_closed":false}', now() - INTERVAL '1 minute', now() - INTERVAL '1 minute'),

    -- PORT-003 Series (Critical overcurrent)
    (v_company_id, v_gate_3, v_dev_3, 'evt_003_01', 218.0, 7.80, 52.0, 88.0, -72, '{"limit_open":false,"limit_closed":true}', now() - INTERVAL '40 minutes', now() - INTERVAL '40 minutes'),
    (v_company_id, v_gate_3, v_dev_3, 'evt_003_02', 217.4, 8.40, 55.4, 87.0, -71, '{"limit_open":false,"limit_closed":false}', now() - INTERVAL '35 minutes', now() - INTERVAL '35 minutes'),
    (v_company_id, v_gate_3, v_dev_3, 'evt_003_03', 218.4, 9.42, 61.2, 86.0, -73, '{"limit_open":false,"limit_closed":false}', now() - INTERVAL '25 minutes', now() - INTERVAL '25 minutes'),
    (v_company_id, v_gate_3, v_dev_3, 'evt_003_04', 219.0, 9.20, 62.0, 86.0, -72, '{"limit_open":false,"limit_closed":false}', now() - INTERVAL '20 minutes', now() - INTERVAL '20 minutes'),
    (v_company_id, v_gate_3, v_dev_3, 'evt_003_05', 219.5, 0.10, 56.7, 85.0, -72, '{"limit_open":false,"limit_closed":false}', now() - INTERVAL '30 seconds', now() - INTERVAL '30 seconds')
    ON CONFLICT (device_id, device_event_id) DO NOTHING;

    -- 15. Audit Logs
    INSERT INTO public.audit_logs (company_id, user_id, action, entity_type, entity_id, details, ip_address, created_at)
    VALUES
    (v_company_id, v_admin_id, 'CREATE_COMPANY', 'company', v_company_id::TEXT, '{"name":"[DEMO] Industrias Protec Chile SpA"}'::jsonb, '192.168.1.100', now() - INTERVAL '60 days'),
    (v_company_id, v_admin_id, 'CREATE_GATE', 'gate', v_gate_1::TEXT, '{"code":"PORT-001","motor":"FAAC 746 ER"}'::jsonb, '192.168.1.100', now() - INTERVAL '50 days'),
    (v_company_id, v_admin_id, 'UPDATE_THRESHOLDS', 'gate_thresholds', v_gate_3::TEXT, '{"max_current_amps":8.5,"max_temperature_celsius":58.0}'::jsonb, '192.168.1.100', now() - INTERVAL '20 days'),
    (v_company_id, v_tech_id, 'ACKNOWLEDGE_ALERT', 'alert', v_alert_2::TEXT, '{"from_status":"OPEN","to_status":"ACKNOWLEDGED"}'::jsonb, '190.161.42.10', now() - INTERVAL '45 minutes'),
    (v_company_id, v_tech_id, 'RESOLVE_ALERT', 'alert', v_alert_3::TEXT, '{"from_status":"ACKNOWLEDGED","to_status":"RESOLVED","resolution_notes":"Se verificó conexión..."}'::jsonb, '190.161.42.10', now() - INTERVAL '1 day')
    ON CONFLICT DO NOTHING;

END $$;

UPDATE public.alerts
   SET deduplication_key = 'DEDUP-' || gate_id::text || '-' || alert_type
 WHERE company_id = '11111111-1111-1111-1111-111111111111'
   AND gate_id IS NOT NULL;
