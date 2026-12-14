import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { Modal } from '../../components/common/Modal';
import { formatDate } from '../../lib/utils';
import { History, Eye } from 'lucide-react';

export const AuditPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [selectedDetails, setSelectedDetails] = useState<any | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', { page, action: actionFilter }],
    queryFn: () =>
      api.auditLogs.list({
        page,
        limit: 20,
        action: actionFilter || undefined,
      }),
  });

  const logs = data?.data || [];
  const pagination = data?.pagination || { page: 1, total_pages: 1, total: 0 };

  const getActionBadge = (act: string) => {
    let color = 'bg-[#FFFDFB] text-[#593412] border-[#EFE2D6]';
    if (act.includes('CREATE') || act.includes('REGISTER')) color = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (act.includes('UPDATE') || act.includes('THRESHOLDS')) color = 'bg-[#FFE5CC] text-[#8C4400] border-[#FFCA99]';
    if (act.includes('RESOLVE')) color = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (act.includes('DEACTIVATE') || act.includes('DELETE')) color = 'bg-red-50 text-red-800 border-red-200';

    return (
      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border uppercase ${color}`}>
        {act}
      </span>
    );
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Bitácora Inmutable de Auditoría
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Registro append-only de operaciones sensibles, cambios de configuración y trazabilidad de eventos
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFE2D6] shadow-soft flex items-center space-x-3">
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] font-semibold focus:outline-none focus:ring-1 focus:ring-[#8C4400]"
        >
          <option value="">Todas las Acciones Auditadas</option>
          <option value="UPDATE_THRESHOLDS">Modificación de Umbrales</option>
          <option value="ACKNOWLEDGE_ALERT">Toma de Alertas</option>
          <option value="RESOLVE_ALERT">Resolución de Alertas</option>
          <option value="CREATE_GATE">Creación de Portón</option>
          <option value="PROVISION_DEVICE_TOKEN">Aprovisionamiento de Token</option>
          <option value="INVITE_USER">Invitación de Usuario</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSpinner message="Cargando bitácora de auditoría..." />
      ) : (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">Fecha / Hora</th>
                  <th className="py-3.5 px-4">Acción Auditada</th>
                  <th className="py-3.5 px-4">Usuario / Actor</th>
                  <th className="py-3.5 px-4">Entidad / ID</th>
                  <th className="py-3.5 px-4">Dirección IP</th>
                  <th className="py-3.5 px-5 text-right">Detalles Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6] text-[11px]">
                {logs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-[#FFE5CC]/20 font-sans transition">
                    <td className="py-3.5 px-5 text-[#8C7B70] whitespace-nowrap">
                      {formatDate(log.created_at, true)}
                    </td>

                    <td className="py-3.5 px-4">{getActionBadge(log.action)}</td>

                    <td className="py-3.5 px-4 text-[#593412]">
                      {log.user ? (
                        <div>
                          <div className="font-bold">{log.user.first_name} {log.user.last_name}</div>
                          <div className="text-[10px] text-[#8C7B70] font-mono">{log.user.email}</div>
                        </div>
                      ) : (
                        <span className="text-[#A89280] italic">Sistema / Ingestión API</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-bold text-[#593412]">{log.entity_type}</span>
                      <div className="font-mono text-[10px] text-[#8C7B70]">{log.entity_id}</div>
                    </td>

                    <td className="py-3.5 px-4 font-mono text-[#8C7B70]">{log.ip_address || '—'}</td>

                    <td className="py-3.5 px-5 text-right">
                      {log.details && (
                        <button
                          onClick={() => setSelectedDetails(log.details)}
                          className="inline-flex items-center px-2.5 py-1 text-[11px] font-bold text-[#8C4400] hover:text-[#733700] bg-[#FFE5CC]/60 rounded-lg border border-[#FFCA99]/60 hover:bg-[#FFE5CC] transition shadow-soft"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          Ver JSON
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.total_pages > 1 && (
            <div className="px-6 py-3.5 border-t border-[#EFE2D6] bg-[#FFFDFB] flex items-center justify-between text-xs text-[#8C7B70]">
              <div>
                Página <strong>{pagination.page}</strong> de <strong>{pagination.total_pages}</strong> ({pagination.total} registros)
              </div>
              <div className="flex space-x-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-white border border-[#EFE2D6] rounded-xl text-[#593412] font-semibold disabled:opacity-40 hover:bg-[#FFE5CC]/30 transition"
                >
                  Anterior
                </button>
                <button
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 bg-white border border-[#EFE2D6] rounded-xl text-[#593412] font-semibold disabled:opacity-40 hover:bg-[#FFE5CC]/30 transition"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* JSON Details Modal */}
      <Modal
        isOpen={!!selectedDetails}
        onClose={() => setSelectedDetails(null)}
        title="Detalles y Parámetros del Registro de Auditoría"
        maxWidth="xl"
      >
        <div className="bg-[#593412] text-[#FFE5CC] p-4 rounded-xl font-mono text-xs overflow-x-auto border border-[#8C4400]/40">
          <pre>{JSON.stringify(selectedDetails, null, 2)}</pre>
        </div>
      </Modal>
    </div>
  );
};
