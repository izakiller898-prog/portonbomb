import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { api } from '../../lib/api';
import { Zap, Activity, CheckCircle, AlertOctagon, Heart, Send, Loader2 } from 'lucide-react';

interface DemoSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SCENARIOS = [
  {
    id: 'NORMAL_CYCLE',
    name: 'Ciclo Normal de Apertura',
    description: 'Apertura y cierre estándar (221V, 4.5A, 41°C). No genera alertas.',
    icon: CheckCircle,
    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'OVERCURRENT_CRITICAL',
    name: 'Sobrecorriente Crítica (>11A)',
    description: 'Atasco severo o bloqueo mecánico de cremallera. Dispara alerta CRÍTICA.',
    icon: AlertOctagon,
    color: 'text-red-700 bg-red-50 border-red-200',
  },
  {
    id: 'OVERCURRENT_WARNING',
    name: 'Sobreconsumo de Advertencia (8.7A)',
    description: 'Fricción por falta de lubricación en riel. Dispara alerta de ADVERTENCIA.',
    icon: Zap,
    color: 'text-[#8C4400] bg-[#FFF3E8] border-[#FFCA99]',
  },
  {
    id: 'OVERHEAT_WARNING',
    name: 'Sobrecalentamiento de Bobinado (68°C)',
    description: 'Alza térmica tras ciclos continuos intensos. Dispara alerta de temperatura.',
    icon: Activity,
    color: 'text-[#8C4400] bg-[#FFE5CC]/50 border-[#FFCA99]',
  },
  {
    id: 'UNDERVOLTAGE_WARNING',
    name: 'Caída de Tensión (192V)',
    description: 'Fluctuación en la red de suministro eléctrico exterior.',
    icon: Zap,
    color: 'text-[#593412] bg-[#FFE5CC]/60 border-[#FFCA99]',
  },
  {
    id: 'OBSTACLE_DETECTED',
    name: 'Fotocélula de Seguridad Interrumpida',
    description: 'Vehículo o persona interrumpió el haz óptico de seguridad.',
    icon: AlertOctagon,
    color: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  {
    id: 'HEARTBEAT',
    name: 'Latido Keepalive (Heartbeat)',
    description: 'Actualiza última conexión y firmware sin generar registros de falla.',
    icon: Heart,
    color: 'text-[#593412] bg-stone-100 border-stone-200',
  },
];

const DEMO_DEVICES = [
  { uid: 'ESP32-PORT-003', name: 'Nodo ESP32 Andén Norte (Nice Robus 600)' },
  { uid: 'ESP32-PORT-001', name: 'Nodo ESP32 Acceso Principal (FAAC 746)' },
  { uid: 'ESP32-PORT-002', name: 'Nodo ESP32 Carga Camiones (BFT Deimos)' },
  { uid: 'ESP32-PORT-004', name: 'Nodo ESP32 Subterráneo (Rossi DZ4)' },
];

export const DemoSimulatorModal: React.FC<DemoSimulatorModalProps> = ({ isOpen, onClose }) => {
  const [selectedDevice, setSelectedDevice] = useState(DEMO_DEVICES[0].uid);
  const [selectedScenario, setSelectedScenario] = useState(SCENARIOS[1].id);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSimulate = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await api.simulator.send(selectedDevice, selectedScenario);
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Error al ejecutar simulación');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Simulador de Telemetría ESP32 (Modo Demo / Dev)" maxWidth="2xl">
      <div className="space-y-5">
        <div className="p-3.5 bg-[#FFE5CC]/50 border border-[#FFCA99] rounded-xl text-xs text-[#593412] leading-relaxed">
          <p className="font-bold text-[#8C4400] mb-1">ℹ️ Arquitectura de Simulación Conforme al Contrato REST:</p>
          Este simulador transmite eventos directamente al servicio backend de ingestión REST que conectará al firmware real del ESP32 en producción (evaluando deduplicación, reglas de umbrales y notificaciones en tiempo real).
        </div>

        {/* Device selector */}
        <div>
          <label className="block text-xs font-bold text-[#593412] uppercase tracking-wider mb-2">
            1. Seleccionar Nodo Emisor ESP32
          </label>
          <select
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-[#EFE2D6] rounded-xl text-xs text-[#593412] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/20 focus:border-[#8C4400]"
          >
            {DEMO_DEVICES.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.uid} — {d.name}
              </option>
            ))}
          </select>
        </div>

        {/* Scenarios */}
        <div>
          <label className="block text-xs font-bold text-[#593412] uppercase tracking-wider mb-2">
            2. Seleccionar Evento / Escenario Operativo
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            {SCENARIOS.map((sc) => {
              const Icon = sc.icon;
              const isSelected = selectedScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedScenario(sc.id)}
                  className={`text-left p-3 rounded-xl border text-xs transition flex items-start space-x-2.5 ${
                    isSelected
                      ? 'border-[#8C4400] bg-[#FFE5CC]/40 ring-1 ring-[#8C4400]'
                      : 'border-[#EFE2D6] hover:border-[#FFCA99] bg-white'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg ${sc.color} mt-0.5 border`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[#593412]">{sc.name}</div>
                    <div className="text-[#8C7B70] text-[11px] mt-0.5 leading-snug">{sc.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Execution button */}
        <div className="pt-3 border-t border-[#EFE2D6] flex items-center justify-between">
          <div className="text-xs text-[#8C7B70]">
            Nodo seleccionado: <span className="font-mono font-bold text-[#8C4400]">{selectedDevice}</span>
          </div>
          <button
            onClick={handleSimulate}
            disabled={loading}
            className="inline-flex items-center px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Ingiriendo evento...
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                Transmitir Evento al Backend
              </>
            )}
          </button>
        </div>

        {/* Result Viewer */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
            <strong>Error:</strong> {error}
          </div>
        )}

        {result && (
          <div className="p-4 bg-[#593412] text-[#FFE5CC] font-mono text-xs rounded-xl overflow-x-auto border border-[#8C4400]/40">
            <div className="text-[#F2A761] text-[10px] uppercase font-sans mb-1 font-bold">
              Respuesta del Pipeline de Ingestión:
            </div>
            <pre className="text-xs">{JSON.stringify(result, null, 2)}</pre>
          </div>
        )}
      </div>
    </Modal>
  );
};
