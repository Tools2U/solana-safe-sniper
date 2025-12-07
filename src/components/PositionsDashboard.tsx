import { Buffer } from 'buffer';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { 
  TrendingUp, 
  TrendingDown, 
  Target, 
  Shield, 
  ExternalLink, 
  RefreshCw, 
  X,
  AlertCircle,
  PieChart
} from "lucide-react";
import { useState, useEffect } from "react";
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, VersionedTransaction } from '@solana/web3.js';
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
  closing: boolean;
}

interface PositionsDashboardProps {
  userId: string;
  config: {
    stop_loss_percent: number;
    take_profit_percent: number;
  } | null;
}

export const PositionsDashboard = ({ userId, config }: PositionsDashboardProps) => {
  const { publicKey, signTransaction } = useWallet();
  const [positions, setPositions] = useState<PositionWithMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOpenPositions = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    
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
        loading: true,
        closing: false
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
      
      // Get the original tokens received from trade details
      let tokensReceived = 0;
      if (position.details?.outputAmount) {
        tokensReceived = parseFloat(position.details.outputAmount);
      }

      if (tokensReceived === 0) {
        // Fallback: estimate based on original purchase
        // This is less accurate but works when we don't have the exact data
        const amountInLamports = Math.floor(position.entry_price_sol * 1_000_000_000);
        const buyQuoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${SOL_MINT}&outputMint=${position.token_contract}&amount=${amountInLamports}&slippageBps=500`;
        const buyResponse = await fetch(buyQuoteUrl);
        const buyData = await buyResponse.json();
        if (buyData.outAmount) {
          tokensReceived = parseFloat(buyData.outAmount);
        }
      }

      if (tokensReceived === 0) {
        updatePositionMetrics(position.id, null, null, false);
        return;
      }

      // Now get the sell quote: Token -> SOL
      const sellQuoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${position.token_contract}&outputMint=${SOL_MINT}&amount=${Math.floor(tokensReceived)}&slippageBps=500`;
      
      const response = await fetch(sellQuoteUrl);
      const data = await response.json();

      if (data.error) {
        console.error('[PositionsDashboard] Quote error:', data.error);
        updatePositionMetrics(position.id, null, null, false);
        return;
      }

      // Current value in SOL is what we'd get if we sold now
      const currentValueSol = parseFloat(data.outAmount) / 1_000_000_000;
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

  const handleClosePosition = async (position: PositionWithMetrics) => {
    if (!publicKey || !signTransaction) {
      toast.error('Wallet not connected');
      return;
    }

    try {
      setPositions(prev => prev.map(p => 
        p.id === position.id ? { ...p, closing: true } : p
      ));

      toast.loading(`Closing ${position.token_symbol} position...`, { 
        id: `close-${position.token_contract}` 
      });

      await edgeFunctionLimiter.acquire();

      // Get sell transaction from edge function
      const { data: swapData, error: swapError } = await supabase.functions.invoke(
        'execute-swap',
        {
          body: {
            tokenMint: position.token_contract,
            amountSol: position.amount_sol.toString(),
            slippageBps: 1000, // 10% slippage
            userPublicKey: publicKey.toString(),
            action: 'sell'
          }
        }
      );

      if (swapError) throw swapError;

      // Deserialize and sign transaction
      const swapTransactionBuf = Buffer.from(swapData.swapTransaction, 'base64');
      const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
      const signedTransaction = await signTransaction(transaction);

      // Send transaction
      const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
      const signature = await connection.sendRawTransaction(signedTransaction.serialize(), {
        skipPreflight: true,
        maxRetries: 3
      });

      // Confirm transaction
      const confirmation = await connection.confirmTransaction(signature, 'confirmed');

      if (confirmation.value.err) {
        throw new Error('Transaction failed');
      }

      // Insert sell trade record
      await supabase
        .from('trade_history')
        .insert({
          user_id: userId,
          token_contract: position.token_contract,
          token_symbol: position.token_symbol,
          action: 'sell',
          amount_sol: position.currentValueSol || position.amount_sol,
          status: 'success',
          details: JSON.stringify({
            signature,
            exit_reason: 'Manual Close',
            percent_change: position.percentChange?.toFixed(2) || '0',
            outputAmount: swapData.quote?.outputAmount
          })
        });

      toast.success(`Closed ${position.token_symbol}`, {
        id: `close-${position.token_contract}`,
        description: `${position.percentChange !== null ? (position.percentChange >= 0 ? '+' : '') + position.percentChange.toFixed(2) + '%' : 'Position closed'}`,
        duration: 5000
      });

      // Refresh positions
      fetchOpenPositions();

    } catch (error) {
      console.error('[PositionsDashboard] Close error:', error);
      
      setPositions(prev => prev.map(p => 
        p.id === position.id ? { ...p, closing: false } : p
      ));

      toast.error(`Failed to close ${position.token_symbol}`, {
        id: `close-${position.token_contract}`,
        description: error instanceof Error ? error.message : 'Transaction failed'
      });
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchOpenPositions();
    setRefreshing(false);
    toast.success('Positions refreshed');
  };

  useEffect(() => {
    if (!userId) return;
    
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

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // Separate effect for price refresh with proper dependencies
  useEffect(() => {
    if (!userId || positions.length === 0) return;
    
    const interval = setInterval(() => {
      // Re-fetch positions which will trigger price updates
      fetchOpenPositions();
    }, 30000);

    return () => clearInterval(interval);
  }, [userId, positions.length]);

  const totalPnL = positions.reduce((sum, pos) => {
    if (pos.currentValueSol === null) return sum;
    return sum + (pos.currentValueSol - pos.entry_price_sol);
  }, 0);

  const totalInvested = positions.reduce((sum, pos) => sum + pos.entry_price_sol, 0);
  
  // Avoid divide by zero
  const totalPnLPercent = totalInvested > 0 
    ? (totalPnL / totalInvested) * 100
    : 0;

  const winningPositions = positions.filter(p => p.percentChange !== null && p.percentChange > 0).length;
  const losingPositions = positions.filter(p => p.percentChange !== null && p.percentChange < 0).length;
  const positionsWithData = positions.filter(p => p.percentChange !== null).length;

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
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 p-3 rounded-lg bg-secondary/50 border border-border">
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
            <div>
              <p className="text-xs text-muted-foreground mb-1">Total Invested</p>
              <p className="text-xl font-bold font-mono text-primary">
                {totalInvested.toFixed(4)} SOL
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Win Rate</p>
              <div className="flex items-center gap-2">
                <PieChart className="w-5 h-5 text-muted-foreground" />
                <p className="text-xl font-bold font-mono">
                  {positionsWithData > 0 
                    ? `${((winningPositions / positionsWithData) * 100).toFixed(0)}%`
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4 p-3 rounded-lg bg-secondary/50 border border-border">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground">Portfolio Allocation</p>
              <div className="flex gap-2 text-xs">
                <span className="text-success">Win: {winningPositions}</span>
                <span className="text-destructive">Loss: {losingPositions}</span>
              </div>
            </div>
            <div className="flex gap-1 h-2 rounded-full overflow-hidden bg-muted">
              {positions.map((pos, idx) => {
                const percentage = (pos.entry_price_sol / totalInvested) * 100;
                const color = pos.percentChange === null 
                  ? 'bg-muted-foreground'
                  : pos.percentChange >= 0 
                    ? 'bg-success' 
                    : 'bg-destructive';
                
                return (
                  <div 
                    key={idx}
                    className={color}
                    style={{ width: `${percentage}%` }}
                    title={`${pos.token_symbol}: ${percentage.toFixed(1)}%`}
                  />
                );
              })}
            </div>
          </div>
        </>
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

              const nearStopLoss = config && position.percentChange !== null 
                && !stopLossHit
                && position.percentChange <= (config.stop_loss_percent * 1.2);
              
              const nearTakeProfit = config && position.percentChange !== null 
                && !takeProfitHit
                && position.percentChange >= (config.take_profit_percent * 0.8);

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
                        {(nearStopLoss || nearTakeProfit) && !position.loading && (
                          <Badge variant="outline" className="text-xs">
                            <AlertCircle className="w-3 h-3 mr-1" />
                            {nearStopLoss ? 'Near SL' : 'Near TP'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground font-mono break-all">
                        {position.token_contract.slice(0, 8)}...{position.token_contract.slice(-8)}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-6 w-6 p-0"
                        disabled={position.closing}
                      >
                        <ExternalLink className="w-3 h-3" />
                      </Button>
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-6 w-6 p-0 hover:bg-destructive/20 hover:text-destructive"
                        onClick={() => handleClosePosition(position)}
                        disabled={position.closing || !publicKey}
                      >
                        {position.closing ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                      </Button>
                    </div>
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
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className={`p-2 rounded border ${stopLossHit ? 'border-destructive bg-destructive/10' : nearStopLoss ? 'border-warning bg-warning/5' : 'border-border'}`}>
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
                        {nearStopLoss && !stopLossHit && position.percentChange !== null && (
                          <Progress 
                            value={Math.abs((position.percentChange / config.stop_loss_percent) * 100)} 
                            className="h-1 mt-1"
                          />
                        )}
                      </div>
                      <div className={`p-2 rounded border ${takeProfitHit ? 'border-success bg-success/10' : nearTakeProfit ? 'border-warning bg-warning/5' : 'border-border'}`}>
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
                        {nearTakeProfit && !takeProfitHit && position.percentChange !== null && (
                          <Progress 
                            value={(position.percentChange / config.take_profit_percent) * 100} 
                            className="h-1 mt-1"
                          />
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
