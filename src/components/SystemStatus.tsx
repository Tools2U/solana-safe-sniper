import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wifi, Database, Activity } from "lucide-react";

interface SystemStatusProps {
  isActive: boolean;
}

export const SystemStatus = ({ isActive }: SystemStatusProps) => {
  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Wifi className={`w-4 h-4 ${isActive ? "text-success" : "text-muted-foreground"}`} />
            <div className="text-sm">
              <span className="text-muted-foreground">Network:</span>
              <span className="ml-2 font-mono text-foreground">
                {isActive ? "Mainnet-Beta" : "Disconnected"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Database className={`w-4 h-4 ${isActive ? "text-success" : "text-muted-foreground"}`} />
            <div className="text-sm">
              <span className="text-muted-foreground">RPC:</span>
              <span className="ml-2 font-mono text-foreground">
                {isActive ? "Connected" : "Standby"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Activity className={`w-4 h-4 ${isActive ? "text-primary pulse-glow" : "text-muted-foreground"}`} />
            <div className="text-sm">
              <span className="text-muted-foreground">Latency:</span>
              <span className="ml-2 font-mono text-success">
                {isActive ? "~42ms" : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="outline" className="font-mono text-xs">
            Block: 234,567,890
          </Badge>
          <Badge variant="outline" className="font-mono text-xs">
            TPS: 3,429
          </Badge>
        </div>
      </div>
    </Card>
  );
};
