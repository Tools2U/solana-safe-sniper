// CSV Export utility for trade history

export interface TradeRecord {
  id: string;
  created_at: string;
  token_symbol: string;
  token_contract: string;
  action: string;
  amount_sol: number | null;
  status: string;
  details: string | null;
}

export const formatTradeForCSV = (trade: TradeRecord): Record<string, string> => {
  const date = new Date(trade.created_at);
  
  // Parse details if it's JSON
  let parsedDetails = '';
  if (trade.details) {
    try {
      const detailsObj = JSON.parse(trade.details);
      parsedDetails = Object.entries(detailsObj)
        .map(([key, value]) => `${key}: ${value}`)
        .join('; ');
    } catch {
      parsedDetails = trade.details;
    }
  }

  return {
    'Date': date.toISOString().split('T')[0],
    'Time (UTC)': date.toISOString().split('T')[1].split('.')[0],
    'Action': trade.action.toUpperCase(),
    'Token Symbol': trade.token_symbol,
    'Token Contract': trade.token_contract,
    'Amount (SOL)': trade.amount_sol?.toFixed(6) || '0',
    'Status': trade.status,
    'Details': parsedDetails,
    'Transaction ID': trade.id
  };
};

export const generateCSV = (trades: TradeRecord[]): string => {
  if (trades.length === 0) {
    return '';
  }

  const formattedTrades = trades.map(formatTradeForCSV);
  const headers = Object.keys(formattedTrades[0]);
  
  // Build CSV content
  const csvRows: string[] = [];
  
  // Header row
  csvRows.push(headers.map(h => `"${h}"`).join(','));
  
  // Data rows
  for (const trade of formattedTrades) {
    const values = headers.map(header => {
      const value = trade[header] || '';
      // Escape quotes and wrap in quotes
      return `"${value.replace(/"/g, '""')}"`;
    });
    csvRows.push(values.join(','));
  }
  
  return csvRows.join('\n');
};

export const downloadCSV = (csvContent: string, filename: string): void => {
  // Add BOM for Excel compatibility
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  // Clean up
  URL.revokeObjectURL(url);
};

export const generateTaxReport = (trades: TradeRecord[]): string => {
  // Generate a more detailed tax-focused report
  const buyTrades = trades.filter(t => t.action === 'buy' && t.status === 'completed');
  const sellTrades = trades.filter(t => t.action === 'sell' && t.status === 'completed');
  
  const totalBuySol = buyTrades.reduce((sum, t) => sum + (t.amount_sol || 0), 0);
  const totalSellSol = sellTrades.reduce((sum, t) => sum + (t.amount_sol || 0), 0);
  const netPnL = totalSellSol - totalBuySol;
  
  let report = 'SOLASNIPE TAX REPORT\n';
  report += '=====================\n\n';
  report += `Report Generated: ${new Date().toISOString()}\n`;
  report += `Total Transactions: ${trades.length}\n`;
  report += `Buy Transactions: ${buyTrades.length}\n`;
  report += `Sell Transactions: ${sellTrades.length}\n`;
  report += `Total SOL Spent (Buys): ${totalBuySol.toFixed(6)} SOL\n`;
  report += `Total SOL Received (Sells): ${totalSellSol.toFixed(6)} SOL\n`;
  report += `Net P&L: ${netPnL >= 0 ? '+' : ''}${netPnL.toFixed(6)} SOL\n\n`;
  report += '=====================\n';
  report += 'TRANSACTION DETAILS\n';
  report += '=====================\n\n';
  
  // Add CSV content
  report += generateCSV(trades);
  
  return report;
};
