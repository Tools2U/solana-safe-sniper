import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    
    // Get token supply
    const supplyResponse = await fetch(solanaRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTokenSupply',
        params: [tokenMint]
      })
    });

    const supplyData = await supplyResponse.json();
    
    // Get largest token holders
    const holdersResponse = await fetch(solanaRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTokenLargestAccounts',
        params: [tokenMint]
      })
    });

    const holdersData = await holdersResponse.json();
    
    const supply = supplyData.result?.value?.uiAmount || 0;
    const holders = holdersData.result?.value || [];
    
    // Calculate risk score based on holder concentration
    let riskScore = 0;
    let topHolderPercentage = 0;
    
    if (holders.length > 0 && supply > 0) {
      const topHolder = holders[0];
      topHolderPercentage = (topHolder.uiAmount / supply) * 100;
      
      // Higher concentration = higher risk
      if (topHolderPercentage > 50) riskScore += 40;
      else if (topHolderPercentage > 30) riskScore += 25;
      else if (topHolderPercentage > 10) riskScore += 10;
      
      // Few holders = higher risk
      if (holders.length < 10) riskScore += 30;
      else if (holders.length < 50) riskScore += 15;
    }

    const warnings: string[] = [];
    
    if (topHolderPercentage > 50) {
      warnings.push('High holder concentration - single wallet controls >50%');
    }
    if (holders.length < 10) {
      warnings.push('Very few holders - high risk of manipulation');
    }
    if (supply === 0) {
      warnings.push('Invalid token supply');
    }

    const analysis = {
      tokenMint,
      supply,
      holderCount: holders.length,
      topHolderPercentage: topHolderPercentage.toFixed(2),
      riskScore: Math.min(riskScore, 100),
      riskLevel: riskScore > 70 ? 'high' : riskScore > 40 ? 'medium' : 'low',
      warnings,
      passed: riskScore < 70
    };

    return new Response(
      JSON.stringify({ analysis }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in analyze-token:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
