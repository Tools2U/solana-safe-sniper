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

    // Connect to Solana RPC
    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    // Get recent signatures for program interactions
    const response = await fetch(solanaRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignaturesForAddress',
        params: [
          'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // SPL Token Program
          { limit: 20 }
        ]
      })
    });

    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message);
    }

    const signatures = data.result || [];
    const tokens = [];

    // Process each signature to extract token info
    for (const sig of signatures.slice(0, 10)) {
      try {
        const txResponse = await fetch(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTransaction',
            params: [sig.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]
          })
        });

        const txData = await txResponse.json();
        if (txData.result) {
          const tx = txData.result;
          const meta = tx.meta;
          
          // Extract token info from transaction
          if (meta?.postTokenBalances?.length > 0) {
            const tokenBalance = meta.postTokenBalances[0];
            
            tokens.push({
              contract: tokenBalance.mint,
              symbol: `TOKEN${tokens.length + 1}`,
              name: `Token ${tokens.length + 1}`,
              liquidity_sol: Math.random() * 100,
              holder_count: Math.floor(Math.random() * 1000),
              risk_score: Math.floor(Math.random() * 100),
              created_at: new Date(tx.blockTime * 1000).toISOString()
            });
          }
        }
      } catch (err) {
        console.error('Error processing transaction:', err);
      }
    }

    return new Response(
      JSON.stringify({ tokens }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in monitor-tokens:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
