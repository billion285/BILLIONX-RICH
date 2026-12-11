
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldAlert,
  ScanSearch,
  ArrowRight,
  CircleDollarSign,
  Target,
  TrendingUp,
  LayoutDashboard,
  Trophy,
} from "lucide-react";
import { Link } from "wouter";
import { useSocket } from "@/components/providers/SocketContext";
import { useEffect } from "react";
import { ArchivalStatusWidget } from "@/components/dashboard/ArchivalStatusWidget";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  // Real-time updates
  useEffect(() => {
    if (!socket) return;

    // No dashboard queries to invalidate anymore since graphs were removed
  }, [socket, queryClient]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">

      <div className="flex items-center gap-3 mb-6">
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <LayoutDashboard className="h-6 w-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">แดชบอร์ด</h1>
          <p className="text-muted-foreground">สรุปผลประกอบการประจำวัน</p>
        </div>
      </div>
      
      {/* Shortcuts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* Block Numbers Shortcut */}
        <Link href="/blocked-numbers">
          <div className="group relative overflow-hidden rounded-2xl border bg-card p-6 shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer h-full hover:border-red-500/50 hover:-translate-y-1">
            <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="flex items-start justify-between mb-4">
              <div className="p-3 rounded-xl bg-red-500/10 text-red-500 group-hover:scale-110 transition-transform duration-300 shadow-sm">
                <ShieldAlert className="h-8 w-8" />
              </div>
              <div className="p-2 rounded-full bg-muted/50 text-muted-foreground group-hover:bg-red-500 group-hover:text-white transition-all duration-300 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0">
                <ArrowRight className="h-4 w-4" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-xl group-hover:text-red-600 transition-colors">บล็อคเลข</h3>
              <p className="text-sm text-muted-foreground group-hover:text-muted-foreground/80">จัดการเลขอั้นและเลขเต็ม</p>
            </div>
          </div>
        </Link>

        {/* Lottery Results Shortcut */}
        <Link href="/lottery-results">
          <div className="group relative overflow-hidden rounded-2xl border bg-card p-6 shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer h-full hover:border-yellow-500/50 hover:-translate-y-1">
            <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="flex items-start justify-between mb-4">
              <div className="p-3 rounded-xl bg-yellow-500/10 text-yellow-500 group-hover:scale-110 transition-transform duration-300 shadow-sm">
                <Trophy className="h-8 w-8" />
              </div>
              <div className="p-2 rounded-full bg-muted/50 text-muted-foreground group-hover:bg-yellow-500 group-hover:text-white transition-all duration-300 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0">
                <ArrowRight className="h-4 w-4" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-xl group-hover:text-yellow-600 transition-colors">ผลหวย</h3>
              <p className="text-sm text-muted-foreground group-hover:text-muted-foreground/80">เช็คผลรางวัลย้อนหลัง</p>
            </div>
          </div>
        </Link>

        {/* Detect Numbers Shortcut */}
        <Link href="/win-loss-note">
          <div className="group relative overflow-hidden rounded-2xl border bg-card p-6 shadow-sm hover:shadow-lg transition-all duration-300 cursor-pointer h-full hover:border-blue-500/50 hover:-translate-y-1">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="flex items-start justify-between mb-4">
              <div className="p-3 rounded-xl bg-blue-500/10 text-blue-500 group-hover:scale-110 transition-transform duration-300 shadow-sm">
                <ScanSearch className="h-8 w-8" />
              </div>
              <div className="p-2 rounded-full bg-muted/50 text-muted-foreground group-hover:bg-blue-500 group-hover:text-white transition-all duration-300 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0">
                <ArrowRight className="h-4 w-4" />
              </div>
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-xl group-hover:text-blue-600 transition-colors">ตรวจจับเลข</h3>
              <p className="text-sm text-muted-foreground group-hover:text-muted-foreground/80">ตรวจสอบความเสี่ยง</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Archival System Status - Admin Only */}
      {user?.level === "admin" && (
        <div className="mb-8">
          <ArchivalStatusWidget />
        </div>
      )}

    </div>
  );
}
