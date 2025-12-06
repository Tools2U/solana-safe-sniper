import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wifi, Database, Activity, WifiOff } from "lucide-react";
import { useState, useEffect } from "react";

interface SystemStatusProps {
  isActive: boolean;
}

export const SystemStatus = ({ isActive }: SystemStatusProps) => {
  const [latency, setLatency] = useState<number | null>(null);
  const [rpcConnected, setRpcConnected] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!isActive) {
      setLatency(null);
      setRpcConnected(false);
      return;
    }

    const checkConnection = async () => {
      setChecking(true);
      const start = Date.now();
      
      try {
        const response = await fetch('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getHealth'
          })
        });

        if (response.ok) {
          setLatency(Date.now() - start);
          setRpcConnected(true);
        } else {
          setRpcConnected(false);
        }
      } catch {
        setRpcConnected(false);
        setLatency(null);
      } finally {
        setChecking(false);
      }
    };

    checkConnection();
    const interval = setInterval(checkConnection, 30000);
    
    return () => clearInterval(interval);
  }, [isActive]);

  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            {rpcConnected ? (
              <Wifi className="w-4 h-4 text-success" />
            ) : (
              <WifiOff className="w-4 h-4 text-muted-foreground" />
            )}
            <div className="text-sm">
              <span className="text-muted-foreground">Network:</span>
              <span className="ml-2 font-mono text-foreground">
                {isActive ? "Mainnet-Beta" : "Disconnected"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Database className={`w-4 h-4 ${rpcConnected ? "text-success" : "text-muted-foreground"}`} />
            <div className="text-sm">
              <span className="text-muted-foreground">RPC:</span>
              <span className={`ml-2 font-mono ${rpcConnected ? 'text-success' : 'text-foreground'}`}>
                {checking ? 'Checking...' : rpcConnected ? "Connected" : isActive ? "Error" : "Standby"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Activity className={`w-4 h-4 ${rpcConnected ? "text-primary pulse-glow" : "text-muted-foreground"}`} />
            <div className="text-sm">
              <span className="text-muted-foreground">Latency:</span>
              <span className={`ml-2 font-mono ${latency && latency < 100 ? 'text-success' : latency ? 'text-warning' : 'text-muted-foreground'}`}>
                {latency ? `~${latency}ms` : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge 
            variant={rpcConnected ? "default" : "secondary"} 
            className="font-mono text-xs"
          >
            {rpcConnected ? "● LIVE" : "○ OFFLINE"}
          </Badge>
        </div>
      </div>
    </Card>
  );
};
