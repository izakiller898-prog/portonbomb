import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, isSupabaseFrontendConfigured } from '../lib/supabase';
import { useAuth } from './AuthContext';

export interface AlertNotification {
  id: string;
  alert_type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
  created_at: string;
  gate_name?: string;
}

export interface LiveTelemetry {
  id: number | string;
  gate_id: string | null;
  device_id: string;
  event_code: string;
  voltage: number | null;
  current: number | null;
  temperature: number | null;
  received_at: string;
}

interface RealtimeContextType {
  isConnected: boolean;
  status: 'connected' | 'connecting' | 'disconnected';
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  recentNotification: AlertNotification | null;
  clearNotification: () => void;
  lastTelemetry: LiveTelemetry | null;
  telemetryCount: number;
}

const RealtimeContext = createContext<RealtimeContextType | undefined>(undefined);

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected');
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    return localStorage.getItem('realtime_sound_enabled') === 'true';
  });
  const [recentNotification, setRecentNotification] = useState<AlertNotification | null>(null);
  const [lastTelemetry, setLastTelemetry] = useState<LiveTelemetry | null>(null);
  const [telemetryCount, setTelemetryCount] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Web Audio synthesizer for alert beep (doesn't require external audio file)
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      (window as any).__audioCtx = audioCtx;
    } catch (e) {
      // AudioContext not supported
    }
  }, []);

  const playBeep = (severity: string) => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = (window as any).__audioCtx || new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (severity === 'CRITICAL') {
        // High pitched double beep
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1200, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.35);
      } else {
        // Soft chime for warning/info
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.25);
      }
    } catch (err) {
      console.warn('Audio playback restricted:', err);
    }
  };

  const setSoundEnabled = (enabled: boolean) => {
    setSoundEnabledState(enabled);
    localStorage.setItem('realtime_sound_enabled', enabled ? 'true' : 'false');
  };

  useEffect(() => {
    if (!user) {
      setStatus('disconnected');
      return;
    }

    if (!isSupabaseFrontendConfigured()) {
      // In demo mode, simulate live connection
      setStatus('connected');
      return;
    }

    setStatus('connecting');

    // Subscribe to Postgres Changes on 'alerts' table
    const channel = supabase
      .channel(`company-monitoring-${user.company_id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'alerts',
          filter: `company_id=eq.${user.company_id}`,
        },
        (payload) => {
          // Invalidate React Query caches to trigger immediate re-fetch
          queryClient.invalidateQueries({ queryKey: ['alerts'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
          queryClient.invalidateQueries({ queryKey: ['gates'] });

          if (payload.eventType === 'INSERT') {
            const newAlert = payload.new as any;
            const notif: AlertNotification = {
              id: newAlert.id,
              alert_type: newAlert.alert_type,
              severity: newAlert.severity,
              message: newAlert.message,
              created_at: newAlert.created_at,
            };
            setRecentNotification(notif);
            playBeep(newAlert.severity);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'telemetry',
          filter: `company_id=eq.${user.company_id}`,
        },
        (payload) => {
          const row = payload.new as any;
          setLastTelemetry({
            id: row.id,
            gate_id: row.gate_id ?? null,
            device_id: row.device_id,
            event_code: row.event_code ?? 'OK',
            voltage: row.voltage === null || row.voltage === undefined ? null : Number(row.voltage),
            current: row.current === null || row.current === undefined ? null : Number(row.current),
            temperature: row.temperature === null || row.temperature === undefined ? null : Number(row.temperature),
            received_at: row.received_at,
          });
          setTelemetryCount((n) => n + 1);
          queryClient.invalidateQueries({ queryKey: ['telemetry'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'devices',
          filter: `company_id=eq.${user.company_id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['devices'] });
          queryClient.invalidateQueries({ queryKey: ['gates'] });
        }
      )
      .subscribe((subscribeStatus) => {
        if (subscribeStatus === 'SUBSCRIBED') {
          setStatus('connected');
          // Re-fetch database state upon successful connection / reconnection
          queryClient.invalidateQueries();
        } else if (subscribeStatus === 'CLOSED' || subscribeStatus === 'TIMED_OUT') {
          setStatus('disconnected');
        } else {
          setStatus('connecting');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient, soundEnabled]);

  const clearNotification = () => {
    setRecentNotification(null);
  };

  return (
    <RealtimeContext.Provider
      value={{
        isConnected: status === 'connected',
        status,
        soundEnabled,
        setSoundEnabled,
        recentNotification,
        clearNotification,
        lastTelemetry,
        telemetryCount,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error('useRealtime debe utilizarse dentro de un RealtimeProvider');
  }
  return context;
};

