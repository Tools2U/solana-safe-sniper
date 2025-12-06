import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { 
      tokenMint, 
      amountSol, 
      slippageBps, 
      userPublicKey,
      action = 'buy'
    } = await req.json();

    console.log('[execute-swap] Processing swap:', { tokenMint, amountSol, action, userPublicKey });

    if (!tokenMint || !amountSol || !userPublicKey) {
      throw new Error('Missing required parameters');
    }

    // Validate inputs
    const amountSolNum = parseFloat(amountSol);
    if (isNaN(amountSolNum) || amountSolNum <= 0 || amountSolNum > 100) {
      throw new Error('Invalid trade amount (must be 0.001 - 100 SOL)');
    }

    const slippageNum = slippageBps || 500;
    if (slippageNum < 10 || slippageNum > 5000) {
      throw new Error('Invalid slippage (must be 0.1% - 50%)');
    }

    // Validate Solana address format
    const addressRegex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    if (!addressRegex.test(tokenMint)) {
      throw new Error('Invalid token mint address');
    }
    if (!addressRegex.test(userPublicKey)) {
      throw new Error('Invalid user public key');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      throw new Error('Unauthorized');
    }

    const SOL_MINT = 'So11111111111111111111111111111111111111112';
    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    let inputMint: string;
    let outputMint: string;
    let amount: number;

    if (action === 'buy') {
      // Buy: SOL -> Token
      inputMint = SOL_MINT;
      outputMint = tokenMint;
      amount = Math.floor(parseFloat(amountSol) * 1_000_000_000); // Convert SOL to lamports
    } else {
      // Sell: Token -> SOL
      inputMint = tokenMint;
      outputMint = SOL_MINT;
      
      // For selling, we need to get the user's token balance
      console.log('[execute-swap] Fetching token accounts for sell...');
      
      const tokenAccountsResponse = await fetch(solanaRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getTokenAccountsByOwner',
          params: [
            userPublicKey,
            { mint: tokenMint },
            { encoding: 'jsonParsed' }
          ]
        })
      });

      const tokenAccountsData = await tokenAccountsResponse.json();
      
      if (!tokenAccountsData.result?.value?.length) {
        throw new Error('No token balance found for this token');
      }

      const tokenAccount = tokenAccountsData.result.value[0];
      const tokenAmount = tokenAccount.account.data.parsed.info.tokenAmount;
      
      if (!tokenAmount || tokenAmount.uiAmount === 0) {
        throw new Error('Zero token balance');
      }

      // Use the raw amount (smallest unit)
      amount = parseInt(tokenAmount.amount);
      console.log('[execute-swap] Selling token amount:', tokenAmount.uiAmount, 'raw:', amount);
    }

    console.log('[execute-swap] Fetching quote from Jupiter...');
    console.log('[execute-swap] Input:', inputMint, 'Output:', outputMint, 'Amount:', amount);

    // Get quote from Jupiter V6
    const quoteUrl = `https://quote-api.jup.ag/v6/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps || 500}`;
    
    const quoteResponse = await fetch(quoteUrl);
    const quoteData = await quoteResponse.json();

    if (quoteData.error) {
      console.error('[execute-swap] Jupiter quote error:', quoteData.error);
      throw new Error(`Quote error: ${quoteData.error}`);
    }

    console.log('[execute-swap] Quote received:', {
      inputAmount: quoteData.inAmount,
      outputAmount: quoteData.outAmount,
      priceImpact: quoteData.priceImpactPct
    });

    // Get serialized transaction from Jupiter
    const swapResponse = await fetch('https://quote-api.jup.ag/v6/swap', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        quoteResponse: quoteData,
        userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto'
      })
    });

    const swapData = await swapResponse.json();

    if (swapData.error) {
      console.error('[execute-swap] Jupiter swap error:', swapData.error);
      throw new Error(`Swap error: ${swapData.error}`);
    }

    console.log('[execute-swap] Swap transaction prepared');

    // Calculate SOL amount for logging
    const amountSolForLog = action === 'buy' 
      ? parseFloat(amountSol) 
      : parseFloat(quoteData.outAmount) / 1_000_000_000;

    // Log the trade attempt
    const { error: logError } = await supabase
      .from('trade_history')
      .insert({
        user_id: user.id,
        token_contract: tokenMint,
        token_symbol: 'TOKEN',
        action,
        amount_sol: amountSolForLog,
        status: 'pending',
        details: JSON.stringify({
          inputAmount: quoteData.inAmount,
          outputAmount: quoteData.outAmount,
          priceImpact: quoteData.priceImpactPct,
          route: quoteData.routePlan?.[0]?.swapInfo?.label || 'Jupiter'
        })
      });

    if (logError) {
      console.error('[execute-swap] Error logging trade:', logError);
    }

    return new Response(
      JSON.stringify({
        success: true,
        swapTransaction: swapData.swapTransaction,
        quote: {
          inputAmount: quoteData.inAmount,
          outputAmount: quoteData.outAmount,
          priceImpact: quoteData.priceImpactPct,
          route: quoteData.routePlan?.[0]?.swapInfo?.label || 'Jupiter'
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[execute-swap] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
