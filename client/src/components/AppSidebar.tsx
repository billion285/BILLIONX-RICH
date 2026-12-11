import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
    LayoutDashboard,
    Users,
    Ticket,
    FileText,
    ShieldAlert,
    Megaphone,
    Key,
    LogOut,
    ChevronDown,
    TrendingUp,
    Settings,
    CircleDollarSign,
    User,
    Percent,
    Wallet,
    Receipt,
    Trophy,
    ChevronRight,
    BarChart3,
    Clock,
    CreditCard,
    RefreshCw,
    ClipboardList,
    AlertTriangle,
    UserCog,
    Coins,
    Ban,
} from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarHeader,
    SidebarFooter,
    useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { useBettingContext } from "@/contexts/BettingContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { USER_LEVEL_NAMES, type UserLevel } from "@shared/schema";
import { cn } from "@/lib/utils";
import { NotificationDropdown } from "@/components/notification-dropdown";

// Menu items organized by groups
interface MenuItem {
  title: string;
  url: string;
  icon: any;
  levels: UserLevel[];
  items?: MenuItem[]; // Support nested items
}

const ALL_MANAGEMENT_LEVELS: UserLevel[] = ["admin", "partner", "super", "senior", "master", "superagent", "agent"];


interface MenuGroup {
  id: string;
  label: string;
  icon?: any;
  items: MenuItem[];
}

const menuGroups: MenuGroup[] = [
    {
        id: "dashboard",
        label: "ภาพรวม",
        items: [
            { title: "หน้าแรก", url: "/", icon: LayoutDashboard, levels: ALL_MANAGEMENT_LEVELS },
        ],
    },
    {
        id: "members",
        label: "จัดการสมาชิก",
        items: [
            { title: "จัดการสมาชิก", url: "/members", icon: Users, levels: ALL_MANAGEMENT_LEVELS },
        ],
    },
    {
        id: "lotteries",
        label: "จัดการหวย",
        items: [
            { title: "จัดการหวย", url: "/today-lotteries", icon: Ticket, levels: ALL_MANAGEMENT_LEVELS },
        ],
    },
    {
        id: "reports",
        label: "รายงาน",
        items: [
            { title: "รายงาน", url: "/reports", icon: BarChart3, levels: ALL_MANAGEMENT_LEVELS },
        ],
    },
    {
        id: "risk",
        label: "จัดการความเสี่ยง",
        items: [
            { title: "จัดการความเสี่ยง", url: "/risk", icon: ShieldAlert, levels: ALL_MANAGEMENT_LEVELS },
        ],
    },
    {
        id: "settings",
        label: "ตั้งค่าระบบ",
        items: [
            { title: "ตั้งค่าระบบ", url: "/site-settings", icon: Settings, levels: ["admin"] },
        ],
    },
];

function isItemActive(itemUrl: string, currentPath: string): boolean {
  if (itemUrl === "/" && currentPath === "/") return true;
  if (itemUrl === "/members" && (currentPath.startsWith("/members") || currentPath === "/rate-settings" || currentPath === "/downline-share" || currentPath === "/credits")) return true;
  if (itemUrl === "/today-lotteries" && (currentPath === "/today-lotteries" || currentPath === "/lotteries" || currentPath === "/lottery-results")) return true;
  if (itemUrl === "/reports" && (currentPath === "/reports" || currentPath === "/pending-results" || currentPath === "/all-bills")) return true;
  if ((itemUrl === "/risk" || itemUrl === "/blocked-numbers") && (currentPath === "/blocked-numbers" || currentPath === "/risk" || currentPath === "/win-loss-note")) return true;
  if (itemUrl === "/site-settings" && (currentPath === "/site-settings" || currentPath === "/bet-limits" || currentPath === "/announcements" || currentPath === "/lotto-sync" || currentPath === "/blocked-api-sync" || currentPath === "/rate-templates")) return true;
  return currentPath === itemUrl;
}

