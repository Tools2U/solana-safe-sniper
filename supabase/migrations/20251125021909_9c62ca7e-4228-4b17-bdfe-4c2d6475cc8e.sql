-- Create enum for snipe modes
CREATE TYPE public.snipe_mode AS ENUM (
  'new_launch',
  'liquidity_addition',
  'copy_trading',
  'reentry'
);

-- Create enum for risk levels
CREATE TYPE public.risk_level AS ENUM (
  'conservative',
  'balanced',
  'aggressive'
);

-- Create enum for execution modes
CREATE TYPE public.execution_mode AS ENUM (
  'manual',
  'semi_automated',
  'fully_automated'
);

-- Create user profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  wallet_address TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Create snipe configurations table
CREATE TABLE public.snipe_configs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Default Config',
  snipe_mode public.snipe_mode NOT NULL DEFAULT 'new_launch',
  execution_mode public.execution_mode NOT NULL DEFAULT 'manual',
  risk_level public.risk_level NOT NULL DEFAULT 'balanced',
  max_trade_size_sol DECIMAL(10, 4) NOT NULL DEFAULT 1.0,
  min_liquidity_sol DECIMAL(10, 4) NOT NULL DEFAULT 5.0,
  max_liquidity_sol DECIMAL(10, 4) NOT NULL DEFAULT 100.0,
  max_slippage_percent DECIMAL(5, 2) NOT NULL DEFAULT 5.0,
  require_lp_lock BOOLEAN NOT NULL DEFAULT TRUE,
  stop_loss_percent DECIMAL(5, 2) NOT NULL DEFAULT -20.0,
  take_profit_percent DECIMAL(5, 2) NOT NULL DEFAULT 50.0,
  skip_suspicious_tokens BOOLEAN NOT NULL DEFAULT TRUE,
  auto_execute BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE public.snipe_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own configs"
  ON public.snipe_configs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own configs"
  ON public.snipe_configs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own configs"
  ON public.snipe_configs FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own configs"
  ON public.snipe_configs FOR DELETE
  USING (auth.uid() = user_id);

-- Create tracked wallets table
CREATE TABLE public.tracked_wallets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  total_trades INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, wallet_address)
);

ALTER TABLE public.tracked_wallets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own tracked wallets"
  ON public.tracked_wallets FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own tracked wallets"
  ON public.tracked_wallets FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own tracked wallets"
  ON public.tracked_wallets FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own tracked wallets"
  ON public.tracked_wallets FOR DELETE
  USING (auth.uid() = user_id);

-- Create trade history table
CREATE TABLE public.trade_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  token_symbol TEXT NOT NULL,
  token_contract TEXT NOT NULL,
  action TEXT NOT NULL,
  amount_sol DECIMAL(10, 4),
  status TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

ALTER TABLE public.trade_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own trade history"
  ON public.trade_history FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own trade history"
  ON public.trade_history FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_snipe_configs_updated_at
  BEFORE UPDATE ON public.snipe_configs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_tracked_wallets_updated_at
  BEFORE UPDATE ON public.tracked_wallets
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Create function to handle new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id);
  
  INSERT INTO public.snipe_configs (user_id, name, is_active)
  VALUES (NEW.id, 'Default Configuration', TRUE);
  
  RETURN NEW;
END;
$$;

-- Create trigger for new user signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();