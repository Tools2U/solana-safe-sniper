import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ExternalLink, TrendingUp, AlertCircle, CheckCircle, XCircle } from "lucide-react";
import { toast } from "sonner";

interface TokenMonitorProps {
  isActive: boolean;
  userId: string;
}

const mockTokens = [
  {
    symbol: "PEPE2",
    contract: "7xKXt...9k3P",
    liquidity: 8.5,
    holders: 23,
    risk: "low",
    status: "safe",
    age: "2m ago"
  },
  {
    symbol: "DOGE3",
    contract: "9mNq2...4h8X",
    liquidity: 45.2,
    holders: 156,
    risk: "medium",
    status: "safe",
    age: "5m ago"
  },
  {
    symbol: "MOON",
    contract: "3kLp8...7n2M",
    liquidity: 2.1,
    holders: 8,
    risk: "high",
    status: "risky",
    age: "8m ago"
  },
  {
    symbol: "SAFEMOON",
    contract: "5hQr9...1m4K",
    liquidity: 0.5,
    holders: 2,
    risk: "critical",
    status: "blocked",
    age: "12m ago"
  }
];

export const TokenMonitor = ({ isActive, userId }: TokenMonitorProps) => {
  const handleSnipe = (symbol: string) => {
    toast.success(`Executing entry for ${symbol}`, {
      description: "Transaction submitted to blockchain...",
    });
  };

  const getRiskBadge = (risk: string) => {
    const variants: Record<string, { variant: any; className: string }> = {
      low: { variant: "outline", className: "text-success border-success" },
      medium: { variant: "outline", className: "text-warning border-warning" },
      high: { variant: "outline", className: "text-destructive border-destructive" },
      critical: { variant: "destructive", className: "" }
    };
    
    const config = variants[risk] || variants.medium;
    return (
      <Badge variant={config.variant as any} className={config.className}>
        {risk.toUpperCase()}
      </Badge>
    );
  };

  const getStatusIcon = (status: string) => {
    switch(status) {
      case "safe":
        return <CheckCircle className="w-4 h-4 text-success" />;
      case "risky":
        return <AlertCircle className="w-4 h-4 text-warning" />;
      case "blocked":
        return <XCircle className="w-4 h-4 text-destructive" />;
      default:
        return null;
    }
  };

  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Token Monitor</h3>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          {isActive ? "LIVE FEED" : "PAUSED"}
        </Badge>
      </div>

      <ScrollArea className="h-[400px] pr-4">
        <div className="space-y-3">
          {!isActive ? (
            <div className="flex items-center justify-center h-[350px] text-center">
              <div>
                <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">Configure and start SolaSnipe to begin monitoring</p>
              </div>
            </div>
          ) : (
            mockTokens.map((token, idx) => (
              <div
                key={idx}
                className="p-4 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all data-stream"
                style={{ animationDelay: `${idx * 0.1}s` }}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {getStatusIcon(token.status)}
                      <span className="font-bold text-lg">{token.symbol}</span>
                      {getRiskBadge(token.risk)}
                    </div>
                    <p className="text-xs text-muted-foreground font-mono">{token.contract}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{token.age}</span>
                </div>

                <div className="grid grid-cols-3 gap-4 mb-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Liquidity</p>
                    <p className="font-mono font-bold text-primary">{token.liquidity} SOL</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Holders</p>
                    <p className="font-mono font-bold">{token.holders}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Status</p>
                    <p className="font-mono font-bold capitalize">{token.status}</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button 
                    size="sm" 
                    className="flex-1 glow-primary"
                    onClick={() => handleSnipe(token.symbol)}
                    disabled={token.status === "blocked"}
                  >
                    Execute Entry
                  </Button>
                  <Button size="sm" variant="outline" className="glow-border">
                    <ExternalLink className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </Card>
  );
};