const memberQuickActions = [
  {
    title: "แทงหวย",
    url: "/betting",
    icon: Ticket,
    bgClass: "bg-rose-500/10 text-rose-500 dark:bg-rose-500/20",
    hoverBgClass: "hover:bg-rose-500/5 hover:border-rose-500/30",
    activeClass: "border-rose-500/30 bg-rose-500/10 shadow-sm text-rose-600 dark:text-rose-400",
    iconBgActive: "bg-rose-500 text-white"
  },
  {
    title: "ประวัติการแทง",
    url: "/bet-history",
    icon: Receipt,
    bgClass: "bg-blue-500/10 text-blue-500 dark:bg-blue-500/20",
    hoverBgClass: "hover:bg-blue-500/5 hover:border-blue-500/30",
    activeClass: "border-blue-500/30 bg-blue-500/10 shadow-sm text-blue-600 dark:text-blue-400",
    iconBgActive: "bg-blue-500 text-white"
  },
  {
    title: "ผลหวย",
    url: "/lottery-results",
    icon: Trophy,
    bgClass: "bg-amber-500/10 text-amber-500 dark:bg-amber-500/20",
    hoverBgClass: "hover:bg-amber-500/5 hover:border-amber-500/30",
    activeClass: "border-amber-500/30 bg-amber-500/10 shadow-sm text-amber-600 dark:text-amber-400",
    iconBgActive: "bg-amber-500 text-white"
  },
  {
    title: "รายงานสรุป",
    url: "/reports",
    icon: BarChart3,
    bgClass: "bg-emerald-500/10 text-emerald-500 dark:bg-emerald-500/20",
    hoverBgClass: "hover:bg-emerald-500/5 hover:border-emerald-500/30",
    activeClass: "border-emerald-500/30 bg-emerald-500/10 shadow-sm text-emerald-600 dark:text-emerald-400",
    iconBgActive: "bg-emerald-500 text-white"
  },
  {
    title: "ข้อมูลผู้ใช้",
    url: "/change-password",
    icon: User,
    bgClass: "bg-purple-500/10 text-purple-500 dark:bg-purple-500/20",
    hoverBgClass: "hover:bg-purple-500/5 hover:border-purple-500/30",
    activeClass: "border-purple-500/30 bg-purple-500/10 shadow-sm text-purple-600 dark:text-purple-400",
    iconBgActive: "bg-purple-500 text-white"
  },
];

function getLevelColor(level: UserLevel): string {
  const colors: Record<UserLevel, string> = {
    admin: "bg-gradient-to-r from-red-500 to-rose-600",
    partner: "bg-gradient-to-r from-blue-500 to-indigo-600",
    super: "bg-gradient-to-r from-cyan-500 to-sky-600",
    senior: "bg-gradient-to-r from-teal-500 to-emerald-600",
    master: "bg-gradient-to-r from-green-500 to-lime-600",
    superagent: "bg-gradient-to-r from-purple-500 to-violet-600",
    agent: "bg-gradient-to-r from-amber-500 to-yellow-600",
    member: "bg-gradient-to-r from-gray-500 to-slate-600",
  };
  return colors[level] || "bg-gray-500";
}

interface UserLotterySetting {
  id: string;
  userId: string;
  lotteryId: string;
  payTop2: string;
  payBottom2: string;
  payTop3: string;
  payToad3: string;
  payRunTop: string;
  payRunBottom: string;
  commTop2: string;
  commBottom2: string;
  commTop3: string;
  commToad3: string;
  commRunTop: string;
  commRunBottom: string;
}

function MemberRatesDisplay() {
  return null; // Hidden as per user request
}

import { motion } from "framer-motion";

