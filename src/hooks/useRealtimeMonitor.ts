import { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';

type TokenCallback = (token: Token) => void;

interface Token {
  contract: string;
  symbol: string;
  name: string;
  liquidity_sol: number;
  holder_count: number;
  risk_score: number;
  created_at: string;
  signature?: string;
}

export const useRealtimeMonitor = (isActive: boolean, onNewToken?: TokenCallback) => {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (isActive) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isActive]);

  const connect = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const wsUrl = `wss://sjiedjkmknzdmpwxqftw.supabase.co/functions/v1/realtime-monitor`;
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        console.log('[useRealtimeMonitor] Connected');
        setConnected(true);
        toast.success('Real-time monitoring connected');
      };

      wsRef.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'token_detected') {
            setTokens((prev) => {
              const exists = prev.some(t => t.contract === data.token.contract);
              if (!exists) {
                toast.info(`New token detected: ${data.token.symbol}`);
                
                // Trigger callback for automated sniping
                if (onNewToken) {
                  onNewToken(data.token);
                }
                
                return [data.token, ...prev].slice(0, 20);
              }
              return prev;
            });
          } else if (data.type === 'heartbeat') {
            console.log('[useRealtimeMonitor] Heartbeat received');
          }
        } catch (error) {
          console.error('[useRealtimeMonitor] Error parsing message:', error);
        }
      };

      wsRef.current.onerror = (error) => {
        console.error('[useRealtimeMonitor] WebSocket error:', error);
        toast.error('Real-time connection error');
      };

      wsRef.current.onclose = () => {
        console.log('[useRealtimeMonitor] Disconnected');
        setConnected(false);
        
        // Attempt reconnect if still active
        if (isActive) {
          reconnectTimeoutRef.current = window.setTimeout(() => {
            console.log('[useRealtimeMonitor] Attempting reconnect...');
            connect();
          }, 5000);
        }
      };
    } catch (error) {
      console.error('[useRealtimeMonitor] Connection error:', error);
      toast.error('Failed to start real-time monitoring');
    }
  };

  const disconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnected(false);
  };

  return { tokens, connected };
};
