'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Policy, Claim, TreasurySummary } from '@/lib/types/hyperion';

export type WSConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

/** Server-push lifecycle events from the backend WebSocket */
export interface WSLifecycleEvent {
  type: string;
  policy_id?: string;
  claim_id?: string;
  payout_amount?: number;
  refund_amount?: number;
  reason?: string;
  timestamp?: number;
  [key: string]: unknown;
}

export interface UseWebSocketOptions {
  url?: string;
  autoConnect?: boolean;
  onMessage?: (data: any) => void;
  /** Called for push lifecycle events (POLICY_CREATED, CLAIM_APPROVED, etc.) */
  onLifecycleEvent?: (event: WSLifecycleEvent) => void;
}

const LIFECYCLE_EVENT_TYPES = new Set([
  'POLICY_CREATED', 'POLICY_CANCELLED',
  'CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'CLAIM_DISPUTED',
]);

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const wsUrl = options.url || (
    typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname}:8000/ws/dashboard`
      : 'ws://localhost:8000/ws/dashboard'
  );

  const [connectionStatus, setConnectionStatus] = useState<WSConnectionStatus>('disconnected');
  const [lastMessage, setLastMessage] = useState<any>(null);
  const [weatherData, setWeatherData] = useState<any>(null);
  const [oracleStatus, setOracleStatus] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [telemetry, setTelemetry] = useState<{ cache?: any; pipeline?: any } | null>(null);
  const [lifecycleEvents, setLifecycleEvents] = useState<WSLifecycleEvent[]>([]);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttempts = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  // Stable ref for callbacks to avoid re-creating connect
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('connected');
        reconnectAttempts.current = 0;

        // Start ping heartbeat
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        if (event.data === 'pong') return;

        try {
          const parsed = JSON.parse(event.data);
          setLastMessage(parsed);

          // Route by message type
          switch (parsed.type) {
            case 'WEATHER_UPDATE':
              setWeatherData(parsed.data);
              break;

            case 'INITIAL_STATE':
              setOracleStatus({
                status: parsed.oracle_status,
                oracle_vk: parsed.oracle_vk,
                timestamp: parsed.timestamp,
              });
              if (parsed.cache_stats || parsed.pipeline_stats) {
                setTelemetry({ cache: parsed.cache_stats, pipeline: parsed.pipeline_stats });
              }
              break;

            case 'TELEMETRY_SNAPSHOT':
              setTelemetry({ cache: parsed.cache, pipeline: parsed.pipeline });
              break;

            case 'ORACLE_TRIGGER':
            case 'ALERT':
              setAlerts((prev) => [parsed, ...prev.slice(0, 19)]);
              break;

            default:
              // Lifecycle push events from policies/claims routers
              if (LIFECYCLE_EVENT_TYPES.has(parsed.type)) {
                const evt: WSLifecycleEvent = parsed;
                setLifecycleEvents((prev) => [evt, ...prev.slice(0, 49)]);
                optionsRef.current.onLifecycleEvent?.(evt);
              }
              break;
          }

          optionsRef.current.onMessage?.(parsed);
        } catch {
          // Non-JSON message
          setLastMessage(event.data);
        }
      };

      ws.onerror = () => {
        // Handled in onclose
      };

      ws.onclose = () => {
        setConnectionStatus('reconnecting');
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);

        // Exponential backoff: min 1s, max 15s
        const backoffDelay = Math.min(1000 * Math.pow(1.5, reconnectAttempts.current), 15000);
        reconnectAttempts.current += 1;

        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, backoffDelay);
      };
    } catch {
      setConnectionStatus('disconnected');
    }
  }, [wsUrl]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    setConnectionStatus('disconnected');
  }, []);

  const sendMessage = useCallback((msg: any) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
  }, []);

  const pollWeather = useCallback((lat: number = 25.76, lon: number = -80.19) => {
    sendMessage({ type: 'POLL_WEATHER', lat, lon });
  }, [sendMessage]);

  const requestTelemetry = useCallback(() => {
    sendMessage({ type: 'GET_TELEMETRY' });
  }, [sendMessage]);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    connectionStatus,
    isConnected: connectionStatus === 'connected',
    lastMessage,
    weatherData,
    oracleStatus,
    alerts,
    telemetry,
    lifecycleEvents,
    sendMessage,
    pollWeather,
    requestTelemetry,
    reconnect: connect,
    disconnect,
  };
}

export default useWebSocket;
