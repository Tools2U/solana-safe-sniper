import { Buffer } from 'buffer';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Activity, TrendingUp, AlertTriangle, RefreshCw, ExternalLink } from "lucide-react";
import { useState, useEffect } from "react";
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, VersionedTransaction } from '@solana/web3.js';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { TradeConfirmDialog } from "@/components/TradeConfirmDialog";
import { edgeFunctionLimiter } from "@/utils/rateLimit";
import { tradeGuard } from "@/utils/tradeGuard";
import { useRealtimeMonitor } from "@/hooks/useRealtimeMonitor";
import { useAutoSnipe } from "@/hooks/useAutoSnipe";
import { usePositionMonitor } from "@/hooks/usePositionMonitor";

interface TokenMonitorProps {
  isActive: boolean;
  userId: string;
}

export const TokenMonitor = ({ isActive, userId }: TokenMonitorProps) => {
  const { connected, publicKey, signTransaction } = useWallet();
  const [tokens, setTokens] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [config, setConfig] = useState<any>(null);

  // Load config
  useEffect(() => {
    if (!userId) return;
    
    const loadConfig = async () => {
      const { data } = await supabase
        .from('snipe_configs')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .maybeSingle();
      
      if (data) setConfig(data);
    };
    
    loadConfig();
  }, [userId]);

  // Auto-snipe hook
  const { analyzeAndExecute } = useAutoSnipe(userId, config, isActive);

  // Position monitor for stop-loss and take-profit
  const { activePositionsCount } = usePositionMonitor(
    userId, 
    config ? {
      stop_loss_percent: config.stop_loss_percent,
      take_profit_percent: config.take_profit_percent
    } : null,
    isActive
  );

  // Real-time monitor with auto-snipe callback
  const { tokens: realtimeTokens, connected: wsConnected, stats } = useRealtimeMonitor(
    isActive,
    (token) => {
      if (config?.auto_execute) {
        analyzeAndExecute(token);
      }
    }
  );

  // Merge realtime tokens with existing
  useEffect(() => {
    if (realtimeTokens.length > 0) {
      setTokens(realtimeTokens);
    }
  }, [realtimeTokens]);

  const fetchTokens = async () => {
    if (!isActive) return;
    
    setLoading(true);
    try {
      await edgeFunctionLimiter.acquire();
      
      const { data, error } = await supabase.functions.invoke('monitor-tokens');
      
      if (error) throw error;
      
      if (data?.tokens) {
        setTokens(data.tokens);
        toast.success(`Found ${data.tokens.length} new tokens`);
      }
    } catch (error) {
      console.error('Error fetching tokens:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch tokens';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = (token: any) => {
    if (!connected) {
      toast.error('Please connect your wallet first');
      return;
    }

    // Check if trade is already pending
    if (tradeGuard.hasPendingTrade(token.contract)) {
      toast.warning('A trade is already in progress for this token');
      return;
    }
    
    setSelectedToken(token);
    setShowConfirm(true);
  };

  const handleConfirmTrade = async () => {
    if (!selectedToken || !connected || !publicKey || !signTransaction || executing) return;

    // Double-check trade guard
    if (!tradeGuard.canExecute(selectedToken.contract, 'buy')) {
      toast.warning('Trade already in progress');
      setShowConfirm(false);
      return;
    }

    tradeGuard.startTrade(selectedToken.contract, 'buy');
    setShowConfirm(false);
    setExecuting(true);
    toast.loading('Preparing transaction...', { id: 'trade' });

    try {
      const tradeAmount = config?.max_trade_size_sol || 0.1;
      const slippage = config?.max_slippage_percent ? Math.floor(config.max_slippage_percent * 100) : 500;

      // Get swap transaction from edge function
      const { data: swapData, error: swapError } = await supabase.functions.invoke(
        'execute-swap',
        {
          body: {
            tokenMint: selectedToken.contract,
            amountSol: tradeAmount.toString(),
            slippageBps: slippage,
            userPublicKey: publicKey.toString(),
            action: 'buy'
          }
        }
      );

      if (swapError) throw swapError;

      toast.loading('Please sign the transaction in your wallet...', { id: 'trade' });

      // Deserialize and sign transaction
      const swapTransactionBuf = Buffer.from(swapData.swapTransaction, 'base64');
      const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
      const signedTransaction = await signTransaction(transaction);

      toast.loading('Broadcasting transaction...', { id: 'trade' });

      // Send transaction
      const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
      const signature = await connection.sendRawTransaction(signedTransaction.serialize(), {
        skipPreflight: true,
        maxRetries: 3
      });

      toast.loading('Confirming transaction...', { id: 'trade' });

      // Confirm transaction
      const confirmation = await connection.confirmTransaction(signature, 'confirmed');

      if (confirmation.value.err) {
        throw new Error('Transaction failed on-chain');
      }

      // Insert successful buy trade record instead of updating pending
      await supabase
        .from('trade_history')
        .insert({
          user_id: userId,
          token_contract: selectedToken.contract,
          token_symbol: selectedToken.symbol,
          action: 'buy',
          amount_sol: tradeAmount,
          status: 'success',
          details: JSON.stringify({
            ...swapData.quote,
            signature
          })
        });

      toast.success(`Successfully bought ${selectedToken.symbol}!`, { 
        id: 'trade',
        description: `TX: ${signature.slice(0, 8)}...`
      });

      tradeGuard.completeTrade(selectedToken.contract, 'buy');
      setExecuting(false);

    } catch (error) {
      console.error('Trade error:', error);
      toast.error('Trade failed', { 
        id: 'trade',
        description: error instanceof Error ? error.message : 'Unknown error'
      });
      
      if (selectedToken) {
        tradeGuard.completeTrade(selectedToken.contract, 'buy');
      }
      setExecuting(false);
    }
  };

  useEffect(() => {
    if (!userId) return;
    
    fetchTokens();
    
    // Refresh every 30 seconds if active
    const interval = isActive ? setInterval(fetchTokens, 30000) : null;
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isActive, userId]);

  return (
    <>
      <TradeConfirmDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        onConfirm={handleConfirmTrade}
        token={selectedToken ? {
          symbol: selectedToken.symbol,
          contract: selectedToken.contract,
          riskScore: selectedToken.risk_score,
          liquidity: selectedToken.liquidity_sol
        } : { symbol: '', contract: '', riskScore: 0, liquidity: 0 }}
        action="buy"
        amount={config?.max_trade_size_sol || 0.1}
      />
      
      <Card className="p-4 glow-border h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary animate-pulse" />
          <h3 className="text-lg font-bold">Token Monitor</h3>
          {wsConnected && stats.seenTokens > 0 && (
            <span className="text-xs text-muted-foreground font-mono">
              ({stats.seenTokens} tracked)
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button 
            size="icon" 
            variant="ghost" 
            onClick={fetchTokens}
            disabled={loading || !isActive}
            className="h-8 w-8"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Badge 
            variant={wsConnected ? "default" : "outline"} 
            className={`font-mono text-xs ${wsConnected ? 'bg-success text-success-foreground' : ''}`}
          >
            {wsConnected ? '● LIVE' : isActive ? 'CONNECTING...' : 'PAUSED'}
          </Badge>
          {activePositionsCount > 0 && (
            <Badge variant="secondary" className="font-mono text-xs">
              {activePositionsCount} Position{activePositionsCount > 1 ? 's' : ''}
            </Badge>
          )}
        </div>
      </div>

      <ScrollArea className="h-[400px] md:h-[500px]">
        <div className="space-y-3">
          {loading && tokens.length === 0 ? (
            <div className="text-center py-8">
              <RefreshCw className="w-12 h-12 text-primary mx-auto mb-3 animate-spin" />
              <p className="text-sm text-muted-foreground">Scanning blockchain...</p>
            </div>
          ) : tokens.length === 0 ? (
            <div className="text-center py-8">
              <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-sm text-muted-foreground">No tokens detected yet</p>
              <p className="text-xs text-muted-foreground mt-1">Monitoring Solana mainnet</p>
            </div>
          ) : (
            tokens.map((token, index) => {
              const riskColor =
                token.risk_score < 30
                  ? "text-success"
                  : token.risk_score < 70
                    ? "text-warning"
                    : "text-destructive";

              return (
                <div
                  key={index}
                  className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all glow-hover"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-bold text-lg">{token.symbol}</p>
                        <Badge variant="outline" className={riskColor}>
                          Risk: {token.risk_score}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{token.name}</p>
                      <p className="text-xs text-muted-foreground font-mono break-all mt-1">
                        {token.contract}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {new Date(token.created_at).toLocaleTimeString()}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Liquidity</p>
                      <p className="text-sm font-mono font-bold text-primary">
                        {token.liquidity_sol.toFixed(2)} SOL
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Holders</p>
                      <p className="text-sm font-mono font-bold">{token.holder_count}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Risk</p>
                      <p className={`text-sm font-mono font-bold ${riskColor}`}>
                        {token.risk_score < 30 ? "Low" : token.risk_score < 70 ? "Med" : "High"}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      className="glow-primary flex-1" 
                      disabled={!isActive || !connected || executing || tradeGuard.hasPendingTrade(token.contract)}
                      onClick={() => handleAnalyze(token)}
                    >
                      {!connected ? 'Connect Wallet' : executing ? 'Executing...' : 'Execute Trade'}
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => window.open(`https://solscan.io/token/${token.contract}`, '_blank')}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
      </Card>
    </>
  );
};
