import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TrendingUp, TrendingDown, Target, Shield, ExternalLink, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { edgeFunctionLimiter } from "@/utils/rateLimit";

interface Position {
  id: string;
  token_contract: string;
  token_symbol: string;
  entry_price_sol: number;
  amount_sol: number;
  created_at: string;
  details: any;
}

interface PositionWithMetrics extends Position {
  currentValueSol: number | null;
  percentChange: number | null;
  loading: boolean;
}

interface PositionsDashboardProps {
  userId: string;
  config: {
    stop_loss_percent: number;
    take_profit_percent: number;
  } | null;
}

export const PositionsDashboard = ({ userId, config }: PositionsDashboardProps) => {
  const [positions, setPositions] = useState<PositionWithMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOpenPositions = async () => {
    try {
      // Get all successful buy trades
      const { data: buyTrades, error: buyError } = await supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .eq('action', 'buy')
        .eq('status', 'success')
        .order('created_at', { ascending: false });

      if (buyError) throw buyError;

      // Get all successful sell trades
      const { data: sellTrades, error: sellError } = await supabase
        .from('trade_history')
        .select('token_contract')
        .eq('user_id', userId)
        .eq('action', 'sell')
        .eq('status', 'success');

      if (sellError) throw sellError;

      // Filter out positions that have been sold
      const soldTokens = new Set(sellTrades?.map(t => t.token_contract) || []);
      const openPositions = buyTrades?.filter(
        trade => !soldTokens.has(trade.token_contract)
      ) || [];

      // Map to position format with loading state
      const positionsWithMetrics: PositionWithMetrics[] = openPositions.map(trade => ({
        id: trade.id,
        token_contract: trade.token_contract,
        token_symbol: trade.token_symbol,
        entry_price_sol: trade.amount_sol || 0,
        amount_sol: trade.amount_sol || 0,
        created_at: trade.created_at,
        details: trade.details ? JSON.parse(trade.details) : null,
        currentValueSol: null,
        percentChange: null,
        loading: true
      }));

      setPositions(positionsWithMetrics);

      // Fetch current prices for each position
      for (const position of positionsWithMetrics) {
        fetchCurrentPrice(position);
      }

    } catch (error) {
      console.error('[PositionsDashboard] Error fetching positions:', error);
      toast.error('Failed to load positions');
    } finally {
      setLoading(false);
    }
  };

  const fetchCurrentPrice = async (position: PositionWithMetrics) => {
    try {
      await edgeFunctionLimiter.acquire();

      const SOL_MINT = 'So11111111111111111111111111111111111111112';
      const amountInLamports = Math.floor(position.entry_price_sol * 1_000_000_000);

      const quoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${SOL_MINT}&outputMint=${position.token_contract}&amount=${amountInLamports}&slippageBps=500`;
      
      const response = await fetch(quoteUrl);
      const data = await response.json();

      if (data.error) {
        console.error('[PositionsDashboard] Quote error:', data.error);
        updatePositionMetrics(position.id, null, null, false);
        return;
      }

      // Calculate current value in SOL
      const outputAmount = parseFloat(data.outAmount);
      const currentValueSol = outputAmount / 1_000_000_000;
      const percentChange = ((currentValueSol - position.entry_price_sol) / position.entry_price_sol) * 100;

      updatePositionMetrics(position.id, currentValueSol, percentChange, false);

    } catch (error) {
      console.error('[PositionsDashboard] Error fetching price:', error);
      updatePositionMetrics(position.id, null, null, false);
    }
  };

  const updatePositionMetrics = (
    positionId: string,
    currentValueSol: number | null,
    percentChange: number | null,
    loading: boolean
  ) => {
    setPositions(prev => prev.map(p => 
      p.id === positionId 
        ? { ...p, currentValueSol, percentChange, loading }
        : p
    ));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchOpenPositions();
    setRefreshing(false);
    toast.success('Positions refreshed');
  };

  useEffect(() => {
    fetchOpenPositions();

    // Set up realtime subscription for trade_history
    const channel = supabase
      .channel('position-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trade_history',
          filter: `user_id=eq.${userId}`
        },
        () => {
          fetchOpenPositions();
        }
      )
      .subscribe();

    // Refresh prices every 30 seconds
    const interval = setInterval(() => {
      positions.forEach(position => {
        if (!position.loading) {
          fetchCurrentPrice(position);
        }
      });
    }, 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [userId]);

  const totalPnL = positions.reduce((sum, pos) => {
    if (pos.currentValueSol === null) return sum;
    return sum + (pos.currentValueSol - pos.entry_price_sol);
  }, 0);

  const totalPnLPercent = positions.length > 0 
    ? (totalPnL / positions.reduce((sum, pos) => sum + pos.entry_price_sol, 0)) * 100
    : 0;

  return (
    <Card className="p-4 glow-border h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Open Positions</h3>
          <Badge variant="secondary" className="font-mono text-xs">
            {positions.length}
          </Badge>
        </div>
        <Button 
          size="icon" 
          variant="ghost" 
          onClick={handleRefresh}
          disabled={refreshing}
          className="h-8 w-8"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {positions.length > 0 && (
        <div className="grid grid-cols-2 gap-3 mb-4 p-3 rounded-lg bg-secondary/50 border border-border">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Total P&L</p>
            <p className={`text-xl font-bold font-mono ${totalPnL >= 0 ? 'text-success' : 'text-destructive'}`}>
              {totalPnL >= 0 ? '+' : ''}{totalPnL.toFixed(4)} SOL
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Total P&L %</p>
            <div className="flex items-center gap-2">
              {totalPnLPercent >= 0 ? (
                <TrendingUp className="w-5 h-5 text-success" />
              ) : (
                <TrendingDown className="w-5 h-5 text-destructive" />
              )}
              <p className={`text-xl font-bold font-mono ${totalPnLPercent >= 0 ? 'text-success' : 'text-destructive'}`}>
                {totalPnLPercent >= 0 ? '+' : ''}{totalPnLPercent.toFixed(2)}%
              </p>
            </div>
          </div>
        </div>
      )}

      <ScrollArea className="h-[450px]">
        <div className="space-y-3">
          {loading ? (
            <div className="text-center py-8">
              <RefreshCw className="w-12 h-12 text-primary mx-auto mb-3 animate-spin" />
              <p className="text-sm text-muted-foreground">Loading positions...</p>
            </div>
          ) : positions.length === 0 ? (
            <div className="text-center py-8">
              <Target className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-sm text-muted-foreground">No open positions</p>
              <p className="text-xs text-muted-foreground mt-1">Positions will appear here after buying tokens</p>
            </div>
          ) : (
            positions.map((position) => {
              const pnlColor = position.percentChange === null 
                ? 'text-muted-foreground'
                : position.percentChange >= 0 
                  ? 'text-success' 
                  : 'text-destructive';

              const stopLossHit = config && position.percentChange !== null 
                && position.percentChange <= config.stop_loss_percent;
              
              const takeProfitHit = config && position.percentChange !== null 
                && position.percentChange >= config.take_profit_percent;

              return (
                <div
                  key={position.id}
                  className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-bold text-lg">{position.token_symbol}</p>
                        {position.loading && (
                          <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground font-mono break-all">
                        {position.token_contract.slice(0, 8)}...{position.token_contract.slice(-8)}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" className="h-6 w-6 p-0">
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Entry Price</p>
                      <p className="text-sm font-mono font-bold">
                        {position.entry_price_sol.toFixed(4)} SOL
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Current Value</p>
                      <p className="text-sm font-mono font-bold">
                        {position.currentValueSol !== null 
                          ? `${position.currentValueSol.toFixed(4)} SOL`
                          : '---'}
                      </p>
                    </div>
                  </div>

                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-1">P&L</p>
                    <div className="flex items-center gap-2">
                      {position.percentChange !== null && (
                        <>
                          {position.percentChange >= 0 ? (
                            <TrendingUp className="w-4 h-4 text-success" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-destructive" />
                          )}
                          <p className={`text-lg font-bold font-mono ${pnlColor}`}>
                            {position.percentChange >= 0 ? '+' : ''}{position.percentChange.toFixed(2)}%
                          </p>
                          <p className={`text-sm font-mono ${pnlColor}`}>
                            ({position.percentChange >= 0 ? '+' : ''}
                            {(position.currentValueSol! - position.entry_price_sol).toFixed(4)} SOL)
                          </p>
                        </>
                      )}
                      {position.percentChange === null && !position.loading && (
                        <p className="text-sm text-muted-foreground">Price unavailable</p>
                      )}
                    </div>
                  </div>

                  {config && (
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      <div className={`p-2 rounded border ${stopLossHit ? 'border-destructive bg-destructive/10' : 'border-border'}`}>
                        <div className="flex items-center gap-1 mb-1">
                          <Shield className="w-3 h-3 text-destructive" />
                          <p className="text-xs font-semibold">Stop Loss</p>
                        </div>
                        <p className="text-sm font-mono font-bold text-destructive">
                          {config.stop_loss_percent.toFixed(1)}%
                        </p>
                        {stopLossHit && (
                          <Badge variant="destructive" className="text-xs mt-1">TRIGGERED</Badge>
                        )}
                      </div>
                      <div className={`p-2 rounded border ${takeProfitHit ? 'border-success bg-success/10' : 'border-border'}`}>
                        <div className="flex items-center gap-1 mb-1">
                          <Target className="w-3 h-3 text-success" />
                          <p className="text-xs font-semibold">Take Profit</p>
                        </div>
                        <p className="text-sm font-mono font-bold text-success">
                          +{config.take_profit_percent.toFixed(1)}%
                        </p>
                        {takeProfitHit && (
                          <Badge variant="default" className="text-xs mt-1 bg-success">TRIGGERED</Badge>
                        )}
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Opened {new Date(position.created_at).toLocaleString()}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </Card>
  );
};
