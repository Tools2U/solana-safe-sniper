import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Eye, Plus, Trash2, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface WalletTrackerProps {
  isActive: boolean;
  userId: string;
}

interface TrackedWallet {
  id: string;
  wallet_address: string;
  label: string;
  is_active: boolean;
  total_trades: number;
}

export const WalletTracker = ({ isActive, userId }: WalletTrackerProps) => {
  const [wallets, setWallets] = useState<TrackedWallet[]>([]);
  const [newAddress, setNewAddress] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!userId) return;
    
    loadWallets();

    // Subscribe to realtime updates
    const channel = supabase
      .channel('wallet-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tracked_wallets',
          filter: `user_id=eq.${userId}`
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setWallets(prev => [payload.new as TrackedWallet, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            setWallets(prev => prev.map(w => 
              w.id === payload.new.id ? payload.new as TrackedWallet : w
            ));
          } else if (payload.eventType === 'DELETE') {
            setWallets(prev => prev.filter(w => w.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);
  
  // Separate effect for wallet polling to avoid stale closure
  useEffect(() => {
    if (!isActive || wallets.length === 0) return;
    
    const pollInterval = setInterval(async () => {
      const activeWallets = wallets.filter(w => w.is_active);
      for (const wallet of activeWallets) {
        await checkWalletActivity(wallet);
      }
    }, 30000);

    return () => clearInterval(pollInterval);
  }, [isActive, wallets]);

  const checkWalletActivity = async (wallet: TrackedWallet) => {
    try {
      const { data, error } = await supabase.functions.invoke('track-wallet', {
        body: { walletAddress: wallet.wallet_address }
      });

      if (error) throw error;

      if (data?.transactions?.length > 0) {
        // Update trade count
        const newCount = wallet.total_trades + data.transactions.length;
        await supabase
          .from('tracked_wallets')
          .update({ total_trades: newCount })
          .eq('id', wallet.id);

        // Check for token swaps in recent transactions
        const swapTx = data.transactions.find((tx: any) => tx.tokenSwap);
        if (swapTx) {
          toast.info(`${wallet.label} - New swap detected!`, {
            description: `Token: ${swapTx.tokenSymbol || 'Unknown'}`,
            action: {
              label: 'View',
              onClick: () => window.open(`https://solscan.io/tx/${swapTx.signature}`, '_blank')
            }
          });
        } else {
          toast.info(`${wallet.label} - ${data.transactions.length} new transactions`);
        }
      }
    } catch (error) {
      console.error('Error checking wallet activity:', error);
    }
  };

  const loadWallets = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('tracked_wallets')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setWallets(data);
    } catch (error) {
      console.error('Error loading wallets:', error);
      toast.error("Failed to load tracked wallets");
    } finally {
      setLoading(false);
    }
  };

  const handleAddWallet = async () => {
    // Validate Solana address format
    const addressRegex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    if (!newAddress || !addressRegex.test(newAddress)) {
      toast.error("Please enter a valid Solana wallet address");
      return;
    }

    if (!userId) {
      toast.error("Please sign in first");
      return;
    }

    setAdding(true);
    try {
      const { data, error } = await supabase
        .from('tracked_wallets')
        .insert({
          user_id: userId,
          wallet_address: newAddress.trim(),
          label: newLabel.trim() || "New Wallet",
          is_active: true
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          toast.error("This wallet is already being tracked");
        } else {
          throw error;
        }
        return;
      }

      if (data) {
        setNewAddress("");
        setNewLabel("");
        toast.success("Wallet added to tracking list");
      }
    } catch (error) {
      console.error('Error adding wallet:', error);
      toast.error("Failed to add wallet");
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveWallet = async (id: string) => {
    try {
      const { error } = await supabase
        .from('tracked_wallets')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast.info("Wallet removed from tracking");
    } catch (error) {
      console.error('Error removing wallet:', error);
      toast.error("Failed to remove wallet");
    }
  };

  const handleToggleActive = async (id: string, currentState: boolean) => {
    try {
      const { error } = await supabase
        .from('tracked_wallets')
        .update({ is_active: !currentState })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error toggling wallet:', error);
      toast.error("Failed to update wallet status");
    }
  };

  if (loading) {
    return (
      <Card className="p-4 glow-border h-full">
        <p className="text-center text-muted-foreground">Loading...</p>
      </Card>
    );
  }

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

      <div className="space-y-2 mb-4">
        <Input
          placeholder="Wallet address..."
          value={newAddress}
          onChange={(e) => setNewAddress(e.target.value)}
          className="glow-border font-mono text-xs"
        />
        <div className="flex gap-2">
          <Input
            placeholder="Label (optional)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="glow-border flex-1"
          />
          <Button size="icon" onClick={handleAddWallet} className="glow-primary shrink-0" disabled={adding}>
            {adding ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <ScrollArea className="h-[350px]">
        <div className="space-y-3">
          {wallets.length === 0 ? (
            <div className="text-center py-8">
              <Eye className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-50" />
              <p className="text-sm text-muted-foreground">No wallets tracked yet</p>
              <p className="text-xs text-muted-foreground mt-1">Add a wallet address to start tracking</p>
            </div>
          ) : (
            wallets.map((wallet) => (
              <div
                key={wallet.id}
                className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <p className="font-bold text-sm mb-1">{wallet.label}</p>
                    <button
                      onClick={() => window.open(`https://solscan.io/account/${wallet.wallet_address}`, '_blank')}
                      className="text-xs text-muted-foreground font-mono break-all hover:text-primary transition-colors cursor-pointer text-left"
                    >
                      {wallet.wallet_address.slice(0, 8)}...{wallet.wallet_address.slice(-8)}
                    </button>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleRemoveWallet(wallet.id)}
                    className="h-6 w-6"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleActive(wallet.id, wallet.is_active)}
                      className="cursor-pointer"
                    >
                      <Badge 
                        variant={wallet.is_active ? "default" : "secondary"} 
                        className="text-xs"
                      >
                        {wallet.is_active ? "Active" : "Paused"}
                      </Badge>
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono font-bold text-primary">{wallet.total_trades}</span> trades
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </Card>
  );
};
