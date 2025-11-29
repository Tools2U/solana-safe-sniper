import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Settings, Activity, Eye, Zap, AlertTriangle, TrendingUp, LogOut } from "lucide-react";
import { ConfigPanel } from "@/components/ConfigPanel";
import { TokenMonitor } from "@/components/TokenMonitor";
import { WalletTracker } from "@/components/WalletTracker";
import { ActivityLog } from "@/components/ActivityLog";
import { SystemStatus } from "@/components/SystemStatus";
import { WalletConnect } from "@/components/WalletConnect";
import { PositionsDashboard } from "@/components/PositionsDashboard";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const Index = () => {
  const { user, loading, signOut } = useAuth();
  const [showConfig, setShowConfig] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [config, setConfig] = useState<any>(null);

  // Load active config
  useEffect(() => {
    const loadConfig = async () => {
      if (!user?.id) return;
      
      const { data } = await supabase
        .from('snipe_configs')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();
      
      if (data) setConfig(data);
    };
    
    loadConfig();
  }, [user?.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Zap className="w-12 h-12 text-primary mx-auto mb-4 animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      {/* Header */}
      <header className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Zap className="w-8 h-8 text-primary" />
              <div className="absolute inset-0 blur-lg bg-primary/30" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                SolaSnipe
              </h1>
              <p className="text-xs text-muted-foreground font-mono">v1.0.0 | Solana Sniper Bot</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <Badge variant={isActive ? "default" : "secondary"} className="glow-border">
              {isActive ? "ACTIVE" : "STANDBY"}
            </Badge>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setShowConfig(!showConfig)}
              className="glow-border"
            >
              <Settings className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={signOut}
              className="glow-border"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* System Status Bar */}
        <SystemStatus isActive={isActive} />
      </header>

      {/* Config Panel */}
      {showConfig && (
        <div className="mb-6 data-stream">
          <ConfigPanel 
            userId={user?.id || ""}
            onClose={() => setShowConfig(false)} 
            onStart={() => setIsActive(true)} 
          />
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {/* Token Monitor - Takes 2 columns on large screens */}
        <div className="lg:col-span-2 space-y-4">
          <TokenMonitor isActive={isActive} userId={user?.id || ""} />
          <PositionsDashboard 
            userId={user?.id || ""} 
            config={config ? {
              stop_loss_percent: config.stop_loss_percent,
              take_profit_percent: config.take_profit_percent
            } : null}
          />
        </div>

        {/* Right Sidebar */}
        <div className="space-y-4">
          <WalletConnect />
          <WalletTracker isActive={isActive} userId={user?.id || ""} />
        </div>
      </div>

      {/* Activity Log - Full Width */}
      <ActivityLog isActive={isActive} userId={user?.id || ""} />

      {/* Quick Stats Footer */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Tokens Scanned</span>
          </div>
          <p className="text-2xl font-bold font-mono text-primary">1,247</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Eye className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Wallets Tracked</span>
          </div>
          <p className="text-2xl font-bold font-mono text-primary">8</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-success" />
            <span className="text-xs text-muted-foreground">Success Rate</span>
          </div>
          <p className="text-2xl font-bold font-mono text-success">78.3%</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-warning" />
            <span className="text-xs text-muted-foreground">Risk Alerts</span>
          </div>
          <p className="text-2xl font-bold font-mono text-warning">3</p>
        </Card>
      </div>
    </div>
  );
};

export default Index;
