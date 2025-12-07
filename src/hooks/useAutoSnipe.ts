import { Buffer } from 'buffer';
import { useRef } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Connection, VersionedTransaction } from '@solana/web3.js';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface SnipeConfig {
  auto_execute: boolean;
  snipe_mode: string;
  risk_level: string;
  max_trade_size_sol: number;
  min_liquidity_sol: number;
  max_liquidity_sol: number;
  max_slippage_percent: number;
  require_lp_lock: boolean;
  stop_loss_percent: number;
  take_profit_percent: number;
  skip_suspicious_tokens: boolean;
}

interface Token {
  contract: string;
  symbol: string;
  name: string;
  liquidity_sol: number;
  holder_count: number;
  risk_score: number;
  created_at: string;
  signature?: string;
}

export const useAutoSnipe = (
  userId: string,
  config: SnipeConfig | null,
  isActive: boolean
) => {
  const { publicKey, signTransaction } = useWallet();
  const processedTokens = useRef<Set<string>>(new Set());

  const analyzeAndExecute = async (token: Token) => {
    // Skip if not active or no config
    if (!isActive || !config || !userId) {
      return;
    }
    
    // Skip if already processed
    if (processedTokens.current.has(token.contract)) {
      return;
    }

    console.log('[useAutoSnipe] Analyzing token:', token.symbol);

    try {
      // Analyze token risk
      const { data: analysisData, error: analysisError } = await supabase.functions.invoke(
        'analyze-token',
        {
          body: { tokenMint: token.contract }
        }
      );

      if (analysisError) throw analysisError;

      console.log('[useAutoSnipe] Analysis result:', analysisData);

      const analysis = analysisData?.analysis;
      
      if (!analysis) {
        console.log('[useAutoSnipe] No analysis data returned');
        processedTokens.current.add(token.contract);
        return;
      }
      
      // Check if token passes filters
      const passesLiquidityFilter = 
        token.liquidity_sol >= config.min_liquidity_sol && 
        token.liquidity_sol <= config.max_liquidity_sol;

      const passesRiskFilter = config.skip_suspicious_tokens 
        ? token.risk_score < 70 
        : true;

      const hasWarnings = analysis.warnings?.length > 0;

      if (!passesLiquidityFilter) {
        console.log('[useAutoSnipe] Token failed liquidity filter');
        processedTokens.current.add(token.contract);
        return;
      }

      if (!passesRiskFilter) {
        console.log('[useAutoSnipe] Token failed risk filter');
        processedTokens.current.add(token.contract);
        return;
      }

      if (hasWarnings && config.skip_suspicious_tokens) {
        console.log('[useAutoSnipe] Token has warnings, skipping');
        toast.warning(`${token.symbol} - Suspicious activity detected`, {
          description: analysis.warnings?.[0] || 'Risk warning'
        });
        processedTokens.current.add(token.contract);
        return;
      }

      // Token passed all filters - execute if auto mode enabled
      if (config.auto_execute && publicKey && signTransaction) {
        console.log('[useAutoSnipe] Executing auto-snipe for:', token.symbol);
        await executeSnipe(token);
      } else {
        toast.info(`${token.symbol} - Buy opportunity detected`, {
          description: `Liquidity: ${token.liquidity_sol.toFixed(2)} SOL | Risk: ${token.risk_score}`,
          duration: 10000
        });
      }

      processedTokens.current.add(token.contract);
    } catch (error) {
      console.error('[useAutoSnipe] Error analyzing token:', error);
      processedTokens.current.add(token.contract);
    }
  };

  const executeSnipe = async (token: Token) => {
    if (!publicKey || !signTransaction || !config) {
      toast.error('Wallet not connected');
      return;
    }

    try {
      toast.loading(`Sniping ${token.symbol}...`, { id: `snipe-${token.contract}` });

      // Get swap transaction from edge function
      const { data: swapData, error: swapError } = await supabase.functions.invoke(
        'execute-swap',
        {
          body: {
            tokenMint: token.contract,
            amountSol: config.max_trade_size_sol.toString(),
            slippageBps: Math.floor(config.max_slippage_percent * 100),
            userPublicKey: publicKey.toString(),
            action: 'buy'
          }
        }
      );

      if (swapError) throw swapError;

      console.log('[useAutoSnipe] Swap transaction received');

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

      console.log('[useAutoSnipe] Transaction sent:', signature);

      // Confirm transaction
      const confirmation = await connection.confirmTransaction(signature, 'confirmed');

      if (confirmation.value.err) {
        throw new Error('Transaction failed');
      }

      // Insert successful buy trade record
      await supabase
        .from('trade_history')
        .insert({
          user_id: userId,
          token_contract: token.contract,
          token_symbol: token.symbol,
          action: 'buy',
          amount_sol: config.max_trade_size_sol,
          status: 'success',
          details: JSON.stringify({
            ...swapData.quote,
            signature
          })
        });

      toast.success(`Sniped ${token.symbol}!`, {
        id: `snipe-${token.contract}`,
        description: `Bought for ${config.max_trade_size_sol} SOL`,
        duration: 5000
      });

    } catch (error) {
      console.error('[useAutoSnipe] Snipe error:', error);
      
      // Log failed trade
      await supabase
        .from('trade_history')
        .insert({
          user_id: userId,
          token_contract: token.contract,
          token_symbol: token.symbol,
          action: 'buy',
          amount_sol: config.max_trade_size_sol,
          status: 'failed',
          details: JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' })
        });

      toast.error(`Failed to snipe ${token.symbol}`, {
        id: `snipe-${token.contract}`,
        description: error instanceof Error ? error.message : 'Transaction failed'
      });
    }
  };

  return { analyzeAndExecute };
};
