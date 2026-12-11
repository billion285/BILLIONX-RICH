import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useLocation } from "wouter";
import { Loader2, User, Lock, Eye, EyeOff } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { useTheme } from "@/components/ThemeProvider";
import { Skeleton } from "@/components/ui/skeleton";

function hexToRgba(hex: string | null | undefined, alpha: number): string {
  if (!hex) return `rgba(220, 38, 38, ${alpha})`;
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return hex;
}

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { siteName, siteNameHtml, fontFamily, logoUrl, logoType, primaryColor, isLoading: settingsLoading } = useSiteSettings();
  const { theme } = useTheme();

  const isBackend = import.meta.env.VITE_PORTAL_TYPE === 'backend';
  const isDark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const themeColor = primaryColor || '#dc2626';

  const renderSiteName = () => {
    // 1. Static Default Logo (/logo.png)
    if (!logoFailed) {
      return (
        <img
          src="/logo.png"
          alt={siteName || "BILLIONXRICH"}
          onError={() => setLogoFailed(true)}
          className="h-28 sm:h-36 md:h-44 w-auto max-w-[260px] sm:max-w-[300px] object-contain mx-auto drop-shadow-md filter brightness-105"
        />
      );
    }

    if (settingsLoading) {
      return <Skeleton className="h-28 w-56 mx-auto bg-slate-200/50 dark:bg-white/10 rounded-2xl" />;
    }

    if (siteNameHtml) {
      return (
        <div
          className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight drop-shadow-sm text-slate-800 dark:text-white"
          style={{ fontFamily: `'${fontFamily}', sans-serif` }}
          dangerouslySetInnerHTML={{ __html: siteNameHtml }}
        />
      );
    }

    return (
      <h1
        className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-slate-800 dark:text-white drop-shadow-sm"
        style={{
          fontFamily: `'${fontFamily}', sans-serif`,
        }}
      >
        {siteName || "BILLIONXRICH"}
      </h1>
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      toast({
        variant: "destructive",
        title: "ข้อผิดพลาด",
        description: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน",
      });
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/login", { username, password });
      const data = await res.json();

      // Store session token for browsers that block cookies (iOS Safari ITP)
      if (data.sessionToken) {
        try { sessionStorage.setItem("session-token", data.sessionToken); } catch (_) {}
      }

      await queryClient.refetchQueries({ queryKey: ["/api/auth/user"] });
      toast({
        title: "เข้าสู่ระบบสำเร็จ",
        description: `ยินดีต้อนรับสู่ระบบ ${siteName || "BILLIONXRICH"}`,
        className: "bg-slate-900 border-primary text-white"
      });
      window.location.href = "/";
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "เข้าสู่ระบบไม่สำเร็จ",
        description: error.message || "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 font-sans overflow-x-hidden selection:bg-primary selection:text-primary-foreground">

      <div className="relative z-10 w-full max-w-[330px] sm:max-w-[345px] flex flex-col items-center my-auto">

        {/* 1. Logo / Site Name on TOP */}
        <div className="mb-6 sm:mb-7 text-center">
          {renderSiteName()}
        </div>

        {/* 2. Frosted Glass Card Container with Admin Theme Gradient (Level 3) */}
        <div
          className="w-full relative backdrop-blur-md rounded-2xl px-6 py-8 sm:px-7 sm:py-9 overflow-hidden transition-all transform-gpu"
          style={{
            background: isDark
              ? `linear-gradient(140deg, ${hexToRgba(themeColor, 0.15)} 0%, rgba(15, 23, 42, 0.88) 28%, ${hexToRgba(themeColor, 0.28)} 70%, ${hexToRgba(themeColor, 0.45)} 100%)`
              : `linear-gradient(140deg, ${hexToRgba(themeColor, 0.10)} 0%, rgba(255, 255, 255, 0.88) 28%, ${hexToRgba(themeColor, 0.22)} 70%, ${hexToRgba(themeColor, 0.38)} 100%)`,
            border: `2px solid ${themeColor}`,
            boxShadow: `0 20px 45px -15px rgba(0, 0, 0, 0.10), 0 0 35px -3px ${hexToRgba(themeColor, 0.35)}`
          }}
        >
          {/* Subtle frosted sheen highlight line */}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white dark:via-white/20 to-transparent" />

          <div className="relative z-10">
            {/* Header: Member (Red) | Agent (Blue) */}
            <div className="text-center pt-0.5 mb-6 sm:mb-7">
              <h2 className="text-lg sm:text-xl tracking-wide">
                {isBackend ? (
                  <>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400">Agent</span>
                    <span className="font-normal text-blue-600/60 dark:text-blue-400/60"> | Login</span>
                  </>
                ) : (
                  <>
                    <span className="font-extrabold text-red-600 dark:text-red-500">Member</span>
                    <span className="font-normal text-red-600/60 dark:text-red-400/60"> | Login</span>
                  </>
                )}
              </h2>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">

              {/* Username Input (Pill shape, smooth touch) */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                  <User className="h-4.5 w-4.5" />
                </div>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isLoading}
                  autoComplete="username"
                  className="block w-full pl-[52px] pr-4 h-11 sm:h-12 bg-white/95 dark:bg-slate-800/90 text-slate-900 dark:text-white placeholder:text-slate-400 font-medium rounded-full border border-slate-200/90 dark:border-slate-700/80 focus-visible:ring-2 focus-visible:ring-primary focus-visible:bg-white dark:focus-visible:bg-slate-800 shadow-sm transition-all text-sm touch-manipulation"
                  placeholder="ชื่อผู้ใช้งาน"
                />
              </div>

              {/* Password Input with Show/Hide Toggle */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                  <Lock className="h-4.5 w-4.5" />
                </div>
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="current-password"
                  className="block w-full pl-[52px] pr-12 h-11 sm:h-12 bg-white/95 dark:bg-slate-800/90 text-slate-900 dark:text-white placeholder:text-slate-400 font-medium rounded-full border border-slate-200/90 dark:border-slate-700/80 focus-visible:ring-2 focus-visible:ring-primary focus-visible:bg-white dark:focus-visible:bg-slate-800 shadow-sm transition-all text-sm touch-manipulation"
                  placeholder="รหัสผ่าน"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors focus:outline-none cursor-pointer touch-manipulation"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>

              {/* Submit Button (สีตามธีมแอดมิน) */}
              <div className="pt-2.5 sm:pt-3">
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 sm:h-12 text-primary-foreground font-bold text-sm sm:text-base rounded-full shadow-lg hover:brightness-110 active:scale-[0.99] transition-all duration-150 border-0 flex items-center justify-center cursor-pointer touch-manipulation"
                  style={{
                    backgroundColor: primaryColor || `hsl(var(--primary))`,
                    boxShadow: `0 8px 20px -4px ${primaryColor ? `${primaryColor}66` : 'hsl(var(--primary) / 0.4)'}`
                  }}
                >
                  {isLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    "เข้าสู่ระบบ"
                  )}
                </Button>
              </div>

            </form>
          </div>
        </div>

      </div>

    </div>
  );
}
