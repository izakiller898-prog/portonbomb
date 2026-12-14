import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { formatDate } from '../../lib/utils';
import { ClipboardList, Plus, Edit, CheckCircle2, Clock, AlertCircle, Wrench, Loader2 } from 'lucide-react';

export const WorkOrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  // Create form state
  const [gateId, setGateId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [technicianId, setTechnicianId] = useState('');

  // Edit form state
  const [status, setStatus] = useState<'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'>('OPEN');
  const [diagnosis, setDiagnosis] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [solution, setSolution] = useState('');
  const [partsReplaced, setPartsReplaced] = useState('');

  const { data: workOrders, isLoading } = useQuery({
    queryKey: ['work-orders'],
    queryFn: () => api.workOrders.list(),
  });

  const { data: gates } = useQuery({
    queryKey: ['gates'],
    queryFn: () => api.gates.list(),
  });

  const { data: usersList } = useQuery({
    queryKey: ['users'],
    queryFn: () => api.users.list(),
    enabled: isAdmin,
  });

  const technicians = (usersList || []).filter((u: any) => u.role === 'technician' && u.is_active);

  const createOrderMutation = useMutation({
    mutationFn: () =>
      api.workOrders.create({
        gate_id: gateId,
        title,
        description,
        priority,
        assigned_technician_id: technicianId || undefined,
      }),
    onSuccess: () => {
      setIsCreateModalOpen(false);
      setGateId('');
      setTitle('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    },
  });

  const updateOrderMutation = useMutation({
    mutationFn: () =>
      api.workOrders.update(selectedOrder.id, {
        status,
        diagnosis,
        root_cause: rootCause,
        solution,
        parts_replaced: partsReplaced,
      }),
    onSuccess: () => {
      setIsEditModalOpen(false);
      setSelectedOrder(null);
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    },
  });

  const handleOpenEdit = (order: any) => {
    setSelectedOrder(order);
    setStatus(order.status);
    setDiagnosis(order.diagnosis || '');
    setRootCause(order.root_cause || '');
    setSolution(order.solution || '');
    setPartsReplaced(order.parts_replaced || '');
    setIsEditModalOpen(true);
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'OPEN':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFE5CC] text-[#8C4400] border border-[#FFCA99]">Abierta</span>;
      case 'IN_PROGRESS':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF3E8] text-[#F2A761] border border-[#FFCA99]">En Progreso</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">Completada</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-600 border border-stone-200">Cancelada</span>;
      default:
        return st;
    }
  };

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'CRITICAL':
        return <span className="text-red-700 font-black">Crítica</span>;
      case 'HIGH':
        return <span className="text-[#8C4400] font-bold">Alta</span>;
      case 'MEDIUM':
        return <span className="text-[#F2A761] font-bold">Media</span>;
      case 'LOW':
      default:
        return <span className="text-[#8C7B70] font-medium">Baja</span>;
    }
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Órdenes de Trabajo y Mantenimiento
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Gestión técnica de intervenciones en terreno, diagnóstico de fallas y sustitución de repuestos
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center px-4 py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition self-start"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Nueva Orden de Trabajo
          </button>
        )}
      </div>

      {isLoading ? (
        <LoadingSpinner message="Cargando órdenes de trabajo..." />
      ) : !workOrders || workOrders.length === 0 ? (
        <EmptyState
          title="Sin órdenes de trabajo"
          description="No hay intervenciones técnicas registradas actualmente."
          icon={<ClipboardList className="w-8 h-8 text-[#8C4400]" />}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">N° Orden / Prioridad</th>
                  <th className="py-3.5 px-4">Portón Asociado</th>
                  <th className="py-3.5 px-4">Título y Alcance</th>
                  <th className="py-3.5 px-4">Técnico Asignado</th>
                  <th className="py-3.5 px-3">Estado</th>
                  <th className="py-3.5 px-4">Fecha Creación</th>
                  <th className="py-3.5 px-5 text-right">Gestión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6]">
                {workOrders.map((wo: any) => (
                  <tr key={wo.id} className="hover:bg-[#FFE5CC]/20 transition">
                    <td className="py-3.5 px-5">
                      <div className="font-mono font-bold text-[#8C4400]">{wo.order_number}</div>
                      <div className="text-[11px] mt-0.5">{getPriorityBadge(wo.priority)}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#593412]">{wo.gate?.name || 'Portón'}</div>
                      <div className="text-[11px] font-mono text-[#8C7B70] font-bold">{wo.gate?.code}</div>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-bold text-[#593412] line-clamp-1">{wo.title}</div>
                      <div className="text-[#8C7B70] line-clamp-1 text-[11px] mt-0.5">{wo.description || 'Sin descripción'}</div>
                    </td>

                    <td className="py-3.5 px-4 text-[#593412]">
                      {wo.assigned_technician ? (
                        <span className="font-semibold">{wo.assigned_technician.first_name} {wo.assigned_technician.last_name}</span>
                      ) : (
                        <span className="text-[#A89280] italic">Sin asignar</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3">{getStatusBadge(wo.status)}</td>

                    <td className="py-3.5 px-4 text-[#8C7B70]">{formatDate(wo.created_at)}</td>

                    <td className="py-3.5 px-5 text-right">
                      <button
                        onClick={() => handleOpenEdit(wo)}
                        className="inline-flex items-center px-3.5 py-1.5 border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#8C4400] bg-white hover:bg-[#FFE5CC]/40 transition shadow-soft"
                      >
                        <Edit className="w-3.5 h-3.5 mr-1" />
                        Actualizar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Modal */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Generar Orden de Trabajo">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createOrderMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Portón Objetivo *</label>
            <select
              required
              value={gateId}
              onChange={(e) => setGateId(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            >
              <option value="">Seleccione un portón...</option>
              {gates?.map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Título de la Intervención *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Calibración de torque y sustitución de cremallera"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Prioridad Operacional</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              >
                <option value="LOW">Baja</option>
                <option value="MEDIUM">Media</option>
                <option value="HIGH">Alta</option>
                <option value="CRITICAL">Crítica</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Técnico Asignado</label>
              <select
                value={technicianId}
                onChange={(e) => setTechnicianId(e.target.value)}
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              >
                <option value="">Sin asignar inicialmente</option>
                {technicians.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.first_name} {t.last_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Descripción del Problema</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalle inicial de la falla informada..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={createOrderMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold flex items-center disabled:opacity-40 shadow-sm"
            >
              {createOrderMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Crear Orden
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit / Complete Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title={`Gestión de Orden: ${selectedOrder?.order_number}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateOrderMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Estado de la Orden</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            >
              <option value="OPEN">Abierta (OPEN)</option>
              <option value="IN_PROGRESS">En Progreso (IN_PROGRESS)</option>
              <option value="COMPLETED">Completada (COMPLETED)</option>
              <option value="CANCELLED">Cancelada (CANCELLED)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Diagnóstico Técnico</label>
            <textarea
              rows={2}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Inspección realizada en terreno..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Causa Raíz Identificada</label>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="Motivo fundamental del fallo..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Solución Aplicada</label>
            <textarea
              rows={2}
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
              placeholder="Procedimientos de reparación aplicados..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Repuestos Sustituidos</label>
            <input
              type="text"
              value={partsReplaced}
              onChange={(e) => setPartsReplaced(e.target.value)}
              placeholder="Ej: Cremallera de acero 1m, fusible cerámico 10A..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={updateOrderMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold flex items-center disabled:opacity-40 shadow-sm"
            >
              {updateOrderMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Guardar Cambios
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
