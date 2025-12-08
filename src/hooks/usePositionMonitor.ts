import { Buffer } from 'buffer';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, VersionedTransaction } from '@solana/web3.js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { edgeFunctionLimiter } from '@/utils/rateLimit';

interface Position {
  id: string;
  token_contract: string;
  token_symbol: string;
  entry_price_sol: number;
  amount_sol: number;
  created_at: string;
  output_amount?: string;
}

interface MonitorConfig {
  stop_loss_percent: number;
  take_profit_percent: number;
}

export const usePositionMonitor = (
  userId: string,
  config: MonitorConfig | null,
  isActive: boolean
) => {
  const { publicKey, signTransaction } = useWallet();
  const monitorInterval = useRef<NodeJS.Timeout | null>(null);
  const [activePositionsCount, setActivePositionsCount] = useState(0);
  const processingPositions = useRef<Set<string>>(new Set());

  const fetchOpenPositions = useCallback(async (): Promise<Position[]> => {
    if (!userId) return [];
    
    try {
      const { data: buyTrades, error } = await supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .eq('action', 'buy')
        .eq('status', 'success')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[usePositionMonitor] Error fetching trades:', error);
        return [];
      }

      // Filter out positions that have been sold
      const { data: sellTrades } = await supabase
        .from('trade_history')
        .select('token_contract')
        .eq('user_id', userId)
        .eq('action', 'sell')
        .eq('status', 'success');

      const soldTokens = new Set(sellTrades?.map(t => t.token_contract) || []);
      
      const openPositions = buyTrades?.filter(
        trade => !soldTokens.has(trade.token_contract)
      ) || [];

      // Parse details to get output amount for accurate sell quotes
      return openPositions.map(trade => {
        let outputAmount: string | undefined;
        try {
          const details = trade.details ? JSON.parse(trade.details) : null;
          outputAmount = details?.outputAmount;
        } catch (e) {
          // Ignore parsing errors
        }
        
        return {
          id: trade.id,
          token_contract: trade.token_contract,
          token_symbol: trade.token_symbol,
          entry_price_sol: trade.amount_sol || 0,
          amount_sol: trade.amount_sol || 0,
          created_at: trade.created_at,
          output_amount: outputAmount
        };
      });
    } catch (error) {
      console.error('[usePositionMonitor] Error:', error);
      return [];
    }
  }, [userId]);

  // Get current sell value: how much SOL we'd get if we sold the tokens now
  const getCurrentSellValue = useCallback(async (position: Position): Promise<number | null> => {
    try {
      await edgeFunctionLimiter.acquire();
      
      const SOL_MINT = 'So11111111111111111111111111111111111111112';
      
      // If we have the output amount from the buy, use it directly
      let tokenAmount = position.output_amount ? parseInt(position.output_amount) : 0;
      
      if (!tokenAmount) {
        // Fallback: estimate tokens by getting a buy quote
        const buyQuoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${SOL_MINT}&outputMint=${position.token_contract}&amount=${Math.floor(position.entry_price_sol * 1_000_000_000)}&slippageBps=500`;
        const buyResponse = await fetch(buyQuoteUrl);
        const buyData = await buyResponse.json();
        
        if (buyData.error || !buyData.outAmount) {
          console.error('[usePositionMonitor] Buy quote error:', buyData.error);
          return null;
        }
        
        tokenAmount = parseInt(buyData.outAmount);
      }
      
      if (!tokenAmount) return null;

      // Now get the SELL quote: Token -> SOL (this is the current value)
      const sellQuoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${position.token_contract}&outputMint=${SOL_MINT}&amount=${tokenAmount}&slippageBps=500`;
      
      const response = await fetch(sellQuoteUrl);
      const data = await response.json();

      if (data.error) {
        console.error('[usePositionMonitor] Sell quote error:', data.error);
        return null;
      }

      // Current value in SOL is what we'd get if we sold now
      const currentValueSol = parseFloat(data.outAmount) / 1_000_000_000;
      return currentValueSol;
    } catch (error) {
      console.error('[usePositionMonitor] Error getting price:', error);
      return null;
    }
  }, []);

  const executeSell = useCallback(async (position: Position, reason: string, percentChange: number) => {
    if (!publicKey || !signTransaction) {
      console.error('[usePositionMonitor] Wallet not connected');
      return;
    }

    try {
      console.log(`[usePositionMonitor] Executing sell for ${position.token_symbol}: ${reason}`);
      
      await edgeFunctionLimiter.acquire();
      
      toast.loading(`Selling ${position.token_symbol} (${reason})...`, { 
        id: `sell-${position.token_contract}` 
      });

      // Get sell transaction from edge function
      const { data: swapData, error: swapError } = await supabase.functions.invoke(
        'execute-swap',
        {
          body: {
            tokenMint: position.token_contract,
            amountSol: position.amount_sol.toString(),
            slippageBps: 1000, // 10% slippage for exits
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

      // Insert sell trade record instead of updating pending
      await supabase
        .from('trade_history')
        .insert({
          user_id: userId,
          token_contract: position.token_contract,
          token_symbol: position.token_symbol,
          action: 'sell',
          amount_sol: position.amount_sol,
          status: 'success',
          details: JSON.stringify({
            signature,
            exit_reason: reason,
            percent_change: percentChange.toFixed(2),
            outputAmount: swapData.quote?.outputAmount
          })
        });

      toast.success(`Sold ${position.token_symbol}`, {
        id: `sell-${position.token_contract}`,
        description: `${reason} | ${percentChange > 0 ? '+' : ''}${percentChange.toFixed(2)}%`,
        duration: 5000
      });

    } catch (error) {
      console.error('[usePositionMonitor] Sell error:', error);

      toast.error(`Failed to sell ${position.token_symbol}`, {
        id: `sell-${position.token_contract}`,
        description: error instanceof Error ? error.message : 'Transaction failed'
      });
    }
  }, [publicKey, signTransaction, userId]);

  const monitorPositions = useCallback(async () => {
    if (!config || !isActive || !publicKey || !userId) return;

    const positions = await fetchOpenPositions();
    setActivePositionsCount(positions.length);
    
    for (const position of positions) {
      // Skip if already processing this position
      if (processingPositions.current.has(position.token_contract)) continue;

      const currentValue = await getCurrentSellValue(position);

      if (!currentValue) continue;

      const percentChange = ((currentValue - position.entry_price_sol) / position.entry_price_sol) * 100;

      console.log(`[usePositionMonitor] ${position.token_symbol}: ${percentChange.toFixed(2)}%`);

      // Check stop-loss
      if (percentChange <= config.stop_loss_percent) {
        processingPositions.current.add(position.token_contract);
        await executeSell(position, '🛑 Stop Loss Hit', percentChange);
        processingPositions.current.delete(position.token_contract);
        continue;
      }

      // Check take-profit
      if (percentChange >= config.take_profit_percent) {
        processingPositions.current.add(position.token_contract);
        await executeSell(position, '🎯 Take Profit Hit', percentChange);
        processingPositions.current.delete(position.token_contract);
        continue;
      }
    }
  }, [config, isActive, publicKey, userId, fetchOpenPositions, getCurrentSellValue, executeSell]);

  useEffect(() => {
    if (!isActive || !config || !publicKey || !userId) {
      if (monitorInterval.current) {
        clearInterval(monitorInterval.current);
        monitorInterval.current = null;
      }
      return;
    }

    console.log('[usePositionMonitor] Starting position monitor...');
    
    // Initial check
    monitorPositions();

    // Monitor every 30 seconds
    monitorInterval.current = setInterval(() => {
      monitorPositions();
    }, 30000);

    return () => {
      if (monitorInterval.current) {
        clearInterval(monitorInterval.current);
      }
    };
  }, [isActive, config, publicKey, userId, monitorPositions]);

  return { 
    monitorPositions,
    activePositionsCount
  };
};
