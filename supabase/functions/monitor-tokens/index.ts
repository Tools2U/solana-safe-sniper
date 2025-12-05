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
    console.log('[monitor-tokens] Starting token monitoring...');
    
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    // Fetch recent Raydium/Jupiter pool creations for new tokens
    // Using getProgramAccounts to find recent liquidity pools
    const tokens: any[] = [];
    
    try {
      // Get recent signatures from Raydium AMM program
      const raydiumResponse = await fetch(solanaRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getSignaturesForAddress',
          params: [
            '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', // Raydium AMM
            { limit: 15 }
          ]
        })
      });

      const raydiumData = await raydiumResponse.json();
      console.log(`[monitor-tokens] Fetched ${raydiumData.result?.length || 0} Raydium signatures`);

      // Process transactions to extract new token mints
      for (const sig of (raydiumData.result || []).slice(0, 8)) {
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
          if (txData.result?.meta?.postTokenBalances?.length > 0) {
            const tokenBalances = txData.result.meta.postTokenBalances;
            
            // Find token mints (exclude SOL-wrapped and known stables)
            for (const balance of tokenBalances) {
              const mint = balance.mint;
              
              // Skip common tokens (SOL, USDC, USDT, etc.)
              if (mint === 'So11111111111111111111111111111111111111112' ||
                  mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' ||
                  mint === 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB') {
                continue;
              }
              
              // Check if token already in list
              if (tokens.some(t => t.contract === mint)) continue;
              
              // Fetch token metadata
              let symbol = `TOKEN${tokens.length + 1}`;
              let name = `New Token ${tokens.length + 1}`;
              
              try {
                // Get token supply
                const supplyRes = await fetch(solanaRpcUrl, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'getTokenSupply',
                    params: [mint]
                  })
                });
                const supplyData = await supplyRes.json();
                
                // Get largest holders
                const holdersRes = await fetch(solanaRpcUrl, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'getTokenLargestAccounts',
                    params: [mint]
                  })
                });
                const holdersData = await holdersRes.json();
                
                const holders = holdersData.result?.value || [];
                const holderCount = holders.length;
                
                // Calculate concentration risk
                let topHolderPercent = 0;
                if (holders.length > 0 && supplyData.result?.value) {
                  const totalSupply = parseFloat(supplyData.result.value.amount);
                  const topHolder = parseFloat(holders[0]?.amount || '0');
                  topHolderPercent = totalSupply > 0 ? (topHolder / totalSupply) * 100 : 0;
                }
                
                // Calculate risk score based on holder concentration
                let riskScore = 30; // Base risk
                if (topHolderPercent > 50) riskScore += 40;
                else if (topHolderPercent > 30) riskScore += 25;
                else if (topHolderPercent > 20) riskScore += 15;
                
                if (holderCount < 10) riskScore += 20;
                else if (holderCount < 50) riskScore += 10;
                
                riskScore = Math.min(100, riskScore);
                
                // Estimate liquidity from transaction value
                const preBalances = txData.result.meta.preBalances || [];
                const postBalances = txData.result.meta.postBalances || [];
                let liquiditySol = 0;
                for (let i = 0; i < preBalances.length; i++) {
                  const diff = Math.abs((postBalances[i] || 0) - (preBalances[i] || 0));
                  if (diff > 0) {
                    liquiditySol = Math.max(liquiditySol, diff / 1e9);
                  }
                }
                
                tokens.push({
                  contract: mint,
                  symbol,
                  name,
                  liquidity_sol: Math.round(liquiditySol * 100) / 100,
                  holder_count: holderCount,
                  risk_score: riskScore,
                  created_at: new Date(txData.result.blockTime * 1000).toISOString(),
                  signature: sig.signature
                });
                
              } catch (metaErr) {
                console.error('[monitor-tokens] Error fetching token metadata:', metaErr);
              }
              
              // Limit to 10 tokens
              if (tokens.length >= 10) break;
            }
          }
        } catch (txErr) {
          console.error('[monitor-tokens] Error processing tx:', txErr);
        }
        
        if (tokens.length >= 10) break;
      }
    } catch (rpcErr) {
      console.error('[monitor-tokens] RPC error:', rpcErr);
    }

    console.log(`[monitor-tokens] Returning ${tokens.length} tokens`);

    return new Response(
      JSON.stringify({ 
        tokens,
        timestamp: new Date().toISOString(),
        count: tokens.length 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[monitor-tokens] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});