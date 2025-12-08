import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Settings, Activity, Eye, Zap, AlertTriangle, TrendingUp, LogOut, History, BarChart3 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ConfigPanel } from "@/components/ConfigPanel";
import { TokenMonitor } from "@/components/TokenMonitor";
import { WalletTracker } from "@/components/WalletTracker";
import { ActivityLog } from "@/components/ActivityLog";
import { SystemStatus } from "@/components/SystemStatus";
import { WalletConnect } from "@/components/WalletConnect";
import { PositionsDashboard } from "@/components/PositionsDashboard";
import { TradeHistory } from "@/components/TradeHistory";
import { PortfolioAnalytics } from "@/components/PortfolioAnalytics";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

interface DashboardStats {
  tokensScanned: number;
  walletsTracked: number;
  successRate: number;
  riskAlerts: number;
}

const Index = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [showConfig, setShowConfig] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [config, setConfig] = useState<any>(null);
  const [stats, setStats] = useState<DashboardStats>({
    tokensScanned: 0,
    walletsTracked: 0,
    successRate: 0,
    riskAlerts: 0
  });

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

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

  // Load dashboard stats
  useEffect(() => {
    const loadStats = async () => {
      if (!user?.id) return;
      
      try {
        // Get tracked wallets count
        const { count: walletsCount } = await supabase
          .from('tracked_wallets')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_active', true);

        // Get trade history for success rate
        const { data: trades } = await supabase
          .from('trade_history')
          .select('status')
          .eq('user_id', user.id);

        const totalTrades = trades?.length || 0;
        const successfulTrades = trades?.filter(t => t.status === 'success').length || 0;
        const failedTrades = trades?.filter(t => t.status === 'failed').length || 0;
        const successRate = totalTrades > 0 ? (successfulTrades / totalTrades) * 100 : 0;

        setStats({
          tokensScanned: totalTrades,
          walletsTracked: walletsCount || 0,
          successRate,
          riskAlerts: failedTrades
        });
      } catch (error) {
        console.error('Error loading stats:', error);
      }
    };

    loadStats();

    // Subscribe to trade updates
    const channel = supabase
      .channel('stats-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trade_history',
          filter: `user_id=eq.${user?.id}`
        },
        () => loadStats()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  // Loading is handled by ProtectedRoute wrapper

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
              onClick={handleSignOut}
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

      {/* Main Content Tabs */}
      <Tabs defaultValue="monitor" className="mb-4">
        <TabsList className="mb-4">
          <TabsTrigger value="monitor" className="gap-2">
            <Activity className="w-4 h-4" />
            Monitor
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2">
            <BarChart3 className="w-4 h-4" />
            Analytics
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <History className="w-4 h-4" />
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="monitor">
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
        </TabsContent>

        <TabsContent value="analytics">
          <PortfolioAnalytics userId={user?.id || ""} />
        </TabsContent>

        <TabsContent value="history">
          <TradeHistory userId={user?.id || ""} />
        </TabsContent>
      </Tabs>

      {/* Quick Stats Footer */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Total Trades</span>
          </div>
          <p className="text-2xl font-bold font-mono text-primary">{stats.tokensScanned.toLocaleString()}</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Eye className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Wallets Tracked</span>
          </div>
          <p className="text-2xl font-bold font-mono text-primary">{stats.walletsTracked}</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-success" />
            <span className="text-xs text-muted-foreground">Success Rate</span>
          </div>
          <p className="text-2xl font-bold font-mono text-success">{stats.successRate.toFixed(1)}%</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-warning" />
            <span className="text-xs text-muted-foreground">Failed Trades</span>
          </div>
          <p className="text-2xl font-bold font-mono text-warning">{stats.riskAlerts}</p>
        </Card>
      </div>
    </div>
  );
};

export default Index;
