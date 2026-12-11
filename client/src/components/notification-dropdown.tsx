import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Bell, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow } from "date-fns";
import { th } from "date-fns/locale";

interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  fullMessage?: string;
  relatedUserId: string | null;
  relatedLotteryId: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationDropdown({ className, iconClassName }: { className?: string, iconClassName?: string } = {}) {
  const [listDialogOpen, setListDialogOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  
  const { data: notifications = [] } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
  });

  const { data: unreadData } = useQuery<{ count: number }>({
    queryKey: ["/api/notifications/unread-count"],
    refetchInterval: 30000,
  });

  const markAsRead = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("PATCH", `/api/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: async () => {
      await apiRequest("PATCH", "/api/notifications/read-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const unreadCount = unreadData?.count || 0;
  
  const hasMoreDetails = (n: Notification) => n.fullMessage || n.message.includes("...และอีก");
  
  const toggleExpand = (n: Notification, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedItems(prev => ({ ...prev, [n.id]: !prev[n.id] }));
    if (!n.isRead) {
      markAsRead.mutate(n.id);
    }
  };

  return (
    <Dialog open={listDialogOpen} onOpenChange={setListDialogOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("relative", className)} data-testid="button-notifications">
          <Bell className={cn("h-5 w-5", iconClassName)} />
          {unreadCount > 0 && (
            <Badge 
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs" 
              variant="destructive"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      
      <DialogContent className="sm:max-w-md w-[95vw] p-0 flex flex-col gap-0 max-h-[85vh]">
        <DialogHeader className="p-4 border-b shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-lg">การแจ้งเตือนทั้งหมด</DialogTitle>
          {unreadCount > 0 && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => markAllAsRead.mutate()}
              disabled={markAllAsRead.isPending}
              className="h-8"
              data-testid="button-mark-all-read"
            >
              อ่านทั้งหมดแล้ว
            </Button>
          )}
        </DialogHeader>

        <ScrollArea className="flex-1 overflow-y-auto min-h-[300px]">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground flex flex-col items-center justify-center h-full">
              <Bell className="h-12 w-12 opacity-20 mb-3" />
              <p>ไม่มีการแจ้งเตือนใหม่</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map((n) => {
                const isExpanded = expandedItems[n.id];
                const displayMessage = isExpanded && n.fullMessage ? n.fullMessage : n.message;
                
                return (
                  <div
                    key={n.id}
                    className={`p-4 border-b cursor-pointer transition-colors hover:bg-accent/30 ${!n.isRead ? "bg-accent/10 relative" : ""}`}
                    onClick={() => !n.isRead && markAsRead.mutate(n.id)}
                    data-testid={`notification-item-${n.id}`}
                  >
                    {!n.isRead && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-500"></div>
                    )}
                    <div className="font-semibold text-sm pr-2">{n.title}</div>
                    <div className="text-[11px] text-muted-foreground mt-1 mb-2">
                      {new Date(n.createdAt).toLocaleString("th-TH", { 
                        day: "2-digit", month: "short", year: "numeric", 
                        hour: "2-digit", minute: "2-digit" 
                      })} 
                      <span className="mx-1">•</span> 
                      {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: th })}
                    </div>
                    
                    <div className="text-sm mt-1 whitespace-pre-line text-foreground/90 bg-card rounded p-2 border border-border/40">
                      {displayMessage}
                    </div>
                    
                    {hasMoreDetails(n) && (
                      <div className="mt-2 flex justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-auto p-1 text-xs text-amber-500 hover:text-amber-600 hover:bg-amber-500/10"
                          onClick={(e) => toggleExpand(n, e)}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          {isExpanded ? "ย่อรายละเอียด" : "ดูรายละเอียดทั้งหมด"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
