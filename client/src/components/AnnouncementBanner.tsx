import { useQuery } from "@tanstack/react-query";
import { Megaphone, X, Image as ImageIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Announcement } from "@shared/schema";

interface AnnouncementBannerProps {
  isLoggedIn: boolean;
}

const getSizeClass = (size: string | null | undefined) => {
  const sizeMap: Record<string, string> = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
    xl: "text-xl",
    "2xl": "text-2xl",
  };
  return sizeMap[size || "lg"] || "text-lg";
};

const getColorClass = (color: string | null | undefined, forBanner = false) => {
  if (forBanner) {
    return "text-primary-foreground";
  }
  const colorMap: Record<string, string> = {
    default: "text-foreground",
    muted: "text-muted-foreground",
    primary: "text-primary",
    red: "text-red-500",
    blue: "text-blue-500",
    green: "text-green-500",
    yellow: "text-yellow-500",
    purple: "text-purple-500",
  };
  return colorMap[color || "default"] || "text-foreground";
};

const getWeightClass = (weight: string | null | undefined) => {
  const weightMap: Record<string, string> = {
    normal: "font-normal",
    medium: "font-medium",
    semibold: "font-semibold",
    bold: "font-bold",
  };
  return weightMap[weight || "bold"] || "font-bold";
};

export function AnnouncementBanner({ isLoggedIn }: AnnouncementBannerProps) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  const { data: announcements } = useQuery<Announcement[]>({
    queryKey: ["/api/announcements/my"],
    enabled: isLoggedIn,
  });

  const headerAnnouncements = announcements?.filter(
    a => a.showOnTop && !dismissedIds.has(a.id)
  ) || [];

  if (headerAnnouncements.length === 0) return null;

  const handleDismiss = (id: string) => {
    setDismissedIds(prev => {
      const newSet = new Set(prev);
      newSet.add(id);
      return newSet;
    });
  };

  return (
    <>
      {/* Marquee Styles */}
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
        .animate-marquee {
          display: inline-flex;
          white-space: nowrap;
          animation: marquee ${Math.max(20, headerAnnouncements.length * 10)}s linear infinite;
        }
        .animate-marquee:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="bg-primary text-primary-foreground overflow-hidden" data-testid="announcement-banner">
        <div className="animate-marquee items-center py-2">
          {headerAnnouncements.map((announcement, index) => (
            <div
              key={announcement.id}
              className="flex items-center gap-2 px-6 cursor-pointer hover:underline"
              onClick={() => setSelectedAnnouncement(announcement)}
            >
              <Megaphone className="h-4 w-4 flex-shrink-0" />
              <span className={`text-sm ${getWeightClass(announcement.titleWeight)}`} title={announcement.title}>
                {announcement.title}
              </span>
              <span className="text-sm opacity-90">
                - {announcement.content}
              </span>
              {announcement.imageUrl && (
                <ImageIcon className="h-4 w-4 flex-shrink-0 opacity-70" />
              )}
            </div>
          ))}
        </div>
      </div>

      <Dialog open={!!selectedAnnouncement} onOpenChange={(open) => !open && setSelectedAnnouncement(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-primary" />
              <DialogTitle className={`${getSizeClass(selectedAnnouncement?.titleSize)} ${getColorClass(selectedAnnouncement?.titleColor)} ${getWeightClass(selectedAnnouncement?.titleWeight)}`}>
                {selectedAnnouncement?.title}
              </DialogTitle>
            </div>
          </DialogHeader>
          <ScrollArea className="max-h-[400px]">
            <div className="space-y-4">
              {selectedAnnouncement?.imageUrl && (
                <img
                  src={selectedAnnouncement.imageUrl}
                  alt=""
                  className="w-full rounded-md"
                />
              )}
              <p className={`whitespace-pre-wrap ${getSizeClass(selectedAnnouncement?.contentSize)} ${getColorClass(selectedAnnouncement?.contentColor)} ${getWeightClass(selectedAnnouncement?.contentWeight)}`}>
                {selectedAnnouncement?.content}
              </p>
            </div>
          </ScrollArea>
          <div className="flex justify-end">
            <Button onClick={() => setSelectedAnnouncement(null)}>
              ปิด
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
