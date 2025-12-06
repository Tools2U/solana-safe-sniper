import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { X, Rocket, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { parseNumericInput } from "@/utils/validation";

interface ConfigPanelProps {
  userId: string;
  onClose: () => void;
  onStart: () => void;
}

export const ConfigPanel = ({ userId, onClose, onStart }: ConfigPanelProps) => {
  const [configId, setConfigId] = useState<string | null>(null);
  const [snipeMode, setSnipeMode] = useState("new_launch");
  const [executionMode, setExecutionMode] = useState("manual");
  const [riskLevel, setRiskLevel] = useState("balanced");
  const [maxTradeSize, setMaxTradeSize] = useState("1.0");
  const [minLiquidity, setMinLiquidity] = useState("5.0");
  const [maxLiquidity, setMaxLiquidity] = useState("100.0");
  const [maxSlippage, setMaxSlippage] = useState([5]);
  const [requireLpLock, setRequireLpLock] = useState(true);
  const [stopLoss, setStopLoss] = useState("-20");
  const [takeProfit, setTakeProfit] = useState("50");
  const [skipSuspicious, setSkipSuspicious] = useState(true);
  const [autoMode, setAutoMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!userId) return;
    loadConfig();
  }, [userId]);

  const loadConfig = async () => {
    try {
      const { data, error } = await supabase
        .from('snipe_configs')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setConfigId(data.id);
        setSnipeMode(data.snipe_mode);
        setExecutionMode(data.execution_mode);
        setRiskLevel(data.risk_level);
        setMaxTradeSize(data.max_trade_size_sol.toString());
        setMinLiquidity(data.min_liquidity_sol.toString());
        setMaxLiquidity(data.max_liquidity_sol.toString());
        setMaxSlippage([parseFloat(data.max_slippage_percent.toString())]);
        setRequireLpLock(data.require_lp_lock);
        setStopLoss(data.stop_loss_percent.toString());
        setTakeProfit(data.take_profit_percent.toString());
        setSkipSuspicious(data.skip_suspicious_tokens);
        setAutoMode(data.auto_execute);
      }

    } catch (error) {
      console.error('Error loading config:', error);
    } finally {
      setLoading(false);
    }
  };

  const validateConfig = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    const tradeSizeNum = parseNumericInput(maxTradeSize);
    const minLiqNum = parseNumericInput(minLiquidity);
    const maxLiqNum = parseNumericInput(maxLiquidity);
    const stopLossNum = parseNumericInput(stopLoss);
    const takeProfitNum = parseNumericInput(takeProfit);
    
    if (tradeSizeNum <= 0 || tradeSizeNum > 100) {
      newErrors.maxTradeSize = 'Trade size must be 0.001 - 100 SOL';
    }
    if (minLiqNum < 0) {
      newErrors.minLiquidity = 'Cannot be negative';
    }
    if (maxLiqNum <= minLiqNum) {
      newErrors.maxLiquidity = 'Must be greater than min liquidity';
    }
    if (maxSlippage[0] > 50) {
      newErrors.maxSlippage = 'Max slippage is 50%';
    }
    if (stopLossNum > 0) {
      newErrors.stopLoss = 'Stop loss must be negative';
    }
    if (takeProfitNum <= 0) {
      newErrors.takeProfit = 'Take profit must be positive';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveConfig = async () => {
    if (!validateConfig()) {
      toast.error('Please fix validation errors');
      return;
    }
    
    setSaving(true);
    try {
      const configData = {
        user_id: userId,
        snipe_mode: snipeMode as "new_launch" | "liquidity_addition" | "copy_trading" | "reentry",
        execution_mode: executionMode as "manual" | "semi_automated" | "fully_automated",
        risk_level: riskLevel as "conservative" | "balanced" | "aggressive",
        max_trade_size_sol: parseFloat(maxTradeSize),
        min_liquidity_sol: parseFloat(minLiquidity),
        max_liquidity_sol: parseFloat(maxLiquidity),
        max_slippage_percent: maxSlippage[0],
        require_lp_lock: requireLpLock,
        stop_loss_percent: parseFloat(stopLoss),
        take_profit_percent: parseFloat(takeProfit),
        skip_suspicious_tokens: skipSuspicious,
        auto_execute: autoMode,
        is_active: true
      };

      if (configId) {
        const { error } = await supabase
          .from('snipe_configs')
          .update(configData)
          .eq('id', configId);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('snipe_configs')
          .insert([configData])
          .select()
          .single();

        if (error) throw error;
        if (data) setConfigId(data.id);
      }

      toast.success("Configuration saved successfully");
    } catch (error) {
      console.error('Error saving config:', error);
      toast.error("Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async () => {
    await handleSaveConfig();
    toast.success("SolaSnipe initialized", {
      description: "Monitoring blockchain for opportunities...",
    });
    onStart();
    onClose();
  };

  if (loading) {
    return (
      <Card className="p-6 glow-border">
        <p className="text-center text-muted-foreground">Loading configuration...</p>
      </Card>
    );
  }

  return (
    <Card className="p-6 glow-border relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={onClose}
        className="absolute top-4 right-4"
      >
        <X className="w-4 h-4" />
      </Button>

      <div className="mb-6">
        <h2 className="text-2xl font-bold text-primary mb-2">Configuration</h2>
        <p className="text-sm text-muted-foreground">
          Set your sniping parameters and risk preferences
        </p>
      </div>

      <Tabs defaultValue="entry" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="entry">Entry Conditions</TabsTrigger>
          <TabsTrigger value="risk">Risk Management</TabsTrigger>
          <TabsTrigger value="execution">Execution</TabsTrigger>
        </TabsList>

        <TabsContent value="entry" className="space-y-4 mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Snipe Mode</Label>
              <Select value={snipeMode} onValueChange={setSnipeMode}>
                <SelectTrigger className="glow-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new_launch">New Token Launch</SelectItem>
                  <SelectItem value="liquidity_addition">Liquidity Addition</SelectItem>
                  <SelectItem value="copy_trading">Copy Trading</SelectItem>
                  <SelectItem value="reentry">Re-entry Detection</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Max Trade Size (SOL)</Label>
              <Input
                type="number"
                step="0.1"
                min="0.001"
                max="100"
                value={maxTradeSize}
                onChange={(e) => setMaxTradeSize(e.target.value)}
                className={`glow-border font-mono ${errors.maxTradeSize ? 'border-destructive' : ''}`}
              />
              {errors.maxTradeSize && (
                <p className="text-xs text-destructive">{errors.maxTradeSize}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Min Liquidity (SOL)</Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                value={minLiquidity}
                onChange={(e) => setMinLiquidity(e.target.value)}
                className={`glow-border font-mono ${errors.minLiquidity ? 'border-destructive' : ''}`}
              />
              {errors.minLiquidity && (
                <p className="text-xs text-destructive">{errors.minLiquidity}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Max Liquidity (SOL)</Label>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                value={maxLiquidity}
                onChange={(e) => setMaxLiquidity(e.target.value)}
                className={`glow-border font-mono ${errors.maxLiquidity ? 'border-destructive' : ''}`}
              />
              {errors.maxLiquidity && (
                <p className="text-xs text-destructive">{errors.maxLiquidity}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Max Slippage: {maxSlippage[0]}%</Label>
            <Slider
              value={maxSlippage}
              onValueChange={setMaxSlippage}
              max={50}
              step={1}
              className="w-full"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 glow-border">
            <div>
              <Label>Require LP Lock</Label>
              <p className="text-xs text-muted-foreground">Only enter tokens with locked liquidity</p>
            </div>
            <Switch checked={requireLpLock} onCheckedChange={setRequireLpLock} />
          </div>
        </TabsContent>

        <TabsContent value="risk" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>Risk Level</Label>
            <Select value={riskLevel} onValueChange={setRiskLevel}>
              <SelectTrigger className="glow-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="conservative">Conservative</SelectItem>
                <SelectItem value="balanced">Balanced</SelectItem>
                <SelectItem value="aggressive">Aggressive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Stop Loss (%)</Label>
              <Input
                type="number"
                max="0"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className={`glow-border font-mono ${errors.stopLoss ? 'border-destructive' : ''}`}
              />
              {errors.stopLoss && (
                <p className="text-xs text-destructive">{errors.stopLoss}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Take Profit (%)</Label>
              <Input
                type="number"
                min="1"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                className={`glow-border font-mono ${errors.takeProfit ? 'border-destructive' : ''}`}
              />
              {errors.takeProfit && (
                <p className="text-xs text-destructive">{errors.takeProfit}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 glow-border">
            <div>
              <Label>Skip Suspicious Tokens</Label>
              <p className="text-xs text-muted-foreground">Auto-reject high-risk contracts</p>
            </div>
            <Switch checked={skipSuspicious} onCheckedChange={setSkipSuspicious} />
          </div>
        </TabsContent>

        <TabsContent value="execution" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>Execution Mode</Label>
            <Select value={executionMode} onValueChange={setExecutionMode}>
              <SelectTrigger className="glow-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual Confirmation</SelectItem>
                <SelectItem value="semi_automated">Semi-Automated</SelectItem>
                <SelectItem value="fully_automated">Fully Automated (Safe)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 glow-border">
            <div>
              <Label>Auto-Execute Approved Tokens</Label>
              <p className="text-xs text-muted-foreground">Instantly buy tokens that pass all filters</p>
            </div>
            <Switch checked={autoMode} onCheckedChange={setAutoMode} />
          </div>
        </TabsContent>
      </Tabs>

      <div className="mt-6 flex gap-3">
        <Button variant="outline" onClick={handleSaveConfig} className="flex-1" disabled={saving}>
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          {saving ? 'Saving...' : 'Save Config'}
        </Button>
        <Button onClick={handleStart} className="flex-1 glow-primary" disabled={saving}>
          <Rocket className="w-4 h-4 mr-2" />
          Start SolaSnipe
        </Button>
      </div>
    </Card>
  );
};
