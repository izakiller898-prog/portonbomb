import { getAdminClient } from '../../lib/supabase.js';
import { AuthenticatedDevice } from '../../middlewares/deviceAuth.js';
import { HeartbeatPayload, EventIngestPayload } from './ingest.schemas.js';
import { BadRequestError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

export interface IngestResult {
  accepted: boolean;
  duplicate: boolean;
  event_id?: string;
  telemetry_id?: string;
  alert_generated?: boolean;
  alert_id?: string;
  received_at: string;
}

export class IngestService {
  /**
   * Process a device heartbeat
   */
  async processHeartbeat(device: AuthenticatedDevice, payload: HeartbeatPayload): Promise<{
    accepted: boolean;
    device_uid: string;
    received_at: string;
  }> {
    const received_at = new Date().toISOString();

    if (!isSupabaseConfigured()) {
      return { accepted: true, device_uid: device.device_uid, received_at };
    }

    const admin = getAdminClient();
    const updateData: Record<string, any> = {
      last_seen_at: received_at,
      status: 'online',
    };

    if (payload.firmware_version) {
      updateData.firmware_version = payload.firmware_version;
    }

    await admin.from('devices').update(updateData).eq('id', device.id);

    return {
      accepted: true,
      device_uid: device.device_uid,
      received_at,
    };
  }

  /**
   * Process an IoT telemetry event
   */
  async processEvent(device: AuthenticatedDevice, payload: EventIngestPayload): Promise<IngestResult> {
    const received_at = new Date().toISOString();

    // Verify UID matches authenticated device
    if (payload.device_uid !== device.device_uid) {
      throw new BadRequestError(
        `Discrepancia en device_uid: el payload indica '${payload.device_uid}' pero el token autentica a '${device.device_uid}'`
      );
    }

    if (!isSupabaseConfigured()) {
      return {
        accepted: true,
        duplicate: false,
        event_id: payload.event_id,
        telemetry_id: 'mock-telemetry-id',
        alert_generated: payload.event_type !== 'NORMAL_CYCLE',
        received_at,
      };
    }

    const admin = getAdminClient();

    // 1. Idempotency Check: look for existing event with this device_id and device_event_id
    const { data: existingTelemetry } = await admin
      .from('telemetry')
      .select('id')
      .eq('device_id', device.id)
      .eq('device_event_id', payload.event_id)
      .maybeSingle();

    if (existingTelemetry) {
      return {
        accepted: true,
        duplicate: true,
        event_id: payload.event_id,
        telemetry_id: existingTelemetry.id,
        alert_generated: false,
        received_at,
      };
    }

    // 2. Resolve current gate installation
    const { data: installation } = await admin
      .from('device_installations')
      .select('gate_id')
      .eq('device_id', device.id)
      .is('removed_at', null)
      .maybeSingle();

    const gateId = installation ? installation.gate_id : null;

    // 3. Insert Telemetry Row
    const { data: telemetryRow, error: telemetryError } = await admin
      .from('telemetry')
      .insert({
        company_id: device.company_id,
        device_id: device.id,
        gate_id: gateId,
        device_event_id: payload.event_id,
        voltage: payload.metrics.voltage,
        current: payload.metrics.current,
        temperature: payload.metrics.temperature,
        battery_percent: payload.metrics.battery_percent,
        wifi_rssi: payload.metrics.wifi_rssi,
        digital_inputs: payload.digital_inputs,
        device_recorded_at: payload.device_recorded_at,
        received_at,
        raw_payload: payload,
      })
      .select('id')
      .single();

    if (telemetryError) {
      // If unique violation occurred due to concurrent request
      if (telemetryError.code === '23505') {
        return {
          accepted: true,
          duplicate: true,
          event_id: payload.event_id,
          received_at,
        };
      }
      throw new Error(`Error al persistir telemetría: ${telemetryError.message}`);
    }

    // 4. Update device last seen
    await admin
      .from('devices')
      .update({
        last_seen_at: received_at,
        status: 'online',
      })
      .eq('id', device.id);

    // 5. Threshold Evaluation and Alert Generation
    let alertGenerated = false;
    let createdAlertId: string | undefined;

    if (gateId) {
      const evaluation = await this.evaluateThresholds(admin, device.company_id, gateId, device.id, payload);
      if (evaluation.shouldAlert) {
        alertGenerated = true;
        createdAlertId = evaluation.alertId;
      }
    }

    return {
      accepted: true,
      duplicate: false,
      event_id: payload.event_id,
      telemetry_id: telemetryRow?.id,
      alert_generated: alertGenerated,
      alert_id: createdAlertId,
      received_at,
    };
  }

  /**
   * Internal threshold evaluation with deduplication
   */
  private async evaluateThresholds(
    admin: ReturnType<typeof getAdminClient>,
    companyId: string,
    gateId: string,
    deviceId: string,
    payload: EventIngestPayload
  ): Promise<{ shouldAlert: boolean; alertId?: string }> {
    // Fetch thresholds for this gate
    const { data: thresholds } = await admin
      .from('gate_thresholds')
      .select('*')
      .eq('gate_id', gateId)
      .maybeSingle();

    const maxCurrent = thresholds ? Number(thresholds.max_current_amps) : 8.0;
    const minVoltage = thresholds ? Number(thresholds.min_voltage_volts) : 198.0;
    const maxVoltage = thresholds ? Number(thresholds.max_voltage_volts) : 242.0;
    const maxTemp = thresholds ? Number(thresholds.max_temperature_celsius) : 65.0;

    let alertType: string | null = null;
    let severity: 'INFO' | 'WARNING' | 'CRITICAL' = 'WARNING';
    let message: string = payload.message;

    const current = payload.metrics.current;
    const voltage = payload.metrics.voltage;
    const temp = payload.metrics.temperature;

    if (current !== undefined && current > maxCurrent) {
      alertType = 'OVERCURRENT';
      severity = current > maxCurrent * 1.25 ? 'CRITICAL' : 'WARNING';
      message = `Consumo de corriente (${current.toFixed(1)}A) sobrepasa el límite establecido (${maxCurrent.toFixed(1)}A)`;
    } else if (voltage !== undefined && voltage < minVoltage) {
      alertType = 'UNDERVOLTAGE';
      severity = voltage < minVoltage * 0.9 ? 'CRITICAL' : 'WARNING';
      message = `Voltaje de alimentación bajo (${voltage.toFixed(1)}V) inferior al límite mínimo (${minVoltage.toFixed(1)}V)`;
    } else if (voltage !== undefined && voltage > maxVoltage) {
      alertType = 'OVERVOLTAGE';
      severity = 'CRITICAL';
      message = `Sobretensión detectada (${voltage.toFixed(1)}V) superior al límite máximo (${maxVoltage.toFixed(1)}V)`;
    } else if (temp !== undefined && temp > maxTemp) {
      alertType = 'OVERHEAT';
      severity = temp > maxTemp + 10 ? 'CRITICAL' : 'WARNING';
      message = `Temperatura del motor elevada (${temp.toFixed(1)}°C) supera el umbral permitido (${maxTemp.toFixed(1)}°C)`;
    } else if (payload.event_type && payload.event_type !== 'NORMAL_CYCLE' && payload.event_type !== 'HEARTBEAT') {
      alertType = payload.event_type;
      severity = payload.severity_hint || 'WARNING';
    }

    if (!alertType) {
      return { shouldAlert: false };
    }

    // Deduplication check: check if an OPEN alert for this gate and alertType already exists
    const dedupKey = `DEDUP-${gateId}-${alertType}`;
    const { data: existingAlert } = await admin
      .from('alerts')
      .select('id, status, created_at')
      .eq('company_id', companyId)
      .eq('deduplication_key', dedupKey)
      .eq('status', 'OPEN')
      .maybeSingle();

    if (existingAlert) {
      // Cooldown debounce: avoid duplicate notifications if alert is already active
      return { shouldAlert: false, alertId: existingAlert.id };
    }

    // Insert new alert
    const { data: newAlert, error: alertError } = await admin
      .from('alerts')
      .insert({
        company_id: companyId,
        gate_id: gateId,
        device_id: deviceId,
        alert_type: alertType,
        severity,
        message,
        raw_payload: payload,
        status: 'OPEN',
        deduplication_key: dedupKey,
      })
      .select('id')
      .single();

    if (alertError || !newAlert) {
      console.error('Error al registrar alerta generada:', alertError);
      return { shouldAlert: false };
    }

    // Record initial event in timeline
    await admin.from('alert_events').insert({
      alert_id: newAlert.id,
      from_status: null,
      to_status: 'OPEN',
      comment: `Disparo automático originado por evento del nodo (${alertType}): ${message}`,
    });

    // Update gate operational status
    const newStatus = severity === 'CRITICAL' ? 'critical' : 'warning';
    await admin
      .from('gates')
      .update({ operational_status: newStatus })
      .eq('id', gateId);

    return { shouldAlert: true, alertId: newAlert.id };
  }
}

export const ingestService = new IngestService();

