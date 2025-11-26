import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Wallet, RefreshCw } from 'lucide-react';
import { useSolanaBalance } from '@/hooks/useSolanaBalance';

export const WalletConnect = () => {
  const { publicKey, connected } = useWallet();
  const { balance, loading, refetch } = useSolanaBalance();

  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Wallet Connection</h3>
        </div>
        {connected && (
          <Badge variant="default" className="font-mono text-xs">
            Connected
          </Badge>
        )}
      </div>

      <div className="space-y-3">
        <WalletMultiButton className="!bg-primary !text-primary-foreground hover:!bg-primary/90 !h-10 !rounded-lg !font-semibold !transition-all !w-full" />
        
        {connected && publicKey && (
          <div className="mt-3 space-y-2">
            <div className="p-3 rounded-lg bg-secondary/50 border border-border">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Balance</p>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={refetch}
                  disabled={loading}
                  className="h-6 w-6"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
              <p className="text-xl font-bold font-mono text-primary">
                {balance.toFixed(4)} SOL
              </p>
            </div>
            
            <div className="p-3 rounded-lg bg-secondary/50 border border-border">
              <p className="text-xs text-muted-foreground mb-1">Connected Address:</p>
              <p className="text-xs font-mono text-foreground break-all">
                {publicKey.toBase58()}
              </p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
