-- Enable realtime for trade_history table
ALTER PUBLICATION supabase_realtime ADD TABLE public.trade_history;

-- Enable realtime for tracked_wallets table
ALTER PUBLICATION supabase_realtime ADD TABLE public.tracked_wallets;