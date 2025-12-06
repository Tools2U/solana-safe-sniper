import { z } from 'zod';

// Solana address validation (base58, 32-44 chars)
export const solanaAddressSchema = z.string()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, 'Invalid Solana address format')
  .or(z.literal('')); // Allow empty

// Config validation schema
export const snipeConfigSchema = z.object({
  maxTradeSize: z.number()
    .min(0.001, 'Minimum trade size is 0.001 SOL')
    .max(100, 'Maximum trade size is 100 SOL'),
  minLiquidity: z.number()
    .min(0, 'Minimum liquidity cannot be negative')
    .max(10000, 'Maximum liquidity filter is 10,000 SOL'),
  maxLiquidity: z.number()
    .min(0.1, 'Maximum liquidity must be at least 0.1 SOL')
    .max(100000, 'Maximum liquidity filter is 100,000 SOL'),
  maxSlippage: z.number()
    .min(0.1, 'Minimum slippage is 0.1%')
    .max(50, 'Maximum slippage is 50%'),
  stopLoss: z.number()
    .min(-100, 'Stop loss cannot exceed -100%')
    .max(0, 'Stop loss must be negative'),
  takeProfit: z.number()
    .min(1, 'Take profit must be at least 1%')
    .max(10000, 'Maximum take profit is 10,000%'),
}).refine(data => data.minLiquidity < data.maxLiquidity, {
  message: 'Min liquidity must be less than max liquidity',
  path: ['minLiquidity']
});

// Validate numeric input
export const parseNumericInput = (value: string, fallback: number = 0): number => {
  const parsed = parseFloat(value);
  if (isNaN(parsed)) return fallback;
  return parsed;
};

// Validate trade amount
export const validateTradeAmount = (amountSol: number): { valid: boolean; error?: string } => {
  if (amountSol <= 0) {
    return { valid: false, error: 'Trade amount must be positive' };
  }
  if (amountSol < 0.001) {
    return { valid: false, error: 'Minimum trade is 0.001 SOL' };
  }
  if (amountSol > 100) {
    return { valid: false, error: 'Maximum trade is 100 SOL' };
  }
  return { valid: true };
};

// Validate slippage
export const validateSlippage = (slippageBps: number): { valid: boolean; error?: string } => {
  if (slippageBps < 10) {
    return { valid: false, error: 'Minimum slippage is 0.1% (10 bps)' };
  }
  if (slippageBps > 5000) {
    return { valid: false, error: 'Maximum slippage is 50% (5000 bps)' };
  }
  return { valid: true };
};

// Sanitize string input
export const sanitizeInput = (input: string): string => {
  return input.trim().replace(/[<>]/g, '');
};
