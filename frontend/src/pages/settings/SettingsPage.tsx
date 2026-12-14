import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useRealtime } from '../../context/RealtimeContext';
import { useAuth } from '../../context/AuthContext';
import {
  Volume2,
  VolumeX,
  Radio,
  Server,
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { soundEnabled, setSoundEnabled, status } = useRealtime();
  const { user } = useAuth();

  const { data: health } = useQuery({
    queryKey: ['system-health'],
    queryFn: () => api.health(),
  });

  return (
    <div className="space-y-6 max-w-4xl text-[#593412] text-xs">
      {/* Page Header */}
      <div className="pb-2 border-b border-[#EFE2D6]">
        <h1 className="text-2xl font-black text-[#593412] tracking-tight">
          Configuración del Sistema
        </h1>
        <p className="text-xs text-[#8C7B70] mt-1">
          Preferencias de avisos en tiempo real, conectividad del backend y proveedores de notificación
        </p>
      </div>

      {/* Audio Alerts & Realtime */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4">
        <h2 className="text-sm font-bold text-[#593412] flex items-center">
          <Radio className="w-4 h-4 mr-2 text-[#8C4400]" />
          Avisos en Tiempo Real y Sonidos
        </h2>

        <div className="flex items-center justify-between p-4 bg-[#FFFDFB] rounded-xl border border-[#EFE2D6]">
          <div className="space-y-1">
            <div className="font-bold text-[#593412] flex items-center">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 mr-1.5 text-[#8C4400]" />
              ) : (
                <VolumeX className="w-4 h-4 mr-1.5 text-[#A89280]" />
              )}
              Alertas Sonoras en Navegador
            </div>
            <p className="text-[#8C7B70] text-[11px] max-w-md leading-relaxed">
              Emite un aviso sonoro suave para advertencias y tono continuo para fallas críticas. Respetando las restricciones de autoplay, requiere activación explícita.
            </p>
          </div>

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition shadow-sm ${
              soundEnabled
                ? 'bg-[#8C4400] text-white hover:bg-[#733700]'
                : 'bg-white border border-[#EFE2D6] text-[#593412] hover:bg-[#FFE5CC]/30'
            }`}
          >
            {soundEnabled ? 'Activado' : 'Desactivado'}
          </button>
        </div>

        <div className="flex items-center justify-between p-3.5 bg-[#FFFDFB] rounded-xl border border-[#EFE2D6]">
          <span className="text-[#8C7B70]">Canal de WebSocket Supabase Realtime:</span>
          <span className="inline-flex items-center font-bold text-[#593412]">
            <span
              className={`w-2 h-2 rounded-full mr-2 ${
                status === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-[#F2A761]'
              }`}
            />
            {status === 'connected' ? 'Conectado y Autorizado' : 'Conectando / Desconectado'}
          </span>
        </div>
      </div>

      {/* Backend & Supabase Connectivity */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4">
        <h2 className="text-sm font-bold text-[#593412] flex items-center">
          <Server className="w-4 h-4 mr-2 text-[#8C4400]" />
          Diagnóstico de Conexión Backend y Base de Datos
        </h2>

        <div className="divide-y divide-[#EFE2D6] border border-[#EFE2D6] rounded-xl overflow-hidden">
          <div className="p-3 bg-[#FFFDFB] flex items-center justify-between">
            <span className="text-[#8C7B70]">API Gateway Backend (Fastify):</span>
            <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full text-[11px]">
              En Línea (v1.0.0)
            </span>
          </div>

          <div className="p-3 bg-white flex items-center justify-between">
            <span className="text-[#8C7B70]">Estado Conexión Supabase PostgreSQL:</span>
            {health?.supabase?.connected ? (
              <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full text-[11px] flex items-center">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Conectado ({health.supabase.latencyMs}ms)
              </span>
            ) : (
              <span className="font-bold text-[#8C4400] flex items-center">
                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-[#8C4400]" />
                {health?.supabase?.message || 'Pendiente de credenciales'}
              </span>
            )}
          </div>

          <div className="p-3 bg-[#FFFDFB] flex items-center justify-between">
            <span className="text-[#8C7B70]">Zona Horaria Operativa:</span>
            <span className="font-mono font-bold text-[#593412]">America/Santiago (UTC-3 / UTC-4)</span>
          </div>
        </div>
      </div>

      {/* External Notification Providers */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4">
        <h2 className="text-sm font-bold text-[#593412] flex items-center">
          <Mail className="w-4 h-4 mr-2 text-[#8C4400]" />
          Proveedores de Notificaciones Externas (Email / WhatsApp)
        </h2>

        <div className="p-3.5 bg-[#FFE5CC]/50 border border-[#FFCA99] rounded-xl text-[#593412] leading-relaxed">
          <div className="font-bold flex items-center mb-1 text-[#8C4400]">
            <Info className="w-4 h-4 mr-1 text-[#8C4400]" />
            Estado de Integraciones Externas:
          </div>
          Conforme a las directrices de arquitectura, las notificaciones por correo o WhatsApp dependen de credenciales de servicios externos no provistas en esta fase de desarrollo. La interfaz de despacho y la bitácora `notification_deliveries` están preparadas en el backend y listas para activarse. Los avisos visuales y sonoros en la web están plenamente operativos.
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 bg-[#FFFDFB] rounded-xl border border-[#EFE2D6] space-y-2">
            <div className="flex items-center space-x-2 font-bold text-[#593412]">
              <Mail className="w-4 h-4 text-[#8C4400]" />
              <span>Servicio de Correo (SMTP / Resend)</span>
            </div>
            <p className="text-[#8C7B70] text-[11px] leading-relaxed">
              Envío de alertas críticas a correos de técnicos asignados y administradores.
            </p>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] bg-[#FFE5CC] text-[#8C4400] font-bold border border-[#FFCA99]">
              Preparado en backend
            </span>
          </div>

          <div className="p-4 bg-[#FFFDFB] rounded-xl border border-[#EFE2D6] space-y-2">
            <div className="flex items-center space-x-2 font-bold text-[#593412]">
              <MessageSquare className="w-4 h-4 text-[#8C4400]" />
              <span>Avisos WhatsApp (Twilio / Webhook)</span>
            </div>
            <p className="text-[#8C7B70] text-[11px] leading-relaxed">
              Mensajería instantánea de alta prioridad ante bloqueo o sobrecorriente de motor.
            </p>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] bg-[#FFE5CC] text-[#8C4400] font-bold border border-[#FFCA99]">
              Preparado en backend
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
