import { useState, useEffect, useRef, useCallback } from 'react';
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
  platform?: string;
  top_holder_percent?: number;
}

export const useRealtimeMonitor = (isActive: boolean, onNewToken?: TokenCallback) => {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [connected, setConnected] = useState(false);
  const [stats, setStats] = useState({ seenSignatures: 0, seenTokens: 0 });
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;
  const onNewTokenRef = useRef(onNewToken);
  
  // Keep callback ref up to date without causing reconnections
  useEffect(() => {
    onNewTokenRef.current = onNewToken;
  }, [onNewToken]);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('[useRealtimeMonitor] Already connected');
      return;
    }

    try {
      // Use the full WebSocket URL
      const wsUrl = `wss://sjiedjkmknzdmpwxqftw.supabase.co/functions/v1/realtime-monitor`;
      console.log('[useRealtimeMonitor] Connecting to:', wsUrl);
      
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        console.log('[useRealtimeMonitor] Connected successfully');
        setConnected(true);
        reconnectAttempts.current = 0;
        toast.success('Real-time monitoring connected', {
          description: 'Tracking new Solana tokens'
        });
      };

      wsRef.current.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'token_detected' && data.token) {
            console.log('[useRealtimeMonitor] New token:', data.token.symbol, data.token.contract);
            
            setTokens((prev) => {
              const exists = prev.some(t => t.contract === data.token.contract);
              if (!exists) {
                toast.info(`New token: ${data.token.symbol}`, {
                  description: `Liquidity: ${data.token.liquidity_sol.toFixed(2)} SOL | Risk: ${data.token.risk_score}`,
                  duration: 5000
                });
                
                // Trigger callback for automated sniping using ref
                if (onNewTokenRef.current) {
                  onNewTokenRef.current(data.token);
                }
                
                return [data.token, ...prev].slice(0, 30);
              }
              return prev;
            });
          } else if (data.type === 'heartbeat') {
            if (data.stats) {
              setStats(data.stats);
            }
          } else if (data.type === 'connected') {
            console.log('[useRealtimeMonitor] Server confirmed connection');
          } else if (data.type === 'error') {
            console.error('[useRealtimeMonitor] Server error:', data.message);
            toast.error('Monitoring error', { description: data.message });
          } else if (data.type === 'pong') {
            // Keep-alive response
          }
        } catch (error) {
          console.error('[useRealtimeMonitor] Error parsing message:', error);
        }
      };

      wsRef.current.onerror = (error) => {
        console.error('[useRealtimeMonitor] WebSocket error:', error);
      };

      wsRef.current.onclose = (event) => {
        console.log('[useRealtimeMonitor] Disconnected, code:', event.code, 'reason:', event.reason);
        setConnected(false);
        wsRef.current = null;
        
        // Attempt reconnect if still active
        if (isActive && reconnectAttempts.current < maxReconnectAttempts) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
          console.log(`[useRealtimeMonitor] Reconnecting in ${delay}ms (attempt ${reconnectAttempts.current + 1}/${maxReconnectAttempts})`);
          
          reconnectTimeoutRef.current = window.setTimeout(() => {
            reconnectAttempts.current++;
            connect();
          }, delay);
        } else if (reconnectAttempts.current >= maxReconnectAttempts) {
          toast.error('Connection lost', {
            description: 'Unable to reconnect to real-time monitor'
          });
        }
      };
    } catch (error) {
      console.error('[useRealtimeMonitor] Connection error:', error);
      toast.error('Failed to start real-time monitoring');
    }
  }, [isActive]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close(1000, 'User stopped monitoring');
      wsRef.current = null;
    }
    setConnected(false);
    reconnectAttempts.current = 0;
  }, []);

  const sendMessage = useCallback((message: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  useEffect(() => {
    if (isActive) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isActive, connect, disconnect]);

  // Send periodic ping to keep connection alive
  useEffect(() => {
    if (!connected) return;
    
    const pingInterval = setInterval(() => {
      sendMessage({ type: 'ping' });
    }, 30000);
    
    return () => clearInterval(pingInterval);
  }, [connected, sendMessage]);

  return { tokens, connected, stats, sendMessage };
};
