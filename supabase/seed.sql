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
        INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        VALUES 
        (v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@protec-demo.cl', crypt('AdminDemo2026!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Carlos","last_name":"Mendoza"}', now(), now()),
        (v_tech_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tecnico@protec-demo.cl', crypt('TecnicoDemo2026!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Ana","last_name":"Valenzuela"}', now(), now()),
        (v_auditor_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'auditor@protec-demo.cl', crypt('AuditorDemo2026!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Roberto","last_name":"Soto"}', now(), now())
        ON CONFLICT (id) DO NOTHING;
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

    -- 8. Device Tokens (Sample SHA-256 Hashes for testing ingestion)
    -- Token demo for ESP32-PORT-001 is: "devtok_demo_port001_secretkey"
    INSERT INTO public.device_tokens (device_id, token_hash, token_hint, is_revoked, created_at)
    VALUES
    (v_dev_1, encode(digest('devtok_demo_port001_secretkey', 'sha256'), 'hex'), 'tok_...001', false, now() - INTERVAL '50 days'),
    (v_dev_2, encode(digest('devtok_demo_port002_secretkey', 'sha256'), 'hex'), 'tok_...002', false, now() - INTERVAL '45 days'),
    (v_dev_3, encode(digest('devtok_demo_port003_secretkey', 'sha256'), 'hex'), 'tok_...003', false, now() - INTERVAL '40 days'),
    (v_dev_4, encode(digest('devtok_demo_port004_secretkey', 'sha256'), 'hex'), 'tok_...004', false, now() - INTERVAL '30 days'),
    (v_dev_5, encode(digest('devtok_demo_port005_secretkey', 'sha256'), 'hex'), 'tok_...005', false, now() - INTERVAL '25 days')
    ON CONFLICT (token_hash) DO NOTHING;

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

