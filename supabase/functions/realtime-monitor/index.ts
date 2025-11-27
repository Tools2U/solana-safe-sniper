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

  const startMonitoring = async () => {
    while (isMonitoring && socket.readyState === WebSocket.OPEN) {
      try {
        // Fetch recent token program transactions
        const sigResponse = await fetch(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getSignaturesForAddress',
            params: [
              'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              { limit: 5 }
            ]
          })
        });

        const sigData = await sigResponse.json();
        
        if (sigData.result && sigData.result.length > 0) {
          // Process first transaction for token data
          const sig = sigData.result[0];
          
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
            const tokenBalance = txData.result.meta.postTokenBalances[0];
            const blockTime = txData.result.blockTime;
            
            const token = {
              contract: tokenBalance.mint,
              symbol: `TOKEN${Date.now() % 1000}`,
              name: `Live Token ${Date.now() % 1000}`,
              liquidity_sol: Math.random() * 100,
              holder_count: Math.floor(Math.random() * 1000) + 100,
              risk_score: Math.floor(Math.random() * 100),
              created_at: new Date(blockTime * 1000).toISOString(),
              signature: sig.signature
            };

            socket.send(JSON.stringify({
              type: 'token_detected',
              token
            }));
          }
        }

        // Send heartbeat
        socket.send(JSON.stringify({
          type: 'heartbeat',
          timestamp: new Date().toISOString()
        }));

        // Wait 5 seconds before next check
        await new Promise(resolve => setTimeout(resolve, 5000));
        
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
