import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Rate limiter per IP
const rateLimits = new Map<string, { count: number; resetTime: number }>();

function checkRateLimit(ip: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const limit = rateLimits.get(ip);
  
  // 10 requests per minute per IP
  const maxRequests = 10;
  const windowMs = 60000;
  
  if (!limit || now > limit.resetTime) {
    rateLimits.set(ip, { count: 1, resetTime: now + windowMs });
    return { allowed: true };
  }
  
  if (limit.count >= maxRequests) {
    return { allowed: false, retryAfter: Math.ceil((limit.resetTime - now) / 1000) };
  }
  
  limit.count++;
  return { allowed: true };
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const { headers } = req;
  const upgradeHeader = headers.get("upgrade") || "";

  if (upgradeHeader.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket connection", { 
      status: 400,
      headers: corsHeaders
    });
  }

  // Get client IP for rate limiting
  const clientIP = headers.get("x-forwarded-for") || headers.get("cf-connecting-ip") || "unknown";
  const rateCheck = checkRateLimit(clientIP);
  
  if (!rateCheck.allowed) {
    return new Response(
      JSON.stringify({ error: "Rate limit exceeded", retryAfter: rateCheck.retryAfter }),
      { 
        status: 429, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(rateCheck.retryAfter) }
      }
    );
  }

  const { socket, response } = Deno.upgradeWebSocket(req);
  
  const solanaRpcUrl = 'https://api.mainnet-beta.solana.com';
  let isMonitoring = true;
  const seenSignatures = new Set<string>();
  const seenTokens = new Set<string>();
  
  // Known token addresses to skip
  const SKIP_TOKENS = new Set([
    'So11111111111111111111111111111111111111112', // Wrapped SOL
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
    'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
    'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
    'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So',  // mSOL
  ]);

  // Timeout for RPC calls
  const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs = 10000) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      return response;
    } finally {
      clearTimeout(timeout);
    }
  };

  socket.onopen = () => {
    console.log('[realtime-monitor] WebSocket connection established');
    socket.send(JSON.stringify({ 
      type: 'connected', 
      message: 'Real-time monitoring started',
      timestamp: new Date().toISOString()
    }));
    startMonitoring();
  };

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      console.log('[realtime-monitor] Received message:', data.type);
      
      if (data.type === 'stop') {
        isMonitoring = false;
        socket.send(JSON.stringify({ type: 'stopped', message: 'Monitoring paused' }));
      } else if (data.type === 'start') {
        isMonitoring = true;
        startMonitoring();
      } else if (data.type === 'ping') {
        socket.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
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
      const [supplyRes, holdersRes] = await Promise.all([
        fetchWithTimeout(solanaRpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenSupply',
            params: [mint]
          })
        }),
        fetchWithTimeout(solanaRpcUrl, {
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
      
      let topHolderPercent = 0;
      let top3HolderPercent = 0;
      
      if (holders.length > 0 && supply > 0) {
        const topHolder = holders[0]?.uiAmount || 0;
        topHolderPercent = (topHolder / supply) * 100;
        
        const top3 = holders.slice(0, 3).reduce((sum: number, h: any) => sum + (h?.uiAmount || 0), 0);
        top3HolderPercent = (top3 / supply) * 100;
      }

      // Calculate risk score
      let riskScore = 30;
      
      // Concentration risk
      if (topHolderPercent > 50) riskScore += 35;
      else if (topHolderPercent > 30) riskScore += 25;
      else if (topHolderPercent > 20) riskScore += 15;
      
      if (top3HolderPercent > 80) riskScore += 15;
      
      // Holder count risk
      if (holderCount < 5) riskScore += 25;
      else if (holderCount < 10) riskScore += 15;
      else if (holderCount < 50) riskScore += 5;
      else if (holderCount > 100) riskScore -= 10;

      riskScore = Math.max(0, Math.min(100, riskScore));

      return { holderCount, riskScore, supply, topHolderPercent, top3HolderPercent };
    } catch (error) {
      console.error('[realtime-monitor] Error fetching metadata:', error);
      return { holderCount: 0, riskScore: 50, supply: 0, topHolderPercent: 0, top3HolderPercent: 0 };
    }
  };

  const fetchNewTokens = async () => {
    const tokens: any[] = [];
    
    try {
      // Monitor Raydium AMM program for new pools
      const raydiumProgram = '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8';
      
      const sigResponse = await fetchWithTimeout(solanaRpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getSignaturesForAddress',
          params: [raydiumProgram, { limit: 20 }]
        })
      });

      const sigData = await sigResponse.json();
      
      if (!sigData.result || sigData.result.length === 0) {
        return tokens;
      }

      console.log(`[realtime-monitor] Processing ${sigData.result.length} Raydium signatures`);

      for (const sig of sigData.result) {
        // Skip if already seen
        if (seenSignatures.has(sig.signature)) continue;
        seenSignatures.add(sig.signature);
        
        // Keep signature set manageable
        if (seenSignatures.size > 500) {
          const oldest = Array.from(seenSignatures).slice(0, 250);
          oldest.forEach(s => seenSignatures.delete(s));
        }
        
        try {
          const txResponse = await fetchWithTimeout(solanaRpcUrl, {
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
          
          if (!txData.result?.meta?.postTokenBalances) continue;
          
          const tokenBalances = txData.result.meta.postTokenBalances;
          const blockTime = txData.result.blockTime;
          
          for (const balance of tokenBalances) {
            const mint = balance.mint;
            
            // Skip known tokens and already seen tokens
            if (SKIP_TOKENS.has(mint) || seenTokens.has(mint)) continue;
            
            seenTokens.add(mint);
            
            // Keep token set manageable
            if (seenTokens.size > 200) {
              const oldest = Array.from(seenTokens).slice(0, 100);
              oldest.forEach(t => seenTokens.delete(t));
            }
            
            // Get token metadata
            const metadata = await getTokenMetadata(mint);
            
            // Estimate liquidity from transaction balances
            const preBalances = txData.result.meta.preBalances || [];
            const postBalances = txData.result.meta.postBalances || [];
            let liquiditySol = 0;
            
            for (let i = 0; i < preBalances.length; i++) {
              const diff = Math.abs((postBalances[i] || 0) - (preBalances[i] || 0));
              if (diff > liquiditySol) {
                liquiditySol = diff / 1_000_000_000;
              }
            }
            
            // Only include tokens with meaningful liquidity
            if (liquiditySol >= 0.1) {
              const token = {
                contract: mint,
                symbol: `${mint.slice(0, 4).toUpperCase()}`,
                name: `Raydium Token ${mint.slice(0, 6)}`,
                liquidity_sol: Math.round(liquiditySol * 100) / 100,
                holder_count: metadata.holderCount,
                risk_score: metadata.riskScore,
                created_at: blockTime ? new Date(blockTime * 1000).toISOString() : new Date().toISOString(),
                signature: sig.signature,
                platform: 'Raydium',
                top_holder_percent: Math.round(metadata.topHolderPercent * 10) / 10
              };
              
              tokens.push(token);
              console.log(`[realtime-monitor] Found token: ${token.symbol} (${mint.slice(0, 8)}...) | Liq: ${liquiditySol.toFixed(2)} SOL | Risk: ${metadata.riskScore}`);
            }
          }
          
          // Limit tokens per cycle
          if (tokens.length >= 5) break;
          
        } catch (txErr) {
          console.error('[realtime-monitor] Error processing tx:', txErr);
        }
      }
    } catch (error) {
      console.error('[realtime-monitor] Fetch error:', error);
    }
    
    return tokens;
  };

  const startMonitoring = async () => {
    console.log('[realtime-monitor] Starting monitoring loop');
    
    while (isMonitoring && socket.readyState === WebSocket.OPEN) {
      try {
        const tokens = await fetchNewTokens();
        
        // Send each new token
        for (const token of tokens) {
          socket.send(JSON.stringify({
            type: 'token_detected',
            token,
            timestamp: new Date().toISOString()
          }));
        }

        // Send heartbeat
        socket.send(JSON.stringify({
          type: 'heartbeat',
          timestamp: new Date().toISOString(),
          stats: {
            seenSignatures: seenSignatures.size,
            seenTokens: seenTokens.size,
            tokensThisCycle: tokens.length
          }
        }));

        // Wait before next poll
        await new Promise(resolve => setTimeout(resolve, 5000));
        
      } catch (error) {
        console.error('[realtime-monitor] Monitoring error:', error);
        
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({
            type: 'error',
            message: error instanceof Error ? error.message : 'Monitoring error',
            timestamp: new Date().toISOString()
          }));
        }
        
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
    }
    
    console.log('[realtime-monitor] Monitoring loop ended');
  };

  return response;
});
