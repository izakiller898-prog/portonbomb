import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { Modal } from '../../components/common/Modal';
import { formatDate } from '../../lib/utils';
import {
  ArrowLeft,
  ShieldCheck,
  Cpu,
  Settings2,
  Users,
  History,
  Activity,
  Plus,
  Trash2,
  Loader2,
  AlertOctagon,
  CheckCircle2,
} from 'lucide-react';

export const GateDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [activeTab, setActiveTab] = useState<'summary' | 'thresholds' | 'technicians' | 'history'>('summary');
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Gate edit state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editMotorModel, setEditMotorModel] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSuccessMsg, setEditSuccessMsg] = useState<string | null>(null);

  // Thresholds form state
  const [maxCurrent, setMaxCurrent] = useState<number>(8.0);
  const [minVoltage, setMinVoltage] = useState<number>(198.0);
  const [maxVoltage, setMaxVoltage] = useState<number>(242.0);
  const [maxTemp, setMaxTemp] = useState<number>(65.0);
  const [debounceSec, setDebounceSec] = useState<number>(30);
  const [cooldownSec, setCooldownSec] = useState<number>(300);
  const [thresholdsSaved, setThresholdsSaved] = useState(false);

  const { data: gate, isLoading, error } = useQuery({
    queryKey: ['gate', id],
    queryFn: async () => {
      const res = await api.gates.getById(id!);
      if (res.thresholds) {
        setMaxCurrent(Number(res.thresholds.max_current_amps));
        setMinVoltage(Number(res.thresholds.min_voltage_volts));
        setMaxVoltage(Number(res.thresholds.max_voltage_volts));
        setMaxTemp(Number(res.thresholds.max_temperature_celsius));
        setDebounceSec(Number(res.thresholds.debounce_seconds || 30));
        setCooldownSec(Number(res.thresholds.cooldown_seconds || 300));
      }
      return res;
    },
    enabled: !!id,
  });

  const { data: companyUsers } = useQuery({
    queryKey: ['users'],
    queryFn: () => api.users.list(),
    enabled: isAdmin,
  });

  const techniciansList = (companyUsers || []).filter((u: any) => u.role === 'technician' && u.is_active);

  const updateGateMutation = useMutation({
    mutationFn: () =>
      api.gates.update(id!, {
        name: editName.trim(),
        location: editLocation.trim(),
        motor_model: editMotorModel.trim(),
        notes: editNotes.trim(),
      }),
    onSuccess: () => {
      setIsEditModalOpen(false);
      setEditSuccessMsg('Datos del portón actualizados y guardados correctamente.');
      setTimeout(() => setEditSuccessMsg(null), 4000);
      queryClient.invalidateQueries({ queryKey: ['gate', id] });
      queryClient.invalidateQueries({ queryKey: ['gates'] });
    },
  });

  const updateThresholdsMutation = useMutation({
    mutationFn: () =>
      api.gates.updateThresholds(id!, {
        max_current_amps: Number(maxCurrent),
        min_voltage_volts: Number(minVoltage),
        max_voltage_volts: Number(maxVoltage),
        max_temperature_celsius: Number(maxTemp),
        consecutive_readings_to_alert: 2,
        debounce_seconds: Number(debounceSec),
        cooldown_seconds: Number(cooldownSec),
      }),
    onSuccess: () => {
      setThresholdsSaved(true);
      setTimeout(() => setThresholdsSaved(false), 4000);
      queryClient.invalidateQueries({ queryKey: ['gate', id] });
    },
  });

  const assignTechMutation = useMutation({
    mutationFn: () =>
      api.gates.assignTechnician(id!, {
        profile_id: selectedTechId,
        notes: assignNotes,
      }),
    onSuccess: () => {
      setIsAssignModalOpen(false);
      setSelectedTechId('');
      setAssignNotes('');
      queryClient.invalidateQueries({ queryKey: ['gate', id] });
      queryClient.invalidateQueries({ queryKey: ['gates'] });
    },
  });

  const unassignTechMutation = useMutation({
    mutationFn: (profileId: string) => api.gates.unassignTechnician(id!, profileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gate', id] });
      queryClient.invalidateQueries({ queryKey: ['gates'] });
    },
  });

  if (isLoading) return <LoadingSpinner message="Cargando ficha del portón..." />;
  if (error || !gate) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-red-200">
        <h3 className="text-sm font-bold text-[#593412]">Error al cargar portón</h3>
        <p className="text-xs text-red-600 mt-1">{(error as Error)?.message || 'No encontrado'}</p>
        <button
          onClick={() => navigate('/gates')}
          className="mt-4 px-4 py-2 bg-[#8C4400] text-white text-xs font-bold rounded-xl"
        >
          Volver a Portones
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl text-[#593412]">
      {/* Back button */}
      <div>
        <button
          onClick={() => navigate('/gates')}
          className="inline-flex items-center text-xs font-bold text-[#8C4400] hover:text-[#733700] transition"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Volver a Listado de Portones
        </button>
      </div>

      {/* Header Info */}
      <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-black text-[#593412]">{gate.name}</h1>
            <span className="px-2.5 py-0.5 rounded-lg font-mono text-xs font-bold bg-[#FFE5CC] text-[#8C4400] border border-[#FFCA99]">
              {gate.code}
            </span>
            <StatusBadge status={gate.operational_status} />
          </div>
          <p className="text-xs text-[#8C7B70]">
            Sede: <strong className="text-[#593412] font-semibold">{gate.site?.name || 'Sede'}</strong> • {gate.location || 'Sin ubicación específica'}
          </p>
        </div>

        {gate.active_device && (
          <div className="flex items-center space-x-2.5 bg-[#FFE5CC]/50 border border-[#FFCA99] px-3.5 py-2 rounded-xl text-xs text-[#593412]">
            <Cpu className="w-4 h-4 text-[#8C4400]" />
            <div>
              <div className="font-bold text-[#8C4400]">{gate.active_device.device_uid}</div>
              <div className="text-[10px] text-[#8C7B70]">Nodo ESP32 Conectado</div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-[#EFE2D6] flex space-x-6 text-xs font-bold overflow-x-auto">
        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-3 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
            activeTab === 'summary'
              ? 'border-[#8C4400] text-[#8C4400]'
              : 'border-transparent text-[#8C7B70] hover:text-[#593412]'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Resumen y Motor</span>
        </button>
        <button
          onClick={() => setActiveTab('thresholds')}
          className={`pb-3 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
            activeTab === 'thresholds'
              ? 'border-[#8C4400] text-[#8C4400]'
              : 'border-transparent text-[#8C7B70] hover:text-[#593412]'
          }`}
        >
          <Settings2 className="w-4 h-4" />
          <span>Umbrales y Reglas Operacionales</span>
        </button>
        <button
          onClick={() => setActiveTab('technicians')}
          className={`pb-3 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
            activeTab === 'technicians'
              ? 'border-[#8C4400] text-[#8C4400]'
              : 'border-transparent text-[#8C7B70] hover:text-[#593412]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Técnicos Asignados ({(gate.assigned_technicians || []).length})</span>
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`pb-3 border-b-2 transition flex items-center space-x-1.5 whitespace-nowrap ${
            activeTab === 'history'
              ? 'border-[#8C4400] text-[#8C4400]'
              : 'border-transparent text-[#8C7B70] hover:text-[#593412]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Historial de Dispositivos</span>
        </button>
      </div>

      {/* Tab: Summary */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
          {editSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center">
              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
              {editSuccessMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#593412]">Especificaciones del Motor</h2>
                {isAdmin && (
                  <button
                    onClick={() => {
                      updateGateMutation.reset();
                      setEditName(gate.name || '');
                      setEditLocation(gate.location || '');
                      setEditMotorModel(gate.motor_model || '');
                      setEditNotes(gate.notes || '');
                      setIsEditModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-[#FFE5CC] hover:bg-[#FFCA99] text-[#8C4400] text-xs font-bold rounded-xl transition"
                  >
                    Editar Información
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#EFE2D6]">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#8C7B70]">Modelo y Fabricante:</span>
                  <span className="font-bold text-[#593412]">{gate.motor_model || 'No especificado'}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#8C7B70]">Sede:</span>
                  <span className="font-bold text-[#593412]">{gate.site?.name}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#8C7B70]">Ubicación Física:</span>
                  <span className="font-bold text-[#593412]">{gate.location || '—'}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#8C7B70]">Estado de Supervisión:</span>
                  <span className="font-bold text-[#593412]">{gate.is_active ? 'Activo' : 'Desactivado'}</span>
                </div>
              </div>

              {gate.notes && (
                <div className="pt-2">
                  <span className="text-[#8C7B70] block mb-1">Notas de Mantenimiento:</span>
                  <p className="bg-[#FFFDFB] p-3 rounded-xl border border-[#EFE2D6] text-[#593412] font-sans leading-relaxed">
                    {gate.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4 text-xs">
              <h2 className="text-sm font-bold text-[#593412]">Acceso Rápido a Telemetría</h2>
              <p className="text-[#8C7B70] leading-relaxed">
                Consulte las lecturas de corriente, voltaje y temperatura registradas por el nodo IoT asociado a este portón en tiempo real.
              </p>
              <button
                onClick={() => navigate(`/telemetry?gate_id=${gate.id}`)}
                className="inline-flex items-center px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition"
              >
                <Activity className="w-4 h-4 mr-2" />
                Ver Gráficos de Telemetría
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Thresholds */}
      {activeTab === 'thresholds' && (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 max-w-2xl text-xs space-y-6">
          <div>
            <h2 className="text-sm font-bold text-[#593412]">Configuración de Umbrales y Debounce</h2>
            <p className="text-[#8C7B70] text-[11px] mt-1 leading-relaxed">
              Las anomalías que superen estos valores durante el tiempo de debounce establecido generarán alertas automáticas auditables.
            </p>
          </div>

          {thresholdsSaved && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center">
              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
              Umbrales actualizados exitosamente en la base de datos (registro guardado en auditoría).
            </div>
          )}

          {updateThresholdsMutation.isError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-center text-xs">
              <AlertOctagon className="w-4 h-4 mr-2 text-red-600 flex-shrink-0" />
              {(updateThresholdsMutation.error as Error)?.message || 'Error al guardar umbrales en la base de datos.'}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateThresholdsMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Corriente Máxima (Amperes) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  disabled={!isAdmin}
                  value={maxCurrent}
                  onChange={(e) => setMaxCurrent(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Sobreconsumo de motor / atasco</span>
              </div>

              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Temperatura Máxima (°C) *
                </label>
                <input
                  type="number"
                  step="0.5"
                  required
                  disabled={!isAdmin}
                  value={maxTemp}
                  onChange={(e) => setMaxTemp(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Protección térmica de bobinado</span>
              </div>

              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Voltaje Mínimo (Volts) *
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  disabled={!isAdmin}
                  value={minVoltage}
                  onChange={(e) => setMinVoltage(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Caída de tensión en línea</span>
              </div>

              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Voltaje Máximo (Volts) *
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  disabled={!isAdmin}
                  value={maxVoltage}
                  onChange={(e) => setMaxVoltage(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Sobretensión de red</span>
              </div>

              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Persistencia / Debounce (Segundos)
                </label>
                <input
                  type="number"
                  step="5"
                  required
                  disabled={!isAdmin}
                  value={debounceSec}
                  onChange={(e) => setDebounceSec(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Tiempo de confirmación de anomalía</span>
              </div>

              <div>
                <label className="block font-bold text-[#593412] mb-1.5">
                  Cooldown Entre Alertas (Segundos)
                </label>
                <input
                  type="number"
                  step="30"
                  required
                  disabled={!isAdmin}
                  value={cooldownSec}
                  onChange={(e) => setCooldownSec(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs font-mono disabled:bg-stone-100"
                />
                <span className="text-[10px] text-[#A89280]">Evita inundación de alertas reiteradas</span>
              </div>
            </div>

            {isAdmin && (
              <div className="pt-4 border-t border-[#EFE2D6] flex justify-end">
                <button
                  type="submit"
                  disabled={updateThresholdsMutation.isPending}
                  className="inline-flex items-center px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {updateThresholdsMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                  Guardar Umbrales Operacionales (RPC Auditable)
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Tab: Technicians */}
      {activeTab === 'technicians' && (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#593412]">Técnicos Responsables Asignados</h2>
              <p className="text-[#8C7B70] text-[11px] mt-0.5">
                Los técnicos asignados reciben avisos y tienen autorización para atender las alertas de este portón.
              </p>
            </div>

            {isAdmin && (
              <button
                onClick={() => setIsAssignModalOpen(true)}
                className="inline-flex items-center px-3 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Asignar Técnico
              </button>
            )}
          </div>

          <div className="divide-y divide-[#EFE2D6]">
            {(gate.assigned_technicians || []).length === 0 ? (
              <div className="p-8 text-center text-[#A89280]">
                No hay técnicos asignados a este portón actualmente.
              </div>
            ) : (
              gate.assigned_technicians.map((t: any) => (
                <div key={t.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full bg-[#FFE5CC] text-[#8C4400] flex items-center justify-center font-bold text-xs border border-[#FFCA99]">
                      {t.first_name[0]}{t.last_name[0]}
                    </div>
                    <div>
                      <div className="font-bold text-[#593412]">{t.first_name} {t.last_name}</div>
                      <div className="text-[#8C7B70] text-[11px]">{t.email} • {t.phone || 'Sin teléfono'}</div>
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      onClick={() => unassignTechMutation.mutate(t.id)}
                      disabled={unassignTechMutation.isPending}
                      className="p-1.5 text-[#A89280] hover:text-red-600 rounded-lg transition"
                      title="Retirar asignación"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab: History */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-6 space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-bold text-[#593412]">Historial de Dispositivos Instalados</h2>
            <p className="text-[#8C7B70] text-[11px] mt-0.5">
              Trazabilidad permanente de todos los nodos IoT que han sido instalados o retirados en este portón.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">UID Dispositivo</th>
                  <th className="py-2.5 px-3">Nombre</th>
                  <th className="py-2.5 px-3">Instalación</th>
                  <th className="py-2.5 px-3">Retiro</th>
                  <th className="py-2.5 px-3">Observaciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6]">
                {(gate.installation_history || []).map((inst: any) => (
                  <tr key={inst.id} className="hover:bg-[#FFE5CC]/20 transition">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8C4400]">
                      {inst.device?.device_uid}
                    </td>
                    <td className="py-2.5 px-3 text-[#593412] font-semibold">{inst.device?.name}</td>
                    <td className="py-2.5 px-3 text-[#8C7B70]">{formatDate(inst.installed_at)}</td>
                    <td className="py-2.5 px-3">
                      {inst.removed_at ? (
                        <span className="text-[#8C7B70]">{formatDate(inst.removed_at)}</span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full">
                          Instalación Actual
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[#A89280] italic">{inst.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assign Technician Modal */}
      <Modal isOpen={isAssignModalOpen} onClose={() => setIsAssignModalOpen(false)} title="Asignar Técnico Responsable">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignTechMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Seleccionar Técnico *</label>
            <select
              required
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412]"
            >
              <option value="">Seleccione un técnico disponible...</option>
              {techniciansList.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.first_name} {t.last_name} ({t.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Notas de Asignación</label>
            <textarea
              rows={3}
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="Ej: Turno rotativo fin de semana..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!selectedTechId || assignTechMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold disabled:opacity-40 shadow-sm transition"
            >
              Asignar
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Gate Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Editar Información del Portón">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateGateMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          {updateGateMutation.isError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start space-x-2">
              <AlertOctagon className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Error al actualizar portón:</span>
                <p className="mt-0.5 text-[11px] text-red-700">
                  {(updateGateMutation.error as Error)?.message || 'Error del servidor'}
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Nombre Descriptivo *</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Modelo de Motor Eléctrico</label>
            <input
              type="text"
              value={editMotorModel}
              onChange={(e) => setEditMotorModel(e.target.value)}
              placeholder="Ej: FAAC 746 ER (230V, 650W)"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Ubicación Física</label>
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              placeholder="Ej: Rampa de acceso subterráneo -1"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Notas de Mantenimiento</label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Observaciones relevantes de instalación o servicio..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-4 py-2 border border-[#EFE2D6] rounded-xl text-xs font-bold text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={updateGateMutation.isPending}
              className="px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-40 flex items-center"
            >
              {updateGateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Guardar Cambios
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
