import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { Modal } from '../../components/common/Modal';
import { formatDate, formatRelativeTime } from '../../lib/utils';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertOctagon,
  Cpu,
  ShieldCheck,
  Building2,
  Calendar,
  Code2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Loader2,
} from 'lucide-react';

export const AlertDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [showRawPayload, setShowRawPayload] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: alert, isLoading, error } = useQuery({
    queryKey: ['alert', id],
    queryFn: () => api.alerts.getById(id!),
    enabled: !!id,
  });

  const acknowledgeMutation = useMutation({
    mutationFn: () => api.alerts.acknowledge(id!, 'Alerta tomada en atención desde la consola PortonBomb'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert', id] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err: any) => {
      setActionError(err.message || 'Error al tomar alerta');
    },
  });

  const resolveMutation = useMutation({
    mutationFn: () => api.alerts.resolve(id!, resolutionNotes),
    onSuccess: () => {
      setIsResolveModalOpen(false);
      setResolutionNotes('');
      queryClient.invalidateQueries({ queryKey: ['alert', id] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err: any) => {
      setActionError(err.message || 'Error al resolver alerta');
    },
  });

  if (isLoading) return <LoadingSpinner message="Cargando detalle técnico de la alerta..." />;
  if (error || !alert) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-red-200">
        <h3 className="text-sm font-bold text-[#593412]">Error al cargar la alerta</h3>
        <p className="text-xs text-red-600 mt-1">{(error as Error)?.message || 'No encontrada'}</p>
        <button
          onClick={() => navigate('/alerts')}
          className="mt-4 px-4 py-2 bg-[#8C4400] text-white text-xs font-bold rounded-xl"
        >
          Volver a Alertas
        </button>
      </div>
    );
  }

  const isAuditor = user?.role === 'auditor';
  const isOpen = alert.status === 'OPEN';
  const isAcknowledged = alert.status === 'ACKNOWLEDGED';
  const isResolved = alert.status === 'RESOLVED';

  return (
    <div className="space-y-6 max-w-5xl text-[#593412]">
      {/* Back button */}
      <div>
        <button
          onClick={() => navigate('/alerts')}
          className="inline-flex items-center text-xs font-bold text-[#8C4400] hover:text-[#733700] transition"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Volver al Centro de Alertas
        </button>
      </div>

      {actionError && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl font-medium">
          {actionError}
        </div>
      )}

      {/* Main Alert Card */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
        <div className="p-6 border-b border-[#EFE2D6] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#FFFDFB]">
          <div className="space-y-2">
            <div className="flex items-center space-x-2.5">
              <StatusBadge severity={alert.severity} />
              <StatusBadge alertStatus={alert.status} />
              <span className="font-mono text-xs font-bold text-[#8C7B70] uppercase">
                {alert.alert_type}
              </span>
            </div>
            <h1 className="text-lg font-black text-[#593412] leading-snug">{alert.message}</h1>
          </div>

          {/* Action buttons */}
          {!isAuditor && (
            <div className="flex items-center space-x-2">
              {isOpen && (
                <button
                  onClick={() => acknowledgeMutation.mutate()}
                  disabled={acknowledgeMutation.isPending}
                  className="inline-flex items-center px-4 py-2 bg-[#F2A761] hover:bg-[#8C4400] text-white rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {acknowledgeMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Tomar Alerta (En Atención)
                </button>
              )}

              {!isResolved && (
                <button
                  onClick={() => {
                    setActionError(null);
                    setIsResolveModalOpen(true);
                  }}
                  className="inline-flex items-center px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  Resolver Incidencia
                </button>
              )}
            </div>
          )}
        </div>

        {/* Metadata Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EFE2D6] bg-[#FFFDFB] p-6 text-xs">
          {/* Gate and Site */}
          <div className="space-y-3 pb-4 md:pb-0 md:pr-4">
            <div className="text-[10px] font-bold text-[#8C4400] uppercase tracking-wider">
              Ubicación y Equipo
            </div>
            <div className="flex items-start space-x-2.5">
              <ShieldCheck className="w-4 h-4 text-[#8C4400] mt-0.5" />
              <div>
                <div className="font-bold text-[#593412]">{alert.gate?.name || 'Portón no asignado'}</div>
                <div className="text-[#8C7B70] font-mono text-[11px]">Código: {alert.gate?.code}</div>
                {alert.gate?.motor_model && (
                  <div className="text-[#8C7B70] text-[11px]">Motor: {alert.gate.motor_model}</div>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-2 text-[#593412]/80">
              <Building2 className="w-4 h-4 text-[#A89280]" />
              <span>Sede: {alert.gate?.site?.name || 'Central'}</span>
            </div>
          </div>

          {/* Device & Ingestion Details */}
          <div className="space-y-3 py-4 md:py-0 md:px-4">
            <div className="text-[10px] font-bold text-[#8C4400] uppercase tracking-wider">
              Nodo Emisor IoT
            </div>
            <div className="flex items-start space-x-2.5">
              <Cpu className="w-4 h-4 text-[#8C4400] mt-0.5" />
              <div>
                <div className="font-bold text-[#593412]">{alert.device?.name || 'Dispositivo ESP32'}</div>
                <div className="text-[#8C7B70] font-mono text-[11px]">UID: {alert.device?.device_uid}</div>
                <div className="text-[#8C7B70] text-[11px]">Firmware: {alert.device?.firmware_version || 'v1.0.0'}</div>
              </div>
            </div>
            <div className="text-[11px] text-[#A89280] font-mono">
              Clave Dedup: {alert.deduplication_key}
            </div>
          </div>

          {/* Timestamps */}
          <div className="space-y-3 pt-4 md:pt-0 md:pl-4">
            <div className="text-[10px] font-bold text-[#8C4400] uppercase tracking-wider">
              Trazabilidad Temporal
            </div>
            <div className="flex items-center space-x-2 text-[#593412]/80">
              <Calendar className="w-4 h-4 text-[#A89280]" />
              <span>Registro: {formatDate(alert.created_at, true)}</span>
            </div>

            {alert.acknowledged_at && (
              <div className="flex items-center space-x-2 text-[#8C4400]">
                <Clock className="w-4 h-4 text-[#F2A761]" />
                <span>En atención desde: {formatDate(alert.acknowledged_at, true)}</span>
              </div>
            )}

            {alert.resolved_at && (
              <div className="flex items-center space-x-2 text-emerald-800 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Resuelta: {formatDate(alert.resolved_at, true)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Resolution Notes Box */}
        {isResolved && alert.resolution_notes && (
          <div className="p-6 bg-emerald-50/70 border-t border-emerald-100">
            <div className="text-xs font-bold text-emerald-900 mb-1 flex items-center">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 mr-1.5" />
              Nota Técnica de Resolución:
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed font-sans">{alert.resolution_notes}</p>
          </div>
        )}

        {/* Collapsible Technical Payload */}
        <div className="border-t border-[#EFE2D6]">
          <button
            onClick={() => setShowRawPayload(!showRawPayload)}
            className="w-full px-6 py-3.5 bg-[#FFFDFB] hover:bg-[#FFE5CC]/30 text-[#593412] text-xs font-bold flex items-center justify-between transition"
          >
            <span className="flex items-center">
              <Code2 className="w-4 h-4 mr-2 text-[#8C4400]" />
              Payload Técnico Original Transmitido por el Dispositivo
            </span>
            {showRawPayload ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showRawPayload && (
            <div className="p-4 bg-[#593412] text-[#FFE5CC] font-mono text-xs overflow-x-auto border-t border-[#8C4400]/40">
              <pre>{JSON.stringify(alert.raw_payload || {}, null, 2)}</pre>
            </div>
          )}
        </div>
      </div>

      {/* Immutable Timeline */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6">
        <h2 className="text-sm font-bold text-[#593412] mb-4 flex items-center">
          <MessageSquare className="w-4 h-4 mr-2 text-[#8C4400]" />
          Bitácora Inmutable de Transiciones y Comentarios
        </h2>

        <div className="space-y-4 relative before:absolute before:inset-0 before:left-3 before:w-0.5 before:bg-[#EFE2D6]">
          {(alert.events || []).map((ev: any) => (
            <div key={ev.id} className="relative flex items-start space-x-3 pl-6">
              <span
                className={`absolute left-1.5 top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                  ev.to_status === 'RESOLVED'
                    ? 'bg-emerald-500'
                    : ev.to_status === 'ACKNOWLEDGED'
                    ? 'bg-[#F2A761]'
                    : 'bg-red-500'
                }`}
              />
              <div className="flex-1 bg-[#FFFDFB] p-3.5 rounded-xl border border-[#EFE2D6] text-xs">
                <div className="flex items-center justify-between text-[#8C7B70] mb-1">
                  <span className="font-bold text-[#593412]">
                    {ev.actor ? `${ev.actor.first_name} ${ev.actor.last_name}` : 'Sistema IoT PortonBomb'}
                  </span>
                  <span>{formatDate(ev.created_at, true)}</span>
                </div>
                <div className="text-[#593412] leading-relaxed">{ev.comment}</div>
                <div className="mt-2 text-[10px] text-[#A89280] font-mono">
                  Transición: {ev.from_status || 'INICIO'} &rarr; {ev.to_status}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Resolution Modal */}
      <Modal
        isOpen={isResolveModalOpen}
        onClose={() => setIsResolveModalOpen(false)}
        title="Resolución Técnica de Incidencia"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#8C7B70] leading-relaxed">
            Para cerrar esta alerta, es obligatorio registrar la causa raíz o el procedimiento técnico realizado. Esta nota quedará guardada de forma permanente e inmutable en la bitácora de auditoría.
          </p>

          <div>
            <label className="block text-xs font-bold text-[#593412] mb-1.5">
              Nota de Resolución (Obligatoria) *
            </label>
            <textarea
              rows={4}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Ej: Se revisó la cremallera mecánica, se extrajo gravilla acumulada en el riel y se calibró la corriente de disparo del motor a 8.2A..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-2">
            <button
              onClick={() => setIsResolveModalOpen(false)}
              className="px-4 py-2 border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              onClick={() => resolveMutation.mutate()}
              disabled={resolutionNotes.trim().length < 5 || resolveMutation.isPending}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-40 flex items-center shadow-sm"
            >
              {resolveMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
              Confirmar y Resolver Alerta
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
