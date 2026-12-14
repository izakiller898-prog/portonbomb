/**
 * Script de Bootstrap Seguro del Primer Administrador
 * 
 * Uso:
 *   npm run bootstrap:admin
 * o bien pasando argumentos:
 *   npx tsx scripts/bootstrap-admin.ts --email admin@tu-empresa.cl --password "TuContraseñaSegura123!" --company "Mi Empresa SpA" --firstName "Carlos" --lastName "Mendoza"
 *
 * Requisitos:
 *   Configurar SUPABASE_URL y SUPABASE_SECRET_KEY en backend/.env
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load backend/.env
dotenv.config({ path: path.resolve(process.cwd(), 'backend', '.env') });
dotenv.config(); // fallback to root

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecretKey || supabaseUrl.includes('placeholder') || supabaseSecretKey.includes('placeholder')) {
  console.error('\n❌ ERROR: Se requieren SUPABASE_URL y SUPABASE_SECRET_KEY válidos en backend/.env');
  console.error('Obténgalos desde su panel de Supabase: Project Settings -> API.\n');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Parse command line arguments
function getArg(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index !== -1 && index + 1 < process.argv.length) {
    return process.argv[index + 1];
  }
  return fallback;
}

async function runBootstrap() {
  console.log('\n=============================================================');
  console.log('🚀 PROCEDIMIENTO DE BOOTSTRAP DE ADMINISTRADOR INICIAL');
  console.log('=============================================================\n');

  const email = getArg('email', process.env.BOOTSTRAP_ADMIN_EMAIL) || 'admin@protec-iot.cl';
  const password = getArg('password', process.env.BOOTSTRAP_ADMIN_PASSWORD) || 'AdminSeguro2026!';
  const companyName = getArg('company', process.env.BOOTSTRAP_COMPANY_NAME) || 'Industrias Protec Chile SpA';
  const firstName = getArg('firstName') || 'Carlos';
  const lastName = getArg('lastName') || 'Mendoza';

  if (password.length < 8) {
    console.error('❌ La contraseña debe tener al menos 8 caracteres.');
    process.exit(1);
  }

  console.log(`1. Creando o verificando empresa tenant: "${companyName}"...`);
  let companyId: string;

  const { data: existingCompany } = await supabase
    .from('companies')
    .select('id')
    .eq('name', companyName)
    .maybeSingle();

  if (existingCompany) {
    companyId = existingCompany.id;
    console.log(`   Empresa ya existente con ID: ${companyId}`);
  } else {
    const { data: newCompany, error: compError } = await supabase
      .from('companies')
      .insert({
        name: companyName,
        is_active: true,
      })
      .select('id')
      .single();

    if (compError || !newCompany) {
      console.error('❌ Error al registrar empresa:', compError);
      process.exit(1);
    }
    companyId = newCompany.id;
    console.log(`   Empresa creada con ID: ${companyId}`);
  }

  console.log(`\n2. Creando usuario administrativo en Supabase Auth: ${email}...`);
  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      first_name: firstName,
      last_name: lastName,
    },
  });

  if (authError || !authUser.user) {
    if (authError?.message.includes('already exists') || authError?.status === 422) {
      console.log('   El usuario ya existe en Supabase Auth. Verificando perfil...');
    } else {
      console.error('❌ Error al crear usuario en Supabase Auth:', authError);
      process.exit(1);
    }
  }

  const userId = authUser.user ? authUser.user.id : (await supabase.from('profiles').select('id').eq('email', email).single()).data?.id;

  if (!userId) {
    console.error('❌ No se pudo resolver el ID de usuario.');
    process.exit(1);
  }

  console.log(`\n3. Configurando perfil con rol 'admin' en public.profiles...`);
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .upsert({
      id: userId,
      company_id: companyId,
      first_name: firstName,
      last_name: lastName,
      email,
      role: 'admin',
      is_active: true,
    })
    .select()
    .single();

  if (profileError) {
    console.error('❌ Error al crear/actualizar perfil:', profileError);
    process.exit(1);
  }

  console.log(`\n4. Registrando auditoría de bootstrap...`);
  await supabase.from('audit_logs').insert({
    company_id: companyId,
    user_id: userId,
    action: 'BOOTSTRAP_INITIAL_ADMIN',
    entity_type: 'profile',
    entity_id: userId,
    details: { email, role: 'admin', company: companyName },
  });

  console.log('\n=============================================================');
  console.log('✅ BOOTSTRAP COMPLETADO CON ÉXITO');
  console.log(`   Empresa:  ${companyName}`);
  console.log(`   Admin:    ${firstName} ${lastName} (${email})`);
  console.log(`   Rol:      admin`);
  console.log('   Inicie sesión en el frontend web con estas credenciales.');
  console.log('=============================================================\n');
}

runBootstrap().catch(console.error);

