import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, Loader2, ArrowRight, ShieldCheck, Cpu, Wifi, Activity } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { signIn, isDemoMode, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    const { error } = await signIn(email, password);
    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
    } else {
      navigate('/');
    }
  };

  const handleDemoLogin = async (role: 'admin' | 'technician' | 'auditor') => {
    if (isDemoMode) {
      switchDemoRole(role);
      navigate('/');
    } else {
      // Supabase is configured with real credentials
      // Fill or sign in with admin account
      setEmail('admin@mi-empresa.cl');
      setPassword('MiClaveSegura2026!');
      setErrorMessage(null);
      setLoading(true);
      const { error } = await signIn('admin@mi-empresa.cl', 'MiClaveSegura2026!');
      setLoading(false);
      if (error) {
        // Fallback: fill inputs so user can adjust or see what credentials to use
        setEmail('admin@mi-empresa.cl');
        setErrorMessage('Credenciales autocompletadas. Ingrese su contraseña si fue modificada.');
      } else {
        navigate('/');
      }
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#FFFDFB] flex flex-col lg:flex-row text-[#593412]">
      {/* ========================================================= */}
      {/* LADO IZQUIERDO: IDENTIDAD DE PORTONBOMB (~55% ancho)      */}
      {/* ========================================================= */}
      <div className="w-full lg:w-[55%] min-h-[40vh] lg:min-h-screen bg-gradient-to-br from-[#FFE5CC]/40 via-[#FFFDFB] to-[#FFE5CC]/20 p-8 sm:p-12 lg:p-20 flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r border-[#EFE2D6]">
        {/* Subtle decorative background circles representing IoT signals */}
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#FFCA99]/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-80 h-80 rounded-full bg-[#FFE5CC]/50 blur-2xl pointer-events-none" />

        {/* Top Header on Left Side */}
        <div className="relative z-10 flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8C4400] to-[#593412] flex items-center justify-center text-[#FFE5CC] shadow-md">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 20V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15" />
              <path d="M9 10v6" />
              <path d="M15 10v6" />
              <path d="M4 12h16" />
              <circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <span className="text-sm font-black uppercase tracking-wider text-[#8C4400]">
            Sistema Central de Monitoreo
          </span>
        </div>

        {/* Center Hero Content on Left Side */}
        <div className="relative z-10 my-auto py-8 max-w-xl">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-[#593412] tracking-tight leading-none mb-4">
            porton<span className="text-[#8C4400]">bomb</span>
          </h1>

          <p className="text-xl sm:text-2xl font-bold text-[#8C4400] mb-4 tracking-tight leading-snug">
            Monitoreo inteligente. Seguridad en todo momento.
          </p>

          <p className="text-sm sm:text-base text-[#593412]/80 leading-relaxed mb-8">
            Centraliza el monitoreo de tus portones automáticos, recibe alertas en tiempo real y mantén el control de tus instalaciones desde un solo lugar.
          </p>

          {/* Industrial Subtle Feature Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-white/80 rounded-xl border border-[#EFE2D6] shadow-sm flex items-center space-x-2.5">
              <div className="p-1.5 rounded-lg bg-[#FFE5CC] text-[#8C4400]">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#593412]">Nodos ESP32</div>
                <div className="text-[10px] text-[#8C7B70]">Telemetría REST</div>
              </div>
            </div>

            <div className="p-3 bg-white/80 rounded-xl border border-[#EFE2D6] shadow-sm flex items-center space-x-2.5">
              <div className="p-1.5 rounded-lg bg-[#FFE5CC] text-[#8C4400]">
                <Activity className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#593412]">Alertas en Vivo</div>
                <div className="text-[10px] text-[#8C7B70]">Detección instantánea</div>
              </div>
            </div>

            <div className="p-3 bg-white/80 rounded-xl border border-[#EFE2D6] shadow-sm flex items-center space-x-2.5 col-span-2 sm:col-span-1">
              <div className="p-1.5 rounded-lg bg-[#FFE5CC] text-[#8C4400]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#593412]">Mantenimiento</div>
                <div className="text-[10px] text-[#8C7B70]">Trazabilidad total</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Left Footer Tag */}
        <div className="relative z-10 pt-4 text-xs text-[#A89280] flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Infraestructura industrial conectada • Versión 2.0</span>
        </div>
      </div>

      {/* ========================================================= */}
      {/* LADO DERECHO: INICIO DE SESIÓN (~45% ancho)                */}
      {/* ========================================================= */}
      <div className="w-full lg:w-[45%] flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-[#FFFDFB]">
        <div className="w-full max-w-md">
          {/* Form Header */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-[#593412] tracking-tight">Acceso a la Plataforma</h2>
            <p className="text-xs text-[#8C7B70] mt-1.5">
              Ingrese sus credenciales corporativas para gestionar la supervisión
            </p>
          </div>

          {/* Error Notice */}
          {errorMessage && (
            <div className="mb-6 p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl font-medium animate-in fade-in duration-150">
              {errorMessage}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#593412] mb-1.5">
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@empresa.cl"
                  className="w-full pl-10 pr-3.5 py-3 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/25 focus:border-[#8C4400] transition bg-white"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-[#593412]">
                  Contraseña
                </label>
                <Link
                  to="/recover-password"
                  className="text-xs text-[#8C4400] hover:text-[#733700] font-semibold hover:underline"
                >
                  ¿Olvidó su contraseña?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-3 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/25 focus:border-[#8C4400] transition bg-white"
                />
              </div>
            </div>

            {/* Main Action Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#8C4400] hover:bg-[#733700] active:scale-[0.99] text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center justify-center disabled:opacity-50 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Verificando credenciales...
                </>
              ) : (
                <>
                  <span>Ingresar a PortonBomb</span>
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Access Buttons */}
          <div className="mt-8 pt-6 border-t border-[#EFE2D6]">
            <div className="text-[11px] font-bold text-[#A89280] uppercase tracking-wider text-center mb-3">
              Acceso Rápido de Demostración
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin('admin')}
                className="px-2 py-2 text-xs font-bold bg-[#FFE5CC]/50 border border-[#FFCA99] rounded-xl hover:bg-[#FFE5CC] text-[#8C4400] transition text-center shadow-soft"
              >
                👑 Admin
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('technician')}
                className="px-2 py-2 text-xs font-bold bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl hover:bg-[#FFE5CC]/40 text-[#593412] transition text-center shadow-soft"
              >
                🔧 Técnico
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('auditor')}
                className="px-2 py-2 text-xs font-bold bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl hover:bg-[#FFE5CC]/40 text-[#593412] transition text-center shadow-soft"
              >
                📋 Auditor
              </button>
            </div>
            <p className="text-[11px] text-[#A89280] text-center mt-3">
              {isDemoMode
                ? 'Modo evaluación local con perfiles de prueba'
                : 'Conectado a base de datos de producción'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
