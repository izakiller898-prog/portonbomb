import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const envPath = path.resolve(root, 'backend', '.env');

if (!fs.existsSync(envPath)) {
  console.error(`\n❌ No existe ${envPath}. Ejecute este comando desde la raíz del proyecto.\n`);
  process.exit(1);
}
dotenv.config({ path: envPath, override: true });

function getArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
}

async function main() {
  const { env, isSupabaseConfigured } = await import('../backend/src/config/env.js');
  const { generateDeviceToken } = await import('../backend/src/lib/crypto.js');
  const { getAdminClient } = await import('../backend/src/lib/supabase.js');

  if (!isSupabaseConfigured()) {
    console.error('\n❌ Supabase no está configurado en backend/.env (SUPABASE_URL / SUPABASE_SECRET_KEY).\n');
    process.exit(1);
  }
  if (!process.env.DEVICE_TOKEN_PEPPER || process.env.DEVICE_TOKEN_PEPPER.length < 32) {
    console.error('\n❌ DEVICE_TOKEN_PEPPER falta o tiene menos de 32 caracteres en backend/.env.\n');
    process.exit(1);
  }

  const admin = getAdminClient();
  const only = getArg('uids')?.split(',').map((u) => u.trim()).filter(Boolean);
  const apiUrl = getArg('api') ?? `http://localhost:${env.PORT}`;
  const outFile = path.resolve(root, getArg('out') ?? path.join('simulador', 'tokens.local.json'));

  const { data: installs, error: instError } = await admin
    .from('device_installations')
    .select('device_id, gate:gates(code), device:devices(id, device_uid, company_id)')
    .is('removed_at', null);

  if (instError) {
    console.error('\n❌ No se pudo leer device_installations:', instError.message);
    console.error('   ¿Se ejecutó supabase/base.sql en el SQL Editor?\n');
    process.exit(1);
  }

  const devices = (installs ?? [])
    .map((row: any) => ({
      device: Array.isArray(row.device) ? row.device[0] : row.device,
      gateCode: (Array.isArray(row.gate) ? row.gate[0] : row.gate)?.code ?? null,
    }))
    .filter((d) => d.device && (!only || only.includes(d.device.device_uid)))
    .sort((a, b) => a.device.device_uid.localeCompare(b.device.device_uid));

  if (devices.length === 0) {
    console.error('\n❌ No hay dispositivos instalados en un portón para provisionar.\n');
    process.exit(1);
  }

  const result: { api_url: string; generated_at: string; devices: { uid: string; gate: string | null; token: string }[] } = {
    api_url: apiUrl,
    generated_at: new Date().toISOString(),
    devices: [],
  };

  for (const { device, gateCode } of devices) {
    const { token, hash, hint } = generateDeviceToken();

    const { error: revokeError } = await admin
      .from('device_tokens')
      .update({ is_revoked: true, revoked_at: new Date().toISOString() })
      .eq('device_id', device.id)
      .eq('is_revoked', false);
    if (revokeError) throw new Error(`Revocando tokens de ${device.device_uid}: ${revokeError.message}`);

    const { error: insertError } = await admin
      .from('device_tokens')
      .insert({ device_id: device.id, token_hash: hash, token_hint: hint, is_revoked: false });
    if (insertError) throw new Error(`Guardando token de ${device.device_uid}: ${insertError.message}`);

    await admin.from('audit_logs').insert({
      company_id: device.company_id,
      user_id: null,
      action: 'PROVISION_DEVICE_TOKEN',
      entity_type: 'device',
      entity_id: device.id,
      details: { token_hint: hint, origen: 'scripts/provision-tokens.ts' },
    });

    result.devices.push({ uid: device.device_uid, gate: gateCode, token });
    console.log(`✅ ${device.device_uid.padEnd(20)} portón ${gateCode ?? '-'}  ${hint}`);
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), { encoding: 'utf-8', mode: 0o600 });

  console.log(`\n🔐 ${result.devices.length} tokens guardados en ${path.relative(root, outFile)} (archivo privado, no se sube a git).`);
  console.log('   En la base solo queda el hash SHA-256 con pepper; los tokens anteriores quedaron revocados.\n');
}

main().catch((err) => {
  console.error('\n❌ Error inesperado:', err instanceof Error ? err.message : err);
  process.exit(1);
});
