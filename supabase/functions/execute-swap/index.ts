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

    // SOL mint address
    const SOL_MINT = 'So11111111111111111111111111111111111111112';
    
    // Convert SOL to lamports (1 SOL = 1,000,000,000 lamports)
    const amountInLamports = Math.floor(parseFloat(amountSol) * 1_000_000_000);

    let inputMint = SOL_MINT;
    let outputMint = tokenMint;
    let amount = amountInLamports;

    if (action === 'sell') {
      // For selling, we swap token -> SOL
      inputMint = tokenMint;
      outputMint = SOL_MINT;
      // Amount should be in token's smallest unit
      // For now, we'll use the same amount, but in production this needs token decimals
    }

    console.log('[execute-swap] Fetching quote from Jupiter...');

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

    // Log the trade attempt
    const { error: logError } = await supabase
      .from('trade_history')
      .insert({
        user_id: user.id,
        token_contract: tokenMint,
        token_symbol: 'TOKEN',
        action,
        amount_sol: parseFloat(amountSol),
        status: 'pending',
        details: JSON.stringify({
          expectedOutput: quoteData.outAmount,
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
