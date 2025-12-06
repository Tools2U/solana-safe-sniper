-- Add UPDATE policy for trade_history (needed when trades complete/fail)
CREATE POLICY "Users can update own trade history" 
ON public.trade_history 
FOR UPDATE 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);