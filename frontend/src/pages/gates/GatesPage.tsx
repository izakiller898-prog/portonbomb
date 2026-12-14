import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Plus, Search, Cpu, ArrowRight, Loader2, AlertOctagon, CheckCircle2, RefreshCw } from 'lucide-react';

export const GatesPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [siteId, setSiteId] = useState('');
  const [location, setLocation] = useState('');
  const [motorModel, setMotorModel] = useState('');
  const [notes, setNotes] = useState('');

  const {
    data: gates,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['gates', { search, siteFilter, statusFilter }],
    queryFn: () =>
      api.gates.list({
        search: search.trim() || undefined,
        site_id: siteFilter || undefined,
        status: statusFilter || undefined,
      }),
    refetchInterval: 5000,
  });

  const { data: sites } = useQuery({
    queryKey: ['sites'],
    queryFn: () => api.sites.list(),
  });

  const createGateMutation = useMutation({
    mutationFn: () => {
      if (!siteId) {
        throw new Error('Debe seleccionar una sede de instalación obligatoria.');
      }
      return api.gates.create({
        site_id: siteId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location: location.trim(),
        motor_model: motorModel.trim(),
        notes: notes.trim(),
      });
    },
    onSuccess: (newGate: any) => {
      setIsCreateModalOpen(false);
      const savedCode = code;
      const savedName = name;
      setCode('');
      setName('');
      setLocation('');
      setMotorModel('');
      setNotes('');
      setSuccessMessage(`¡Portón "${savedCode} - ${savedName}" registrado y guardado exitosamente!`);
      setTimeout(() => setSuccessMessage(null), 5000);
      queryClient.invalidateQueries({ queryKey: ['gates'] });
      refetch();
    },
  });

  const handleOpenCreateModal = () => {
    createGateMutation.reset();
    // Auto-calculate next available PORT-00X code
    const existingCodes = (gates || []).map((g: any) => g.code?.toUpperCase());
    let nextNum = 1;
    while (existingCodes.includes(`PORT-${String(nextNum).padStart(3, '0')}`)) {
      nextNum++;
    }
    setCode(`PORT-${String(nextNum).padStart(3, '0')}`);
    setName('');
    setLocation('');
    setMotorModel('');
    setNotes('');
    if (sites && sites.length > 0 && !siteId) {
      setSiteId(sites[0].id);
    }
    setIsCreateModalOpen(true);
  };

  const isDuplicateCode = (gates || []).some(
    (g: any) => g.code?.toUpperCase() === code.trim().toUpperCase()
  );

  const getFriendlyErrorMessage = (err: any): string => {
    const msg = err?.message || '';
    if (msg.includes('uq_gates_company_code') || msg.includes('duplicate key')) {
      return `El código "${code.trim().toUpperCase()}" ya está en uso por otro portón de la empresa. Ingrese un código único (ej: PORT-007).`;
    }
    if (msg.includes('site_id') || msg.includes('multi-inquilino')) {
      return 'Debe seleccionar una sede válida para su empresa.';
    }
    if (msg.includes('Token de sesión') || msg.includes('401')) {
      return 'Su sesión de usuario expiró. Por favor recargue la página o vuelva a iniciar sesión.';
    }
    if (msg.includes('restringido') || msg.includes('403')) {
      return 'Acceso denegado: Se requiere rol de Administrador para registrar portones.';
    }
    return msg || 'Ocurrió un error al guardar el portón en la base de datos.';
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Inventario de Portones Supervisados
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Gestión técnica de motores automatizados, asociación con nodos IoT y asignación de técnicos
          </p>
        </div>

        <div className="flex items-center space-x-2 self-start sm:self-auto">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center px-3.5 py-2.5 bg-white hover:bg-[#FFE5CC]/50 border border-[#EFE2D6] text-[#8C4400] rounded-xl text-xs font-bold shadow-soft transition disabled:opacity-50"
            title="Actualizar listado de portones"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            {isFetching ? 'Actualizando...' : 'Actualizar'}
          </button>

          {isAdmin && (
            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center px-4 py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Registrar Nuevo Portón
            </button>
          )}
        </div>
      </div>

      {/* Error Alert Banner */}
      {isError && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-2xl text-xs flex items-center justify-between shadow-soft animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <AlertOctagon className="w-5 h-5 text-red-600 flex-shrink-0" />
            <div>
              <span className="font-bold">Error al sincronizar inventario de portones:</span>
              <p className="mt-0.5 text-[11px] text-red-700">
                {(error as any)?.message || 'Ocurrió un error al contactar al servidor.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => refetch()}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Success Notification Banner */}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-center space-x-2.5 shadow-soft animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span className="font-bold">{successMessage}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFE2D6] shadow-soft flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, nombre o modelo de motor..."
            className="w-full pl-10 pr-3.5 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] transition bg-[#FFFDFB]"
          />
        </div>

        <div className="flex items-center space-x-2 w-full md:w-auto">
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="px-3 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] bg-[#FFFDFB] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] font-medium"
          >
            <option value="">Todas las Sedes</option>
            {sites?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] bg-[#FFFDFB] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] font-medium"
          >
            <option value="">Todos los Estados</option>
            <option value="normal">Normal</option>
            <option value="warning">Advertencia</option>
            <option value="critical">Crítico</option>
            <option value="offline">Offline</option>
            <option value="no_data">Sin Datos</option>
          </select>

          {(search || siteFilter || statusFilter) && (
            <button
              onClick={() => {
                setSearch('');
                setSiteFilter('');
                setStatusFilter('');
              }}
              className="px-2.5 py-2 text-[11px] font-bold text-[#8C4400] hover:bg-[#FFE5CC]/50 rounded-lg transition whitespace-nowrap"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Gates Table */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
        {isLoading ? (
          <LoadingSpinner message="Cargando inventario de portones..." />
        ) : !gates || gates.length === 0 ? (
          <EmptyState
            title="No se encontraron portones"
            description="No hay portones registrados o asignados que coincidan con la búsqueda."
            icon={<ShieldCheck className="w-8 h-8 text-[#8C4400]" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-5">Portón / Código</th>
                  <th className="py-3.5 px-4">Sede / Ubicación</th>
                  <th className="py-3.5 px-4">Motor Instalado</th>
                  <th className="py-3.5 px-4">Dispositivo IoT</th>
                  <th className="py-3.5 px-4">Técnicos</th>
                  <th className="py-3.5 px-3">Estado</th>
                  <th className="py-3.5 px-5 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6]">
                {gates.map((gate: any) => (
                  <tr key={gate.id} className="hover:bg-[#FFE5CC]/20 transition">
                    <td className="py-3.5 px-5">
                      <div className="font-bold text-[#593412]">{gate.name}</div>
                      <div className="text-[11px] font-mono text-[#8C4400] font-bold">{gate.code}</div>
                    </td>

                    <td className="py-3.5 px-4 text-[#593412]">
                      <div>{gate.site?.name || 'Sede principal'}</div>
                      <div className="text-[11px] text-[#8C7B70]">{gate.location || '—'}</div>
                    </td>

                    <td className="py-3.5 px-4 text-[#593412]">
                      {gate.motor_model || 'No especificado'}
                    </td>

                    <td className="py-3.5 px-4">
                      {gate.device ? (
                        <div className="flex items-center space-x-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[#8C4400]" />
                          <span className="font-mono text-[#593412] font-semibold">{gate.device.device_uid}</span>
                        </div>
                      ) : (
                        <span className="text-[#A89280] italic">Sin dispositivo</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex -space-x-1.5">
                        {(gate.assigned_technicians || []).length > 0 ? (
                          gate.assigned_technicians.map((t: any) => (
                            <span
                              key={t.id}
                              title={`${t.first_name} ${t.last_name}`}
                              className="w-6 h-6 rounded-full bg-[#FFE5CC] border-2 border-white text-[10px] flex items-center justify-center font-bold text-[#8C4400] shadow-sm"
                            >
                              {t.first_name[0]}
                              {t.last_name[0]}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#A89280] italic">Sin asignar</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <StatusBadge status={gate.operational_status} />
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      <button
                        onClick={() => navigate(`/gates/${gate.id}`)}
                        className="inline-flex items-center px-3.5 py-1.5 text-xs font-bold bg-white border border-[#EFE2D6] text-[#8C4400] rounded-xl hover:bg-[#FFE5CC]/50 transition shadow-soft"
                      >
                        Ver Ficha <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Gate Modal */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Registrar Nuevo Portón">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isDuplicateCode) return;
            createGateMutation.mutate();
          }}
          className="space-y-4"
        >
          {createGateMutation.isError && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-start space-x-2.5">
              <AlertOctagon className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">No se pudo guardar el portón:</span>
                <p className="mt-0.5 text-[11px] text-red-700 leading-relaxed">
                  {getFriendlyErrorMessage(createGateMutation.error)}
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#593412] mb-1.5">Sede de Instalación *</label>
            <select
              required
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            >
              <option value="">Seleccione una sede...</option>
              {sites?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[#593412]">Código Único *</label>
                {isDuplicateCode && (
                  <span className="text-[10px] text-red-600 font-bold">¡Código ya existe!</span>
                )}
              </div>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="PORT-007"
                className={`w-full px-3 py-2 bg-[#FFFDFB] border rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 transition ${
                  isDuplicateCode
                    ? 'border-red-400 text-red-800 focus:ring-red-200 focus:border-red-500 bg-red-50/20'
                    : 'border-[#EFE2D6] text-[#593412] focus:ring-[#8C4400]/20 focus:border-[#8C4400]'
                }`}
              />
              <span className="text-[10px] text-[#A89280] mt-1 block">
                Identificador de inventario único por sede.
              </span>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#593412] mb-1.5">Nombre Descriptivo *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Portón Acceso Sur"
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#593412] mb-1.5">Modelo de Motor Eléctrico</label>
            <input
              type="text"
              value={motorModel}
              onChange={(e) => setMotorModel(e.target.value)}
              placeholder="Ej: FAAC 746 ER (230V, 650W)"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#593412] mb-1.5">Ubicación Física Específica</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej: Rampa de acceso subterráneo -1"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#593412] mb-1.5">Notas u Observaciones</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Información relevante de mantenimiento o instalación..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-3 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={createGateMutation.isPending || isDuplicateCode}
              className="px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold transition disabled:opacity-40 flex items-center shadow-sm"
            >
              {createGateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Guardar Portón
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
