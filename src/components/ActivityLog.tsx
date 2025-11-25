import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Activity, TrendingUp, TrendingDown, AlertCircle, CheckCircle } from "lucide-react";

interface ActivityLogProps {
  isActive: boolean;
  userId: string;
}

const mockActivities = [
  {
    type: "entry",
    token: "PEPE2",
    action: "Executed entry at 0.00045 SOL",
    time: "2m ago",
    status: "success"
  },
  {
    type: "exit",
    token: "DOGE3",
    action: "Take profit triggered at +45%",
    time: "5m ago",
    status: "success"
  },
  {
    type: "risk",
    token: "MOON",
    action: "High risk detected - Entry blocked",
    time: "8m ago",
    status: "warning"
  },
  {
    type: "scan",
    token: "SAFEMOON",
    action: "Contract analyzed - 3 red flags found",
    time: "12m ago",
    status: "error"
  },
  {
    type: "wallet",
    token: "8mKp3...5h9L",
    action: "Tracked wallet entered new position",
    time: "15m ago",
    status: "info"
  }
];

export const ActivityLog = ({ isActive, userId }: ActivityLogProps) => {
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
          ) : (
            mockActivities.map((activity, idx) => (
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