function MenuItem({ item, isActive, isMobile }: { item: MenuItem; isActive: boolean; isMobile: boolean }) {
  const { setOpenMobile } = useSidebar();
  const [isOpen, setIsOpen] = useState(isActive);
  const hasChildren = item.items && item.items.length > 0;

  // Auto-open if child is active or if current item is exactly active (though for parent with children, specific child checks usually better)
  // Check if any child is active
  const isChildActive = item.items?.some(child => window.location.pathname === child.url);

  // If has children, we render a Collapsible
  if (hasChildren) {
    return (
      <Collapsible defaultOpen={isOpen || isChildActive || isActive} className="group/collapsible">
        <SidebarMenuItem className="px-2">
          <CollapsibleTrigger asChild>
            <SidebarMenuButton
              isActive={isActive || isChildActive}
              className={`
                        relative overflow-hidden rounded-xl transition-all duration-300 my-0.5 group/item w-full justify-between
                        ${isActive || isChildActive
                  ? "bg-primary/10 text-primary shadow-sm"
                  : "hover:bg-primary/5 text-muted-foreground hover:text-primary"
                }
                    `}
            >
              <div className="flex items-center gap-3 py-3 px-3.5">
                <item.icon className="h-[18px] w-[18px]" />
                <span className="font-medium tracking-wide text-sm">{item.title}</span>
              </div>
              <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
            </SidebarMenuButton>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <div className="pl-4 pr-2 space-y-0.5 mt-1 border-l-2 border-primary/10 ml-4 mb-2">
              {item.items?.map((subItem) => (
                <MenuItem
                  key={subItem.url}
                  item={subItem}
                  isActive={window.location.pathname === subItem.url}
                  isMobile={isMobile}
                />
              ))}
            </div>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    );
  }

  // Normal Item
  return (
    <SidebarMenuItem key={item.url} className="px-2">
      <SidebarMenuButton
        asChild
        isActive={isActive}
        className={`
                    relative overflow-hidden rounded-xl transition-all duration-300 my-0.5 group/item
                    ${isActive
            ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 translate-x-1"
            : "hover:bg-primary/10 hover:translate-x-1 text-muted-foreground hover:text-primary"
          }
                `}
        data-testid={`nav-${item.url.replace("/", "") || "home"}`}
      >
        <Link 
          href={item.url} 
          className="flex items-center gap-3 py-3 px-3.5"
          onClick={() => {
            if (isMobile) {
              setOpenMobile(false);
            }
          }}
        >
          <item.icon className={`h-[18px] w-[18px] transition-transform duration-300 ${isActive ? "scale-110" : "group-hover/item:scale-110"}`} />
          <span className="font-medium tracking-wide text-sm">{item.title}</span>
          {isActive && (
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-white/20 rounded-l-full blur-[1px]" />
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
    const [location] = useLocation();
    const { user } = useAuth();
    const { siteName, siteNameHtml, fontFamily, primaryColor, logoUrl, logoType } = useSiteSettings();
    const { isMobile, setOpenMobile } = useSidebar();
    const [time, setTime] = useState(new Date());
    const [logoFailed, setLogoFailed] = useState(false);

    // ปิดเมนูและคืนค่า scroll อัตโนมัติทุกครั้งที่เปลี่ยนหน้าบนมือถือ
    useEffect(() => {
        if (isMobile) {
            setOpenMobile(false);
        }
    }, [location, isMobile, setOpenMobile]);

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const userLevel = (user?.level || "member") as UserLevel;

  // Filter menu groups based on user level
  const filteredGroups = menuGroups.map(group => ({
    ...group,
    items: group.items.filter(item => item.levels.includes(userLevel))
  })).filter(group => group.items.length > 0);

  const handleLogout = () => {
    const baseUrl = import.meta.env.VITE_API_URL || "";
    window.location.href = `${baseUrl}/api/logout`;
  };

  return (
    <Sidebar className="border-r border-sidebar-border bg-sidebar/30 backdrop-blur-2xl transition-all duration-300">
      <SidebarHeader className="border-b border-sidebar-border/30 p-2">
        <div className="flex items-center justify-center py-1">
          {!logoFailed ? (
            <div className="relative flex items-center justify-center py-2 px-4 w-full">
              {/* Soft dark glow specifically for light mode to make bright logos visible, no hard edges */}
              <div 
                className="absolute inset-0 opacity-100 dark:opacity-0 transition-opacity duration-300"
                style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 45%, transparent 75%)' }}
              ></div>
              
              <motion.img
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
                src="/logo.png"
                alt={siteName}
                onError={() => setLogoFailed(true)}
                className="relative z-10 max-h-32 w-auto object-contain drop-shadow-[0_0_15px_rgba(0,0,0,0.4)] dark:drop-shadow-md"
              />
            </div>
          ) : siteNameHtml ? (
            <motion.span
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-2xl font-bold drop-shadow-sm"
              style={{ fontFamily: `'${fontFamily}', sans-serif` }}
              dangerouslySetInnerHTML={{ __html: siteNameHtml }}
              data-testid="text-logo"
            />
          ) : (
            <motion.span
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-2xl font-bold drop-shadow-sm"
              style={{ fontFamily: `'${fontFamily}', sans-serif`, color: primaryColor }}
              data-testid="text-logo"
            >
              {siteName || "BILLIONXRICH"}
            </motion.span>
          )}
        </div>

        {user && (
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="mt-4 px-2"
                data-testid="profile-card"
            >
                <div className="relative rounded-xl bg-card/90 dark:bg-card/40 border border-primary/20 p-3 shadow-lg backdrop-blur-sm group transition-all duration-300">
                    {/* User Info Header */}
                    <div className="flex items-center gap-3 mb-3 pb-3 border-b border-primary/10">
                        <div className="relative shrink-0">
                            <Avatar className="h-11 w-11 rounded-lg border border-primary/30 ring-2 ring-primary/10 shadow-inner">
                                <AvatarImage src={user.profileImageUrl || undefined} className="object-cover" />
                                <AvatarFallback className="bg-primary/20 text-primary font-bold rounded-lg text-lg">
                                    {user.name?.charAt(0) || user.username?.charAt(0) || "U"}
                                </AvatarFallback>
                            </Avatar>
                            <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-card rounded-full shadow-lg" />
                        </div>
                        <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-sm font-bold text-sidebar-foreground break-words leading-tight" data-testid="text-profile-username">
                                {user.username}
                            </span>
                            <Badge className={cn("text-[9px] w-fit mt-1 h-4.5 px-2 shadow-none border-0 rounded-md font-bold tracking-wide uppercase", getLevelStyles(userLevel))}>
                                {USER_LEVEL_NAMES[userLevel]}
                            </Badge>
                        </div>
                    </div>

                    {/* Stats Section - Clean Structured Layout */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between p-2 rounded-lg bg-primary/5 border border-primary/5 hover:bg-primary/10 hover:border-primary/20 transition-all group/stat">
                            <div className="flex items-center gap-2 text-muted-foreground group-hover/stat:text-primary transition-colors">
                                <Wallet className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-bold uppercase tracking-wider">เครดิต</span>
                            </div>
                            <span className="text-xs font-bold text-primary font-mono tracking-wide" data-testid="text-profile-credit">
                                {userLevel === "admin" ? "ไม่จำกัด" : parseFloat(user.credit || "0").toLocaleString()}
                            </span>
                        </div>

                        {userLevel !== "member" && (
                            <div className="flex items-center justify-between p-2 rounded-lg bg-primary/5 border border-primary/5 hover:bg-primary/10 hover:border-primary/20 transition-all group/stat">
                                <div className="flex items-center gap-2 text-muted-foreground group-hover/stat:text-primary transition-colors">
                                    <Percent className="w-3.5 h-3.5" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">ถือหุ้น</span>
                                </div>
                                <span className="text-xs font-bold text-primary font-mono tracking-wide" data-testid="text-profile-share">
                                    {parseFloat(user.sharePercent || "0")}%
                                </span>
                            </div>
                        )}
                    </div>
                    
                    {/* Real-time Clock */}
                    <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-bold text-primary dark:text-primary/70 font-mono bg-primary/10 dark:bg-black/40 py-2 rounded-lg border border-primary/20 dark:border-white/5 shadow-inner">
                        <Clock className="w-3 h-3 text-primary animate-pulse" />
                        <span>{format(time, "EEE d MMM yyyy | HH:mm:ss", { locale: th })}</span>
                    </div>
                </div>
            </motion.div>
        )}

      </SidebarHeader>

      <SidebarContent className="scrollbar-hidden p-3 gap-6">
        {userLevel === "member" ? (
          <>
            <SidebarGroup>
              <SidebarGroupLabel className="text-xs font-bold uppercase tracking-widest text-primary/70 px-4 mb-2">
                เมนูหลัก
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <div className="flex flex-col gap-2 p-1">
                  {memberQuickActions.map((action, index) => {
                    const isActive = location === action.url;
                    return (
                      <Link key={action.url} href={action.url}>
                        <motion.div
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.05 }}
                          className={`flex items-center gap-4 px-4 py-3 rounded-xl border transition-all duration-300 cursor-pointer group relative overflow-hidden ${
                            isActive
                              ? action.activeClass
                              : `border-border/50 bg-card/90 hover:translate-x-1 ${action.hoverBgClass}`
                          }`}
                          data-testid={`nav-${action.url.replace("/", "")}`}
                        >
                          <div
                            className={cn(
                              "p-2 rounded-xl transition-all duration-300",
                              isActive
                                ? action.iconBgActive
                                : `bg-muted text-muted-foreground group-hover:scale-110 ${action.bgClass}`
                            )}
                          >
                            <action.icon className="h-[18px] w-[18px]" />
                          </div>
                          <span
                            className={cn(
                              "font-semibold text-sm tracking-wide transition-colors",
                              isActive
                                ? "text-primary font-bold"
                                : "text-muted-foreground group-hover:text-foreground"
                            )}
                          >
                            {action.title}
                          </span>
                          {/* Shine effect */}
                          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:animate-shine pointer-events-none" />
                        </motion.div>
                      </Link>
                    );
                  })}
                </div>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupContent>
                <div className="px-1">
                  <MemberRatesDisplay />
                </div>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : (
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60 px-6 mb-3">
              เมนูจัดการระบบ
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5 px-3">
                {filteredGroups.flatMap(group => group.items).map((item) => (
                  <MenuItem
                    key={item.url}
                    item={item}
                    isActive={isItemActive(item.url, location)}
                    isMobile={isMobile}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2 flex flex-row items-center justify-between gap-1">
        <div className="flex-1 min-w-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex w-full items-center gap-2 rounded-lg p-2 hover:bg-sidebar-accent transition-colors"
                data-testid="button-user-menu"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user?.profileImageUrl || undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {user?.name?.charAt(0) || user?.username?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-1 flex-col items-start text-left min-w-0">
                  <span className="text-xs font-medium text-sidebar-foreground truncate max-w-[80px]">
                    {user?.name || user?.username}
                  </span>
                  <span className="text-[10px] text-muted-foreground truncate max-w-[80px]">
                    {userLevel === 'admin' ? 'Administrator' : USER_LEVEL_NAMES[userLevel]}
                  </span>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium">{user?.name || user?.username}</p>
                <p className="text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/change-password" data-testid="link-change-password">
                  <Key className="mr-2 h-4 w-4" />
                  เปลี่ยนรหัสผ่าน
                </Link>
              </DropdownMenuItem>
              {userLevel === "admin" && (
                <DropdownMenuItem asChild>
                  <Link href="/site-settings" data-testid="link-site-settings">
                    <Settings className="mr-2 h-4 w-4" />
                    ตั้งค่าระบบ
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive cursor-pointer"
                onClick={handleLogout}
                data-testid="button-logout"
              >
                <LogOut className="mr-2 h-4 w-4" />
                ออกจากระบบ
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Notification Bell & Theme Toggle Group */}
        <div className="flex items-center gap-1.5 shrink-0 pr-1">
          {userLevel !== "member" && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 transition-all shadow-[0_0_10px_rgba(245,158,11,0.15)] flex items-center justify-center h-10 w-10">
              <NotificationDropdown 
                className="text-amber-500 hover:text-amber-400 hover:bg-transparent" 
                iconClassName="h-5 w-5 animate-pulse" 
              />
            </div>
          )}
          <div className="rounded-xl bg-primary/10 border border-primary/20 hover:bg-primary/20 transition-all shadow-[0_0_10px_rgba(var(--primary),0.15)] flex items-center justify-center h-10 w-10 [&>button]:text-primary [&>button:hover]:bg-transparent">
            <ThemeToggle />
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

const getLevelStyles = (level: UserLevel) => {
    const styles: Record<UserLevel, string> = {
        admin: "bg-destructive text-destructive-foreground",
        partner: "bg-chart-4 text-white",
        super: "bg-chart-4 text-white",
        senior: "bg-chart-1 text-white",
        master: "bg-chart-3 text-white",
        superagent: "bg-chart-5 text-white",
        agent: "bg-chart-2 text-white",
        member: "bg-primary/10 text-primary border border-primary/20 font-extrabold shadow-sm",
    };
    return styles[level] || styles.member;
};
