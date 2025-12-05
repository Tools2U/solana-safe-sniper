import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Activity, TrendingUp, TrendingDown, AlertCircle, CheckCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface ActivityLogProps {
  isActive: boolean;
  userId: string;
}

interface Activity {
  id: string;
  type: string;
  token: string;
  action: string;
  time: string;
  status: string;
}

export const ActivityLog = ({ isActive, userId }: ActivityLogProps) => {
  const [activities, setActivities] = useState<Activity[]>([]);

  useEffect(() => {
    if (!isActive || !userId) return;

    // Load initial activities
    loadActivities();

    // Subscribe to realtime updates
    const channel = supabase
      .channel('trade-activity')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'trade_history',
          filter: `user_id=eq.${userId}`
        },
        (payload) => {
          const newActivity = {
            id: payload.new.id,
            type: payload.new.action === 'buy' ? 'entry' : 'exit',
            token: payload.new.token_symbol,
            action: `${payload.new.action.toUpperCase()} ${payload.new.amount_sol || 0} SOL - ${payload.new.status}`,
            time: 'Just now',
            status: payload.new.status
          };
          setActivities(prev => [newActivity, ...prev].slice(0, 10));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isActive, userId]);

  const loadActivities = async () => {
    if (!userId) return;
    
    const { data, error } = await supabase
      .from('trade_history')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) {
      console.error('Error loading activities:', error);
      return;
    }

    if (data) {
      const formattedActivities = data.map(trade => ({
        id: trade.id,
        type: trade.action === 'buy' ? 'entry' : 'exit',
        token: trade.token_symbol,
        action: `${trade.action.toUpperCase()} ${trade.amount_sol || 0} SOL - ${trade.status}`,
        time: new Date(trade.created_at).toLocaleTimeString(),
        status: trade.status
      }));
      setActivities(formattedActivities);
    }
  };
  const getIcon = (type: string) => {
    switch(type) {
      case "entry":
        return <TrendingUp className="w-4 h-4 text-success" />;
      case "exit":
        return <TrendingDown className="w-4 h-4 text-primary" />;
      case "risk":
        return <AlertCircle className="w-4 h-4 text-warning" />;
      case "scan":
        return <Activity className="w-4 h-4 text-muted-foreground" />;
      case "wallet":
        return <CheckCircle className="w-4 h-4 text-primary" />;
      default:
        return <Activity className="w-4 h-4" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case "success":
        return "text-success";
      case "warning":
        return "text-warning";
      case "error":
        return "text-destructive";
      default:
        return "text-muted-foreground";
    }
  };

  return (
    <Card className="p-4 glow-border">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-bold">Activity Log</h3>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          Real-time
        </Badge>
      </div>

      <ScrollArea className="h-[200px]">
        <div className="space-y-2">
          {!isActive ? (
            <div className="flex items-center justify-center h-[150px] text-center">
              <p className="text-muted-foreground text-sm">Activity log will appear when system is active</p>
            </div>
          ) : activities.length === 0 ? (
            <div className="flex items-center justify-center h-[150px] text-center">
              <p className="text-muted-foreground text-sm">No activities yet. Start monitoring to see real-time updates.</p>
            </div>
          ) : (
            activities.map((activity, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3 rounded-lg bg-secondary/30 border border-border/50 hover:border-primary/30 transition-all data-stream"
                style={{ animationDelay: `${idx * 0.05}s` }}
              >
                {getIcon(activity.type)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono font-bold text-sm">{activity.token}</span>
                    <Badge variant="outline" className={`text-xs ${getStatusColor(activity.status)}`}>
                      {activity.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-foreground">{activity.action}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{activity.time}</span>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </Card>
  );
};
