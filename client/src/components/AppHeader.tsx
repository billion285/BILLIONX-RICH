import { useLocation, Link } from "wouter";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import {
  LayoutDashboard,
  Users,
  Ticket,
  BarChart3,
  ShieldAlert,
  Settings,
  Receipt,
  Trophy,
  Wallet,
  Percent,
  Clock,
  Key,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationDropdown } from "@/components/notification-dropdown";
import { ThemeToggle } from "@/components/ThemeToggle";
import { USER_LEVEL_NAMES, type UserLevel } from "@shared/schema";
import { cn } from "@/lib/utils";

interface NavItem {
  id: string;
  title: string;
  url: string;
  icon: any;
}

function isItemActive(itemUrl: string, currentPath: string): boolean {
  if (itemUrl === "/" && currentPath === "/") return true;
  if (itemUrl === "/members" && (currentPath.startsWith("/members") || currentPath === "/rate-settings" || currentPath === "/downline-share" || currentPath === "/credits")) return true;
  if (itemUrl === "/today-lotteries" && (currentPath === "/today-lotteries" || currentPath === "/lotteries" || currentPath === "/lottery-results")) return true;
  if (itemUrl === "/reports" && (currentPath === "/reports" || currentPath === "/pending-results" || currentPath === "/all-bills")) return true;
  if ((itemUrl === "/risk" || itemUrl === "/blocked-numbers") && (currentPath === "/blocked-numbers" || currentPath === "/risk" || currentPath === "/win-loss-note")) return true;
  if (itemUrl === "/site-settings" && (currentPath === "/site-settings" || currentPath === "/bet-limits" || currentPath === "/announcements" || currentPath === "/lotto-sync" || currentPath === "/blocked-api-sync" || currentPath === "/rate-templates")) return true;
  if (itemUrl === "/betting" && currentPath.startsWith("/betting")) return true;
  return currentPath === itemUrl;
}

function getLevelStyles(level: UserLevel) {
  const styles: Record<UserLevel, string> = {
    admin: "bg-destructive text-destructive-foreground",
    partner: "bg-chart-4 text-white",
    super: "bg-chart-4 text-white",
    senior: "bg-chart-1 text-white",
    master: "bg-chart-3 text-white",
    superagent: "bg-chart-5 text-white",
    agent: "bg-chart-2 text-white",
    member: "bg-muted text-muted-foreground",
  };
  return styles[level] || styles.member;
}

function getNavItems(userLevel: UserLevel): NavItem[] {
  if (userLevel === "member") {
    return [
      { id: "betting", title: "แทงหวย", url: "/betting", icon: Ticket },
      { id: "bet-history", title: "ประวัติการแทง", url: "/bet-history", icon: Receipt },
      { id: "results", title: "ผลหวย", url: "/lottery-results", icon: Trophy },
      { id: "reports", title: "รายงาน", url: "/reports", icon: BarChart3 },
    ];
  }

  if (userLevel === "admin") {
    return [
      { id: "dashboard", title: "หน้าแรก", url: "/", icon: LayoutDashboard },
      { id: "members", title: "จัดการสมาชิก", url: "/members", icon: Users },
      { id: "lotteries", title: "จัดการหวย", url: "/today-lotteries", icon: Ticket },
      { id: "reports", title: "รายงาน", url: "/reports", icon: BarChart3 },
      { id: "risk", title: "จัดการความเสี่ยง", url: "/risk", icon: ShieldAlert },
      { id: "settings", title: "ตั้งค่าระบบ", url: "/site-settings", icon: Settings },
    ];
  }

  // Other management levels (partner, super, senior, master, superagent, agent) - 5 menus
  return [
    { id: "dashboard", title: "หน้าแรก", url: "/", icon: LayoutDashboard },
    { id: "members", title: "จัดการสมาชิก", url: "/members", icon: Users },
    { id: "lotteries", title: "จัดการหวย", url: "/today-lotteries", icon: Ticket },
    { id: "reports", title: "รายงาน", url: "/reports", icon: BarChart3 },
    { id: "risk", title: "จัดการความเสี่ยง", url: "/risk", icon: ShieldAlert },
  ];
}

