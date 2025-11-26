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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { 
      userId, 
      tokenMint, 
      tokenSymbol, 
      action, 
      amountSol, 
      signedTransaction 
    } = await req.json();

    if (!userId || !tokenMint || !action || !signedTransaction) {
      throw new Error('Missing required parameters');
    }

    // Send transaction to Solana
    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    const response = await fetch(solanaRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'sendTransaction',
        params: [
          signedTransaction,
          { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }
        ]
      })
    });

    const data = await response.json();
    
    if (data.error) {
      // Log failed trade
      await supabase.from('trade_history').insert({
        user_id: userId,
        token_contract: tokenMint,
        token_symbol: tokenSymbol || 'UNKNOWN',
        action: action,
        amount_sol: amountSol || 0,
        status: 'failed',
        details: data.error.message
      });

      throw new Error(data.error.message);
    }

    const signature = data.result;

    // Log successful trade
    await supabase.from('trade_history').insert({
      user_id: userId,
      token_contract: tokenMint,
      token_symbol: tokenSymbol || 'UNKNOWN',
      action: action,
      amount_sol: amountSol || 0,
      status: 'completed',
      details: `Transaction: ${signature}`
    });

    return new Response(
      JSON.stringify({ 
        success: true, 
        signature,
        message: `${action} order submitted successfully`
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in execute-trade:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
