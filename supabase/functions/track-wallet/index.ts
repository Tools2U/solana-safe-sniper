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
    const { walletAddress } = await req.json();

    if (!walletAddress) {
      throw new Error('Wallet address is required');
    }

    // Validate Solana address format
    const addressRegex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    if (!addressRegex.test(walletAddress)) {
      throw new Error('Invalid wallet address format');
    }

    console.log('[track-wallet] Tracking wallet:', walletAddress);

    const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
    const RAYDIUM_PROGRAM = '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8';
    const JUPITER_PROGRAM = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
    
    // Get recent transactions for the wallet
    const response = await fetch(solanaRpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignaturesForAddress',
        params: [walletAddress, { limit: 20 }]
      })
    });

    const data = await response.json();
    
    if (data.error) {
      throw new Error(data.error.message);
    }

    const transactions = [];
    const signatures = data.result || [];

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
          const accountKeys = tx.transaction?.message?.accountKeys || [];
          
          // Check if this is a swap transaction
          const isSwap = accountKeys.some((key: any) => {
            const pubkey = typeof key === 'string' ? key : key.pubkey;
            return pubkey === RAYDIUM_PROGRAM || pubkey === JUPITER_PROGRAM;
          });

          // Get token info if swap
          let tokenSymbol = null;
          let tokenMint = null;
          
          if (isSwap && tx.meta?.postTokenBalances?.length > 0) {
            const SOL_MINT = 'So11111111111111111111111111111111111111112';
            const tokenBalance = tx.meta.postTokenBalances.find((tb: any) => 
              tb.mint !== SOL_MINT && tb.owner === walletAddress
            );
            if (tokenBalance) {
              tokenMint = tokenBalance.mint;
              tokenSymbol = `TOKEN${tokenBalance.mint.slice(0, 4).toUpperCase()}`;
            }
          }

          transactions.push({
            signature: sig.signature,
            blockTime: tx.blockTime,
            slot: tx.slot,
            success: !tx.meta?.err,
            fee: tx.meta?.fee || 0,
            tokenSwap: isSwap,
            tokenSymbol,
            tokenMint
          });
        }
      } catch (txError) {
        console.error('[track-wallet] Error fetching tx:', sig.signature, txError);
      }
    }

    console.log('[track-wallet] Found', transactions.length, 'transactions, swaps:', transactions.filter(t => t.tokenSwap).length);

    return new Response(
      JSON.stringify({ transactions }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[track-wallet] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});