function NavButton({
  item,
  isActive,
  isMobileTier = false,
  itemCount = 6,
}: {
  item: NavItem;
  isActive: boolean;
  isMobileTier?: boolean;
  itemCount?: number;
}) {
  return (
    <Link
      href={item.url}
      className={cn(isMobileTier ? "w-full" : "shrink-0")}
    >
      <motion.button
        type="button"
        whileHover={{ scale: 1.02, y: -1 }}
        whileTap={{ scale: 0.98 }}
        className={cn(
          "flex items-center justify-center rounded-xl font-semibold transition-all duration-200 cursor-pointer relative overflow-hidden w-full group",
          isMobileTier
            ? cn(
                "h-full min-h-[44px] sm:min-h-[38px] text-center",
                itemCount >= 5
                  ? "flex-col sm:flex-row gap-0.5 sm:gap-1.5 py-1 sm:py-1.5 px-0.5 sm:px-2 text-[9px] min-[380px]:text-[10px] sm:text-xs md:text-sm leading-tight"
                  : "flex-col min-[380px]:flex-row gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-1 sm:px-2 text-[10.5px] min-[380px]:text-xs md:text-sm"
              )
            : "flex-row gap-1.5 xl:gap-2 px-2.5 xl:px-3.5 py-1.5 xl:py-2 text-xs xl:text-sm whitespace-nowrap",
          isActive
            ? "bg-primary text-primary-foreground shadow-md shadow-primary/25 border border-primary font-bold"
            : "text-foreground hover:text-primary bg-card hover:bg-primary/5 border border-primary/45 hover:border-primary shadow-xs"
        )}
      >
        <item.icon
          className={cn(
            "shrink-0 transition-colors",
            isMobileTier
              ? (itemCount >= 5 ? "w-3.5 h-3.5 sm:w-4 sm:h-4" : "w-3.5 h-3.5 sm:w-4 sm:h-4")
              : "w-3.5 h-3.5 xl:w-4 xl:h-4",
            isActive ? "text-primary-foreground" : "text-primary/80 group-hover:text-primary"
          )}
        />
        <span className={cn(
          "text-center",
          isMobileTier ? "line-clamp-2 max-w-full" : "truncate"
        )}>
          {item.title}
        </span>
        {isActive && (
          <div className="absolute bottom-0 inset-x-2 h-0.5 bg-primary-foreground/40 rounded-full" />
        )}
      </motion.button>
    </Link>
  );
}

