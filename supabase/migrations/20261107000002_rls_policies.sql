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

