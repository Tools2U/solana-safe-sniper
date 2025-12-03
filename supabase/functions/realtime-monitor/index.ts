import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(async (req) => {
  const { headers } = req;
  const upgradeHeader = headers.get("upgrade") || "";

  if (upgradeHeader.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket connection", { status: 400 });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);
  
  const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
  let isMonitoring = true;
  let lastSignature: string | null = null;
  
  socket.onopen = () => {
    console.log('[realtime-monitor] WebSocket connection established');
    socket.send(JSON.stringify({ type: 'connected', message: 'Real-time monitoring started' }));
    startMonitoring();
  };

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      console.log('[realtime-monitor] Received message:', data);
      
      if (data.type === 'stop') {
        isMonitoring = false;
        socket.send(JSON.stringify({ type: 'stopped', message: 'Monitoring paused' }));
      } else if (data.type === 'start') {
        isMonitoring = true;
        startMonitoring();
      }
    } catch (error) {
      console.error('[realtime-monitor] Error parsing message:', error);
    }
  };

  socket.onerror = (error) => {
    console.error('[realtime-monitor] WebSocket error:', error);
  };

  socket.onclose = () => {
    console.log('[realtime-monitor] WebSocket connection closed');
    isMonitoring = false;
  };

  const getTokenMetadata = async (mint: string) => {
    try {
      // Get token supply and largest holders
      const [supplyRes, holdersRes] = await Promise.all([
        fetch(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenSupply',
            params: [mint]
          })
        }),
        fetch(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenLargestAccounts',
            params: [mint]
          })
        })
      ]);

      const [supplyData, holdersData] = await Promise.all([
        supplyRes.json(),
        holdersRes.json()
      ]);

      const supply = supplyData.result?.value?.uiAmount || 0;
      const holders = holdersData.result?.value || [];
      const holderCount = holders.length;
      
      // Calculate concentration risk
      let topHolderPercent = 0;
      if (holders.length > 0 && supply > 0) {
        const topHolder = holders[0]?.uiAmount || 0;
        topHolderPercent = (topHolder / supply) * 100;
      }

      // Calculate risk score
      let riskScore = 50;
      if (topHolderPercent > 50) riskScore += 30;
      else if (topHolderPercent > 30) riskScore += 20;
      else if (topHolderPercent > 20) riskScore += 10;

      if (holderCount < 10) riskScore += 20;
      else if (holderCount < 50) riskScore += 10;
      else if (holderCount > 100) riskScore -= 10;

      riskScore = Math.max(0, Math.min(100, riskScore));

      return { holderCount, riskScore, supply, topHolderPercent };
    } catch (error) {
      console.error('[realtime-monitor] Error fetching metadata:', error);
      return { holderCount: 0, riskScore: 50, supply: 0, topHolderPercent: 0 };
    }
  };

  const startMonitoring = async () => {
    while (isMonitoring && socket.readyState === WebSocket.OPEN) {
      try {
        // Monitor Raydium AMM program for new pools
        const raydiumProgram = '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8';
        
        const sigResponse = await fetch(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getSignaturesForAddress',
            params: [
              raydiumProgram,
              { limit: 10 }
            ]
          })
        });

        const sigData = await sigResponse.json();
        
        if (sigData.result && sigData.result.length > 0) {
          for (const sig of sigData.result) {
            // Skip if we've seen this signature
            if (sig.signature === lastSignature) continue;
            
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
              const blockTime = txData.result.blockTime;
              
              // Look for new token mints (not SOL)
              const SOL_MINT = 'So11111111111111111111111111111111111111112';
              const tokenMint = tokenBalances.find((tb: any) => 
                tb.mint !== SOL_MINT && tb.mint
              );

              if (tokenMint) {
                // Get token metadata
                const metadata = await getTokenMetadata(tokenMint.mint);
                
                // Estimate liquidity from pre/post balances
                const preBalances = txData.result.meta.preBalances || [];
                const postBalances = txData.result.meta.postBalances || [];
                let liquiditySol = 0;
                
                for (let i = 0; i < preBalances.length; i++) {
                  const diff = Math.abs(postBalances[i] - preBalances[i]);
                  if (diff > liquiditySol) {
                    liquiditySol = diff / 1_000_000_000; // Convert lamports to SOL
                  }
                }

                // Only send tokens with meaningful liquidity
                if (liquiditySol > 0.5) {
                  const token = {
                    contract: tokenMint.mint,
                    symbol: `TOKEN${tokenMint.mint.slice(0, 4).toUpperCase()}`,
                    name: `Raydium Token ${tokenMint.mint.slice(0, 8)}`,
                    liquidity_sol: liquiditySol,
                    holder_count: metadata.holderCount,
                    risk_score: metadata.riskScore,
                    created_at: new Date(blockTime * 1000).toISOString(),
                    signature: sig.signature,
                    platform: 'Raydium',
                    top_holder_percent: metadata.topHolderPercent
                  };

                  console.log('[realtime-monitor] New token detected:', token.symbol, token.contract);

                  socket.send(JSON.stringify({
                    type: 'token_detected',
                    token
                  }));
                }
              }
            }
            
            lastSignature = sigData.result[0].signature;
            break; // Process one at a time
          }
        }

        // Send heartbeat
        socket.send(JSON.stringify({
          type: 'heartbeat',
          timestamp: new Date().toISOString()
        }));

        // Wait 3 seconds before next check
        await new Promise(resolve => setTimeout(resolve, 3000));
        
      } catch (error) {
        console.error('[realtime-monitor] Monitoring error:', error);
        socket.send(JSON.stringify({
          type: 'error',
          message: error instanceof Error ? error.message : 'Monitoring error'
        }));
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
    }
  };

  return response;
});
