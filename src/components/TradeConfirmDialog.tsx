import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, TrendingUp } from "lucide-react";

interface TradeConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  token: {
    symbol: string;
    contract: string;
    riskScore: number;
    liquidity: number;
  };
  action: 'buy' | 'sell';
  amount: number;
}

export const TradeConfirmDialog = ({
  open,
  onOpenChange,
  onConfirm,
  token,
  action,
  amount
}: TradeConfirmDialogProps) => {
  const isHighRisk = token.riskScore > 70;
  const isLowLiquidity = token.liquidity < 5;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="glow-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            Confirm {action === 'buy' ? 'Entry' : 'Exit'}
          </AlertDialogTitle>
          <AlertDialogDescription className="space-y-4">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-secondary/50 border border-border">
              <div>
                <p className="text-xs text-muted-foreground">Token</p>
                <p className="font-bold">{token.symbol}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="font-bold font-mono">{amount} SOL</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Risk Score</p>
                <Badge variant={isHighRisk ? "destructive" : "outline"}>
                  {token.riskScore}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Liquidity</p>
                <p className={`font-bold font-mono ${isLowLiquidity ? 'text-warning' : ''}`}>
                  {token.liquidity} SOL
                </p>
              </div>
            </div>

            {(isHighRisk || isLowLiquidity) && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/50">
                <AlertTriangle className="w-4 h-4 text-destructive mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-destructive">Warning</p>
                  {isHighRisk && (
                    <p className="text-xs text-muted-foreground">
                      High risk score detected. Proceed with caution.
                    </p>
                  )}
                  {isLowLiquidity && (
                    <p className="text-xs text-muted-foreground">
                      Low liquidity may result in high slippage.
                    </p>
                  )}
                </div>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              This will execute a {action} transaction on Solana mainnet. Make sure you have reviewed all details.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="glow-primary">
            Confirm {action === 'buy' ? 'Entry' : 'Exit'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
