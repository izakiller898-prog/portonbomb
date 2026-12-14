import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate } from '../../lib/utils';
import { useRealtime } from '../../context/RealtimeContext';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity, Download, RefreshCw, Zap, Thermometer, Radio } from 'lucide-react';

export const TelemetryPage: React.FC = () => {
  const [selectedGateId, setSelectedGateId] = useState<string>('');
  const [limit, setLimit] = useState<number>(50);

  const { data: gates } = useQuery({
    queryKey: ['gates'],
    queryFn: () => api.gates.list(),
  });

  const { data: telemetryData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['telemetry', { gate_id: selectedGateId, limit }],
    queryFn: () =>
      api.telemetry.list({
        gate_id: selectedGateId || undefined,
        limit,
      }),
    refetchInterval: 10000,
  });

  const points = telemetryData?.data || [];
  const { status: liveStatus, lastTelemetry, telemetryCount } = useRealtime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const liveGate = lastTelemetry ? gates?.find((g: any) => g.id === lastTelemetry.gate_id) : null;
  const liveAgo = lastTelemetry ? Math.max(0, Math.round((now - new Date(lastTelemetry.received_at).getTime()) / 1000)) : null;
  const liveIsAlert = lastTelemetry ? lastTelemetry.event_code !== 'OK' : false;

  // Format timestamp for chart X-axis
  const formattedChartData = points.map((p: any) => ({
    ...p,
    timeLabel: formatDate(p.received_at).split(' ')[1] || p.received_at,
  }));

  const handleExportCsv = () => {
    const url = api.telemetry.getExportUrl({ gate_id: selectedGateId || undefined });
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Telemetría e Histórico Operacional
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Curvas de consumo de corriente, tensión eléctrica y temperatura capturadas por sensores de campo
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center px-3.5 py-2 bg-white border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#593412] hover:bg-[#FFE5CC]/40 shadow-soft transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? 'animate-spin text-[#8C4400]' : 'text-[#8C4400]'}`} />
            Actualizar
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      <div
        data-testid="live-telemetry"
        className={`p-4 rounded-2xl border shadow-soft flex flex-col md:flex-row md:items-center gap-3 ${
          liveIsAlert ? 'bg-red-50 border-red-200' : 'bg-white border-[#EFE2D6]'
        }`}
      >
        <div className="flex items-center space-x-2">
          <span className="relative flex h-3 w-3">
            {liveStatus === 'connected' && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                liveStatus === 'connected' ? 'bg-emerald-500' : liveStatus === 'connecting' ? 'bg-amber-400' : 'bg-gray-400'
              }`}
            />
          </span>
          <Radio className="w-4 h-4 text-[#8C4400]" />
          <span className="text-xs font-black uppercase tracking-wider text-[#593412]">
            {liveStatus === 'connected' ? 'En vivo' : liveStatus === 'connecting' ? 'Conectando…' : 'Sin conexión en vivo'}
          </span>
        </div>
        {lastTelemetry ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#593412]">
            <span className="font-bold">{liveGate ? `${liveGate.code} — ${liveGate.name}` : 'Portón sin asignar'}</span>
            <span>
              <b>{lastTelemetry.voltage ?? '—'}</b> V · <b>{lastTelemetry.current ?? '—'}</b> A · <b>{lastTelemetry.temperature ?? '—'}</b> °C
            </span>
            <span className={liveIsAlert ? 'font-black text-red-700' : 'text-emerald-700 font-bold'}>
              {liveIsAlert ? `⚠ ${lastTelemetry.event_code}` : 'Lectura normal'}
            </span>
            <span className="text-[#8C7B70]">
              hace {liveAgo}s · {telemetryCount} lectura{telemetryCount === 1 ? '' : 's'} recibida{telemetryCount === 1 ? '' : 's'} en esta sesión
            </span>
          </div>
        ) : (
          <span className="text-xs text-[#8C7B70]">
            Esperando la próxima lectura de los nodos ESP32 (cada 5 minutos, o al instante si hay una falla crítica).
          </span>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFE2D6] shadow-soft flex flex-col md:flex-row items-center gap-3">
        <div className="flex items-center space-x-2 w-full md:w-auto">
          <label className="text-xs font-bold text-[#593412] whitespace-nowrap">Filtrar por Portón:</label>
          <select
            value={selectedGateId}
            onChange={(e) => setSelectedGateId(e.target.value)}
            className="px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 font-medium"
          >
            <option value="">Todos los Portones Supervisados</option>
            {gates?.map((g: any) => (
              <option key={g.id} value={g.id}>
                {g.code} — {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center space-x-2 w-full md:w-auto">
          <label className="text-xs font-bold text-[#593412] whitespace-nowrap">Lecturas Máximas:</label>
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 font-medium"
          >
            <option value={25}>Últimas 25 lecturas</option>
            <option value={50}>Últimas 50 lecturas</option>
            <option value={100}>Últimas 100 lecturas</option>
            <option value={200}>Últimas 200 lecturas</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingSpinner message="Cargando telemetría de motores..." />
      ) : points.length === 0 ? (
        <EmptyState
          title="Sin registros de telemetría"
          description="No se encontraron lecturas para el portón o rango seleccionado. Inicie el simulador (carpeta simulador/) o conecte un nodo ESP32 para generar lecturas."
          icon={<Activity className="w-8 h-8 text-[#8C4400]" />}
        />
      ) : (
        <div className="space-y-6">
          {/* Chart 1: Current and Voltage */}
          <div className="bg-white p-6 rounded-2xl border border-[#EFE2D6] shadow-soft">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-[#FFE5CC] text-[#8C4400]">
                  <Zap className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-[#593412]">
                  Consumo Eléctrico: Corriente (Amperes) y Tensión (Volts)
                </h2>
              </div>
              <div className="text-[11px] text-[#8C7B70] font-medium">Escala dual con límites operacionales</div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={formattedChartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5EDE4" />
                  <XAxis dataKey="timeLabel" stroke="#A89280" fontSize={11} />
                  <YAxis yAxisId="current" orientation="left" stroke="#8C4400" unit="A" domain={[0, 'dataMax + 2']} fontSize={11} />
                  <YAxis yAxisId="voltage" orientation="right" stroke="#593412" unit="V" domain={[180, 260]} fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#593412', borderColor: '#8C4400', borderRadius: '12px', color: '#FFE5CC', fontSize: '11px' }}
                  />
                  <Legend />
                  <Line yAxisId="current" type="monotone" dataKey="current" name="Corriente (A)" stroke="#8C4400" strokeWidth={2.5} dot={{ r: 3, fill: '#8C4400' }} activeDot={{ r: 5 }} />
                  <Line yAxisId="voltage" type="monotone" dataKey="voltage" name="Voltaje (V)" stroke="#593412" strokeWidth={2} dot={{ r: 3, fill: '#593412' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Temperature */}
          <div className="bg-white p-6 rounded-2xl border border-[#EFE2D6] shadow-soft">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-[#FFF3E8] text-[#F2A761]">
                  <Thermometer className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-[#593412]">
                  Temperatura Térmica de Motor / Bobinado (°C)
                </h2>
              </div>
              <div className="text-[11px] text-[#8C7B70] font-medium">Umbral seguro de operación: &lt;65°C</div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={formattedChartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F5EDE4" />
                  <XAxis dataKey="timeLabel" stroke="#A89280" fontSize={11} />
                  <YAxis stroke="#F2A761" unit="°C" domain={[20, 80]} fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#593412', borderColor: '#F2A761', borderRadius: '12px', color: '#FFE5CC', fontSize: '11px' }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="temperature" name="Temperatura (°C)" stroke="#F2A761" strokeWidth={2.5} dot={{ r: 3, fill: '#F2A761' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Raw Telemetry Table */}
          <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE2D6] bg-[#FFFDFB] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#593412] uppercase tracking-wider">
                Tabla de Datos Crudos de Telemetría ({points.length} puntos)
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase text-[10px] font-sans">
                  <tr>
                    <th className="py-2.5 px-4">Fecha Dispositivo (UTC)</th>
                    <th className="py-2.5 px-4">Recepción Servidor</th>
                    <th className="py-2.5 px-3">Portón</th>
                    <th className="py-2.5 px-3">Evento</th>
                    <th className="py-2.5 px-3">Voltaje (V)</th>
                    <th className="py-2.5 px-3">Corriente (A)</th>
                    <th className="py-2.5 px-3">Temp (°C)</th>
                    <th className="py-2.5 px-3">RSSI (dBm)</th>
                    <th className="py-2.5 px-3">Batería (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE2D6] text-[11px]">
                  {points.map((p: any) => (
                    <tr key={p.id} className="hover:bg-[#FFE5CC]/20 transition">
                      <td className="py-2.5 px-4 text-[#8C7B70]">{p.device_recorded_at}</td>
                      <td className="py-2.5 px-4 text-[#593412] font-semibold">{formatDate(p.received_at, true)}</td>
                      <td className="py-2.5 px-3 font-sans text-[#593412] font-medium">{p.gate?.code || '—'}</td>
                      <td className={`py-2.5 px-3 font-sans font-bold ${p.event_code && p.event_code !== 'OK' ? 'text-red-700' : 'text-emerald-700'}`}>
                        {p.event_code || 'OK'}
                      </td>
                      <td className="py-2.5 px-3 text-[#593412] font-bold">{p.voltage ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[#8C4400] font-bold">{p.current ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[#F2A761] font-bold">{p.temperature ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[#8C7B70]">{p.wifi_rssi ?? '—'}</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-bold">{p.battery_percent ?? '—'}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
