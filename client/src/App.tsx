import { Switch, Route, useLocation, Redirect } from "wouter";
import { Suspense, useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppHeader } from "@/components/AppHeader";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AnnouncementPopup } from "@/components/AnnouncementPopup";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { BettingProvider } from "@/contexts/BettingContext";
import { SocketProvider, useSocket } from "@/components/providers/SocketContext";
import { NotificationDropdown } from "@/components/notification-dropdown";
import { useAuth } from "@/hooks/useAuth";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { lazyWithRetry } from "@/utils/lazyWithRetry";
import { SessionExpiredDialog } from "@/components/SessionExpiredDialog";

// Critical pages - loaded immediately
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/not-found";
import Members from "@/pages/Members";

// Lazy loaded pages - code splitting for better initial load
const Documentation = lazyWithRetry(() => import("@/pages/Documentation"));
const Lotteries = lazyWithRetry(() => import("@/pages/Lotteries"));
const TodayLotteries = lazyWithRetry(() => import("@/pages/TodayLotteries"));
const Betting = lazyWithRetry(() => import("@/pages/Betting"));
const BetHistory = lazyWithRetry(() => import("@/pages/BetHistory"));
const LotteryResults = lazyWithRetry(() => import("@/pages/LotteryResults"));
const Reports = lazyWithRetry(() => import("@/pages/Reports"));
const Risk = lazyWithRetry(() => import("@/pages/Risk"));
const Announcements = lazyWithRetry(() => import("@/pages/Announcements"));
const SiteSettings = lazyWithRetry(() => import("@/pages/SiteSettings"));
const RateTemplates = lazyWithRetry(() => import("@/pages/RateTemplates"));
const BetLimits = lazyWithRetry(() => import("@/pages/BetLimits"));

const ChangePassword = lazyWithRetry(() => import("@/pages/ChangePassword"));
const Credits = lazyWithRetry(() => import("@/pages/Credits"));
const AdminBills = lazyWithRetry(() => import("@/pages/AdminBills"));
const AllBills = lazyWithRetry(() => import("@/pages/AllBills"));
const WinLossByNote = lazyWithRetry(() => import("@/pages/WinLossByNote"));
const SuspiciousActivity = lazyWithRetry(() => import("@/pages/SuspiciousActivity"));
const RateSettings = lazyWithRetry(() => import("@/pages/RateSettings"));
const MemberCreate = lazyWithRetry(() => import("@/pages/MemberCreate"));
const MemberManagement = lazyWithRetry(() => import("@/pages/MemberManagement"));
const LotteryShare = lazyWithRetry(() => import("@/pages/LotteryShare"));
const DownlineShareManagement = lazyWithRetry(() => import("@/pages/DownlineShareManagement"));
const LotteryAccessControl = lazyWithRetry(() => import("@/pages/LotteryAccessControl"));
const LotteryAccessUserSelect = lazyWithRetry(() => import("@/pages/LotteryAccessUserSelect"));
const PendingResults = lazyWithRetry(() => import("@/pages/PendingResults"));
const LottoSync = lazyWithRetry(() => import("@/pages/LottoSync"));
const BlockedApiSync = lazyWithRetry(() => import("@/pages/BlockedApiSync"));

const BlockedNumbers = lazyWithRetry(() => import("@/pages/BlockedNumbers"));

// Loading component for lazy pages
function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="flex items-center gap-2">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="text-muted-foreground">กำลังโหลด...</span>
      </div>
    </div>
  );
}

function GlobalRealtimeSync() {
  const { socket } = useSocket();
  const { user } = useAuth();

  useEffect(() => {
    if (!socket || !user) return;

    const refreshUserCredit = (data?: any) => {
      if (data && data.userId && data.userId !== user.id && !data.all) {
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    };

    const refreshNotifications = (data?: any) => {
      if (data && data.userId && data.userId !== user.id && !data.all) {
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    };

    // Only refresh /api/auth/user on actual credit-changing events (prevents 10s thundering herd across all users!)
    socket.on("credit:update", refreshUserCredit);
    socket.on("bet:confirmed", refreshUserCredit);
    socket.on("notification:new", refreshNotifications);

    return () => {
      socket.off("credit:update", refreshUserCredit);
      socket.off("bet:confirmed", refreshUserCredit);
      socket.off("notification:new", refreshNotifications);
    };
  }, [socket, user]);

  return null;
}

// Revised AuthenticatedLayout with Top Header Navigation
function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background text-foreground">
      <GlobalRealtimeSync />
      <AppHeader />
      <div className="flex-1 w-full max-w-[1700px] mx-auto px-4 pb-12 pt-4">
        <AnnouncementBanner isLoggedIn={true} />
        <main className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          {children}
        </main>
      </div>
      <AnnouncementPopup isLoggedIn={true} />
    </div>
  );
}


