import React, { useEffect } from 'react';
import { useRealtime } from '../../context/RealtimeContext';
import { AlertOctagon, AlertTriangle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Toast: React.FC = () => {
  const { recentNotification, clearNotification } = useRealtime();
  const navigate = useNavigate();

  useEffect(() => {
    if (recentNotification) {
      const timer = setTimeout(() => {
        clearNotification();
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [recentNotification, clearNotification]);

  if (!recentNotification) return null;

  const isCritical = recentNotification.severity === 'CRITICAL';

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-md w-full animate-in slide-in-from-bottom-5 duration-200">
      <div
        className={`rounded-2xl shadow-elevated border p-4 flex items-start space-x-3 text-white ${
          isCritical
            ? 'bg-gradient-to-r from-red-700 to-red-800 border-red-600'
            : 'bg-gradient-to-r from-[#8C4400] to-[#593412] border-[#F2A761]'
        }`}
      >
        <div className="p-2 rounded-xl bg-white/15">
          {isCritical ? (
            <AlertOctagon className="w-5 h-5 text-white" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-[#FFE5CC]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider bg-black/25 px-2 py-0.5 rounded-full text-[#FFE5CC]">
              {recentNotification.alert_type}
            </span>
            <span className="text-[10px] text-[#FFE5CC]/80 font-medium">En tiempo real</span>
          </div>
          <p className="text-xs font-semibold mt-1.5 leading-snug text-white">
            {recentNotification.message}
          </p>
          <div className="mt-3 flex space-x-2">
            <button
              onClick={() => {
                clearNotification();
                navigate(`/alerts/${recentNotification.id}`);
              }}
              className="text-xs font-bold px-3 py-1.5 bg-[#FFE5CC] text-[#593412] rounded-lg hover:bg-white transition shadow-sm"
            >
              Ver Detalle y Atender
            </button>
            <button
              onClick={clearNotification}
              className="text-xs px-2.5 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg transition text-white/90"
            >
              Descartar
            </button>
          </div>
        </div>
        <button
          onClick={clearNotification}
          className="text-white/70 hover:text-white p-1 rounded-lg"
          aria-label="Cerrar notificación"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
