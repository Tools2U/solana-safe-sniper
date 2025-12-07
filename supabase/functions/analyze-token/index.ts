import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Timeout wrapper for fetch
const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs = 10000) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { tokenMint } = await req.json();

    if (!tokenMint) {
      throw new Error('Token mint address is required');
    }

    // Validate Solana address format
    const addressRegex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    if (!addressRegex.test(tokenMint)) {
      throw new Error('Invalid token mint address format');
    }

    console.log('[analyze-token] Analyzing:', tokenMint);

    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    // Get token supply and holders in parallel
    const [supplyResponse, holdersResponse] = await Promise.all([
      fetchWithTimeout(solanaRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getTokenSupply',
          params: [tokenMint]
        })
      }),
      fetchWithTimeout(solanaRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getTokenLargestAccounts',
          params: [tokenMint]
        })
      })
    ]);

    const [supplyData, holdersData] = await Promise.all([
      supplyResponse.json(),
      holdersResponse.json()
    ]);

    // Handle RPC errors
    if (supplyData.error) {
      console.error('[analyze-token] Supply RPC error:', supplyData.error);
    }
    if (holdersData.error) {
      console.error('[analyze-token] Holders RPC error:', holdersData.error);
    }
    
    const supply = supplyData.result?.value?.uiAmount || 0;
    const holders = holdersData.result?.value || [];
    
    // Calculate risk score based on holder concentration
    let riskScore = 20; // Base risk
    let topHolderPercentage = 0;
    let top3HolderPercentage = 0;
    
    if (holders.length > 0 && supply > 0) {
      const topHolder = holders[0];
      topHolderPercentage = (topHolder.uiAmount / supply) * 100;
      
      // Calculate top 3 holders concentration
      const top3 = holders.slice(0, 3).reduce((sum: number, h: any) => sum + (h?.uiAmount || 0), 0);
      top3HolderPercentage = (top3 / supply) * 100;
      
      // Higher concentration = higher risk
      if (topHolderPercentage > 50) riskScore += 40;
      else if (topHolderPercentage > 30) riskScore += 25;
      else if (topHolderPercentage > 10) riskScore += 10;
      
      if (top3HolderPercentage > 80) riskScore += 15;
      
      // Few holders = higher risk
      if (holders.length < 5) riskScore += 30;
      else if (holders.length < 10) riskScore += 20;
      else if (holders.length < 50) riskScore += 10;
      else if (holders.length > 100) riskScore -= 10;
    } else {
      // No supply/holders data = high risk
      riskScore += 40;
    }

    riskScore = Math.max(0, Math.min(100, riskScore));

    const warnings: string[] = [];
    
    if (topHolderPercentage > 50) {
      warnings.push('High holder concentration - single wallet controls >50%');
    }
    if (top3HolderPercentage > 80) {
      warnings.push('Top 3 wallets control >80% of supply');
    }
    if (holders.length < 10) {
      warnings.push('Very few holders - high risk of manipulation');
    }
    if (supply === 0) {
      warnings.push('Could not verify token supply');
    }

    const analysis = {
      tokenMint,
      supply,
      holderCount: holders.length,
      topHolderPercentage: topHolderPercentage.toFixed(2),
      top3HolderPercentage: top3HolderPercentage.toFixed(2),
      riskScore,
      riskLevel: riskScore > 70 ? 'high' : riskScore > 40 ? 'medium' : 'low',
      warnings,
      passed: riskScore < 70 && warnings.length === 0
    };

    console.log('[analyze-token] Analysis complete:', { riskScore, holderCount: holders.length, warnings: warnings.length });

    return new Response(
      JSON.stringify({ analysis }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[analyze-token] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