function ProfileHeaderCard({
  user,
  userLevel,
  time,
  handleLogout,
}: {
  user: any;
  userLevel: UserLevel;
  time: Date;
  handleLogout: () => void;
}) {
  return (
    <div className="relative rounded-2xl bg-card border border-primary/45 hover:border-primary/70 p-1.5 xl:p-2 px-2.5 xl:px-3 shadow-xs transition-all flex items-center gap-2 xl:gap-3 shrink-0">
      {/* Clickable Profile trigger */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <div className="flex items-center gap-2 xl:gap-2.5 cursor-pointer group">
            <div className="relative shrink-0">
              <Avatar className="h-9 w-9 xl:h-10 xl:w-10 rounded-xl border-2 border-primary/45 ring-2 ring-primary/15 shadow-inner group-hover:scale-105 transition-transform">
                <AvatarImage src={user?.profileImageUrl || undefined} className="object-cover" />
                <AvatarFallback className="bg-primary/20 text-primary font-bold rounded-xl text-sm xl:text-base">
                  {user?.name?.charAt(0) || user?.username?.charAt(0) || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 xl:w-3 xl:h-3 bg-emerald-500 border-2 border-card rounded-full shadow-sm" />
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-xs xl:text-sm font-bold text-foreground group-hover:text-primary transition-colors truncate max-w-[90px] xl:max-w-[120px]">
                  {user?.username}
                </span>
                <ChevronDown className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-muted-foreground group-hover:text-primary transition-transform group-hover:rotate-180" />
              </div>
              <Badge className={cn("text-[9px] w-fit mt-0.5 h-3.5 xl:h-4 px-1.5 shadow-none border-0 rounded-md font-bold tracking-wide uppercase", getLevelStyles(userLevel))}>
                {USER_LEVEL_NAMES[userLevel]}
              </Badge>
            </div>
          </div>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-64 p-2 shadow-xl border-border/80">
          <div className="px-3 py-2 border-b border-border/50 mb-1">
            <p className="text-xs text-muted-foreground">เข้าสู่ระบบในชื่อ</p>
            <p className="font-bold text-foreground text-sm">{user?.name || user?.username}</p>
          </div>
          <DropdownMenuItem asChild>
            <Link href="/change-password" className="cursor-pointer">
              <div className="flex items-center w-full">
                <Key className="mr-2 h-4 w-4" /> <span>เปลี่ยนรหัสผ่าน & โปรไฟล์</span>
              </div>
            </Link>
          </DropdownMenuItem>
          {userLevel === "admin" && (
            <DropdownMenuItem asChild>
              <Link href="/site-settings" className="cursor-pointer">
                <div className="flex items-center w-full">
                  <Settings className="mr-2 h-4 w-4" /> <span>ตั้งค่าระบบ</span>
                </div>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive cursor-pointer focus:text-destructive" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" /> ออกจากระบบ
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Credit & Share stats */}
      <div className="flex flex-col gap-1 border-l border-primary/25 pl-2 xl:pl-3">
        <div className="flex items-center gap-1.5 xl:gap-2">
          <div className="flex items-center gap-1 bg-primary/10 px-1.5 xl:px-2 py-0.5 rounded-lg border border-primary/45 text-[11px] xl:text-xs font-bold text-primary font-mono" title="เครดิต">
            <Wallet className="w-3 h-3 text-primary/80" />
            <span>{userLevel === "admin" ? "ไม่จำกัด" : parseFloat(user?.credit || "0").toLocaleString()}</span>
          </div>
          {userLevel !== "member" && (
            <div className="flex items-center gap-1 bg-primary/5 px-1.5 xl:px-2 py-0.5 rounded-lg border border-primary/30 text-[11px] xl:text-xs font-bold text-foreground font-mono" title="ถือหุ้น">
              <Percent className="w-3 h-3 text-primary" />
              <span>{parseFloat(user?.sharePercent || "0")}%</span>
            </div>
          )}
        </div>

        {/* Live Clock */}
        <div className="flex items-center gap-1.5 text-[9px] xl:text-[10px] font-mono text-muted-foreground">
          <Clock className="w-2.5 h-2.5 text-primary animate-pulse" />
          <span>{format(time, "EEE d MMM | HH:mm:ss", { locale: th })}</span>
        </div>
      </div>

      {/* Quick Tool Icons: Notification & Theme */}
      <div className="flex items-center gap-0.5 xl:gap-1 pl-1 border-l border-primary/25">
        <NotificationDropdown />
        <ThemeToggle />
      </div>
    </div>
  );
}

export function AppHeader() {
  const [location] = useLocation();
  const { user } = useAuth();
  const { siteName, siteNameHtml, fontFamily, primaryColor, logoUrl, logoType } = useSiteSettings();
  const userLevel = (user?.level || "member") as UserLevel;
  const [logoFailed, setLogoFailed] = useState(false);

  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = () => {
    const baseUrl = import.meta.env.VITE_API_URL || "";
    window.location.href = `${baseUrl}/api/logout`;
  };

  const navItems = getNavItems(userLevel);

  return (
    <header className="sticky top-0 z-50 w-full bg-background border-b border-primary/25 shadow-sm transition-all duration-200">
      <div className="w-full max-w-[1800px] mx-auto px-2.5 sm:px-4 py-1.5 sm:py-2 flex flex-col gap-1.5">
        
        {/* ============================================================== */}
        {/* ROW 1: LOGO + DESKTOP MENUS (WIDE) + PROFILE ACTIONS           */}
        {/* ============================================================== */}
        <div className="flex items-center justify-between gap-2 sm:gap-4 w-full">
          
          {/* LEFT: LOGO (TOP-LEFT CORNER) + DESKTOP MENUS (ON WIDE SCREENS) */}
          <div className="flex items-center gap-3 xl:gap-4 2xl:gap-5 min-w-0">
            
            {/* Logo at top-left corner */}
            <Link href="/" className="flex items-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity">
              {!logoFailed ? (
                <img
                  src="/logo.png"
                  alt={siteName || "Logo"}
                  onError={() => setLogoFailed(true)}
                  className="h-8 sm:h-9 lg:h-10 xl:h-11 w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.25)] dark:drop-shadow-none"
                />
              ) : siteNameHtml ? (
                <span
                  className="text-lg sm:text-xl xl:text-2xl font-black tracking-tight drop-shadow-sm whitespace-nowrap"
                  style={{ fontFamily: `'${fontFamily}', sans-serif` }}
                  dangerouslySetInnerHTML={{ __html: siteNameHtml }}
                />
              ) : (
                <span
                  className="text-lg sm:text-xl xl:text-2xl font-black tracking-tight drop-shadow-sm whitespace-nowrap"
                  style={{ fontFamily: `'${fontFamily}', sans-serif`, color: primaryColor }}
                >
                  {siteName || "BILLIONXRICH"}
                </span>
              )}
            </Link>

            {/* Desktop Navigation (Visible on xl screens and above: 1280px+) */}
            <nav className="hidden xl:flex items-center gap-1 xl:gap-1.5 flex-nowrap">
              {navItems.map((item) => (
                <NavButton
                  key={item.id}
                  item={item}
                  isActive={isItemActive(item.url, location)}
                  isMobileTier={false}
                />
              ))}
            </nav>
          </div>

          {/* RIGHT (WIDE DESKTOP >= xl): FULL PROFILE HEADER CARD */}
          <div className="hidden xl:flex items-center gap-3 shrink-0 ml-auto">
            <ProfileHeaderCard
              user={user}
              userLevel={userLevel}
              time={time}
              handleLogout={handleLogout}
            />
          </div>

          {/* RIGHT (NARROW / TABLET / MOBILE < xl): COMPACT PROFILE & TOOLS */}
          <div className="xl:hidden flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            
            {/* Credit Pill */}
            <div className="flex items-center gap-1 bg-primary/10 px-2 py-1 rounded-lg border border-primary/45 text-xs font-bold text-primary font-mono shrink-0" title="เครดิต">
              <Wallet className="w-3.5 h-3.5 text-primary/80 shrink-0" />
              <span>{userLevel === "admin" ? "ไม่จำกัด" : parseFloat(user?.credit || "0").toLocaleString()}</span>
            </div>

            {/* Quick Tools */}
            <NotificationDropdown />
            <ThemeToggle />

            {/* Compact Profile Avatar Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <div className="flex items-center gap-1 cursor-pointer group shrink-0">
                  <div className="relative shrink-0">
                    <Avatar className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl border-2 border-primary/45 ring-1 ring-primary/15 group-hover:scale-105 transition-transform">
                      <AvatarImage src={user?.profileImageUrl || undefined} className="object-cover" />
                      <AvatarFallback className="bg-primary/20 text-primary font-bold rounded-xl text-xs sm:text-sm">
                        {user?.name?.charAt(0) || user?.username?.charAt(0) || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border border-card rounded-full" />
                  </div>
                  <ChevronDown className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-transform" />
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 p-2 shadow-xl border-border/80">
                <div className="px-3 py-2 border-b border-border/50 mb-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-foreground text-sm truncate">{user?.name || user?.username}</p>
                    <Badge className={cn("text-[9px] h-4 px-1.5 shadow-none border-0 rounded-md font-bold uppercase", getLevelStyles(userLevel))}>
                      {USER_LEVEL_NAMES[userLevel]}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-xs text-primary font-mono font-semibold">
                      {userLevel === "admin" ? "เครดิต: ไม่จำกัด" : `เครดิต: ${parseFloat(user?.credit || "0").toLocaleString()} ฿`}
                    </span>
                    {userLevel !== "member" && (
                      <span className="text-xs text-muted-foreground font-mono">
                        หุ้น: {parseFloat(user?.sharePercent || "0")}%
                      </span>
                    )}
                  </div>
                </div>
                <DropdownMenuItem asChild>
                  <Link href="/change-password" className="cursor-pointer">
                    <div className="flex items-center w-full">
                      <Key className="mr-2 h-4 w-4" /> <span>เปลี่ยนรหัสผ่าน & โปรไฟล์</span>
                    </div>
                  </Link>
                </DropdownMenuItem>
                {userLevel === "admin" && (
                  <DropdownMenuItem asChild>
                    <Link href="/site-settings" className="cursor-pointer">
                      <div className="flex items-center w-full">
                        <Settings className="mr-2 h-4 w-4" /> <span>ตั้งค่าระบบ</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive cursor-pointer focus:text-destructive" onClick={handleLogout}>
                  <LogOut className="mr-2 h-4 w-4" /> ออกจากระบบ
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

          </div>

        </div>

        {/* ============================================================== */}
        {/* ROW 2: NARROW / TABLET / MOBILE TOP NAVIGATION (NO HAMBURGER)  */}
        {/* Displays all menu items directly at top with auto-fitting gap */}
        {/* ============================================================== */}
        <div className="xl:hidden w-full border-t border-primary/20 pt-1">
          <nav
            className={cn(
              "w-full grid gap-1 sm:gap-1.5",
              navItems.length === 4
                ? "grid-cols-4"
                : navItems.length === 5
                ? "grid-cols-5"
                : "grid-cols-6"
            )}
          >
            {navItems.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                isActive={isItemActive(item.url, location)}
                isMobileTier={true}
                itemCount={navItems.length}
              />
            ))}
          </nav>
        </div>

      </div>
    </header>
  );
}
