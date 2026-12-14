import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { formatDate, formatRelativeTime } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  AlertOctagon,
  AlertTriangle,
  Clock,
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  WifiOff,
  Zap,
  Cpu,
  Layers,
  TrendingUp,
} from 'lucide-react';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.dashboard.getSummary(),
    refetchInterval: 15000,
  });

  if (isLoading) {
    return <LoadingSpinner message="Obteniendo estado operacional de los portones..." />;
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-red-200 shadow-soft">
        <AlertOctagon className="w-8 h-8 text-red-600 mx-auto mb-2" />
        <h3 className="text-sm font-bold text-[#593412]">Error al cargar métricas del dashboard</h3>
        <p className="text-xs text-red-700 mt-1">{(error as Error)?.message || 'Desconocido'}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 px-4 py-2 bg-[#8C4400] text-white text-xs font-bold rounded-xl hover:bg-[#733700] transition"
        >
          Reintentar Carga
        </button>
      </div>
    );
  }

  const {
    total_gates = 0,
    gates_by_status = { normal: 0, warning: 0, critical: 0, offline: 0, no_data: 0 },
    alerts_summary = { open: 0, acknowledged: 0, resolved: 0, critical_open: 0 },
    sites_summary = [],
    recent_critical_alerts = [],
    recent_events = [],
  } = data;

  const hasCriticals = (alerts_summary.critical_open || 0) > 0;
  const normalPercentage =
    total_gates > 0
      ? Math.round(((gates_by_status.normal || 0) / total_gates) * 100)
      : 100;

  const currentDateStr = new Date().toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6 text-[#593412]">
      {/* ========================================================= */}
      {/* 1. Encabezado de Sección y Bienvenida Industrial          */}
      {/* ========================================================= */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-black text-[#593412] tracking-tight">
              Centro de Supervisión y Monitoreo
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFE5CC] text-[#8C4400] border border-[#FFCA99]">
              EN TIEMPO REAL
            </span>
          </div>
          <p className="text-xs text-[#8C7B70] mt-1 capitalize">
            {currentDateStr} • Bienvenido,{' '}
            <strong className="text-[#593412] font-semibold">{user?.first_name || 'Operador'}</strong>
          </p>
        </div>

        {/* Quick Nav Pills */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => navigate('/alerts')}
            className="inline-flex items-center px-3 py-1.5 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#8C4400] hover:bg-[#FFE5CC]/50 transition shadow-soft"
          >
            <AlertTriangle className="w-3.5 h-3.5 mr-1.5 text-[#8C4400]" />
            Ver Alertas ({alerts_summary.open || 0})
          </button>
          <button
            onClick={() => navigate('/gates')}
            className="inline-flex items-center px-3 py-1.5 bg-[#8C4400] text-white rounded-xl text-xs font-bold hover:bg-[#733700] transition shadow-sm"
          >
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            Flota de Portones
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. Hero Status Banner: Estado Global de la Infraestructura */}
      {/* ========================================================= */}
      <div
        className={`p-5 rounded-2xl border transition-all ${
          hasCriticals
            ? 'bg-gradient-to-r from-red-50 via-white to-red-50/50 border-red-200 shadow-soft'
            : 'bg-gradient-to-r from-[#FFE5CC]/60 via-[#FFFDFB] to-[#FFE5CC]/40 border-[#FFCA99] shadow-soft'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div
              className={`p-3 rounded-2xl shadow-sm ${
                hasCriticals
                  ? 'bg-red-600 text-white'
                  : 'bg-gradient-to-br from-[#8C4400] to-[#593412] text-[#FFE5CC]'
              }`}
            >
              {hasCriticals ? <AlertOctagon className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#8C4400]">
                  Diagnóstico General de la Red
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#8C4400]" />
                <span className="text-xs text-[#8C7B70]">
                  {total_gates} {total_gates === 1 ? 'Portón Conectado' : 'Portones Conectados'}
                </span>
              </div>
              <h2 className="text-lg font-black text-[#593412] mt-0.5 leading-snug">
                {hasCriticals
                  ? `Atención requerida: ${alerts_summary.critical_open} falla(s) crítica(s) detectada(s)`
                  : `Operación Estable: ${normalPercentage}% de portones en ciclo normal`}
              </h2>
              <p className="text-xs text-[#8C7B70] mt-1 max-w-2xl leading-relaxed">
                {hasCriticals
                  ? 'Se han registrado anomalías severas de sobrecorriente mecánica o tensión fuera de rango. Verifique el detalle y asigne personal técnico.'
                  : 'Todos los motores reportan curvas de corriente, temperatura y voltaje dentro de los umbrales seguros configurados.'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-4 pl-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-[#EFE2D6] pt-3 lg:pt-0">
            <div className="text-center">
              <div className="text-2xl font-black text-[#593412]">{normalPercentage}%</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#A89280]">Disponibilidad</div>
            </div>
            <div className="h-8 w-[1px] bg-[#EFE2D6]" />
            <div className="text-center">
              <div className="text-2xl font-black text-[#8C4400]">{alerts_summary.open || 0}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#A89280]">Pendientes</div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. Indicadores Jerárquicos (KPIs con pesos visuales)      */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Fallas Críticas (Protagonista si > 0) */}
        <div
          onClick={() => navigate('/alerts')}
          className={`p-5 rounded-2xl border cursor-pointer transition-all hover:scale-[1.01] ${
            hasCriticals
              ? 'bg-red-50 border-red-300 shadow-md ring-2 ring-red-400/20'
              : 'bg-white border-[#EFE2D6] shadow-soft'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                hasCriticals ? 'text-red-700' : 'text-[#8C7B70]'
              }`}
            >
              Fallas Críticas
            </span>
            <div className={`p-2 rounded-xl ${hasCriticals ? 'bg-red-100 text-red-700' : 'bg-[#FFE5CC] text-[#8C4400]'}`}>
              <AlertOctagon className="w-5 h-5" />
            </div>
          </div>
          <div className={`text-3xl font-black mt-2 ${hasCriticals ? 'text-red-700' : 'text-[#593412]'}`}>
            {alerts_summary.critical_open || 0}
          </div>
          <div className="text-[11px] text-[#8C7B70] mt-1 flex items-center justify-between">
            <span>Atención prioritaria</span>
            <span className="font-bold text-[#8C4400]">Revisar &rarr;</span>
          </div>
        </div>

        {/* KPI 2: Alertas Pendientes */}
        <div
          onClick={() => navigate('/alerts')}
          className="p-5 rounded-2xl bg-white border border-[#EFE2D6] shadow-soft cursor-pointer transition-all hover:scale-[1.01]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C7B70]">
              Alertas Pendientes
            </span>
            <div className="p-2 rounded-xl bg-[#FFF3E8] text-[#8C4400] border border-[#FFCA99]/60">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#593412] mt-2">
            {alerts_summary.open || 0}
          </div>
          <div className="text-[11px] text-[#8C7B70] mt-1 flex items-center justify-between">
            <span>Sin asignación técnica</span>
            <span className="font-bold text-[#8C4400]">Ver lista &rarr;</span>
          </div>
        </div>

        {/* KPI 3: En Atención */}
        <div
          onClick={() => navigate('/alerts')}
          className="p-5 rounded-2xl bg-white border border-[#EFE2D6] shadow-soft cursor-pointer transition-all hover:scale-[1.01]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C7B70]">
              En Atención
            </span>
            <div className="p-2 rounded-xl bg-[#FFE5CC]/50 text-[#8C4400] border border-[#FFCA99]/40">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#593412] mt-2">
            {alerts_summary.acknowledged || 0}
          </div>
          <div className="text-[11px] text-[#8C7B70] mt-1 flex items-center justify-between">
            <span>Técnico en revisión</span>
            <span className="font-bold text-[#8C4400]">Detalles &rarr;</span>
          </div>
        </div>

        {/* KPI 4: Total Portones */}
        <div
          onClick={() => navigate('/gates')}
          className="p-5 rounded-2xl bg-white border border-[#EFE2D6] shadow-soft cursor-pointer transition-all hover:scale-[1.01]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C7B70]">
              Total Portones
            </span>
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#8C4400] to-[#593412] text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-[#593412] mt-2">
            {total_gates}
          </div>
          <div className="text-[11px] text-[#8C7B70] mt-1 flex items-center justify-between">
            <span>Supervisados vía IoT</span>
            <span className="font-bold text-[#8C4400]">Inventario &rarr;</span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 4. Distribución Operacional con Indicadores Claros        */}
      {/* ========================================================= */}
      <div className="p-4 bg-white rounded-2xl border border-[#EFE2D6] shadow-soft">
        <div className="text-xs font-bold uppercase tracking-wider text-[#593412] mb-3 flex items-center justify-between">
          <span>Distribución de Estado Operacional de la Flota</span>
          <span className="text-[11px] font-normal text-[#8C7B70]">Actualizado en tiempo real</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-bold text-emerald-900">Normal</span>
            </div>
            <span className="text-base font-black text-emerald-800">{gates_by_status.normal || 0}</span>
          </div>

          <div className="p-3 rounded-xl bg-[#FFF3E8] border border-[#FFCA99] flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-[#8C4400]" />
              <span className="text-xs font-bold text-[#8C4400]">Advertencia</span>
            </div>
            <span className="text-base font-black text-[#8C4400]">{gates_by_status.warning || 0}</span>
          </div>

          <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertOctagon className="w-4 h-4 text-red-600" />
              <span className="text-xs font-bold text-red-900">Crítico</span>
            </div>
            <span className="text-base font-black text-red-800">{gates_by_status.critical || 0}</span>
          </div>

          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <WifiOff className="w-4 h-4 text-stone-500" />
              <span className="text-xs font-bold text-stone-700">Offline</span>
            </div>
            <span className="text-base font-black text-stone-700">{gates_by_status.offline || 0}</span>
          </div>

          <div className="p-3 rounded-xl bg-stone-100/60 border border-stone-200 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-stone-400" />
              <span className="text-xs font-bold text-stone-700">Sin Datos</span>
            </div>
            <span className="text-base font-black text-stone-700">{gates_by_status.no_data || 0}</span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 5. Área Central: Alertas Críticas & Telemetría & Sedes    */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Columna Izquierda (2 cols): Alertas Críticas + Telemetría Reciente */}
        <div className="lg:col-span-2 space-y-6">
          {/* Alertas Críticas Recientes */}
          <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE2D6] bg-[#FFFDFB] flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertOctagon className="w-4 h-4 text-red-600" />
                <h2 className="text-sm font-bold text-[#593412]">Alertas Críticas Recientes</h2>
              </div>
              <button
                onClick={() => navigate('/alerts')}
                className="text-xs font-bold text-[#8C4400] hover:text-[#733700] inline-flex items-center hover:underline"
              >
                Ver todas ({alerts_summary.open || 0}) <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>

            <div className="divide-y divide-[#EFE2D6]">
              {recent_critical_alerts.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#8C7B70]">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2 opacity-80" />
                  No hay alertas críticas abiertas en este momento. Todos los motores operan dentro de los umbrales seguros.
                </div>
              ) : (
                recent_critical_alerts.map((alert: any) => (
                  <div key={alert.id} className="p-4 hover:bg-[#FFE5CC]/20 transition flex items-center justify-between">
                    <div className="space-y-1 min-w-0 pr-4">
                      <div className="flex items-center space-x-2">
                        <StatusBadge severity="CRITICAL" />
                        <span className="text-xs font-bold text-[#593412]">
                          {alert.gate?.name || alert.gate_name || 'Portón'}
                        </span>
                        <span className="text-[10px] font-mono text-[#8C7B70] font-semibold">
                          {alert.gate?.code}
                        </span>
                      </div>
                      <p className="text-xs text-[#593412]/90 line-clamp-1">{alert.message}</p>
                      <span className="text-[10px] text-[#A89280]">
                        {formatRelativeTime(alert.created_at)} ({formatDate(alert.created_at)})
                      </span>
                    </div>

                    <button
                      onClick={() => navigate(`/alerts/${alert.id}`)}
                      className="px-3 py-1.5 text-xs font-bold bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl transition shadow-sm flex-shrink-0"
                    >
                      Atender
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Últimas Lecturas de Telemetría */}
          <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE2D6] bg-[#FFFDFB] flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-[#8C4400]" />
                <h2 className="text-sm font-bold text-[#593412]">Flujo de Telemetría IoT en Vivo</h2>
              </div>
              <button
                onClick={() => navigate('/telemetry')}
                className="text-xs font-bold text-[#8C4400] hover:text-[#733700] inline-flex items-center hover:underline"
              >
                Histórico completo <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Portón</th>
                    <th className="py-2.5 px-3">Voltaje (V)</th>
                    <th className="py-2.5 px-3">Corriente (A)</th>
                    <th className="py-2.5 px-3">Temperatura (°C)</th>
                    <th className="py-2.5 px-4 text-right">Recepción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE2D6] text-xs">
                  {recent_events.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-xs text-[#8C7B70]">
                        Sin eventos de telemetría recientes
                      </td>
                    </tr>
                  ) : (
                    recent_events.slice(0, 6).map((ev: any) => (
                      <tr key={ev.id} className="hover:bg-[#FFE5CC]/20 transition">
                        <td className="py-2.5 px-4 font-bold text-[#593412]">
                          {ev.gate?.name || ev.gate_name || 'Portón'}
                        </td>
                        <td className="py-2.5 px-3 text-[#593412] font-mono">
                          {ev.voltage !== undefined ? `${ev.voltage}V` : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#8C4400]">
                          {ev.current !== undefined ? `${ev.current}A` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#593412] font-mono">
                          {ev.temperature !== undefined ? `${ev.temperature}°C` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[#A89280]">
                          {formatRelativeTime(ev.received_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Columna Derecha (1 col): Resumen de Sedes & Enlaces Técnicos */}
        <div className="space-y-6">
          {/* Sedes */}
          <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-[#8C4400]" />
                <h2 className="text-sm font-bold text-[#593412]">Resumen por Sede</h2>
              </div>
              <button
                onClick={() => navigate('/sites')}
                className="text-xs font-bold text-[#8C4400] hover:text-[#733700] hover:underline"
              >
                Ver sedes
              </button>
            </div>

            <div className="space-y-2.5">
              {sites_summary.length === 0 ? (
                <div className="text-xs text-[#8C7B70] text-center py-4">No hay sedes registradas</div>
              ) : (
                sites_summary.map((site: any) => (
                  <div
                    key={site.id}
                    className="p-3 rounded-xl border border-[#EFE2D6] bg-[#FFFDFB] hover:bg-[#FFE5CC]/20 transition flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#593412]">{site.name}</div>
                      <div className="text-[11px] text-[#8C7B70] mt-0.5">
                        {site.total_gates} {site.total_gates === 1 ? 'portón' : 'portones'} supervisados
                      </div>
                    </div>
                    <div>
                      {site.critical_gates > 0 ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-800 border border-red-200 rounded-full">
                          {site.critical_gates} con falla
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full">
                          Normal
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Tarjeta de Enlace Rápido al Hardware ESP32 */}
          <div className="bg-gradient-to-br from-[#FFE5CC]/40 via-white to-[#FFE5CC]/60 rounded-2xl border border-[#FFCA99] p-5 shadow-soft space-y-3">
            <div className="flex items-center space-x-2 text-[#8C4400]">
              <Cpu className="w-5 h-5" />
              <h3 className="text-xs font-black uppercase tracking-wider">Gestión de Nodos ESP32</h3>
            </div>
            <p className="text-xs text-[#8C7B70] leading-relaxed">
              Consulte el estado de aprovisionamiento, claves seguras SHA-256 de dispositivos y firmware activo en cada portón.
            </p>
            <button
              onClick={() => navigate('/devices')}
              className="w-full py-2 bg-white border border-[#FFCA99] text-[#8C4400] hover:bg-[#FFE5CC] rounded-xl text-xs font-bold transition shadow-sm flex items-center justify-center"
            >
              <span>Administrar Dispositivos</span>
              <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
