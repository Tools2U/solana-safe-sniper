import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Download, 
  FileText, 
  TrendingUp, 
  TrendingDown, 
  Clock,
  Filter,
  Loader2,
  RefreshCw
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { TradeRecord, generateCSV, downloadCSV, generateTaxReport } from "@/utils/csvExport";

interface TradeHistoryProps {
  userId: string;
}

type FilterStatus = 'all' | 'completed' | 'pending' | 'failed';
type FilterAction = 'all' | 'buy' | 'sell';

export const TradeHistory = ({ userId }: TradeHistoryProps) => {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [filterAction, setFilterAction] = useState<FilterAction>('all');

  const loadTrades = useCallback(async () => {
    if (!userId) return;
    
    setLoading(true);
    try {
      let query = supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (filterStatus !== 'all') {
        query = query.eq('status', filterStatus);
      }
      if (filterAction !== 'all') {
        query = query.eq('action', filterAction);
      }

      const { data, error } = await query.limit(100);

      if (error) throw error;
      setTrades(data || []);
    } catch (error) {
      console.error('Error loading trades:', error);
      toast.error('Failed to load trade history');
    } finally {
      setLoading(false);
    }
  }, [userId, filterStatus, filterAction]);

  useEffect(() => {
    loadTrades();
  }, [loadTrades]);

  // Subscribe to realtime updates
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel('trade-history-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trade_history',
          filter: `user_id=eq.${userId}`
        },
        () => {
          loadTrades();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadTrades]);

  const handleExportCSV = async () => {
    if (trades.length === 0) {
      toast.error('No trades to export');
      return;
    }

    setExporting(true);
    try {
      // Fetch all trades for export (not just filtered)
      const { data, error } = await supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error('No trades to export');
        return;
      }

      const csvContent = generateCSV(data);
      const filename = `solasnipe-trades-${new Date().toISOString().split('T')[0]}.csv`;
      downloadCSV(csvContent, filename);
      
      toast.success('Trade history exported', {
        description: `${data.length} trades exported to ${filename}`
      });
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Failed to export trades');
    } finally {
      setExporting(false);
    }
  };

  const handleExportTaxReport = async () => {
    if (trades.length === 0) {
      toast.error('No trades to export');
      return;
    }

    setExporting(true);
    try {
      const { data, error } = await supabase
        .from('trade_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error('No trades to export');
        return;
      }

      const reportContent = generateTaxReport(data);
      const filename = `solasnipe-tax-report-${new Date().toISOString().split('T')[0]}.csv`;
      downloadCSV(reportContent, filename);
      
      toast.success('Tax report exported', {
        description: `Report with ${data.length} trades generated`
      });
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Failed to generate tax report');
    } finally {
      setExporting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
      case 'success':
        return <Badge variant="outline" className="text-success border-success/50">Completed</Badge>;
      case 'pending':
        return <Badge variant="outline" className="text-warning border-warning/50">Pending</Badge>;
      case 'failed':
        return <Badge variant="outline" className="text-destructive border-destructive/50">Failed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getActionIcon = (action: string) => {
    return action === 'buy' 
      ? <TrendingUp className="w-4 h-4 text-success" />
      : <TrendingDown className="w-4 h-4 text-primary" />;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const truncateAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Trade History</h3>
          <Badge variant="outline" className="font-mono text-xs">
            {trades.length} trades
          </Badge>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadTrades}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            disabled={exporting || trades.length === 0}
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4 mr-1" />
            )}
            CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportTaxReport}
            disabled={exporting || trades.length === 0}
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4 mr-1" />
            )}
            Tax Report
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as FilterStatus)}>
          <SelectTrigger className="w-[140px] h-8">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterAction} onValueChange={(v) => setFilterAction(v as FilterAction)}>
          <SelectTrigger className="w-[120px] h-8">
            <SelectValue placeholder="Action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Actions</SelectItem>
            <SelectItem value="buy">Buy</SelectItem>
            <SelectItem value="sell">Sell</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <ScrollArea className="h-[300px]">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : trades.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6">
            <Clock className="w-12 h-12 text-muted-foreground mb-3 opacity-50" />
            <p className="text-muted-foreground">No trades found</p>
            <p className="text-sm text-muted-foreground/70">Your trade history will appear here</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[100px]">Date</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Token</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trades.map((trade) => (
                <TableRow key={trade.id} className="hover:bg-secondary/30">
                  <TableCell className="font-mono text-xs">
                    {formatDate(trade.created_at)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getActionIcon(trade.action)}
                      <span className="uppercase font-medium">{trade.action}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-mono font-bold">{trade.token_symbol}</span>
                      <span className="text-xs text-muted-foreground font-mono">
                        {truncateAddress(trade.token_contract)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {trade.amount_sol?.toFixed(4) || '0'} SOL
                  </TableCell>
                  <TableCell>
                    {getStatusBadge(trade.status)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ScrollArea>
    </Card>
  );
};
