import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDate, formatRelativeTime } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';

export const AlertsPage: React.FC = () => {
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const [severity, setSeverity] = useState<string>('');
  const [search, setSearch] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['alerts', { page, status, severity, search }],
    queryFn: () =>
      api.alerts.list({
        page,
        limit: 15,
        status: status || undefined,
        severity: severity || undefined,
        search: search || undefined,
      }),
  });

  const alerts = data?.data || [];
  const pagination = data?.pagination || { page: 1, total_pages: 1, total: 0 };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Centro de Alertas e Incidencias
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Supervisión, toma en atención y resolución técnica de anomalías detectadas en campo
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFE2D6] shadow-soft flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por mensaje, tipo de alerta o código de portón..."
            className="w-full pl-10 pr-3.5 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] transition bg-[#FFFDFB]"
          />
        </div>

        <div className="flex items-center space-x-2 w-full md:w-auto">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] bg-[#FFFDFB] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] font-medium"
          >
            <option value="">Todos los Estados</option>
            <option value="OPEN">Pendiente (OPEN)</option>
            <option value="ACKNOWLEDGED">En Atención (ACKNOWLEDGED)</option>
            <option value="RESOLVED">Resuelta (RESOLVED)</option>
          </select>

          <select
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] bg-[#FFFDFB] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] font-medium"
          >
            <option value="">Todas las Gravedades</option>
            <option value="CRITICAL">Crítica</option>
            <option value="WARNING">Advertencia</option>
            <option value="INFO">Informativa</option>
          </select>
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
        {isLoading ? (
          <LoadingSpinner message="Cargando incidencias operacionales..." />
        ) : alerts.length === 0 ? (
          <EmptyState
            title="No se encontraron alertas"
            description="No hay incidencias que coincidan con los filtros seleccionados o el sistema opera normalmente."
            icon={<CheckCircle2 className="w-8 h-8 text-emerald-600" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-5">Severidad / Tipo</th>
                  <th className="py-3.5 px-4">Portón / Sede</th>
                  <th className="py-3.5 px-4">Mensaje de la Falla</th>
                  <th className="py-3.5 px-3">Estado</th>
                  <th className="py-3.5 px-4">Fecha / Antigüedad</th>
                  <th className="py-3.5 px-5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6]">
                {alerts.map((alert: any) => (
                  <tr key={alert.id} className="hover:bg-[#FFE5CC]/20 transition">
                    <td className="py-3.5 px-5">
                      <div className="flex flex-col space-y-1">
                        <StatusBadge severity={alert.severity} />
                        <span className="font-mono text-[10px] text-[#8C7B70] font-bold uppercase tracking-tight">
                          {alert.alert_type}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#593412]">{alert.gate?.name || 'Portón'}</div>
                      <div className="text-[11px] text-[#8C7B70] font-mono">
                        {alert.gate?.code} {alert.gate?.site?.name ? `• ${alert.gate.site.name}` : ''}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-[#593412] line-clamp-2 leading-relaxed">{alert.message}</p>
                    </td>

                    <td className="py-3.5 px-3">
                      <StatusBadge alertStatus={alert.status} />
                    </td>

                    <td className="py-3.5 px-4 text-[#8C7B70]">
                      <div className="font-medium text-[#593412]">{formatDate(alert.created_at)}</div>
                      <div className="text-[10px] text-[#A89280]">{formatRelativeTime(alert.created_at)}</div>
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      <button
                        onClick={() => navigate(`/alerts/${alert.id}`)}
                        className="inline-flex items-center px-3.5 py-1.5 text-xs font-bold bg-white border border-[#EFE2D6] text-[#8C4400] rounded-xl hover:bg-[#FFE5CC]/50 transition shadow-soft"
                      >
                        Ver Detalle <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pagination.total_pages > 1 && (
          <div className="px-6 py-3.5 border-t border-[#EFE2D6] bg-[#FFFDFB] flex items-center justify-between text-xs text-[#8C7B70]">
            <div>
              Mostrando página <strong>{pagination.page}</strong> de <strong>{pagination.total_pages}</strong> ({pagination.total} alertas)
            </div>
            <div className="flex space-x-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 bg-white border border-[#EFE2D6] rounded-lg text-[#593412] font-semibold disabled:opacity-40 hover:bg-[#FFE5CC]/30 transition"
              >
                Anterior
              </button>
              <button
                disabled={page >= pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 bg-white border border-[#EFE2D6] rounded-lg text-[#593412] font-semibold disabled:opacity-40 hover:bg-[#FFE5CC]/30 transition"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
