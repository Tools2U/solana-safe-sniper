class RateLimiter {
  private requests: number[] = [];
  private readonly maxRequests: number;
  private readonly timeWindow: number; // in milliseconds

  constructor(maxRequests: number = 10, timeWindowSeconds: number = 1) {
    this.maxRequests = maxRequests;
    this.timeWindow = timeWindowSeconds * 1000;
  }

  async acquire(): Promise<void> {
    const now = Date.now();
    
    // Remove old requests outside the time window
    this.requests = this.requests.filter(time => now - time < this.timeWindow);

    if (this.requests.length >= this.maxRequests) {
      const oldestRequest = this.requests[0];
      const waitTime = this.timeWindow - (now - oldestRequest);
      
      console.log(`Rate limit reached. Waiting ${waitTime}ms...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      
      return this.acquire(); // Retry after waiting
    }

    this.requests.push(now);
  }

  reset(): void {
    this.requests = [];
  }
}

// Public RPC rate limiter: 10 requests per second
export const solanaRpcLimiter = new RateLimiter(10, 1);

// Edge function rate limiter: 100 requests per minute
export const edgeFunctionLimiter = new RateLimiter(100, 60);