function MemberHome() {
  return <Betting />;
}

function SiteSettingsApplier() {
  useSiteSettings();
  return null;
}

function Router() {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();

  // ปลดล็อค scroll และเลื่อนไปบนสุดทุกครั้งที่เปลี่ยนหน้า (แก้ปัญหามือถือค้างหลังปิด modal/drawer)
  useEffect(() => {
    document.body.style.removeProperty("overflow");
    document.body.style.removeProperty("pointer-events");
    document.body.removeAttribute("data-scroll-locked");
    window.scrollTo(0, 0);
  }, [location]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <div className="flex items-center justify-center">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
          <p className="text-muted-foreground">กำลังโหลด...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/" component={Login} />
          <Route path="/login" component={Login} />
          <Route path="/documentation" component={Documentation} />
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Suspense>
    );
  }

  const isMember = user.level === "member";
  const isAdmin = user.level === "admin";

  return (
    <AuthenticatedLayout>
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/" component={isMember ? MemberHome : Dashboard} />
          <Route path="/login">{() => <Redirect to="/" />}</Route>
          <Route path="/members" component={Members} />
          <Route path="/members/new" component={MemberCreate} />
          <Route path="/members/:id/manage" component={MemberManagement} />
          <Route path="/lotteries">{() => isMember ? <Redirect to="/lottery-results" /> : <Lotteries />}</Route>
          <Route path="/today-lotteries">{() => isMember ? <Redirect to="/lottery-results" /> : <TodayLotteries />}</Route>
          <Route path="/betting" component={Betting} />
          <Route path="/bet-history" component={BetHistory} />
          <Route path="/lottery-results" component={LotteryResults} />
          <Route path="/reports" component={Reports} />
          <Route path="/win-loss-note" component={WinLossByNote} />
          <Route path="/all-bills">{() => isMember ? <Redirect to="/reports" /> : <AllBills />}</Route>
          <Route path="/admin-bills">{() => isAdmin ? <AdminBills /> : <Redirect to="/" />}</Route>
          <Route path="/risk" component={Risk} />
          <Route path="/lottery-share" component={LotteryShare} />
          <Route path="/downline-share" component={DownlineShareManagement} />
          <Route path="/announcements">{() => isAdmin ? <Announcements /> : <Redirect to="/" />}</Route>
          <Route path="/suspicious-activity" component={SuspiciousActivity} />
          <Route path="/site-settings">{() => isAdmin ? <SiteSettings /> : <Redirect to="/" />}</Route>
          <Route path="/rate-templates">{() => isAdmin ? <RateTemplates /> : <Redirect to="/" />}</Route>
          <Route path="/bet-limits">{() => isAdmin ? <BetLimits /> : <Redirect to="/" />}</Route>
          <Route path="/lotto-sync">{() => isAdmin ? <LottoSync /> : <Redirect to="/" />}</Route>
          <Route path="/blocked-api-sync">{() => isAdmin ? <BlockedApiSync /> : <Redirect to="/" />}</Route>

          <Route path="/change-password" component={ChangePassword} />
          <Route path="/credits" component={Credits} />
          <Route path="/rate-settings" component={RateSettings} />
          <Route path="/lottery-access-users" component={LotteryAccessUserSelect} />
          <Route path="/members/:id/lottery-access" component={LotteryAccessControl} />
          <Route path="/pending-results">{() => isMember ? <Redirect to="/reports" /> : <PendingResults />}</Route>
          <Route path="/blocked-numbers" component={BlockedNumbers} />
          <Route path="/documentation" component={Documentation} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </AuthenticatedLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <ThemeProvider>
          <SocketProvider>
            <BettingProvider>
              <TooltipProvider>
                <SiteSettingsApplier />
                <Router />
                <Toaster />
                <SessionExpiredDialog />
              </TooltipProvider>
            </BettingProvider>
          </SocketProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
