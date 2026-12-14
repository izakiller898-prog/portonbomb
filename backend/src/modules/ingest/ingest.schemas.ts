import { z } from 'zod';

export const HeartbeatSchema = z.object({
  firmware_version: z.string().max(50).optional(),
  battery_percent: z.number().min(0).max(100).optional(),
  wifi_rssi: z.number().min(-120).max(0).optional(),
  uptime_seconds: z.number().nonnegative().optional(),
  free_heap_bytes: z.number().nonnegative().optional(),
  device_recorded_at: z.string().datetime().optional(),
});

export type HeartbeatPayload = z.infer<typeof HeartbeatSchema>;

export const EventIngestSchema = z.object({
  schema_version: z.number().int().min(1).max(2).default(1),
  event_id: z.string().min(1).max(100),
  device_uid: z.string().min(1).max(100),
  event_type: z.string().min(1).max(50), // e.g. OVERCURRENT, HIGH_TEMP, CYCLE_NORMAL, OBSTACLE_DETECTED
  severity_hint: z.enum(['INFO', 'WARNING', 'CRITICAL']).optional(),
  message: z.string().min(1).max(500),
  device_recorded_at: z.string().datetime(),
  metrics: z.object({
    voltage: z.number().min(0).max(500).optional(),
    current: z.number().min(0).max(100).optional(),
    temperature: z.number().min(-40).max(150).optional(),
    battery_percent: z.number().min(0).max(100).optional(),
    wifi_rssi: z.number().min(-120).max(0).optional(),
  }).optional().default({}),
  digital_inputs: z.record(z.boolean()).optional().default({}),
});

export type EventIngestPayload = z.infer<typeof EventIngestSchema>;

