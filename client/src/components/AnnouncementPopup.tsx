import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Megaphone, ChevronLeft, ChevronRight } from "lucide-react";
import type { Announcement } from "@shared/schema";

interface AnnouncementPopupProps {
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

const getColorClass = (color: string | null | undefined) => {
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

export function AnnouncementPopup({ isLoggedIn }: AnnouncementPopupProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hasShown, setHasShown] = useState(false);

  const { data: announcements } = useQuery<Announcement[]>({
    queryKey: ["/api/announcements/my"],
    enabled: isLoggedIn,
  });

  const popupAnnouncements = announcements?.filter(a => a.showOnLogin) || [];

  useEffect(() => {
    if (isLoggedIn && popupAnnouncements.length > 0 && !hasShown) {
      const sessionKey = `announcements_shown_${new Date().toDateString()}`;
      try {
        const alreadyShown = sessionStorage.getItem(sessionKey);

        if (!alreadyShown) {
          setIsOpen(true);
          setHasShown(true);
          sessionStorage.setItem(sessionKey, "true");
        }
      } catch (e) {
        // If storage is blocked, we just show the popup every time it doesn't have hasShown true
        if (!hasShown) {
          setIsOpen(true);
          setHasShown(true);
        }
      }
    }
  }, [isLoggedIn, popupAnnouncements.length, hasShown]);

  if (popupAnnouncements.length === 0) return null;

  const currentAnnouncement = popupAnnouncements[currentIndex];
  const hasNext = currentIndex < popupAnnouncements.length - 1;
  const hasPrev = currentIndex > 0;

  const titleClass = `${getSizeClass(currentAnnouncement?.titleSize)} ${getColorClass(currentAnnouncement?.titleColor)} ${getWeightClass(currentAnnouncement?.titleWeight)}`;
  const contentClass = `${getSizeClass(currentAnnouncement?.contentSize)} ${getColorClass(currentAnnouncement?.contentColor)} ${getWeightClass(currentAnnouncement?.contentWeight)}`;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            <DialogTitle className={titleClass}>{currentAnnouncement?.title}</DialogTitle>
          </div>
          {popupAnnouncements.length > 1 && (
            <DialogDescription>
              ประกาศ {currentIndex + 1} จาก {popupAnnouncements.length}
            </DialogDescription>
          )}
        </DialogHeader>
        <ScrollArea className="max-h-[400px]">
          <div className="space-y-4">
            {currentAnnouncement?.imageUrl && (
              <img
                src={currentAnnouncement.imageUrl}
                alt=""
                className="w-full rounded-md"
              />
            )}
            <p className={`whitespace-pre-wrap ${contentClass}`}>
              {currentAnnouncement?.content}
            </p>
          </div>
        </ScrollArea>
        <DialogFooter className="flex-row justify-between gap-2">
          <div className="flex gap-2">
            {popupAnnouncements.length > 1 && (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setCurrentIndex(i => i - 1)}
                  disabled={!hasPrev}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setCurrentIndex(i => i + 1)}
                  disabled={!hasNext}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
          <Button onClick={() => setIsOpen(false)} data-testid="button-close-popup">
            รับทราบ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
