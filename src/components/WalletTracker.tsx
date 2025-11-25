import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Eye, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface WalletTrackerProps {
  isActive: boolean;
}

const mockWallets = [
  { address: "8mKp3...5h9L", label: "Whale #1", activity: "Active", trades: 12 },
  { address: "2nQr7...3m1K", label: "Smart Trader", activity: "Idle", trades: 8 },
  { address: "7hLp2...9k4M", label: "Early Bird", activity: "Active", trades: 24 },
];

export const WalletTracker = ({ isActive }: WalletTrackerProps) => {
  const [wallets, setWallets] = useState(mockWallets);
  const [newAddress, setNewAddress] = useState("");

  const handleAddWallet = () => {
    if (newAddress.length > 5) {
      setWallets([...wallets, {
        address: newAddress.slice(0, 5) + "..." + newAddress.slice(-4),
        label: "New Wallet",
        activity: "Active",
        trades: 0
      }]);
      setNewAddress("");
      toast.success("Wallet added to tracking list");
    }
  };

  const handleRemoveWallet = (idx: number) => {
    setWallets(wallets.filter((_, i) => i !== idx));
    toast.info("Wallet removed from tracking");
  };

  return (
    <Card className="p-4 glow-border h-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Eye className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Wallet Tracker</h3>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          {wallets.length} Tracked
        </Badge>
      </div>

      <div className="flex gap-2 mb-4">
        <Input
          placeholder="Wallet address..."
          value={newAddress}
          onChange={(e) => setNewAddress(e.target.value)}
          className="glow-border font-mono text-xs"
        />
        <Button size="icon" onClick={handleAddWallet} className="glow-primary shrink-0">
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      <ScrollArea className="h-[350px]">
        <div className="space-y-3">
          {wallets.map((wallet, idx) => (
            <div
              key={idx}
              className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <p className="font-bold text-sm mb-1">{wallet.label}</p>
                  <p className="text-xs text-muted-foreground font-mono">{wallet.address}</p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleRemoveWallet(idx)}
                  className="h-6 w-6"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={wallet.activity === "Active" ? "default" : "secondary"} className="text-xs">
                    {wallet.activity}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono font-bold text-primary">{wallet.trades}</span> trades
                </p>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </Card>
  );
};
