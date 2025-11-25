import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { X, Rocket } from "lucide-react";
import { toast } from "sonner";

interface ConfigPanelProps {
  onClose: () => void;
  onStart: () => void;
}

export const ConfigPanel = ({ onClose, onStart }: ConfigPanelProps) => {
  const [maxSlippage, setMaxSlippage] = useState([5]);
  const [autoMode, setAutoMode] = useState(false);

  const handleStart = () => {
    toast.success("SolaSnipe initialized", {
      description: "Monitoring blockchain for opportunities...",
    });
    onStart();
    onClose();
  };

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
              <Select defaultValue="launch">
                <SelectTrigger className="glow-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="launch">New Token Launch</SelectItem>
                  <SelectItem value="liquidity">Liquidity Addition</SelectItem>
                  <SelectItem value="copy">Copy Trading</SelectItem>
                  <SelectItem value="reentry">Re-entry Detection</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Max Trade Size (SOL)</Label>
              <Input type="number" placeholder="1.0" defaultValue="1.0" className="glow-border font-mono" />
            </div>

            <div className="space-y-2">
              <Label>Min Liquidity (SOL)</Label>
              <Input type="number" placeholder="5.0" defaultValue="5.0" className="glow-border font-mono" />
            </div>

            <div className="space-y-2">
              <Label>Max Liquidity (SOL)</Label>
              <Input type="number" placeholder="100.0" defaultValue="100.0" className="glow-border font-mono" />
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
            <Switch defaultChecked />
          </div>
        </TabsContent>

        <TabsContent value="risk" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>Risk Level</Label>
            <Select defaultValue="balanced">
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
              <Input type="number" placeholder="-20" defaultValue="-20" className="glow-border font-mono" />
            </div>

            <div className="space-y-2">
              <Label>Take Profit (%)</Label>
              <Input type="number" placeholder="50" defaultValue="50" className="glow-border font-mono" />
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 glow-border">
            <div>
              <Label>Skip Suspicious Tokens</Label>
              <p className="text-xs text-muted-foreground">Auto-reject high-risk contracts</p>
            </div>
            <Switch defaultChecked />
          </div>
        </TabsContent>

        <TabsContent value="execution" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>Execution Mode</Label>
            <Select defaultValue="manual">
              <SelectTrigger className="glow-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual Confirmation</SelectItem>
                <SelectItem value="semi">Semi-Automated</SelectItem>
                <SelectItem value="auto">Fully Automated (Safe)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Wallet Address</Label>
            <Input 
              placeholder="Enter your Solana wallet address" 
              className="glow-border font-mono text-xs"
            />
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
        <Button variant="outline" onClick={onClose} className="flex-1">
          Cancel
        </Button>
        <Button onClick={handleStart} className="flex-1 glow-primary">
          <Rocket className="w-4 h-4 mr-2" />
          Start SolaSnipe
        </Button>
      </div>
    </Card>
  );
};
