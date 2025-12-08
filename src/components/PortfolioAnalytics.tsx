import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Activity,
  BarChart3,
  PieChart as PieChartIcon,
  RefreshCw,
  Calendar,
  Wallet,
  Target,
  Zap
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface PortfolioAnalyticsProps {
  userId: string;
}

interface TradeData {
  id: string;
  created_at: string;
  token_symbol: string;
  token_contract: string;
  action: string;
  amount_sol: number | null;
  status: string;
  details: string | null;
}

interface DailyPnL {
  date: string;
  pnl: number;
  cumulativePnl: number;
  trades: number;
  volume: number;
}

interface TokenPerformance {
  symbol: string;
  pnl: number;
  trades: number;
  winRate: number;
}

type TimeRange = '7d' | '30d' | '90d' | 'all';

const CHART_COLORS = {
  primary: 'hsl(188, 100%, 50%)',
  success: 'hsl(142, 76%, 45%)',
  destructive: 'hsl(0, 72%, 51%)',
  warning: 'hsl(45, 93%, 47%)',
  muted: 'hsl(220, 15%, 40%)'
};

export const PortfolioAnalytics = ({ userId }: PortfolioAnalyticsProps) => {
  const [trades, setTrades] = useState<TradeData[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [dailyPnL, setDailyPnL] = useState<DailyPnL[]>([]);
  const [tokenPerformance, setTokenPerformance] = useState<TokenPerformance[]>([]);
  const [stats, setStats] = useState({
    totalPnL: 0,
    totalVolume: 0,
    totalTrades: 0,
    winRate: 0,
    avgTradeSize: 0,
    bestTrade: 0,
    worstTrade: 0
  });

  const loadTrades = useCallback(async () => {
    if (!userId) return;
    
    setLoading(true);
    try {
      let query = supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      // Apply time filter
      if (timeRange !== 'all') {
        const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        query = query.gte('created_at', startDate.toISOString());
      }

      const { data, error } = await query;

      if (error) throw error;
      setTrades(data || []);
      processTradeData(data || []);
    } catch (error) {
      console.error('Error loading trades:', error);
      toast.error('Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  }, [userId, timeRange]);

  const processTradeData = (tradeData: TradeData[]) => {
    if (tradeData.length === 0) {
      setDailyPnL([]);
      setTokenPerformance([]);
      setStats({
        totalPnL: 0,
        totalVolume: 0,
        totalTrades: 0,
        winRate: 0,
        avgTradeSize: 0,
        bestTrade: 0,
        worstTrade: 0
      });
      return;
    }

    // Calculate daily P&L
    const dailyMap = new Map<string, { pnl: number; trades: number; volume: number }>();
    const tokenMap = new Map<string, { buys: number; sells: number; buyVolume: number; sellVolume: number }>();

    let cumulativePnl = 0;
    let totalVolume = 0;
    let completedTrades = 0;
    let profitableTrades = 0;
    const tradePnLs: number[] = [];

    for (const trade of tradeData) {
      if (trade.status !== 'success' && trade.status !== 'completed') continue;
      
      const date = new Date(trade.created_at).toISOString().split('T')[0];
      const amount = trade.amount_sol || 0;
      
      // Track volume
      totalVolume += amount;
      
      // Daily aggregation
      if (!dailyMap.has(date)) {
        dailyMap.set(date, { pnl: 0, trades: 0, volume: 0 });
      }
      const daily = dailyMap.get(date)!;
      daily.trades++;
      daily.volume += amount;

      // Token aggregation
      if (!tokenMap.has(trade.token_symbol)) {
        tokenMap.set(trade.token_symbol, { buys: 0, sells: 0, buyVolume: 0, sellVolume: 0 });
      }
      const token = tokenMap.get(trade.token_symbol)!;
      
      if (trade.action === 'buy') {
        token.buys++;
        token.buyVolume += amount;
        daily.pnl -= amount; // Buying costs SOL
      } else if (trade.action === 'sell') {
        token.sells++;
        token.sellVolume += amount;
        daily.pnl += amount; // Selling gains SOL
        
        // Calculate trade P&L if we have details
        let tradePnL = 0;
        if (trade.details) {
          try {
            const details = JSON.parse(trade.details);
            if (details.percent_change) {
              const pctChange = parseFloat(details.percent_change);
              tradePnL = (pctChange / 100) * amount;
              tradePnLs.push(tradePnL);
              if (tradePnL > 0) profitableTrades++;
              completedTrades++;
            }
          } catch (e) {
            // Ignore parsing errors
          }
        }
      }
    }

    // Build daily P&L array with cumulative
    const dailyArray: DailyPnL[] = [];
    let runningPnL = 0;
    
    const sortedDates = Array.from(dailyMap.keys()).sort();
    for (const date of sortedDates) {
      const data = dailyMap.get(date)!;
      runningPnL += data.pnl;
      dailyArray.push({
        date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        pnl: Math.round(data.pnl * 10000) / 10000,
        cumulativePnl: Math.round(runningPnL * 10000) / 10000,
        trades: data.trades,
        volume: Math.round(data.volume * 10000) / 10000
      });
    }
    cumulativePnl = runningPnL;

    // Build token performance
    const tokenPerf: TokenPerformance[] = [];
    for (const [symbol, data] of tokenMap.entries()) {
      const pnl = data.sellVolume - data.buyVolume;
      const totalTrades = data.buys + data.sells;
      // Win rate is based on if sells > buys (simplified)
      const winRate = data.sells > 0 && data.sellVolume > data.buyVolume ? 100 : 0;
      
      tokenPerf.push({
        symbol,
        pnl: Math.round(pnl * 10000) / 10000,
        trades: totalTrades,
        winRate
      });
    }
    
    // Sort by P&L
    tokenPerf.sort((a, b) => b.pnl - a.pnl);

    // Calculate stats
    const avgTradeSize = tradeData.length > 0 ? totalVolume / tradeData.length : 0;
    const winRate = completedTrades > 0 ? (profitableTrades / completedTrades) * 100 : 0;
    const bestTrade = tradePnLs.length > 0 ? Math.max(...tradePnLs) : 0;
    const worstTrade = tradePnLs.length > 0 ? Math.min(...tradePnLs) : 0;

    setDailyPnL(dailyArray);
    setTokenPerformance(tokenPerf.slice(0, 10)); // Top 10
    setStats({
      totalPnL: cumulativePnl,
      totalVolume,
      totalTrades: tradeData.length,
      winRate,
      avgTradeSize,
      bestTrade,
      worstTrade
    });
  };

  useEffect(() => {
    loadTrades();
  }, [loadTrades]);

  // Subscribe to trade updates
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel('analytics-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trade_history',
          filter: `user_id=eq.${userId}`
        },
        () => {
          loadTrades();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadTrades]);

  const pieData = tokenPerformance
    .filter(t => t.trades > 0)
    .slice(0, 5)
    .map((token, idx) => ({
      name: token.symbol,
      value: Math.abs(token.trades),
      fill: [CHART_COLORS.primary, CHART_COLORS.success, CHART_COLORS.warning, CHART_COLORS.destructive, CHART_COLORS.muted][idx % 5]
    }));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Portfolio Analytics</h3>
        </div>
        <div className="flex items-center gap-2">
          <Select value={timeRange} onValueChange={(v) => setTimeRange(v as TimeRange)}>
            <SelectTrigger className="w-[120px] h-8">
              <Calendar className="w-4 h-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">7 Days</SelectItem>
              <SelectItem value="30d">30 Days</SelectItem>
              <SelectItem value="90d">90 Days</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>
          <Button size="icon" variant="ghost" onClick={loadTrades} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            {stats.totalPnL >= 0 ? (
              <TrendingUp className="w-4 h-4 text-success" />
            ) : (
              <TrendingDown className="w-4 h-4 text-destructive" />
            )}
            <span className="text-xs text-muted-foreground">Total P&L</span>
          </div>
          <p className={`text-xl font-bold font-mono ${stats.totalPnL >= 0 ? 'text-success' : 'text-destructive'}`}>
            {stats.totalPnL >= 0 ? '+' : ''}{stats.totalPnL.toFixed(4)} SOL
          </p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Total Trades</span>
          </div>
          <p className="text-xl font-bold font-mono text-primary">{stats.totalTrades}</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Target className="w-4 h-4 text-success" />
            <span className="text-xs text-muted-foreground">Win Rate</span>
          </div>
          <p className="text-xl font-bold font-mono text-success">{stats.winRate.toFixed(1)}%</p>
        </Card>

        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">Volume</span>
          </div>
          <p className="text-xl font-bold font-mono text-primary">{stats.totalVolume.toFixed(2)} SOL</p>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Cumulative P&L Chart */}
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h4 className="font-semibold">Cumulative P&L</h4>
          </div>
          {dailyPnL.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
              No trade data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={dailyPnL}>
                <defs>
                  <linearGradient id="colorPnl" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 15%, 20%)" />
                <XAxis 
                  dataKey="date" 
                  stroke="hsl(180, 20%, 60%)"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis 
                  stroke="hsl(180, 20%, 60%)"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v} SOL`}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(220, 18%, 12%)', 
                    border: '1px solid hsl(188, 100%, 50%)',
                    borderRadius: '8px'
                  }}
                  labelStyle={{ color: 'hsl(180, 100%, 95%)' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="cumulativePnl" 
                  stroke={CHART_COLORS.primary}
                  fillOpacity={1}
                  fill="url(#colorPnl)"
                  name="Cumulative P&L (SOL)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Daily Volume Chart */}
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-primary" />
            <h4 className="font-semibold">Daily Volume</h4>
          </div>
          {dailyPnL.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
              No trade data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dailyPnL}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 15%, 20%)" />
                <XAxis 
                  dataKey="date" 
                  stroke="hsl(180, 20%, 60%)"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis 
                  stroke="hsl(180, 20%, 60%)"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v}`}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(220, 18%, 12%)', 
                    border: '1px solid hsl(188, 100%, 50%)',
                    borderRadius: '8px'
                  }}
                  labelStyle={{ color: 'hsl(180, 100%, 95%)' }}
                />
                <Bar 
                  dataKey="volume" 
                  fill={CHART_COLORS.primary}
                  radius={[4, 4, 0, 0]}
                  name="Volume (SOL)"
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* Token Distribution & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Token Distribution Pie */}
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-4">
            <PieChartIcon className="w-4 h-4 text-primary" />
            <h4 className="font-semibold">Token Distribution</h4>
          </div>
          {pieData.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
              No token data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(220, 18%, 12%)', 
                    border: '1px solid hsl(188, 100%, 50%)',
                    borderRadius: '8px'
                  }}
                />
                <Legend 
                  formatter={(value) => <span style={{ color: 'hsl(180, 100%, 95%)' }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Token Performance Table */}
        <Card className="p-4 glow-border">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-4 h-4 text-primary" />
            <h4 className="font-semibold">Token Performance</h4>
          </div>
          {tokenPerformance.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
              No performance data available
            </div>
          ) : (
            <div className="space-y-2 max-h-[200px] overflow-auto">
              {tokenPerformance.slice(0, 6).map((token, idx) => (
                <div 
                  key={idx}
                  className="flex items-center justify-between p-2 rounded bg-secondary/30 border border-border/50"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      #{idx + 1}
                    </Badge>
                    <span className="font-mono font-bold">{token.symbol}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-muted-foreground">
                      {token.trades} trades
                    </span>
                    <span className={`font-mono text-sm ${token.pnl >= 0 ? 'text-success' : 'text-destructive'}`}>
                      {token.pnl >= 0 ? '+' : ''}{token.pnl.toFixed(4)} SOL
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Additional Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3 bg-secondary/30 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Avg Trade Size</p>
          <p className="font-mono font-bold text-primary">{stats.avgTradeSize.toFixed(4)} SOL</p>
        </Card>
        <Card className="p-3 bg-secondary/30 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Best Trade</p>
          <p className="font-mono font-bold text-success">
            {stats.bestTrade > 0 ? '+' : ''}{stats.bestTrade.toFixed(4)} SOL
          </p>
        </Card>
        <Card className="p-3 bg-secondary/30 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Worst Trade</p>
          <p className="font-mono font-bold text-destructive">
            {stats.worstTrade.toFixed(4)} SOL
          </p>
        </Card>
        <Card className="p-3 bg-secondary/30 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Tokens Traded</p>
          <p className="font-mono font-bold text-primary">{tokenPerformance.length}</p>
        </Card>
      </div>
    </div>
  );
};
