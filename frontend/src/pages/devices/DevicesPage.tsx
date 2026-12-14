import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { formatRelativeTime } from '../../lib/utils';
import { Cpu, Plus, Key, Link2, Search, Copy, Check, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';

export const DevicesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);

  // Registration state
  const [deviceUid, setDeviceUid] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [firmwareVersion, setFirmwareVersion] = useState('v1.2.4');

  // Provisioning state
  const [selectedDevice, setSelectedDevice] = useState<any | null>(null);
  const [provisionedToken, setProvisionedToken] = useState<string | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);

  // Install state
  const [selectedGateId, setSelectedGateId] = useState('');
  const [installNotes, setInstallNotes] = useState('');

  const { data: devices, isLoading } = useQuery({
    queryKey: ['devices'],
    queryFn: () => api.devices.list(),
  });

  const { data: gates } = useQuery({
    queryKey: ['gates'],
    queryFn: () => api.gates.list(),
  });

  const registerDeviceMutation = useMutation({
    mutationFn: () =>
      api.devices.create({
        device_uid: deviceUid,
        name: deviceName,
        firmware_version: firmwareVersion,
      }),
    onSuccess: () => {
      setIsRegisterModalOpen(false);
      setDeviceUid('');
      setDeviceName('');
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const provisionTokenMutation = useMutation({
    mutationFn: (deviceId: string) => api.devices.provision(deviceId),
    onSuccess: (data) => {
      setProvisionedToken(data.token);
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  const installDeviceMutation = useMutation({
    mutationFn: () =>
      api.devices.install(selectedDevice.id, {
        gate_id: selectedGateId,
        notes: installNotes,
      }),
    onSuccess: () => {
      setIsInstallModalOpen(false);
      setSelectedGateId('');
      setInstallNotes('');
      queryClient.invalidateQueries({ queryKey: ['devices'] });
      queryClient.invalidateQueries({ queryKey: ['gates'] });
    },
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setTokenCopied(true);
    setTimeout(() => setTokenCopied(false), 3000);
  };

  const filteredDevices = (devices || []).filter(
    (d: any) =>
      d.device_uid.toLowerCase().includes(search.toLowerCase()) ||
      d.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Nodos IoT y Dispositivos ESP32
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Gestión técnica de hardware, aprovisionamiento criptográfico SHA-256 y vinculación a portones
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setIsRegisterModalOpen(true)}
            className="inline-flex items-center px-4 py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition self-start"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Registrar Nuevo Nodo
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#EFE2D6] shadow-soft flex items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por UID (ej: ESP32-PORT-001) o nombre del nodo..."
            className="w-full pl-10 pr-3.5 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400] transition bg-[#FFFDFB]"
          />
        </div>
      </div>

      {/* Devices Grid */}
      {isLoading ? (
        <LoadingSpinner message="Cargando nodos ESP32 de campo..." />
      ) : filteredDevices.length === 0 ? (
        <EmptyState
          title="No se encontraron dispositivos"
          description="No hay nodos ESP32 registrados que coincidan con la búsqueda."
          icon={<Cpu className="w-8 h-8 text-[#8C4400]" />}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDevices.map((dev: any) => {
            return (
              <div
                key={dev.id}
                className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-5 flex flex-col justify-between space-y-4 hover:border-[#FFCA99] transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-2.5">
                      <div className="p-2.5 bg-[#FFE5CC] text-[#8C4400] rounded-xl border border-[#FFCA99]/60">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-mono text-xs font-bold text-[#8C4400]">{dev.device_uid}</div>
                        <div className="text-[11px] text-[#593412] font-semibold">{dev.name}</div>
                      </div>
                    </div>

                    <StatusBadge status={dev.status} />
                  </div>

                  {/* Installed gate info */}
                  <div className="p-3 bg-[#FFFDFB] rounded-xl border border-[#EFE2D6] text-xs">
                    <div className="text-[10px] font-bold text-[#8C4400] uppercase tracking-wider mb-1">
                      Instalación Actual
                    </div>
                    {dev.current_gate ? (
                      <div className="flex items-center space-x-2 text-[#593412] font-semibold">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span className="truncate">{dev.current_gate.name} ({dev.current_gate.code})</span>
                      </div>
                    ) : (
                      <div className="text-[#A89280] italic">No asociado a ningún portón</div>
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="text-[11px] text-[#8C7B70] space-y-1">
                    <div className="flex justify-between">
                      <span>Firmware:</span>
                      <span className="font-mono text-[#593412] font-semibold">{dev.firmware_version || 'v1.0.0'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Última Conexión:</span>
                      <span className="text-[#593412] font-medium">
                        {dev.last_seen_at ? formatRelativeTime(dev.last_seen_at) : 'Nunca'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                {isAdmin && (
                  <div className="pt-3 border-t border-[#EFE2D6] flex items-center justify-between text-xs">
                    <button
                      onClick={() => {
                        setSelectedDevice(dev);
                        setProvisionedToken(null);
                        setIsProvisionModalOpen(true);
                      }}
                      className="inline-flex items-center text-[#8C4400] hover:text-[#733700] font-bold"
                    >
                      <Key className="w-3.5 h-3.5 mr-1" />
                      Token Seguro
                    </button>

                    <button
                      onClick={() => {
                        setSelectedDevice(dev);
                        setIsInstallModalOpen(true);
                      }}
                      className="inline-flex items-center text-[#593412] hover:text-[#8C4400] font-semibold"
                    >
                      <Link2 className="w-3.5 h-3.5 mr-1" />
                      Asociar a Portón
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Register Device Modal */}
      <Modal isOpen={isRegisterModalOpen} onClose={() => setIsRegisterModalOpen(false)} title="Registrar Nuevo Nodo ESP32">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            registerDeviceMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-[#593412] mb-1.5">UID / Serie del Hardware *</label>
            <input
              type="text"
              required
              value={deviceUid}
              onChange={(e) => setDeviceUid(e.target.value)}
              placeholder="Ej: ESP32-PORT-007"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl font-mono text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Nombre Descriptivo *</label>
            <input
              type="text"
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Ej: Nodo ESP32 Acceso Oriente"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Versión de Firmware Inicial</label>
            <input
              type="text"
              value={firmwareVersion}
              onChange={(e) => setFirmwareVersion(e.target.value)}
              placeholder="v1.2.4"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl font-mono text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsRegisterModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={registerDeviceMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold flex items-center disabled:opacity-40 shadow-sm"
            >
              {registerDeviceMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Registrar Nodo
            </button>
          </div>
        </form>
      </Modal>

      {/* Provision Token Modal */}
      <Modal isOpen={isProvisionModalOpen} onClose={() => setIsProvisionModalOpen(false)} title="Aprovisionamiento de Token Seguro">
        <div className="space-y-4 text-xs">
          <div className="p-3.5 bg-[#FFE5CC]/50 border border-[#FFCA99] rounded-xl text-[#593412]">
            Dispositivo objetivo: <strong className="text-[#8C4400]">{selectedDevice?.device_uid}</strong> ({selectedDevice?.name})
          </div>

          {!provisionedToken ? (
            <div className="space-y-3">
              <p className="text-[#8C7B70] leading-relaxed">
                Al generar un nuevo token, cualquier credencial anterior quedará revocada automáticamente. La clave en texto plano solo se mostrará <strong>una única vez</strong>.
              </p>
              <button
                onClick={() => provisionTokenMutation.mutate(selectedDevice.id)}
                disabled={provisionTokenMutation.isPending}
                className="w-full py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white font-bold rounded-xl flex items-center justify-center transition shadow-sm"
              >
                {provisionTokenMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Key className="w-4 h-4 mr-2" />}
                Generar Token de Ingestión
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 bg-[#FFF3E8] border border-[#FFCA99] text-[#8C4400] rounded-xl flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-[#8C4400] mt-0.5 flex-shrink-0" />
                <div className="text-[11px] leading-tight font-medium">
                  <strong>IMPORTANTE:</strong> Copie y configure este token en el firmware del ESP32 ahora. En el servidor solo se almacena su hash SHA-256 criptográfico.
                </div>
              </div>

              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={provisionedToken}
                  className="w-full pr-10 pl-3 py-2 bg-white border border-[#EFE2D6] font-mono text-xs rounded-xl select-all text-[#593412]"
                />
                <button
                  onClick={() => copyToClipboard(provisionedToken)}
                  className="absolute right-2 top-2 p-1 text-[#8C7B70] hover:text-[#593412]"
                  title="Copiar token"
                >
                  {tokenCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="text-[11px] text-[#8C7B70]">
                Encabezado HTTP para el dispositivo: <br />
                <code className="bg-[#FFFDFB] px-1 py-0.5 rounded font-mono text-[10px] text-[#8C4400] border border-[#EFE2D6]">
                  Authorization: Bearer {provisionedToken.slice(0, 16)}...
                </code>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Install Device on Gate Modal */}
      <Modal isOpen={isInstallModalOpen} onClose={() => setIsInstallModalOpen(false)} title="Vincular Dispositivo a un Portón">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            installDeviceMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div className="p-3 bg-[#FFE5CC]/50 border border-[#FFCA99] rounded-xl text-[#593412]">
            Nodo seleccionado: <strong className="text-[#8C4400]">{selectedDevice?.device_uid}</strong>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Portón Destino *</label>
            <select
              required
              value={selectedGateId}
              onChange={(e) => setSelectedGateId(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            >
              <option value="">Seleccione un portón...</option>
              {gates?.map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name} ({g.site?.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Notas de Instalación / Reemplazo</label>
            <textarea
              rows={3}
              value={installNotes}
              onChange={(e) => setInstallNotes(e.target.value)}
              placeholder="Ej: Sustitución de nodo antiguo por hardware v2 con antena de alta ganancia..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={() => setIsInstallModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!selectedGateId || installDeviceMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold disabled:opacity-40 shadow-sm"
            >
              Confirmar Instalación
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
