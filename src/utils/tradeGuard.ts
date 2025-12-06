/**
 * TradeGuard - Prevents double-clicks and spam on trade actions
 */

type TradeAction = 'buy' | 'sell' | 'close';

interface PendingTrade {
  tokenContract: string;
  action: TradeAction;
  timestamp: number;
}

class TradeGuard {
  private pendingTrades: Map<string, PendingTrade> = new Map();
  private readonly lockDurationMs = 30000; // 30 seconds lock per trade

  /**
   * Check if a trade action is allowed (not already pending)
   */
  canExecute(tokenContract: string, action: TradeAction): boolean {
    const key = `${tokenContract}-${action}`;
    const pending = this.pendingTrades.get(key);
    
    if (!pending) return true;
    
    // Check if lock has expired
    if (Date.now() - pending.timestamp > this.lockDurationMs) {
      this.pendingTrades.delete(key);
      return true;
    }
    
    return false;
  }

  /**
   * Mark a trade as pending (locks further attempts)
   */
  startTrade(tokenContract: string, action: TradeAction): void {
    const key = `${tokenContract}-${action}`;
    this.pendingTrades.set(key, {
      tokenContract,
      action,
      timestamp: Date.now()
    });
  }

  /**
   * Complete a trade (removes the lock)
   */
  completeTrade(tokenContract: string, action: TradeAction): void {
    const key = `${tokenContract}-${action}`;
    this.pendingTrades.delete(key);
  }

  /**
   * Clear all pending trades (e.g., on component unmount)
   */
  clearAll(): void {
    this.pendingTrades.clear();
  }

  /**
   * Check if any trade is pending for a token
   */
  hasPendingTrade(tokenContract: string): boolean {
    for (const [key] of this.pendingTrades) {
      if (key.startsWith(tokenContract)) return true;
    }
    return false;
  }
}

export const tradeGuard = new TradeGuard();
