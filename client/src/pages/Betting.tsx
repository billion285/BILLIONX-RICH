import { Ticket, Clock, Plus, Trash2, Send, AlertCircle, Check, CircleDollarSign, ArrowLeft, ArrowRight, ArrowUpToLine, RotateCcw, Save, X, Ban, Eye, History, Percent, Scissors, } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { useBlockedNumbersWebSocket } from "@/hooks/useBlockedNumbersWebSocket";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { sound } from "@/lib/sound";
import { useSocket } from "@/components/providers/SocketContext";

import { useLocation } from "wouter";
import { format, differenceInSeconds, isValid } from "date-fns";
import { th } from "date-fns/locale";
import { BET_TYPE_NAMES } from "@shared/schema";
import type { Lottery, LotteryGroup, LotteryRound, RateTemplate } from "@shared/schema";
import { useBettingContext } from "@/contexts/BettingContext";
import {
  getLotteryFlagCode,
  getLotteryDay,
  generateNumbers,
  generateWinNumbers,
  generateFrontSlide,
  generateBackSlide,
  getPermutations,
  getTimeRemaining,
  DOUBLE_2DIGIT,
  SIBLING_2DIGIT,
  REVERSE_SIBLING_2DIGIT,
  TEN_POINTS_2DIGIT,
  TRIPLE_3DIGIT,
  FRONT_DOUBLE_3DIGIT,
  BACK_DOUBLE_3DIGIT,
  CARRIER_3DIGIT,
} from "@/lib/lottery-utils";
import { FlagIcon, CountdownTimer, GROUP_COLORS, CLOSED_COLORS, SLIP_COLORS, DEFAULT_SLIP_COLORS, getLotterySlipColors, FadedFlagWatermark } from "@/components/lottery/LotteryComponents";
import { LotteryIdentity } from "@/components/lottery/LotteryIdentity";
import { LotterySelection, TodayLottery } from "@/components/betting/LotterySelection";


interface BlockedNumber {
  betType: string;
  number: string;
  blockedBy: string;
}

interface HalfPaymentNumber {
  betType: string;
  number: string;
}

interface RecentBetItem {
  betType: string;
  number: string;
  amount: string;
  payoutRate: string;
  commissionRate: string;
  status: string;
}

interface RecentBet {
  id: string;
  totalAmount: string;
  note: string | null;
  createdAt: string;
  roundDate: string;
  itemCount: number;
  status: string;
  roundIsOpen: boolean;
  items: RecentBetItem[];
}

interface BetItem {
  id: string;
  betType: string;
  number: string;
  amount: string;
  batchId: string; // Track items added together
  isBlocked?: boolean; // Flag for blocked numbers
  dedupeInSummary?: boolean; // Whether to deduplicate in bill summary
}

interface PendingNumber {
  id: string;
  number: string;
  betTypes: string[];
  batchId: string;
  dedupeInSummary?: boolean; // Whether to deduplicate in bill summary
  isMismatch?: boolean; // True if number length or format does not match selected digit mode
}

type QuickBetType = "2digit" | "3digit" | "6reverse" | "19door" | "running" | "winNumber";

const QUICK_BET_TYPES = [
  { value: "2digit", label: "2 ตัว", digits: 2 },
  { value: "3digit", label: "3 ตัว", digits: 3 },

  { value: "19door", label: "19 ประตู", digits: 1 },
  { value: "running", label: "เลขวิ่ง", digits: 1 },
  { value: "winNumber", label: "วินเลข", digits: 0 },
];

function getHeaderGradient(bg: string): string {
  if (bg.includes("amber")) return "bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600";
  if (bg.includes("violet") || bg.includes("purple")) return "bg-gradient-to-r from-violet-600 via-purple-500 to-violet-600";
  if (bg.includes("emerald")) return "bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-600";
  if (bg.includes("teal")) return "bg-gradient-to-r from-teal-600 via-cyan-500 to-teal-600";
  if (bg.includes("orange")) return "bg-gradient-to-r from-orange-600 via-amber-500 to-orange-600";
  if (bg.includes("sky")) return "bg-gradient-to-r from-sky-600 via-blue-500 to-sky-600";
  if (bg.includes("pink")) return "bg-gradient-to-r from-pink-600 via-rose-400 to-pink-600";
  if (bg.includes("indigo")) return "bg-gradient-to-r from-indigo-600 via-blue-500 to-indigo-600";
  if (bg.includes("cyan")) return "bg-gradient-to-r from-cyan-600 via-teal-500 to-cyan-600";
  if (bg.includes("lime")) return "bg-gradient-to-r from-lime-600 via-emerald-500 to-lime-600";
  if (bg.includes("fuchsia")) return "bg-gradient-to-r from-fuchsia-600 via-purple-500 to-fuchsia-600";
  if (bg.includes("blue")) return "bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-600";
  if (bg.includes("green")) return "bg-gradient-to-r from-green-600 via-emerald-500 to-green-600";
  if (bg.includes("yellow")) return "bg-gradient-to-r from-yellow-600 via-amber-500 to-yellow-600";
  if (bg.includes("slate")) return "bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700";
  if (bg.includes("red")) return "bg-gradient-to-r from-red-600 via-rose-500 to-red-600";
  return "bg-gradient-to-r from-rose-600 via-red-500 to-rose-600";
}

function formatThaiRoundDate(date: Date | null | undefined): string {
  if (!date || !isValid(date)) return "ไม่พบวันที่";
  const year = date.getFullYear();
  const thaiYear = year < 2400 ? year + 543 : year;
  return `${format(date, "dd-MM")}-${thaiYear}`;
}

function BettingForm({
  lottery,
  onBack
}: {
  lottery: TodayLottery;
  onBack: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { socket } = useSocket();
  const { settings: siteSettingsData } = useSiteSettings();

  const { setCurrentLottery } = useBettingContext();

  const getBetTypeLimits = useCallback((betType: string) => {
    const minDefault = 1;
    const maxDefault = 10000;
    if (!siteSettingsData) return { min: minDefault, max: maxDefault };

    switch (betType) {
      case "top2":
        return {
          min: parseFloat((siteSettingsData as any).minTop2 || "1"),
          max: parseFloat((siteSettingsData as any).maxTop2 || "10000"),
        };
      case "bottom2":
        return {
          min: parseFloat((siteSettingsData as any).minBottom2 || "1"),
          max: parseFloat((siteSettingsData as any).maxBottom2 || "10000"),
        };
      case "top3":
        return {
          min: parseFloat((siteSettingsData as any).minTop3 || "1"),
          max: parseFloat((siteSettingsData as any).maxTop3 || "10000"),
        };
      case "toad3":
        return {
          min: parseFloat((siteSettingsData as any).minToad3 || "1"),
          max: parseFloat((siteSettingsData as any).maxToad3 || "10000"),
        };
      case "runTop":
        return {
          min: parseFloat((siteSettingsData as any).minRunTop || "1"),
          max: parseFloat((siteSettingsData as any).maxRunTop || "10000"),
        };
      case "runBottom":
        return {
          min: parseFloat((siteSettingsData as any).minRunBottom || "1"),
          max: parseFloat((siteSettingsData as any).maxRunBottom || "10000"),
        };
      default:
        return { min: minDefault, max: maxDefault };
    }
  }, [siteSettingsData]);

  useBlockedNumbersWebSocket(lottery.id);

  useEffect(() => {
    setCurrentLottery({
      id: lottery.id,
      name: lottery.name,
      groupName: lottery.group?.name,
    });
    return () => setCurrentLottery(null);
  }, [lottery.id, lottery.name, lottery.group?.name, setCurrentLottery]);

  const [quickBetType, setQuickBetType] = useState<QuickBetType>("2digit");
  const [number, setNumber] = useState("");
  const [amountTop, setAmountTop] = useState("");
  const [amountBottom, setAmountBottom] = useState("");
  const [note, setNote] = useState("");
  const [betItems, setBetItems] = useState<BetItem[]>([]);
  const [skippedBlockedItems, setSkippedBlockedItems] = useState<{ number: string; betType: string; reason?: string }[]>([]);
  const [showBlockedNumbers, setShowBlockedNumbers] = useState(true);
  const [showHalfPaymentNumbers, setShowHalfPaymentNumbers] = useState(true);
  const [pendingNumbers, setPendingNumbers] = useState<PendingNumber[]>([]);
  const [sessionBatchId, setSessionBatchId] = useState(() => Date.now().toString() + Math.random().toString(36).substr(2, 9));
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [cancelBetId, setCancelBetId] = useState<string | null>(null);

  const colors = getLotterySlipColors(lottery.id, lottery.name);
  const [isLotteryClosedDialogOpen, setIsLotteryClosedDialogOpen] = useState(false);
  const [viewingBet, setViewingBet] = useState<RecentBet | null>(null);
  const [winNumberDigits, setWinNumberDigits] = useState<string[]>([]);
  const [winNumberReverse, setWinNumberReverse] = useState(false);
  const [winNumberType, setWinNumberType] = useState<"2digit" | "3digit">("2digit");
  const [winIncludeDoubles, setWinIncludeDoubles] = useState(false);
  const [winIncludeTriples, setWinIncludeTriples] = useState(false);
  const [winAmountTop, setWinAmountTop] = useState("");
  const [winAmountBottom, setWinAmountBottom] = useState("");
  const [excludedWinNumbers, setExcludedWinNumbers] = useState<string[]>([]);
  // Shortcut modes for special number generation
  const [shortcutMode, setShortcutMode] = useState<"none" | "frontSlide" | "backSlide">("none");
  const numberInputRef = useRef<HTMLInputElement>(null);
  const amountTopRef = useRef<HTMLInputElement>(null);
  const amountBottomRef = useRef<HTMLInputElement>(null);
  const addBillBtnRef = useRef<HTMLButtonElement>(null);
  const winAmountTopRef = useRef<HTMLInputElement>(null);
  const winAmountBottomRef = useRef<HTMLInputElement>(null);
  const winNumberInputRef = useRef<HTMLInputElement>(null);

  // Track if lottery is open
  const isLotteryOpen = lottery.round?.isOpen ?? false;

  // Calculate round date for cross-day lottery support
  const roundDate = lottery.round?.roundDate
    ? new Date(lottery.round.roundDate)
    : getLotteryDay();

  // Show dialog when lottery closes (detected)
  useEffect(() => {
    if (!isLotteryOpen) {
      setIsLotteryClosedDialogOpen(true);
    }
  }, [isLotteryOpen]);

  // Reset excluded win numbers when core parameters change
  useEffect(() => {
    setExcludedWinNumbers([]);
  }, [winNumberDigits, winNumberType, winNumberReverse, winIncludeDoubles, winIncludeTriples]);

  // Store pending submission for recovery on error
  const pendingSubmissionRef = useRef<{ items: BetItem[]; skipped: typeof skippedBlockedItems; note: string } | null>(null);

  // Store items that failed due to concurrent limits for "Cut Down New" functionality
  const [failedBlockedItems, setFailedBlockedItems] = useState<any[]>([]);

  // [ASYNC WRITE] Listen for bet:failed WebSocket events (DB write failed in background)
  useEffect(() => {
    if (!socket || !user) return;
    const handleBetFailed = (data: { userId: string; roundId: string; error: string }) => {
      if (data.userId !== user.id) return; // Only handle events for this user
      toast({
        title: "⚠️ การบันทึกโพยล้มเหลว",
        description: data.error || "เครดิตถูกคืนแล้ว กรุณาลองบันทึกใหม่อีกครั้ง",
        variant: "destructive",
        duration: 15000,
      });
      // Refresh credit and recent bets to reflect rollback
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bets/recent", lottery.id, lottery.round?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/betting-capacity", lottery.id] });
    };
    socket.on("bet:failed", handleBetFailed);
    return () => { socket.off("bet:failed", handleBetFailed); };
  }, [socket, user?.id, lottery.id, lottery.round?.id, toast]);

  const submitBetMutation = useMutation({
    mutationFn: async (data: { roundId: string; note: string; items: any[]; templateId?: string }) => {
      const maxRetries = 3;
      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          const res = await apiRequest("POST", "/api/bets", data);
          return res.json();
        } catch (err: any) {
          // Retry on server busy (503) or network errors (timeout, connection lost)
          const is503 = err?.status === 503 || err?.message?.startsWith("503");
          const isNetworkError = err?.message === 'Failed to fetch'
            || err?.message?.includes('หมดเวลา')
            || err?.message?.includes('NetworkError');
          if ((is503 || isNetworkError) && attempt < maxRetries - 1) {
            const delay = 1000 + (attempt * 1500); // 1s, 2.5s, 4s
            await new Promise(r => setTimeout(r, delay));
            continue;
          }
          throw err; // Re-throw for non-retryable errors or final attempt
        }
      }
      throw new Error('ระบบไม่สามารถรับบิลได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
    },
    onSuccess: (data) => {
      // [ASYNC WRITE] Server now responds immediately after Redis reservation (202 Accepted)
      // The bet is written to DB in the background — show success immediately

      // Check for blocked items (concurrent limits)
      if (data.blocked && Array.isArray(data.blocked) && data.blocked.length > 0) {
        const typeLabels: Record<string, string> = {
          top2: "2ตัวบน", bottom2: "2ตัวล่าง", top3: "3ตัวตรง",
          toad3: "3ตัวโต๊ด", runTop: "วิ่งบน", runBottom: "วิ่งล่าง"
        };

        // Group blocked items for display
        const blockedSummary = data.blocked.map((b: any) =>
          `${typeLabels[b.betType] || b.betType} @ ${b.number} (${b.reason || "เต็ม/ปิดรับ"})`
        ).join(", ");

        toast({
          title: "มีรายการถูกปิดรับ/เต็มเพดานระหว่างบันทึก",
          description: `รายการต่อไปนี้ไม่ถูกบันทึก: ${blockedSummary}`,
          variant: "destructive",
          duration: 10000, // Show longer for visibility
        });

        // Also show success for the rest
        if (data.summary?.acceptedAmount > 0) {
          toast({ title: "สำเร็จ", description: "บันทึกโพยเรียบร้อยแล้ว", variant: "success" });
          sound.playSuccessPring();
        }
      } else {
        toast({ title: "สำเร็จ", description: "บันทึกโพยเรียบร้อยแล้ว", variant: "success" });
        sound.playSuccessPring();
      }

      pendingSubmissionRef.current = null;
      setFailedBlockedItems([]); // Clear failed items on success
      // Optimistic credit update — show new credit immediately without waiting for API
      if (data.summary?.totalCharged !== undefined && data.summary.totalCharged !== null) {
        queryClient.setQueryData(["/api/auth/user"], (old: any) => {
          if (!old) return old;
          const newCredit = Math.max(0, parseFloat(old.credit || "0") - Number(data.summary.totalCharged));
          return { ...old, credit: newCredit.toString() };
        });
      }
      // DB write is already committed before HTTP response — refresh credit & recent bets promptly
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
        queryClient.invalidateQueries({ queryKey: ["/api/bets/recent", lottery.id, lottery.round?.id] });
      }, 150);
      queryClient.invalidateQueries({ queryKey: ["/api/betting-capacity", lottery.id] });
    },
    onError: (error: Error) => {
      // Try to parse error message for blocked items
      try {
        // Handle "400: {...}" format if present
        const jsonStr = error.message.replace(/^\d+:\s*/, "");
        const errorData = JSON.parse(jsonStr);

        if (errorData.blocked && Array.isArray(errorData.blocked) && errorData.blocked.length > 0) {
          setFailedBlockedItems(errorData.blocked);

          toast({
            title: "บันทึกไม่สำเร็จ",
            description: errorData.error || "มีบางรายการถูกปิดรับหรือเต็มเพดาน กรุณากด 'ตัดลงใหม่' เพื่อปรับปรุงรายการ",
            variant: "destructive",
            duration: 10000
          });

          // Re-open dialog to allow user to adjust
          if (pendingSubmissionRef.current) {
            setBetItems(pendingSubmissionRef.current.items);
            setSkippedBlockedItems(pendingSubmissionRef.current.skipped);
            setNote(pendingSubmissionRef.current.note);
            setIsConfirmOpen(true);
            pendingSubmissionRef.current = null;
          }
          return; // Skip default error toast
        }
      } catch (e) {
        // Not JSON, ignore
      }

      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
      // Restore form state on error so user can resubmit
      if (pendingSubmissionRef.current) {
        setBetItems(pendingSubmissionRef.current.items);
        setSkippedBlockedItems(pendingSubmissionRef.current.skipped);
        setNote(pendingSubmissionRef.current.note);
        setIsConfirmOpen(true);
        pendingSubmissionRef.current = null;
      }
    },
  });

  const cancelBetMutation = useMutation({
    mutationFn: async (betId: string) => {
      return apiRequest("DELETE", `/api/bets/${betId}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ยกเลิกบิลเรียบร้อยแล้ว" });
      queryClient.refetchQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bets/recent", lottery.id, lottery.round?.id] });
      // Force refetch capacity data to update blocked numbers after cancellation
      queryClient.refetchQueries({ queryKey: ["/api/betting-capacity", lottery.id] });
      setCancelBetId(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
      setCancelBetId(null);
    },
  });

  // Query for blocked numbers (only admin hard blocks - capacity exhaustion cascades to upline)
  // Real-time via WebSocket, fallback polling every 30s
  // Pass roundDate to ensure we check the correct round (especially for advance betting)
  const roundDateUtcStr = roundDate ? format(roundDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");

  const { data: blockedData, isLoading: blockedLoading } = useQuery<{
    adminBlocked: BlockedNumber[];
    numberLimitsBlocked: BlockedNumber[];
    halfPaymentNumbers: HalfPaymentNumber[];
  }>({
    queryKey: ["/api/blocked-for-betting", lottery.id, lottery.round?.id, { date: roundDateUtcStr }],
    queryFn: async () => {
      const roundId = lottery.round?.id || '';
      const res = await apiRequest("GET", `/api/blocked-for-betting/${lottery.id}?date=${roundDateUtcStr}&roundId=${roundId}`);
      return res.json();
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 60000, // Reduced from 30s to 60s to lower DB load
  });

  // Query for betting capacity (remaining ceiling per bet type and per number)
  // Real-time via WebSocket, fallback polling every 60s
  interface BetTypeCapacity {
    total: number;  // -1 = unlimited
    used: number;
    remaining: number;  // -1 = unlimited
  }
  interface NumberCapacity {
    total: number;
    used: number;
    remaining: number;
    isBlocked: boolean;
  }
  interface CapacityData {
    lotteryId: string;
    roundId: string;
    betTypeCapacity: Record<string, BetTypeCapacity>;
    numberCapacity: Record<string, NumberCapacity>; // key = betType:number
    blockedNumbers: { betType: string; number: string; reason: string }[];
    isIndependentBranch?: boolean;
  }
  const { data: capacityData, refetch: refetchCapacity } = useQuery<CapacityData>({
    queryKey: ["/api/betting-capacity", lottery.id],
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 60000, // Reduced from 30s to 60s to lower DB load
  });

  // State for capacity warning modal (shown before adding items to pending list)
  interface CapacityOverflowItem {
    betType: string;
    number: string;
    requestedAmount: number;
    remaining: number;
    isBlocked: boolean;
  }
  const [capacityOverflowItems, setCapacityOverflowItems] = useState<CapacityOverflowItem[]>([]);
  const [pendingNewItems, setPendingNewItems] = useState<BetItem[]>([]);
  const [isCapacityWarningOpen, setIsCapacityWarningOpen] = useState(false);
  const [recentBillsPage, setRecentBillsPage] = useState<number>(1);

  // Reset page when lottery or active round changes
  useEffect(() => {
    setRecentBillsPage(1);
  }, [lottery.id, lottery.round?.id]);

  // Query for recent bets (filtered by current round to avoid showing past rounds)
  const { data: recentBets, isLoading: recentBetsLoading } = useQuery<RecentBet[]>({
    queryKey: ["/api/bets/recent", lottery.id, lottery.round?.id],
    queryFn: async () => {
      // If there's no active round, we don't have recent bets for *this* round
      if (!lottery.round?.id) return [];
      const res = await apiRequest("GET", `/api/bets/recent/${lottery.id}?roundId=${lottery.round.id}`);
      return res.json();
    },
    enabled: !!lottery.round?.id,
  });

  // Query for sold out numbers (Limit=0 or Closed)
  const { data: soldOutNumbers } = useQuery<{ betType: string; number: string }[]>({
    queryKey: ["/api/lotteries/rounds/sold-out", lottery.round?.id],
    queryFn: async () => {
      if (!lottery.round?.id) return [];
      const res = await apiRequest("GET", `/api/lotteries/rounds/${lottery.round.id}/sold-out`);
      return res.json();
    },
    refetchInterval: 60000,
  });

  // Query for recent lottery results (5 most recent rounds)
  const { data: recentResults, isLoading: recentResultsLoading } = useQuery<LotteryRound[]>({
    queryKey: ["/api/lotteries", lottery.id, "recent-results"],
  });

  // Query for user's lottery settings (payout and commission rates from upline)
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
  const { data: myLotterySettings } = useQuery<UserLotterySetting[]>({
    queryKey: ["/api/my-lottery-settings"],
  });

  // Query for accessible rate templates (granted by upline)
  // RELAXED refetch: Use standard cache, refetch every 15s instead of 2s
  type RateTemplateWithGroups = RateTemplate & { allowedGroupIds?: string[] };
  const { data: accessibleTemplates, refetch: refetchAccessibleTemplates } = useQuery<RateTemplateWithGroups[]>({
    queryKey: ["/api/rate-templates/accessible"],
    staleTime: 10000, // 10s stale time
    refetchOnMount: "always",
    refetchOnWindowFocus: false, // Reduced noise
    refetchOnReconnect: "always",
    refetchInterval: 30000, // Reduced from 15s to 30s to lower DB load
  });

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  // Persist selected template per-lottery (keyed by lottery id)
  const getStorageKey = useCallback((lotteryId?: string) => {
    const id = lotteryId || lottery?.id || "global";
    return `selectedRateTemplateId:${id}`;
  }, [lottery?.id]);

  const setSelectedTemplateIdAndPersist = useCallback((id: string, lotteryId?: string) => {
    setSelectedTemplateId(id);
    try {
      const key = getStorageKey(lotteryId);
      localStorage.setItem(key, id);
    } catch (e) {
      // ignore
    }
  }, [setSelectedTemplateId, getStorageKey]);

  // Restore saved template for this lottery when lottery id becomes available
  useEffect(() => {
    if (!lottery?.id) return;
    try {
      const key = getStorageKey(lottery.id);
      const saved = localStorage.getItem(key);
      if (saved) {
        setSelectedTemplateIdAndPersist(saved, lottery.id);
      }
    } catch (e) {
      // ignore
    }
  }, [lottery?.id, getStorageKey, setSelectedTemplateIdAndPersist]);

  // Filter templates based on current lottery group
  const filteredTemplates = useMemo(() => {
    if (!accessibleTemplates) return [];
    const currentGroupId = lottery.groupId || lottery.group?.id;

    return accessibleTemplates.filter(t => {
      // If template has no specific groups (or empty array), it's global -> SHOW
      if (!t.allowedGroupIds || t.allowedGroupIds.length === 0) return true;

      // If template has groups, current lottery must be in one of them
      if (currentGroupId && t.allowedGroupIds.includes(currentGroupId)) return true;

      return false;
    });
  }, [accessibleTemplates, lottery.groupId, lottery.group?.id]);

  // Effect to select first template by default when loaded (only if none selected)
  useEffect(() => {
    if (!filteredTemplates || filteredTemplates.length === 0) return;

    // If none selected, pick the first available and persist
    if (!selectedTemplateId) {
      setSelectedTemplateIdAndPersist(filteredTemplates[0].id, lottery.id);
      return;
    }

    // If a saved/selected id exists but is no longer available (e.g. not in this group), fall back to the first template
    const found = filteredTemplates.find(t => t.id === selectedTemplateId);
    if (!found) {
      setSelectedTemplateIdAndPersist(filteredTemplates[0].id, lottery.id);
    }
  }, [filteredTemplates, selectedTemplateId, setSelectedTemplateIdAndPersist, lottery.id]);

  // Get payout and commission rates for current lottery
  const lotteryRates = useMemo(() => {
    // If a specific template is selected, use it
    if (selectedTemplateId && accessibleTemplates) {
      const template = accessibleTemplates.find(t => t.id === selectedTemplateId);
      if (template) {
        return {
          pay: {
            top2: parseFloat(template.payTop2),
            bottom2: parseFloat(template.payBottom2),
            top3: parseFloat(template.payTop3),
            toad3: parseFloat(template.payToad3),
            runTop: parseFloat(template.payRunTop),
            runBottom: parseFloat(template.payRunBottom),
          },
          comm: {
            top2: parseFloat(template.commTop2),
            bottom2: parseFloat(template.commBottom2),
            top3: parseFloat(template.commTop3),
            toad3: parseFloat(template.commToad3),
            runTop: parseFloat(template.commRunTop),
            runBottom: parseFloat(template.commRunBottom),
          }
        };
      }
    }

    // Default: Return 0s if no template selected (User Requirement: Remove default rates)
    return {
      pay: { top2: 0, bottom2: 0, top3: 0, toad3: 0, runTop: 0, runBottom: 0 },
      comm: { top2: 0, bottom2: 0, top3: 0, toad3: 0, runTop: 0, runBottom: 0 },
    };
  }, [selectedTemplateId, accessibleTemplates]);

  const allBlockedNumbers = useMemo(() => {
    const blocked: { betType: string; number: string; blockedBy: string }[] = [];

    // Add admin-blocked numbers
    if (blockedData?.adminBlocked) {
      blockedData.adminBlocked.forEach(b => {
        if (!blocked.some(x => x.betType === b.betType && x.number === b.number)) {
          blocked.push({ betType: b.betType, number: b.number, blockedBy: b.blockedBy });
        }
      });
    }

    // Add number limits blocked
    if (blockedData?.numberLimitsBlocked) {
      blockedData.numberLimitsBlocked.forEach(b => {
        if (!blocked.some(x => x.betType === b.betType && x.number === b.number)) {
          blocked.push({ betType: b.betType, number: b.number, blockedBy: b.blockedBy });
        }
      });
    }

    // Add Sold Out numbers (Limit=0 or Closed)
    if (Array.isArray(soldOutNumbers)) {
      soldOutNumbers.forEach(s => {
        if (!blocked.some(x => x.betType === s.betType && x.number === s.number)) {
          blocked.push({ betType: s.betType, number: s.number, blockedBy: "เต็ม" });
        }
      });
    }

    // Add capacity-blocked numbers (numbers that have reached ceiling in this branch)
    if (capacityData?.blockedNumbers) {
      capacityData.blockedNumbers.forEach(b => {
        if (!blocked.some(x => x.betType === b.betType && x.number === b.number)) {
          blocked.push({ betType: b.betType, number: b.number, blockedBy: b.reason });
        }
      });
    }

    return blocked;
  }, [blockedData, capacityData, soldOutNumbers]);

  // Group blocked numbers by bet type for display
  const groupedBlockedNumbers = useMemo(() => {
    const groups: Record<string, { number: string; blockedBy: string }[]> = {
      top2: [],
      bottom2: [],
      top3: [],
      toad3: [],
      runTop: [],
      runBottom: [],
    };

    allBlockedNumbers.forEach((blocked) => {
      if (groups[blocked.betType]) {
        if (!groups[blocked.betType].some(n => n.number === blocked.number)) {
          groups[blocked.betType].push({ number: blocked.number, blockedBy: blocked.blockedBy });
        }
      }
    });

    return groups;
  }, [allBlockedNumbers]);

  const allHalfPaymentNumbers = useMemo(() => {
    const numbers = blockedData?.halfPaymentNumbers || [];
    // Filter out numbers that are already blocked
    return numbers.filter(hp =>
      !allBlockedNumbers.some(bn => bn.betType === hp.betType && bn.number === hp.number)
    );
  }, [blockedData, allBlockedNumbers]);

  const groupedHalfPaymentNumbers = useMemo(() => {
    const groups: Record<string, { number: string }[]> = {
      top2: [],
      bottom2: [],
      top3: [],
      toad3: [],
      runTop: [],
      runBottom: [],
    };
    allHalfPaymentNumbers.forEach((item) => {
      if (groups[item.betType]) {
        if (!groups[item.betType].some(n => n.number === item.number)) {
          groups[item.betType].push({ number: item.number });
        }
      }
    });
    return groups;
  }, [allHalfPaymentNumbers]);

  // Check if a number is blocked for a specific bet type
  const isNumberBlocked = useCallback((number: string, betType: string): boolean => {
    return allBlockedNumbers.some(b => b.number === number && b.betType === betType);
  }, [allBlockedNumbers]);

  const getDigitCount = (): number => {
    const typeInfo = QUICK_BET_TYPES.find(t => t.value === quickBetType);
    return typeInfo?.digits || 2;
  };

  // Target digit count for the resulting numbers (e.g., 19door & slide modes generate 2-digit numbers)
  const getTargetDigitCount = (): number => {
    if (shortcutMode === "frontSlide" || shortcutMode === "backSlide") {
      return 2;
    }
    switch (quickBetType) {
      case "2digit":
      case "19door":
        return 2;
      case "3digit":
      case "6reverse":
        return 3;
      case "running":
        return 1;
      case "winNumber":
        return 0;
      default:
        return 2;
    }
  };

  const getBetTypesFromQuick = (): string[] => {
    switch (quickBetType) {
      case "2digit":
        return amountTop && amountBottom ? ["top2", "bottom2"] :
          amountTop ? ["top2"] :
            amountBottom ? ["bottom2"] : [];
      case "3digit":
        return amountTop ? ["top3"] : amountBottom ? ["toad3"] : [];
      case "6reverse":
        return ["toad3"];
      case "running":
        return amountTop && amountBottom ? ["runTop", "runBottom"] :
          amountTop ? ["runTop"] :
            amountBottom ? ["runBottom"] : [];
      case "19door":
        return amountTop && amountBottom ? ["top2", "bottom2"] :
          amountTop ? ["top2"] :
            amountBottom ? ["bottom2"] : [];
      case "winNumber":
        return amountTop && amountBottom ? ["top2", "bottom2"] :
          amountTop ? ["top2"] :
            amountBottom ? ["bottom2"] : [];
      default:
        return [];
    }
  };

  // Add reversed/permuted versions of all pending numbers to the list
  // Use same batchId as original number so they stay in the same bill row
  const addReversedPendingNumbers = useCallback(() => {
    if (pendingNumbers.length > 0) {
      // Skip mismatched (pink) numbers - only reverse/permute valid numbers
      const validNumbers = pendingNumbers.filter(p => !p.isMismatch);
      const mismatchedNumbers = pendingNumbers.filter(p => p.isMismatch);

      if (validNumbers.length === 0) return;

      // For 3-digit: each number becomes 6 unique permutations (123,123 → 12 total)
      // For 2-digit: add reverse for each (keep duplicates)
      const threeDigitNumbers = validNumbers.filter(p => p.number.length === 3);
      const twoDigitNumbers = validNumbers.filter(p => p.number.length !== 3);

      if (threeDigitNumbers.length > 0) {
        // Each 3-digit number becomes its 6 unique permutations
        const newThreeDigitNumbers: PendingNumber[] = [];

        threeDigitNumbers.forEach(p => {
          const perms = getPermutations(p.number); // Already unique 6 perms
          perms.forEach(perm => {
            newThreeDigitNumbers.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              number: perm,
              betTypes: p.betTypes,
              batchId: p.batchId,
              dedupeInSummary: false, // Keep all numbers in bill summary (no dedup)
              isMismatch: false,
            });
          });
        });

        // Keep 2-digit and mismatched as is, replace 3-digit with expanded perms
        setPendingNumbers([...mismatchedNumbers, ...twoDigitNumbers, ...newThreeDigitNumbers]);
      }

      if (twoDigitNumbers.length > 0 && threeDigitNumbers.length === 0) {
        // For 2-digit only: add reverse for each (keep duplicates)
        const newNumbers: PendingNumber[] = [];
        twoDigitNumbers.forEach(p => {
          const reversed = p.number.split("").reverse().join("");
          // Only add reverse if it's different (e.g. 12 -> 21), ignore doubles (22 -> 22)
          if (reversed !== p.number) {
            newNumbers.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              number: reversed,
              betTypes: p.betTypes,
              batchId: p.batchId,
              dedupeInSummary: p.dedupeInSummary,
              isMismatch: false,
            });
          }
        });
        setPendingNumbers(prev => [...prev, ...newNumbers]);
      }
    }
  }, [pendingNumbers]);

  // Reverse current input number
  const reverseInputNumber = useCallback(() => {
    if (number.length >= 2) {
      setNumber(number.split("").reverse().join(""));
    }
  }, [number]);

  // Combined reverse function - add reversed pending if exists, otherwise reverse input
  const handleReverse = useCallback(() => {
    if (pendingNumbers.length > 0) {
      addReversedPendingNumbers();
    } else if (number.length >= 2) {
      reverseInputNumber();
    }
  }, [pendingNumbers.length, number.length, addReversedPendingNumbers, reverseInputNumber]);

  // Focus number input on mount
  useEffect(() => {
    numberInputRef.current?.focus();
  }, []);

  // Handle keyboard shortcuts: Space = reverse, Tab = navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;

      // Space bar for reverse (in number input OR price inputs)
      if (e.code === "Space" && (
        activeEl === numberInputRef.current ||
        activeEl === amountTopRef.current ||
        activeEl === amountBottomRef.current
      )) {
        e.preventDefault();
        // Add reversed/permuted pending numbers if any, otherwise reverse input
        if (pendingNumbers.length > 0) {
          addReversedPendingNumbers();
        } else if (number.length >= 2) {
          setNumber(number.split("").reverse().join(""));
        }
        return;
      }

      // Tab navigation flow
      if (e.code === "Tab" && !e.shiftKey) {
        // From number input → top price (only if there are pending numbers)
        if (activeEl === numberInputRef.current && pendingNumbers.length > 0) {
          e.preventDefault();
          amountTopRef.current?.focus();
          return;
        }

        // From top price → bottom price
        if (activeEl === amountTopRef.current) {
          e.preventDefault();
          amountBottomRef.current?.focus();
          return;
        }

        // From bottom price → click add bill button
        if (activeEl === amountBottomRef.current) {
          e.preventDefault();
          if (pendingNumbers.length > 0) {
            addBillBtnRef.current?.click();
          }
          return;
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [number, pendingNumbers.length, addReversedPendingNumbers]);

  // Auto-add number to pending list when digits are complete
  const handleNumberInput = (value: string) => {
    const val = value.replace(/\D/g, "");
    const digitCount = getDigitCount();

    if (quickBetType === "winNumber") {
      setNumber(val.slice(0, 1));
      return;
    }

    // Handle shortcut modes (รูดหน้า/รูดหลัง) - only accept 1 digit
    if (shortcutMode !== "none") {
      if (val.length <= 1) {
        setNumber(val);
      }
      // Auto-generate when 1 digit is entered
      if (val.length === 1) {
        if (shortcutMode === "frontSlide") {
          addMultipleToPending(generateFrontSlide(val), ["top2", "bottom2"], false);
        } else if (shortcutMode === "backSlide") {
          addMultipleToPending(generateBackSlide(val), ["top2", "bottom2"], false);
        }
      }
      return;
    }

    if (val.length <= digitCount) {
      setNumber(val);
    }

    // Auto-add to pending when digits are complete
    if (val.length === digitCount && digitCount > 0) {
      addToPendingNumbers(val);
    }
  };

  // Handle paste event - parse pasted text with delimiters and add all numbers (valid and mismatched)
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData("text").trim();

    const digitCount = getTargetDigitCount();

    // winNumber mode (digitCount=0) doesn't support paste - let normal paste work
    if (digitCount === 0) {
      return;
    }

    // Split by any non-digit character except multiplication symbols (*, x, X, ×)
    // This allows paste with any delimiter: / - _ , . ; : | etc. while preserving multiplication formats (10*20, 10x20, 10X20)
    const parts = pastedText.split(/[^\d*xX×]+/).filter(Boolean);

    if (parts.length === 0) {
      return;
    }

    e.preventDefault();

    // Get bet types based on current quickBetType
    const betTypes = quickBetType === "2digit" ? ["top2", "bottom2"] :
      quickBetType === "3digit" ? ["top3", "toad3"] :
        quickBetType === "6reverse" ? ["toad3"] :
          quickBetType === "19door" ? ["top2", "bottom2"] :
            quickBetType === "running" ? ["runTop", "runBottom"] : [];

    // Add all parts (valid and mismatched) to pending
    addMultipleToPending(parts, betTypes, false);

    // Clear input field
    setNumber("");

    // Focus on number input after paste
    setTimeout(() => numberInputRef.current?.focus(), 0);
  };

  const addToPendingNumbers = (num: string) => {
    const numbers = generateNumbers(num, quickBetType);
    const baseBetTypes = quickBetType === "2digit" ? ["top2", "bottom2"] :
      quickBetType === "3digit" ? ["top3", "toad3"] :
        quickBetType === "6reverse" ? ["toad3"] :
          quickBetType === "19door" ? ["top2", "bottom2"] :
            quickBetType === "running" ? ["runTop", "runBottom"] : [];

    const digitCount = getTargetDigitCount();
    const newPending: PendingNumber[] = [];

    // Add ALL numbers to pending, including blocked and mismatched ones
    numbers.forEach(n => {
      const isMismatch = n.length !== digitCount || !/^\d+$/.test(n);
      newPending.push({
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        number: n,
        betTypes: baseBetTypes,
        batchId: sessionBatchId,
        dedupeInSummary: false,
        isMismatch,
      });
    });

    if (newPending.length > 0) {
      setPendingNumbers(prev => [...prev, ...newPending]);
    }
    setNumber("");

    // Focus back to input
    setTimeout(() => numberInputRef.current?.focus(), 0);
  };

  // Add multiple numbers to pending at once (for shortcuts & paste)
  // Uses sessionBatchId so paste + manual typing merge into same bill row
  // dedupe: flag to determine if numbers should be deduplicated in bill summary
  const addMultipleToPending = (numbers: string[], betTypes: string[], dedupe: boolean = false) => {
    const newPending: PendingNumber[] = [];
    const digitCount = getTargetDigitCount();

    // Add ALL numbers to pending, including blocked and mismatched ones
    numbers.forEach(n => {
      const isMismatch = n.length !== digitCount || !/^\d+$/.test(n);
      newPending.push({
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9) + n,
        number: n,
        betTypes: betTypes,
        batchId: sessionBatchId,
        dedupeInSummary: dedupe,
        isMismatch,
      });
    });

    if (newPending.length > 0) {
      setPendingNumbers(prev => [...prev, ...newPending]);
    }
    setNumber("");

    // Focus back to input
    setTimeout(() => numberInputRef.current?.focus(), 0);
  };

  const toggleWinNumberDigit = (digit: string) => {
    setWinNumberDigits(prev => {
      if (prev.includes(digit)) {
        return prev.filter(d => d !== digit);
      }
      // Max 7 digits allowed
      if (prev.length >= 7) {
        toast({ title: "เลือกได้สูงสุด 7 ตัวเลข", variant: "destructive" });
        return prev;
      }
      return [...prev, digit];
    });
  };

  const validateBetAmount = (rawAmount?: string, betType?: string): { isValid: boolean; isBet: boolean; value?: number; error?: string } => {
    if (!rawAmount || rawAmount.trim() === "") {
      return { isValid: true, isBet: false };
    }
    if (rawAmount.includes(".") || rawAmount.includes(",")) {
      return { isValid: false, isBet: false, error: "กรอกได้เฉพาะจำนวนเงินเต็ม (ห้ามใส่จุดทศนิยม)" };
    }
    const val = parseFloat(rawAmount);
    if (isNaN(val) || val === 0) {
      return { isValid: true, isBet: false };
    }
    if (!Number.isInteger(val) || val % 1 !== 0) {
      return { isValid: false, isBet: false, error: "กรอกได้เฉพาะจำนวนเงินเต็ม (ห้ามใส่จุดทศนิยม)" };
    }
    const limits = betType ? getBetTypeLimits(betType) : { min: 1, max: 10000 };
    if (val < limits.min) {
      return { isValid: false, isBet: false, error: `แทงขั้นต่ำอย่างน้อย ${limits.min.toLocaleString()} บาท` };
    }
    if (val > limits.max) {
      return { isValid: false, isBet: false, error: `แทงสูงสุดต่อครั้ง ไม่เกิน ${limits.max.toLocaleString()} บาท` };
    }
    return { isValid: true, isBet: true, value: val };
  };

  const addWinNumbersToBill = () => {
    const minDigits = 3; // Minimum 3 digits for both 2digit and 3digit modes
    if (winNumberDigits.length < minDigits) {
      toast({ title: `กรุณาเลือกอย่างน้อย ${minDigits} ตัวเลข`, variant: "destructive" });
      return;
    }

    const topType = winNumberType === "2digit" ? "top2" : "top3";
    const botType = winNumberType === "2digit" ? "bottom2" : "toad3";
    const topCheck = validateBetAmount(winAmountTop, topType);
    const botCheck = validateBetAmount(winAmountBottom, botType);
    if (!topCheck.isValid) {
      toast({ title: "จำนวนเงินไม่ถูกต้อง", description: topCheck.error, variant: "destructive" });
      return;
    }

    if (!botCheck.isValid) {
      toast({ title: "จำนวนเงินไม่ถูกต้อง", description: botCheck.error, variant: "destructive" });
      return;
    }

    if (!topCheck.isBet && !botCheck.isBet) {
      toast({ title: "กรุณากรอกราคา", description: "ระบุจำนวนเงินอย่างน้อย 1 ช่อง (ขั้นต่ำ 1 บาท)", variant: "destructive" });
      return;
    }

    if (!capacityData) {
      toast({ title: "กำลังโหลดข้อมูล", description: "กรุณารอสักครู่...", variant: "default" });
      return;
    }

    const numbers = generateWinNumbers(
      winNumberDigits,
      winNumberReverse,
      winNumberType,
      winIncludeDoubles,
      winIncludeTriples
    ).filter(n => !excludedWinNumbers.includes(n));

    const batchId = Date.now().toString() + Math.random().toString(36).substr(2, 9);
    const newItems: BetItem[] = [];
    const blockedItemsForSummary: { number: string; betType: string }[] = [];

    numbers.forEach(num => {
      if (winNumberType === "2digit") {
        // 2-digit: top2 and bottom2
        if (topCheck.isBet) {
          if (isNumberBlocked(num, "top2")) {
            blockedItemsForSummary.push({ number: num, betType: "top2" });
          } else {
            newItems.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              betType: "top2",
              number: num,
              amount: winAmountTop,
              batchId,
              isBlocked: false,
            });
          }
        }
        if (botCheck.isBet) {
          if (isNumberBlocked(num, "bottom2")) {
            blockedItemsForSummary.push({ number: num, betType: "bottom2" });
          } else {
            newItems.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              betType: "bottom2",
              number: num,
              amount: winAmountBottom,
              batchId,
              isBlocked: false,
            });
          }
        }
      } else {
        // 3-digit: top3 (ตรง) and toad3 (โต๊ด)
        if (topCheck.isBet) {
          if (isNumberBlocked(num, "top3")) {
            blockedItemsForSummary.push({ number: num, betType: "top3" });
          } else {
            newItems.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              betType: "top3",
              number: num,
              amount: winAmountTop,
              batchId,
              isBlocked: false,
            });
          }
        }
        if (botCheck.isBet) {
          if (isNumberBlocked(num, "toad3")) {
            blockedItemsForSummary.push({ number: num, betType: "toad3" });
          } else {
            newItems.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              betType: "toad3",
              number: num,
              amount: winAmountBottom,
              batchId,
              isBlocked: false,
            });
          }
        }
      }
    });

    // Store blocked items for bill summary display
    if (blockedItemsForSummary.length > 0) {
      sound.playBlockedWarning();
      setSkippedBlockedItems(prev => [...prev, ...blockedItemsForSummary]);
      const numbersOnly = Array.from(new Set(blockedItemsForSummary.map(b => b.number)));
      toast({
        title: `ปิดรับเลข ${numbersOnly.slice(0, 5).join(", ")}${numbersOnly.length > 5 ? ` และอีก ${numbersOnly.length - 5} เลข` : ""}`,
        variant: "destructive"
      });
    }

    if (newItems.length === 0) {
      if (blockedItemsForSummary.length === 0) {
        toast({ title: "ไม่มีเลขที่รับได้", description: "เลขทั้งหมดถูกปิดรับหรือเต็มเพดานแล้ว", variant: "destructive" });
      }
      return;
    }

    // Check capacity for Independent Super branches
    const overflows = checkItemsCapacity(newItems);

    if (overflows.length > 0) {
      // Show capacity warning modal
      setCapacityOverflowItems(overflows);
      setPendingNewItems(newItems);
      setIsCapacityWarningOpen(true);
      return;
    }

    setBetItems(prev => [...prev, ...newItems]);
    setWinNumberDigits([]);
    setWinAmountTop("");
    setWinAmountBottom("");
    toast({ title: "เพิ่มวินเลขแล้ว", description: `${newItems.length} รายการ${blockedItemsForSummary.length > 0 ? ` (ข้าม ${blockedItemsForSummary.length} ที่ปิดรับ)` : ""}` });
  };

  const removePendingNumber = (id: string) => {
    setPendingNumbers(prev => prev.filter(p => p.id !== id));
  };

  // Check capacity for a list of items and return those that exceed limits
  // IMPORTANT: Capacity is PER NUMBER, not total across all numbers in a bet type
  const checkItemsCapacity = (items: BetItem[]): CapacityOverflowItem[] => {
    if (!capacityData) return [];

    const overflows: CapacityOverflowItem[] = [];
    const { betTypeCapacity, numberCapacity } = capacityData;

    // Track cumulative usage per number for this batch (session)
    const batchNumberUsage: Record<string, number> = {};

    // Include already existing betItems usage in this session
    betItems.forEach(item => {
      const amt = parseFloat(item.amount || "0");
      if (!isNaN(amt) && !item.isBlocked) {
        const numKey = `${item.betType}:${item.number}`;
        batchNumberUsage[numKey] = (batchNumberUsage[numKey] || 0) + amt;
      }
    });

    items.forEach(item => {
      const requestedAmount = parseFloat(item.amount || "0");
      if (isNaN(requestedAmount) || item.isBlocked) return;

      const numKey = `${item.betType}:${item.number}`;
      const numCap = numberCapacity[numKey];
      const typeCap = betTypeCapacity[item.betType];

      // Calculate remaining for THIS NUMBER considering already-added batch items
      let effectiveRemaining = Infinity;
      let isBlocked = false;

      // Check number-specific limit first (from numberCapacity)
      if (numCap) {
        if (numCap.isBlocked) {
          isBlocked = true;
        } else {
          // numCap.remaining already includes server-side usage
          const alreadyUsedInBatch = batchNumberUsage[numKey] || 0;
          effectiveRemaining = Math.min(effectiveRemaining, Math.max(0, numCap.remaining - alreadyUsedInBatch));
        }
      } else if (typeCap && typeCap.remaining !== -1) {
        // No number-specific limit, use the per-number remaining capacity from bet type
        // typeCap.remaining is the actual capacity calculated by the backend (binary search)
        const perNumberRemaining = typeCap.remaining;
        const alreadyUsedInBatch = batchNumberUsage[numKey] || 0;
        // For numbers without specific limit, we subtract session usage from the remaining capacity
        effectiveRemaining = Math.max(0, perNumberRemaining - alreadyUsedInBatch);
      }
      // If typeCap.remaining === -1, it means unlimited

      // Show capacity warning for ANY overflow (not just Independent branches)
      // This allows user to see popup and choose to "ตัดลง" or "ย้อนกลับ"
      if (isBlocked || (effectiveRemaining < requestedAmount && effectiveRemaining !== Infinity)) {
        overflows.push({
          betType: item.betType,
          number: item.number,
          requestedAmount,
          remaining: isBlocked ? 0 : effectiveRemaining,
          isBlocked,
        });
      }

      // Update batch usage tracking (per number)
      batchNumberUsage[numKey] = (batchNumberUsage[numKey] || 0) + requestedAmount;
    });

    return overflows;
  };

  /**
   * Helper to get the actual remaining capacity for a specific number/betType,
   * accounting for usage from both the server AND the current draft (betItems).
   */
  const getRemainingCapacity = (number: string, betType: string): number => {
    if (!capacityData) return Infinity;

    const numKey = `${betType}:${number}`;
    const numCap = capacityData.numberCapacity[numKey];
    const typeCap = capacityData.betTypeCapacity[betType];

    // Calculate current usage in draft (betItems)
    const draftUsage = betItems
      .filter(item => item.betType === betType && item.number === number && !item.isBlocked)
      .reduce((sum, item) => sum + parseFloat(item.amount || "0"), 0);

    let baselineRemaining = Infinity;

    if (numCap) {
      if (numCap.isBlocked) return 0;
      baselineRemaining = numCap.remaining;
    } else if (typeCap && typeCap.remaining !== -1) {
      baselineRemaining = typeCap.remaining;
    }

    if (baselineRemaining === Infinity) return Infinity;
    return Math.max(0, baselineRemaining - draftUsage);
  };

  // Handle "ลงเท่าที่เหลือ" - adjust amounts to remaining capacity (per number)
  const handleBetRemainingCapacity = () => {
    const adjustedItems: BetItem[] = [];
    const skippedItems: { number: string; betType: string }[] = [];

    // Track cumulative usage per number for this batch
    const batchNumberUsage: Record<string, number> = {};

    // Include existing betItems
    betItems.forEach(item => {
      const amt = parseFloat(item.amount || "0");
      if (!isNaN(amt) && !item.isBlocked) {
        const numKey = `${item.betType}:${item.number}`;
        batchNumberUsage[numKey] = (batchNumberUsage[numKey] || 0) + amt;
      }
    });

    const betTypeCapacity = capacityData?.betTypeCapacity || {};
    const numberCapacity = capacityData?.numberCapacity || {};

    pendingNewItems.forEach(item => {
      const requestedAmount = parseFloat(item.amount || "0");
      if (isNaN(requestedAmount) || item.isBlocked) {
        skippedItems.push({ number: item.number, betType: item.betType });
        return;
      }

      const numKey = `${item.betType}:${item.number}`;
      const numCap = numberCapacity[numKey] as NumberCapacity | undefined;
      const typeCap = betTypeCapacity[item.betType] as BetTypeCapacity | undefined;

      let effectiveRemaining = Infinity;

      // Check number-specific limit first
      if (numCap) {
        if (numCap.isBlocked) {
          skippedItems.push({ number: item.number, betType: item.betType });
          return;
        }
        // numCap.remaining already includes server-side usage
        const alreadyUsedInBatch = batchNumberUsage[numKey] || 0;
        effectiveRemaining = Math.min(effectiveRemaining, Math.max(0, numCap.remaining - alreadyUsedInBatch));
      } else if (typeCap && typeCap.remaining !== -1) {
        // No number-specific limit, use the per-number remaining capacity from bet type
        const perNumberRemaining = typeCap.remaining;
        const alreadyUsedInBatch = batchNumberUsage[numKey] || 0;
        effectiveRemaining = Math.max(0, perNumberRemaining - alreadyUsedInBatch);
      }
      // If typeCap.remaining === -1, it means unlimited (effectiveRemaining stays Infinity)

      // Calculate actual amount to add
      const actualAmount = effectiveRemaining === Infinity
        ? requestedAmount
        : Math.min(requestedAmount, effectiveRemaining);

      if (actualAmount > 0) {
        // Create new item with adjusted amount (separate batchId for split items)
        adjustedItems.push({
          ...item,
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          amount: actualAmount.toString(),
          batchId: item.batchId + (actualAmount < requestedAmount ? "_adj" : ""),
        });

        // Update tracking (per number only)
        batchNumberUsage[numKey] = (batchNumberUsage[numKey] || 0) + actualAmount;
      } else {
        skippedItems.push({ number: item.number, betType: item.betType });
      }
    });

    // Add adjusted items
    if (adjustedItems.length > 0) {
      setBetItems(prev => [...prev, ...adjustedItems]);
    }

    // Show toast with summary
    const typeLabels: Record<string, string> = {
      top2: "2ตัวบน", bottom2: "2ตัวล่าง", top3: "3ตัวตรง",
      toad3: "3ตัวโต๊ด", runTop: "วิ่งบน", runBottom: "วิ่งล่าง"
    };

    if (adjustedItems.length > 0) {
      toast({
        title: "เพิ่มรายการแล้ว",
        description: `เพิ่ม ${adjustedItems.length} รายการ (ตัดยอดตามเพดาน)`
      });
    }
    if (skippedItems.length > 0) {
      toast({
        title: "ข้ามรายการที่เต็มเพดาน",
        description: skippedItems.map(s => `${s.number} ${typeLabels[s.betType]}`).join(", "),
        variant: "destructive"
      });
    }

    // Clear state (both normal and win number flows)
    setPendingNumbers([]);
    setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
    setAmountTop("");
    setAmountBottom("");
    setWinNumberDigits([]);
    setWinAmountTop("");
    setWinAmountBottom("");
    setPendingNewItems([]);
    setCapacityOverflowItems([]);
    setIsCapacityWarningOpen(false);

    // Refetch capacity data
    refetchCapacity();

    setTimeout(() => numberInputRef.current?.focus(), 0);
  };

  const handleAddBet = () => {
    if (pendingNumbers.length === 0) {
      toast({
        title: "ไม่มีเลขที่รอ",
        description: "กรุณาเพิ่มเลขก่อน",
        variant: "destructive"
      });
      return;
    }

    const topType = quickBetType === "3digit" ? "top3" : quickBetType === "running" ? "runTop" : "top2";
    const botType = quickBetType === "3digit" || quickBetType === "6reverse" ? "toad3" : quickBetType === "running" ? "runBottom" : "bottom2";
    const topCheck = validateBetAmount(amountTop, topType);
    const botCheck = validateBetAmount(amountBottom, botType);

    if (!topCheck.isValid) {
      toast({ title: "จำนวนเงินไม่ถูกต้อง", description: topCheck.error, variant: "destructive" });
      return;
    }

    if (!botCheck.isValid) {
      toast({ title: "จำนวนเงินไม่ถูกต้อง", description: botCheck.error, variant: "destructive" });
      return;
    }

    if (!topCheck.isBet && !botCheck.isBet) {
      toast({
        title: "กรุณากรอกจำนวนเงิน",
        description: "ระบุจำนวนเงินบนหรือล่าง (ขั้นต่ำ 1 บาท)",
        variant: "destructive"
      });
      return;
    }

    if (!capacityData) {
      toast({ title: "กำลังโหลดข้อมูล", description: "กรุณารอสักครู่...", variant: "default" });
      return;
    }

    const digitCount = getTargetDigitCount();
    const validPendingNumbers = pendingNumbers.filter((pending) => {
      const isMismatch = pending.isMismatch ?? (pending.number.length !== digitCount || !/^\d+$/.test(pending.number));
      return !isMismatch;
    });

    if (validPendingNumbers.length === 0) {
      return;
    }

    const newItems: BetItem[] = [];
    const blockedSkipped: { number: string; betType: string }[] = [];

    const typeLabels: Record<string, string> = {
      top2: "2ตัวบน", bottom2: "2ตัวล่าง", top3: "3ตัวตรง",
      toad3: "3ตัวโต๊ด", runTop: "วิ่งบน", runBottom: "วิ่งล่าง"
    };

    validPendingNumbers.forEach((pending) => {
      pending.betTypes.forEach((betType) => {
        // top3 = ตรง (บน), toad3 = โต๊ด (ล่าง)
        const isTopType = betType.includes("Top") || betType === "top2" || betType === "top3";
        const check = isTopType ? topCheck : botCheck;
        const amount = isTopType ? amountTop : amountBottom;

        if (check.isBet) {
          // Check if blocked - skip instead of adding as blocked
          if (isNumberBlocked(pending.number, betType)) {
            blockedSkipped.push({ number: pending.number, betType });
          } else {
            newItems.push({
              id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
              betType,
              number: pending.number,
              amount,
              batchId: pending.batchId,
              isBlocked: false,
              dedupeInSummary: pending.dedupeInSummary,
            });
          }
        }
      });
    });

    // Store skipped blocked items for display in bill summary
    if (blockedSkipped.length > 0) {
      sound.playBlockedWarning();
      setSkippedBlockedItems(prev => [...prev, ...blockedSkipped]);
      const numbersOnly = Array.from(new Set(blockedSkipped.map(s => s.number)));
      toast({
        title: `ปิดรับเลข ${numbersOnly.slice(0, 5).join(", ")}${numbersOnly.length > 5 ? ` และอีก ${numbersOnly.length - 5} เลข` : ""}`,
        variant: "destructive"
      });
    }

    if (newItems.length === 0) {
      if (blockedSkipped.length === 0) {
        toast({ title: "ไม่มีเลขที่รับได้", description: "เลขทั้งหมดถูกปิดรับหรือเต็มเพดานแล้ว", variant: "destructive" });
      }
      setPendingNumbers([]);
      setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));

      // Reset form even if blocked, to allow quick retry
      setAmountTop("");
      setAmountBottom("");
      setTimeout(() => numberInputRef.current?.focus(), 0);
      return;
    }

    // Check for Half Payment Numbers
    const halfPaymentWarnings: { number: string; betType: string }[] = [];
    newItems.forEach(item => {
      const isHalf = allHalfPaymentNumbers.some(h => h.betType === item.betType && h.number === item.number);
      if (isHalf) {
        halfPaymentWarnings.push({ number: item.number, betType: item.betType });
      }
    });

    if (halfPaymentWarnings.length > 0) {
      const numbersOnly = Array.from(new Set(halfPaymentWarnings.map(s => s.number)));
      toast({
        title: "รายการเลขจ่ายครึ่ง",
        description: `เลข ${numbersOnly.slice(0, 5).join(", ")} เป็นเลขจ่ายครึ่ง (รับอัตราจ่าย 50%)${numbersOnly.length > 5 ? ` และอีก ${numbersOnly.length - 5} เลข` : ""}`,
        className: "border-yellow-500 bg-yellow-50 dark:bg-yellow-950/30 text-yellow-800 dark:text-yellow-200",
      });
    }

    // Check capacity for Independent Super branches
    const overflows = checkItemsCapacity(newItems);

    if (overflows.length > 0) {
      // Show capacity warning modal
      setCapacityOverflowItems(overflows);
      setPendingNewItems(newItems);
      setIsCapacityWarningOpen(true);
      return;
    }

    // No capacity issues, add items directly
    setBetItems([...betItems, ...newItems]);
    setPendingNumbers([]);
    setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
    setAmountTop("");
    setAmountBottom("");

    // Focus back to number input
    setTimeout(() => numberInputRef.current?.focus(), 0);
  };

  const handleRemoveBet = (id: string) => {
    setBetItems(betItems.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setBetItems([]);
    setSkippedBlockedItems([]);
    setPendingNumbers([]);
    setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
    setNumber("");
    setAmountTop("");
    setAmountBottom("");
    setNote("");
    setWinNumberDigits([]);
  };

  const handleSubmit = () => {
    if (!lottery.round) {
      toast({ title: "เกิดข้อผิดพลาด", description: "ไม่พบข้อมูลงวดหวย", variant: "destructive" });
      return;
    }

    if (betItems.length === 0) {
      toast({ title: "ไม่มีรายการ", description: "กรุณาเพิ่มเลขที่ต้องการแทง", variant: "destructive" });
      return;
    }

    setIsConfirmOpen(true);
  };

  const handleConfirmSubmit = () => {
    if (!lottery.round) return;

    // Only submit non-blocked items
    const validItems = betItems.filter(item => !item.isBlocked);
    const items = validItems.map((item) => ({
      betType: item.betType,
      number: item.number,
      amount: parseFloat(item.amount || "0"),
    }));

    // Save current state for recovery on error
    pendingSubmissionRef.current = {
      items: [...betItems],
      skipped: [...skippedBlockedItems],
      note,
    };

    // Optimistic UI: immediately close dialog and clear form
    setIsConfirmOpen(false);
    setBetItems([]);
    setSkippedBlockedItems([]);
    setNote("");
    toast({ title: "กำลังบันทึก...", description: "กำลังบันทึกโพยในพื้นหลัง" });

    // Mutate in background
    submitBetMutation.mutate({
      roundId: lottery.round.id,
      note: pendingSubmissionRef.current.note,
      items,
      templateId: selectedTemplateId === "default" ? undefined : selectedTemplateId,
    });
  };

  // Memoize filtered bet items to prevent recalculation on every render
  const { validBetItems, blockedBetItems } = useMemo(() => ({
    validBetItems: betItems.filter(item => !item.isBlocked),
    blockedBetItems: betItems.filter(item => item.isBlocked),
  }), [betItems]);

  // Memoize total calculations (with net charged amount after commission discount)
  const { totalAmount, blockedAmount, totalNetCharged } = useMemo(() => {
    const total = validBetItems.reduce((sum, item) => sum + parseFloat(item.amount || "0"), 0);
    const blocked = blockedBetItems.reduce((sum, item) => sum + parseFloat(item.amount || "0"), 0);
    const commission = validBetItems.reduce((sum, item) => {
      const amt = parseFloat(item.amount || "0");
      const type = item.betType as keyof typeof lotteryRates.comm;
      const commRate = lotteryRates.comm[type] || 0;
      return sum + (amt * commRate / 100);
    }, 0);
    return {
      totalAmount: total,
      blockedAmount: blocked,
      totalNetCharged: total - commission,
    };
  }, [validBetItems, blockedBetItems, lotteryRates]);

  const userCredit = Number(user?.credit || 0);

  const formatNumber = useCallback((num: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }, []);

  // Memoize heavy groupedRows computation
  type ItemProfile = {
    category: string;
    top: number;
    bottom: number;
    toad: number;
    itemIds: string[];
    // Helpers to track filled slots
    hasTop: boolean;
    hasBottom: boolean;
    hasToad: boolean;
    number: string;
  };

  type PriceGroup = {
    category: string, top: number, bottom: number, toad: number, numbers: string[], itemIds: string[]
  };

  type GroupedRow = {
    category: string;
    categoryLabel: string;
    subLabel: string;
    top: number;
    bottom: number;
    toad: number;
    numbers: string[];
    itemIds: string[];
    batchId: string;
  };

  const { groupedRows, blockedGroupedRows, numberStats } = useMemo(() => {
    const processItems = (items: BetItem[]): GroupedRow[] => {
      const result: GroupedRow[] = [];
      if (!items || items.length === 0) return result;

      const batchGroups: Record<string, BetItem[]> = {};
      const batchOrder: string[] = [];

      // 1. Group by Batch while preserving order
      items.forEach(item => {
        const bid = item.batchId || "default";
        if (!batchGroups[bid]) {
          batchGroups[bid] = [];
          batchOrder.push(bid);
        }
        batchGroups[bid].push(item);
      });

      batchOrder.forEach((batchId) => {
        const batchItems = batchGroups[batchId];
        if (!batchItems) return;

        const numberProfiles: Record<string, ItemProfile[]> = {};
        const orderedProfiles: ItemProfile[] = [];

        batchItems.forEach(item => {
          const num = item.number;
          if (num === undefined || num === null) return;

          const amount = parseFloat(item.amount || "0");
          const category = item.betType.includes("run") ? "running" :
            item.betType.includes("3") || item.betType === "toad3" ? "3digit" : "2digit";

          if (!numberProfiles[num]) {
            numberProfiles[num] = [];
          }

          const isTop = item.betType.includes("top") || item.betType === "runTop" || item.betType === "top3";
          const isBottom = item.betType.includes("bottom") || item.betType === "runBottom";
          const isToad = item.betType === "toad3";

          // Find a profile for this number that still has the slot available for this category
          let profile = numberProfiles[num].find(p =>
            p.category === category && (
              (isTop && !p.hasTop) ||
              (isBottom && !p.hasBottom) ||
              (isToad && !p.hasToad)
            )
          );

          if (!profile) {
            profile = {
              category, top: 0, bottom: 0, toad: 0, itemIds: [],
              hasTop: false, hasBottom: false, hasToad: false,
              number: num
            };
            numberProfiles[num].push(profile);
            orderedProfiles.push(profile);
          }

          // Fill slot
          if (isTop) { profile.top = amount; profile.hasTop = true; }
          else if (isBottom) { profile.bottom = amount; profile.hasBottom = true; }
          else if (isToad) { profile.toad = amount; profile.hasToad = true; }

          profile.itemIds.push(item.id);
        });

        // Group by Price Signature while preserving creation order of profiles
        const priceGroups: PriceGroup[] = [];
        const priceGroupMap: Record<string, PriceGroup> = {};

        orderedProfiles.forEach(profile => {
          const key = `${profile.category}|${profile.top}|${profile.bottom}|${profile.toad}`;
          if (!priceGroupMap[key]) {
            priceGroupMap[key] = {
              category: profile.category,
              top: profile.top,
              bottom: profile.bottom,
              toad: profile.toad,
              numbers: [],
              itemIds: []
            };
            priceGroups.push(priceGroupMap[key]);
          }
          priceGroupMap[key].numbers.push(profile.number);
          priceGroupMap[key].itemIds.push(...profile.itemIds);
        });

        // Convert to Rows
        priceGroups.forEach(group => {
          const labels: Record<string, { label: string; sub: string }> = {
            "2digit": { label: "2 ตัว", sub: "บน x ล่าง" },
            "3digit": { label: "3 ตัว", sub: "ตรง x โต๊ด" },
            "running": { label: "เลขวิ่ง", sub: "วิ่งบน x วิ่งล่าง" },
          };

          const labelInfo = labels[group.category] || { label: group.category, sub: "" };
          const shouldDedupe = batchItems.some(i => i.dedupeInSummary === true);
          const displayNumbers = shouldDedupe
            ? Array.from(new Set(group.numbers))
            : group.numbers;

          result.push({
            category: group.category,
            categoryLabel: labelInfo.label,
            subLabel: labelInfo.sub,
            top: group.top,
            bottom: group.bottom,
            toad: group.toad,
            numbers: displayNumbers,
            itemIds: group.itemIds,
            batchId: batchId
          });
        });
      });
      return result;
    };

    const allNumbers = validBetItems.map(item => item.number);
    const twoDigitNumbers = allNumbers.filter(n => n.length === 2);
    const threeDigitNumbers = allNumbers.filter(n => n.length === 3);

    return {
      groupedRows: processItems(validBetItems),
      blockedGroupedRows: processItems(blockedBetItems),
      numberStats: {
        twoDigitNumbers,
        uniqueTwoDigitNumbers: Array.from(new Set(twoDigitNumbers)),
        threeDigitNumbers,
        uniqueThreeDigitNumbers: Array.from(new Set(threeDigitNumbers)),
      }
    };
  }, [validBetItems, blockedBetItems]);

  return (
    <div className="space-y-4">
      {/* Header - Back & Countdown */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} data-testid="button-back">
          <ArrowLeft className="mr-2 h-4 w-4" />
          กลับ
        </Button>
        <div className="flex items-center gap-2 text-primary">
          <Clock className="h-4 w-4" />
          <span>เหลือเวลา</span>
          <CountdownTimer
            closeTime={lottery.closeTime}
            roundDate={roundDate}
            onExpire={() => setIsLotteryClosedDialogOpen(true)}
          />
        </div>
      </div>

      {/* Lottery Header Card */}
      <Card className="bg-primary text-primary-foreground border-primary shadow-lg overflow-hidden">
        <CardContent className="py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FlagIcon code={getLotteryFlagCode(lottery.name || "")} size={42} className="rounded shadow" />
              <div>
                <p className="text-sm opacity-80">[{lottery.group?.name || "หวย"}]</p>
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold">{lottery.name}</h2>
                  <span className="text-sm opacity-90">{formatThaiRoundDate(roundDate)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Mobile Rate Table Sheet Trigger */}
              <div className="block lg:hidden">
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="sm" className="bg-white/10 border-white/20 text-white hover:bg-white/20 h-9 font-bold px-2.5">
                      <Percent className="h-4 w-4 mr-1" />
                      เรทจ่าย
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="rounded-t-3xl max-h-[85vh] bg-slate-950 text-white border-t border-white/10 p-6">
                    <SheetHeader className="pb-4 border-b border-white/10">
                      <SheetTitle className="text-lg text-white font-bold flex items-center gap-2 justify-center">
                        <FlagIcon code={getLotteryFlagCode(lottery.name || "")} size={28} className="rounded shadow" />
                        [{lottery.group?.name || "หวย"}] {lottery.name} - อัตราจ่าย
                      </SheetTitle>
                    </SheetHeader>
                    <div className="py-6 space-y-4">
                      <div className="rounded-xl border border-white/10 overflow-hidden bg-white/5">
                        <Table>
                          <TableHeader className="bg-white/5">
                            <TableRow className="border-white/10 hover:bg-transparent">
                              <TableHead className="py-2.5 px-3 text-white text-xs">ประเภท</TableHead>
                              <TableHead className="py-2.5 px-3 text-white text-xs text-right">จ่าย</TableHead>
                              <TableHead className="py-2.5 px-3 text-white text-xs text-right">ลด%</TableHead>
                              <TableHead className="py-2.5 px-3 text-white text-xs text-right">ต่ำสุด-สูงสุด</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {[
                              { key: 'top2', label: '2 ตัวบน' },
                              { key: 'bottom2', label: '2 ตัวล่าง' },
                              { key: 'top3', label: '3 ตัวตรง' },
                              { key: 'toad3', label: '3 ตัวโต๊ด' },
                              { key: 'runTop', label: 'วิ่งบน' },
                              { key: 'runBottom', label: 'วิ่งล่าง' },
                            ].map(row => {
                              const limits = getBetTypeLimits(row.key);
                              return (
                              <TableRow key={row.key} className="border-white/5 hover:bg-white/5">
                                <TableCell className="py-2.5 px-3 text-xs font-semibold text-white/80">{row.label}</TableCell>
                                <TableCell className="py-2.5 px-3 text-xs text-right font-bold text-white">
                                  {lotteryRates.pay[row.key as keyof typeof lotteryRates.pay]}
                                </TableCell>
                                <TableCell className="py-2.5 px-3 text-xs text-right text-cyan-400 font-bold">
                                  {lotteryRates.comm[row.key as keyof typeof lotteryRates.comm]}%
                                </TableCell>
                                <TableCell className="py-2.5 px-3 text-xs text-right text-amber-300 font-medium">
                                  {limits.min.toLocaleString()} - {limits.max.toLocaleString()}
                                </TableCell>
                              </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>
              </div>

              {/* Rate Plan selector - Dropdown */}
              {filteredTemplates && filteredTemplates.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white/90 hidden sm:inline-block">อัตราจ่าย:</span>
                  <Select
                    value={selectedTemplateId}
                    onValueChange={(value) => {
                      setSelectedTemplateIdAndPersist(value, lottery.id);
                      const templateName = filteredTemplates.find(t => t.id === value)?.name;
                      toast({
                        title: `เลือกแผน: ${templateName}`,
                        description: "ปรับเปลี่ยนราคาจ่ายและค่าคอมมิชชั่นตามแผนที่เลือก",
                      });
                    }}
                  >
                    <SelectTrigger className="w-[110px] sm:w-[180px] h-9 bg-white/10 border-white/20 text-white hover:bg-white/20 transition-colors">
                      <SelectValue placeholder="เลือกแผนอัตราจ่าย" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredTemplates.map((template) => (
                        <SelectItem key={template.id} value={template.id} className="cursor-pointer font-medium">
                          {template.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          {/* Desktop Payout Rates Horizontal Table - Hidden on Mobile */}
          <div className="hidden lg:block w-full">
            <div className="grid grid-cols-6 border border-white/20 rounded-xl overflow-hidden bg-black/20 backdrop-blur-sm divide-x divide-white/15">
              {[
                { key: 'top2', label: '2 ตัวบน' },
                { key: 'bottom2', label: '2 ตัวล่าง' },
                { key: 'top3', label: '3 ตัวตรง' },
                { key: 'toad3', label: '3 ตัวโต๊ด' },
                { key: 'runTop', label: 'วิ่งบน' },
                { key: 'runBottom', label: 'วิ่งล่าง' },
              ].map(row => {
                const limits = getBetTypeLimits(row.key);
                return (
                  <div key={row.key} className="flex flex-col items-center justify-center py-1.5 px-1 text-center">
                    <span className="text-[9px] sm:text-[10px] font-medium text-white/75 tracking-wider">
                      {row.label}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-white leading-none mt-0.5">
                      {lotteryRates.pay[row.key as keyof typeof lotteryRates.pay]}
                    </span>
                    <span className="text-[9px] text-cyan-200 opacity-90 mt-0.5">
                      ลด {lotteryRates.comm[row.key as keyof typeof lotteryRates.comm]}%
                    </span>
                    <span className="text-[9px] font-medium text-amber-300 opacity-95 mt-1 bg-black/40 px-1.5 py-0.5 rounded border border-amber-400/20 leading-none">
                      แทง {limits.min.toLocaleString()} - {limits.max.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col lg:flex-row gap-4">
        {/* Left Column - Keypad & Bill */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Quick Bet Form */}
          <Card>
            <CardContent className="pt-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">แทงเร็ว</p>
                </div>

                {/* Plan Selector removed from left column — rendered in bill header */}

                {/* Quick Bet Type Chips - ปุ่มหลัก */}
                <div className="flex flex-wrap gap-2">
                  {QUICK_BET_TYPES.map((type) => (
                    <Button
                      key={type.value}
                      variant={quickBetType === type.value ? "destructive" : "secondary"}
                      className={`px-4 sm:px-8 h-12 sm:h-14 text-lg sm:text-xl font-bold ${quickBetType === type.value ? "" : "hover:bg-secondary/80"}`}
                      onClick={() => {
                        setQuickBetType(type.value as QuickBetType);
                        setPendingNumbers([]);
                        setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
                        setNumber("");
                        setWinNumberDigits([]);
                        setShortcutMode("none");
                        // Focus back to number input
                        setTimeout(() => numberInputRef.current?.focus(), 0);
                      }}
                      data-testid={`quick-type-${type.value}`}
                    >
                      {type.label}
                    </Button>
                  ))}
                </div>

                {/* Shortcut Buttons for 2-digit mode */}
                {quickBetType === "2digit" && (
                  <div className="flex flex-wrap gap-2 p-3 bg-muted/30 rounded-lg">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        addMultipleToPending(DOUBLE_2DIGIT, ["top2", "bottom2"], false);
                      }}
                      data-testid="shortcut-double"
                    >
                      เลขเบิ้ล
                    </Button>
                    <Button
                      variant={shortcutMode === "frontSlide" ? "destructive" : "secondary"}
                      size="sm"
                      onClick={() => {
                        if (shortcutMode === "frontSlide") {
                          setShortcutMode("none");
                        } else {
                          setShortcutMode("frontSlide");
                          setNumber("");
                          numberInputRef.current?.focus();
                        }
                      }}
                      data-testid="shortcut-front-slide"
                    >
                      รูดหน้า
                    </Button>
                    <Button
                      variant={shortcutMode === "backSlide" ? "destructive" : "secondary"}
                      size="sm"
                      onClick={() => {
                        if (shortcutMode === "backSlide") {
                          setShortcutMode("none");
                        } else {
                          setShortcutMode("backSlide");
                          setNumber("");
                          numberInputRef.current?.focus();
                        }
                      }}
                      data-testid="shortcut-back-slide"
                    >
                      รูดหลัง
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        addMultipleToPending(SIBLING_2DIGIT, ["top2", "bottom2"], false);
                      }}
                      data-testid="shortcut-sibling"
                    >
                      เลขพี่น้อง
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        addMultipleToPending(REVERSE_SIBLING_2DIGIT, ["top2", "bottom2"], false);
                      }}
                      data-testid="shortcut-reverse-sibling"
                    >
                      เลขน้องพี่
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        addMultipleToPending(TEN_POINTS_2DIGIT, ["top2", "bottom2"], false);
                      }}
                      data-testid="shortcut-10-points"
                    >
                      10แต้ม
                    </Button>
                  </div>
                )}

                {/* Shortcut Buttons for 3-digit mode */}
                {(quickBetType === "3digit" || quickBetType === "6reverse") && (
                  <div className="flex flex-wrap gap-2 p-3 bg-muted/30 rounded-lg">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const betTypes = quickBetType === "3digit" ? ["top3", "toad3"] : ["toad3"];
                        addMultipleToPending(TRIPLE_3DIGIT, betTypes, false);
                      }}
                      data-testid="shortcut-triple"
                    >
                      เลขตอง
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const betTypes = quickBetType === "3digit" ? ["top3", "toad3"] : ["toad3"];
                        addMultipleToPending(FRONT_DOUBLE_3DIGIT, betTypes, false);
                      }}
                      data-testid="shortcut-front-double"
                    >
                      เบิ้ลหน้า
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const betTypes = quickBetType === "3digit" ? ["top3", "toad3"] : ["toad3"];
                        addMultipleToPending(BACK_DOUBLE_3DIGIT, betTypes, false);
                      }}
                      data-testid="shortcut-back-double"
                    >
                      เบิ้ลหลัง
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const betTypes = quickBetType === "3digit" ? ["top3", "toad3"] : ["toad3"];
                        addMultipleToPending(CARRIER_3DIGIT, betTypes, false);
                      }}
                      data-testid="shortcut-carrier"
                    >
                      เลขหาม
                    </Button>
                  </div>
                )}

                {/* Win Number Selection (วินเลข) */}
                {quickBetType === "winNumber" && (
                  <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
                    {/* Type Selection */}
                    <div className="flex flex-col gap-3">
                      {/* Type Selection Row */}
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">วินเลข:</span>
                        <Button
                          variant={winNumberType === "2digit" ? "default" : "outline"}
                          className="h-10 px-6 text-base font-bold"
                          onClick={() => {
                            setWinNumberType("2digit");
                            setWinNumberDigits([]);
                            setTimeout(() => winNumberInputRef.current?.focus(), 0);
                          }}
                        >
                          2 ตัว
                        </Button>
                        <Button
                          variant={winNumberType === "3digit" ? "default" : "outline"}
                          className="h-10 px-6 text-base font-bold"
                          onClick={() => {
                            setWinNumberType("3digit");
                            setWinNumberDigits([]);
                            setTimeout(() => winNumberInputRef.current?.focus(), 0);
                          }}
                        >
                          3 ตัว
                        </Button>
                      </div>

                      {/* Direct Input Row - Relocated to its own line below types */}
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">กรอกเลข:</span>
                        <Input
                          ref={winNumberInputRef}
                          type="text"
                          inputMode="numeric"
                          placeholder="เช่น 123"
                          value={winNumberDigits.join("")}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "");
                            const uniqueDigits = Array.from(new Set(val.split(""))).slice(0, 7);
                            setWinNumberDigits(uniqueDigits);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === "Tab") {
                              if (winNumberDigits.length >= 3) {
                                e.preventDefault();
                                winAmountTopRef.current?.focus();
                              }
                            }
                          }}
                          className="w-32 h-9 bg-white text-black text-center font-bold tracking-widest border-2"
                        />
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground">
                      เลือกตัวเลขที่ต้องการจับคู่ (อย่างน้อย 3 ตัว, สูงสุด 7 ตัว):
                    </p>
                    <div
                      className="flex flex-wrap gap-2"
                      onKeyDown={(e) => {
                        if (e.key === "Tab" && winNumberDigits.length >= 3) {
                          e.preventDefault();
                          winAmountTopRef.current?.focus();
                        }
                      }}
                    >
                      {["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                        <Button
                          key={digit}
                          variant={winNumberDigits.includes(digit) ? "default" : "outline"}
                          className="w-12 h-12 text-lg font-bold"
                          onClick={() => toggleWinNumberDigit(digit)}
                          data-testid={`win-digit-${digit}`}
                        >
                          {digit}
                        </Button>
                      ))}
                    </div>

                    {/* Options Row */}
                    <div className="flex items-center gap-4 flex-wrap">
                      {winNumberType === "2digit" && (
                        <>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={winNumberReverse}
                              onChange={(e) => setWinNumberReverse(e.target.checked)}
                              className="rounded"
                            />
                            กลับเลขด้วย
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={winIncludeDoubles}
                              onChange={(e) => setWinIncludeDoubles(e.target.checked)}
                              className="rounded"
                            />
                            รวมเลขเบิ้ล
                          </label>
                        </>
                      )}
                      {winNumberType === "3digit" && (
                        <>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={winNumberReverse}
                              onChange={(e) => setWinNumberReverse(e.target.checked)}
                              className="rounded"
                            />
                            กลับเลขด้วย
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={winIncludeDoubles}
                              onChange={(e) => setWinIncludeDoubles(e.target.checked)}
                              className="rounded"
                              data-testid="checkbox-win-include-doubles"
                            />
                            รวมเลขเบิ้ล
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={winIncludeTriples}
                              onChange={(e) => setWinIncludeTriples(e.target.checked)}
                              className="rounded"
                              data-testid="checkbox-win-include-triples"
                            />
                            รวมเลขตอง
                          </label>
                        </>
                      )}
                    </div>

                    {/* Preview */}
                    {(() => {
                      if (winNumberDigits.length < 3) return null;
                      
                      const winNums = generateWinNumbers(
                        winNumberDigits, 
                        winNumberReverse, 
                        winNumberType, 
                        winIncludeDoubles, 
                        winIncludeTriples
                      );

                      if (winNums.length === 0) return null;

                      const filteredWinNums = winNums.filter(n => !excludedWinNumbers.includes(n));
                      if (filteredWinNums.length === 0 && excludedWinNumbers.length > 0) {
                        return (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">
                              ไม่มีเลขเหลือจากการวิน (คัดออกทั้งหมด)
                            </p>
                          </div>
                        );
                      }

                      // For 2-digit, we check if either top or bottom is blocked
                      // For 3-digit, we check if either top (ตรง) or toad (โต๊ด) is blocked
                      const topType = winNumberType === "2digit" ? "top2" : "top3";
                      const bottomType = winNumberType === "2digit" ? "bottom2" : "toad3";

                      return (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            จะได้ {filteredWinNums.length} เลข:
                          </p>
                          <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto pr-1">
                            {filteredWinNums.map((n, idx) => {
                                const isTopBlocked = isNumberBlocked(n, topType);
                                const isBottomBlocked = isNumberBlocked(n, bottomType);
                                const allBlocked = isTopBlocked && isBottomBlocked;
                                const partiallyBlocked = isTopBlocked || isBottomBlocked;

                                return (
                                  <Badge
                                    key={`${n}-${idx}`}
                                    variant={allBlocked ? "destructive" : partiallyBlocked ? "outline" : "secondary"}
                                    onClick={() => setExcludedWinNumbers(prev => [...prev, n])}
                                    className={cn(
                                      "text-xs font-mono cursor-pointer transition-all hover:bg-destructive hover:text-white",
                                      allBlocked && "line-through opacity-70",
                                      partiallyBlocked && !allBlocked && "border-destructive/50"
                                    )}
                                  >
                                    {allBlocked && <Ban className="mr-1 h-3 w-3" />}
                                    {n}
                                    <X className="ml-1 h-3 w-3 opacity-50" />
                                  </Badge>
                                );
                              })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Amount Inputs */}
                    <div className="flex items-end gap-2 flex-wrap">
                      <div className="w-24">
                        <label className="text-xs text-muted-foreground">
                          {winNumberType === "2digit" ? "บน" : "ตรง"}
                        </label>
                        <Input
                          ref={winAmountTopRef}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="0"
                          value={winAmountTop}
                          onChange={(e) => setWinAmountTop(e.target.value.replace(/[^0-9]/g, ""))}
                          onFocus={(e) => e.target.select()}
                          className={cn("text-center h-11 bg-white text-black placeholder:text-black/50 border-2")}
                          data-testid="win-amount-top"
                          onKeyDown={(e) => {
                            if (["e", "E", ".", ",", "+", "-"].includes(e.key)) {
                              e.preventDefault();
                              return;
                            }
                            if (e.key === "Enter") {
                              e.preventDefault();
                              winAmountBottomRef.current?.focus();
                            }
                          }}
                        />
                      </div>
                      <div className="w-24">
                        <label className="text-xs text-muted-foreground">
                          {winNumberType === "2digit" ? "ล่าง" : "โต๊ด"}
                        </label>
                        <Input
                          ref={winAmountBottomRef}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="0"
                          value={winAmountBottom}
                          onChange={(e) => setWinAmountBottom(e.target.value.replace(/[^0-9]/g, ""))}
                          onFocus={(e) => e.target.select()}
                          className={cn("text-center h-11 bg-white text-black placeholder:text-black/50 border-2")}
                          data-testid="win-amount-bottom"
                          onKeyDown={(e) => {
                            if (["e", "E", ".", ",", "+", "-"].includes(e.key)) {
                              e.preventDefault();
                              return;
                            }
                            if (e.key === "Enter" || e.key === "Tab") {
                              e.preventDefault();
                              addWinNumbersToBill();
                            }
                          }}
                        />
                      </div>
                      <Button
                        onClick={addWinNumbersToBill}
                        disabled={winNumberDigits.length < 3 || (!winAmountTop && !winAmountBottom)}
                        data-testid="button-add-win-numbers"
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        เพิ่มบิล
                      </Button>
                    </div>
                  </div>
                )}

                {/* Number Input Row with Price Inputs (for non-winNumber types) */}
                {quickBetType !== "winNumber" && (
                  <div className="space-y-2">
                    <label className="text-sm text-muted-foreground flex justify-between items-end">
                      <span>
                        {shortcutMode === "frontSlide" ? (
                          <>ใส่เลข 1 หลัก (รูดหน้า: จะได้ X0-X9)</>
                        ) : shortcutMode === "backSlide" ? (
                          <>ใส่เลข 1 หลัก (รูดหลัง: จะได้ 0X-9X)</>
                        ) : (
                          <>
                            ใส่เลข ({getDigitCount()} หลัก)
                            <span className="text-xs ml-2 opacity-70">Space = กลับเลข</span>
                          </>
                        )}
                      </span>
                      {number.length === getDigitCount() && (
                        <span className={cn(
                          "text-xs font-medium px-2 py-0.5 rounded-full",
                          getRemainingCapacity(number, quickBetType === '2digit' ? 'top2' : 'top3') === 0 
                            ? "bg-destructive/10 text-destructive border border-destructive/20"
                            : "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800"
                        )}>
                          เพดานที่รับได้: {getRemainingCapacity(number, quickBetType === '2digit' ? 'top2' : 'top3') === Infinity 
                            ? "ไม่จำกัด" 
                            : `${formatNumber(getRemainingCapacity(number, quickBetType === '2digit' ? 'top2' : 'top3'))} บาท`}
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-2" style={{ minWidth: "420px" }}>
                      <div style={{ width: "80px" }}>
                        <Input
                          ref={numberInputRef}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder={shortcutMode !== "none" ? "1 หลัก" : `${getDigitCount()} หลัก`}
                          value={number}
                          onChange={(e) => handleNumberInput(e.target.value)}
                          onPaste={handlePaste}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              amountTopRef.current?.focus();
                            }
                          }}
                          className={cn("text-center text-xl font-bold tracking-widest h-12 bg-white text-black placeholder:text-black/50 border-2")}
                          data-testid="input-number"
                          autoFocus
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          handleReverse();
                          numberInputRef.current?.focus();
                        }}
                        disabled={pendingNumbers.length === 0 && number.length < 2}
                        data-testid="button-reverse"
                      >
                        กลับเลข
                      </Button>
                      <div style={{ width: "70px" }}>
                        <Input
                          ref={amountTopRef}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="บน"
                          value={amountTop}
                          onChange={(e) => setAmountTop(e.target.value.replace(/[^0-9]/g, ""))}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            if (["e", "E", ".", ",", "+", "-"].includes(e.key)) {
                              e.preventDefault();
                              return;
                            }
                            if (e.key === "Enter") {
                              e.preventDefault();
                              amountBottomRef.current?.focus();
                            }
                          }}
                          className={cn("text-center h-11 bg-white text-black placeholder:text-black/50 border-2")}
                          data-testid="input-amount-top"
                        />
                      </div>
                      <div style={{ width: "70px" }}>
                        <Input
                          ref={amountBottomRef}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="ล่าง"
                          value={amountBottom}
                          onChange={(e) => setAmountBottom(e.target.value.replace(/[^0-9]/g, ""))}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            if (["e", "E", ".", ",", "+", "-"].includes(e.key)) {
                              e.preventDefault();
                              return;
                            }
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addBillBtnRef.current?.click();
                            }
                          }}
                          className={cn("text-center h-11 bg-white text-black placeholder:text-black/50 border-2")}
                          data-testid="input-amount-bottom"
                        />
                      </div>
                      <Button
                        ref={addBillBtnRef}
                        onClick={handleAddBet}
                        size="sm"
                        disabled={pendingNumbers.length === 0 || pendingNumbers.every(p => p.isMismatch)}
                        data-testid="button-add-bet"
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        เพิ่มบิล
                      </Button>
                    </div>
                  </div>
                )}

                {/* Pending Numbers Display */}
                {pendingNumbers.length > 0 && (
                  <div className="p-3 bg-muted/50 rounded-lg space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">เลขที่รอใส่ราคา ({pendingNumbers.length}):</p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setPendingNumbers([]);
                          setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
                          // Focus back to number input
                          numberInputRef.current?.focus();
                        }}
                        className="text-destructive"
                      >
                        ล้างทั้งหมด
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pendingNumbers.map((p) => {
                        // Check if this number is blocked for any bet type
                        const hasBlockedTypes = p.betTypes.some(bt => isNumberBlocked(p.number, bt));
                        const allBlocked = p.betTypes.every(bt => isNumberBlocked(p.number, bt));
                        const digitCount = getTargetDigitCount();
                        const isMismatch = p.isMismatch ?? (p.number.length !== digitCount || !/^\d+$/.test(p.number));

                        return (
                          <Badge
                            key={p.id}
                            variant="secondary"
                            className={cn(
                              "text-base font-bold font-mono cursor-pointer transition-all px-3 py-1 text-white border-none shadow-sm flex items-center gap-1 rounded-md",
                              allBlocked && "line-through opacity-70",
                              hasBlockedTypes && "border-2 border-destructive/50",
                              (isMismatch || allBlocked)
                                ? "bg-[#ef4444] hover:bg-[#dc2626] text-white" // Bright Red badge for non-matching digits / multiplication / blocked
                                : "bg-[#0099ff] hover:bg-[#0088ee] text-white"  // Bright Blue badge for matching digits
                            )}
                            onClick={() => {
                              removePendingNumber(p.id);
                              // Focus back to number input
                              numberInputRef.current?.focus();
                            }}
                          >
                            {allBlocked && <Ban className="mr-1 h-3 w-3" />}
                            {p.number}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                )}

              </div>
            </CardContent>
          </Card>

          {/* Combined Bill + Footer - Single Panel */}
          {(() => {
            // Use memoized values from useMemo above
            const { twoDigitNumbers, uniqueTwoDigitNumbers, threeDigitNumbers, uniqueThreeDigitNumbers } = numberStats;

            return (
              <div className="space-y-3">
                {/* 1. OUTSIDE THE BILL: Countdown Timer (Right-aligned, no black background, red text) */}
                <div className="flex items-center justify-end gap-1.5 px-1 py-0.5">
                  <span className="text-red-600 dark:text-red-500 font-semibold text-xs">เหลือเวลาอีก</span>
                  <CountdownTimer
                    closeTime={lottery.closeTime}
                    roundDate={roundDate}
                    className="!text-red-600 dark:!text-red-500 font-black font-mono text-sm tracking-wide"
                  />
                </div>

                {/* 2. THE SLIP CONTAINER (#bet-slip-capture) */}
                <div id="bet-slip-capture" className={cn("relative rounded-2xl border-2 overflow-hidden shadow-md", colors.border, colors.bg)} style={colors.style}>

                  {/* Header - Dual Flag Watermark (Left & Right), Centered Lottery Name & Round Date (Compact) */}
                  <div className={cn("relative rounded-t-2xl py-2 px-4 text-white shadow-sm overflow-hidden text-center capture-header-info", getHeaderGradient(colors.bg))}>
                    
                    {/* Faded Flag Watermark on Left (Pixel-baked PNG Alpha - 100% Identical in Web & html2canvas) */}
                    {getLotteryFlagCode(lottery.name) && (
                      <div className="absolute left-0 top-0 bottom-0 w-36 sm:w-44 overflow-hidden pointer-events-none z-0">
                        <FadedFlagWatermark code={getLotteryFlagCode(lottery.name)} direction="left" />
                      </div>
                    )}

                    {/* Faded Flag Watermark on Right (Pixel-baked PNG Alpha - 100% Identical in Web & html2canvas) */}
                    {getLotteryFlagCode(lottery.name) && (
                      <div className="absolute right-0 top-0 bottom-0 w-36 sm:w-44 overflow-hidden pointer-events-none z-0">
                        <FadedFlagWatermark code={getLotteryFlagCode(lottery.name)} direction="right" />
                      </div>
                    )}

                    {/* Content on top: Centered Lottery Name + Single-line Date Below (Compact & Crisp) */}
                    <div className="relative z-10 flex flex-col items-center justify-center py-0.5">
                      <span className="capture-lottery-name font-black text-xl sm:text-2xl text-white tracking-tight drop-shadow-md leading-normal inline-block whitespace-nowrap">
                        {lottery.name}
                      </span>
                      <p className="text-[11px] sm:text-xs text-white/95 font-semibold mt-0.5 drop-shadow-xs">
                        วันที่ {formatThaiRoundDate(roundDate)}
                      </p>
                    </div>
                  </div>

                  {/* Bet Items List (Card-in-Card - No inner box, tight numbers) */}
                  {groupedRows.length === 0 ? (
                    <div className={`text-center py-8 text-lg ${colors.accent}`}>
                      ยังไม่มีรายการ
                    </div>
                  ) : (
                    <div className="p-3 space-y-2">
                      {groupedRows.map((row, idx) => (
                        <div key={idx} className="bg-white rounded-xl p-2.5 border border-black/10 shadow-xs flex items-center gap-3">
                          <div className="flex flex-col min-w-[70px] shrink-0">
                            <span className={cn("font-extrabold text-xs", colors.text)}>{row.categoryLabel}</span>
                            <span className={cn("text-[10px] font-medium", colors.accent)}>{row.subLabel}</span>
                            <span className="text-[11px] font-bold text-slate-700 font-mono mt-0.5">
                              {row.category === "3digit"
                                ? `${row.top} x ${row.toad}`
                                : `${row.top} x ${row.bottom}`}
                            </span>
                          </div>
                          <div className="flex-1 flex flex-wrap gap-x-2 gap-y-1 items-center px-1 font-mono font-bold text-sm text-slate-900 tracking-tight">
                            {row.numbers.map((num, numIdx) => (
                              <span key={numIdx}>{num}</span>
                            ))}
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-rose-400 hover:text-red-600 rounded-lg shrink-0 ml-auto print:hidden"
                            onClick={() => {
                              setBetItems(prev => prev.filter(i => !row.itemIds.includes(i.id)));
                            }}
                            data-testid={`button-remove-row-${idx}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Half Payment Numbers Section - Warning Box */}
                  {(() => {
                    const activeHalfPayments = betItems.filter(item =>
                      allHalfPaymentNumbers.some(h => h.betType === item.betType && h.number === item.number)
                    );

                    if (activeHalfPayments.length === 0 || !showHalfPaymentNumbers) return null;

                    const groupedHalf = activeHalfPayments.reduce((acc, item) => {
                      if (!acc[item.betType]) acc[item.betType] = [];
                      if (!acc[item.betType].includes(item.number)) acc[item.betType].push(item.number);
                      return acc;
                    }, {} as Record<string, string[]>);

                    const typeLabels: Record<string, string> = {
                      top2: "2ตัวบน", bottom2: "2ตัวล่าง", top3: "3ตัวตรง",
                      toad3: "3ตัวโต๊ด", runTop: "วิ่งบน", runBottom: "วิ่งล่าง"
                    };

                    return (
                      <div className="mx-3 my-1 py-2 px-3 rounded-xl bg-amber-100/90 border-2 border-amber-400 text-amber-950 text-xs shadow-xs space-y-1 relative group/info">
                        <button
                          onClick={() => setShowHalfPaymentNumbers(false)}
                          className="absolute top-1.5 right-1.5 p-1 bg-amber-500 text-white rounded-full opacity-0 group-hover/info:opacity-100 transition-opacity shadow-sm hover:bg-amber-600"
                          data-html2canvas-ignore
                          title="ซ่อน"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                        <div className="font-black flex items-center gap-1.5 text-amber-800 text-xs tracking-wide">
                          <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                          <span>รายการเลขจ่ายครึ่ง :</span>
                        </div>
                        <ul className="space-y-0.5 pl-4 text-amber-900 font-semibold text-xs leading-tight">
                          {Object.entries(groupedHalf).map(([type, numbers]) => (
                            <li key={type} className="flex items-center gap-1.5">
                              <span className="text-amber-500">•</span>
                              <span>{typeLabels[type] || type}:</span>
                              <span className="font-mono font-bold text-amber-700">
                                {numbers.join(" ")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}

                  {/* Blocked Numbers Section - Compact & Darker Red */}
                  {skippedBlockedItems.length > 0 && showBlockedNumbers && (() => {
                    const blockedByType: Record<string, string[]> = {};
                    skippedBlockedItems.forEach(item => {
                      const typeKey = item.betType;
                      if (!blockedByType[typeKey]) blockedByType[typeKey] = [];
                      if (!blockedByType[typeKey].includes(item.number)) {
                        blockedByType[typeKey].push(item.number);
                      }
                    });

                    const typeLabels: Record<string, string> = {
                      top2: "2ตัวบน",
                      bottom2: "2ตัวล่าง",
                      top3: "3ตัวตรง",
                      toad3: "3ตัวโต๊ด",
                      runTop: "วิ่งบน",
                      runBottom: "วิ่งล่าง"
                    };

                    return (
                      <div className="mx-3 my-1 py-2 px-3 rounded-xl bg-red-100/90 border border-red-400 text-red-950 text-xs shadow-xs space-y-1 relative group/info">
                        <button
                          onClick={() => setShowBlockedNumbers(false)}
                          className="absolute top-1.5 right-1.5 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover/info:opacity-100 transition-opacity shadow-sm hover:bg-red-600"
                          data-html2canvas-ignore
                          title="ซ่อน"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                        <div className="font-black flex items-center gap-1.5 text-red-800 text-xs tracking-wide">
                          <span className="text-xs">⚠️</span>
                          <span>รายการเลขปิดรับ :</span>
                        </div>
                        <ul className="space-y-0.5 pl-4 text-red-900 font-semibold text-xs leading-tight">
                          {Object.entries(blockedByType).map(([type, numbers]) => (
                            <li key={type} className="flex items-center gap-1.5">
                              <span className="text-red-500">•</span>
                              <span>{typeLabels[type] || type}:</span>
                              <span className="font-mono font-bold text-red-600">
                                {numbers.join(" ")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}

                  {/* Footer Section */}
                  <div className="p-3.5 pt-2 space-y-2.5">
                    {/* Total amount (No border box - aligned right next to amount) */}
                    <div className="flex items-baseline justify-end gap-2 px-1 pt-1">
                      <span className="text-sm font-bold text-slate-700">ยอดรวม :</span>
                      <div>
                        <span className="font-mono font-black text-2xl text-red-600 tracking-tight">
                          {formatNumber(totalAmount)}
                        </span>
                        <span className="text-sm font-bold text-slate-600 ml-1">บาท</span>
                      </div>
                    </div>

                    {/* Note field - Subtle Underline, indented inwards, longer line */}
                    <div className="flex items-center gap-1.5 px-3 py-1 border-b border-slate-300/70 max-w-sm ml-1">
                      <label className="text-[11px] text-slate-600 font-semibold whitespace-nowrap">หมายเหตุ:</label>
                      <div className="flex-1 relative">
                        {/* Static text for capture */}
                        <div
                          id="capture-note-display"
                          className="hidden text-[11px] py-0.5 text-slate-600 font-medium"
                        >
                          {note ? note : <span className="text-slate-400/80 italic">บันทึกหมายเหตุ...</span>}
                        </div>
                        {/* Input for UI */}
                        <Input
                          placeholder="บันทึกหมายเหตุ..."
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          className="text-[11px] h-6 border-0 p-0 focus-visible:ring-0 shadow-none bg-transparent text-slate-700 placeholder:text-slate-400/80 font-medium"
                          data-testid="input-note"
                          data-html2canvas-ignore
                        />
                      </div>
                    </div>

                    {/* Number stats - left-aligned below note field, small font */}
                    {(twoDigitNumbers.length > 0 || threeDigitNumbers.length > 0) && (
                      <div className="text-left text-[8.5px] text-slate-400 font-normal px-3 ml-1 tracking-tight">
                        {twoDigitNumbers.length > 0 && (
                          <span>2ตัว: ทั้งหมด {twoDigitNumbers.length} / ไม่ซ้ำ {uniqueTwoDigitNumbers.length}</span>
                        )}
                        {twoDigitNumbers.length > 0 && threeDigitNumbers.length > 0 && (
                          <span> &nbsp;|&nbsp; </span>
                        )}
                        {threeDigitNumbers.length > 0 && (
                          <span>3ตัว: ทั้งหมด {threeDigitNumbers.length} / ไม่ซ้ำ {uniqueThreeDigitNumbers.length}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons - Outside capture area */}
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    onClick={handleClearAll}
                    className="bg-red-600 hover:bg-red-700 text-white h-14 text-xl font-bold"
                    data-testid="button-clear"
                  >
                    <RotateCcw className="mr-2 h-5 w-5" />
                    ล้างตาราง
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    disabled={validBetItems.length === 0 || totalNetCharged > userCredit}
                    className="bg-green-600 hover:bg-green-700 text-white h-14 text-xl font-bold"
                    data-testid="button-save"
                  >
                    <Save className="mr-2 h-5 w-5" />
                    บันทึก
                  </Button>
                </div>

                <Button
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white h-14 text-xl font-bold"
                  onClick={async () => {
                    const slipElement = document.getElementById("bet-slip-capture");
                    if (!slipElement) {
                      toast({ title: "ไม่พบบิล", variant: "destructive" });
                      return;
                    }

                    try {
                      // Dynamic import for better initial load performance
                      const html2canvas = (await import("html2canvas")).default;
                      
                      // Standardized slip width (420px): produces uniform, mobile-proportioned slips on all devices
                      // Height expands automatically based on the number of bet items
                      const STANDARD_CAPTURE_WIDTH = 420;

                      const canvas = await html2canvas(slipElement, {
                        backgroundColor: "#ffffff",
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        windowWidth: 1024,
                        onclone: (clonedDoc, element) => {
                          // Force fixed standard width, auto-expanding height to fit all items cleanly
                          element.style.width = `${STANDARD_CAPTURE_WIDTH}px`;
                          element.style.minWidth = `${STANDARD_CAPTURE_WIDTH}px`;
                          element.style.maxWidth = `${STANDARD_CAPTURE_WIDTH}px`;
                          element.style.height = "auto";
                          element.style.minHeight = "auto";
                          element.style.maxHeight = "none";
                          element.style.boxSizing = "border-box";
                          element.style.display = "block";
                          element.style.position = "relative";
                          element.style.margin = "0 auto";
                          
                          // Fix header rounded top corners in html2canvas
                          const headerInfo = clonedDoc.querySelector('.capture-header-info') as HTMLElement;
                          if (headerInfo) {
                            headerInfo.style.borderTopLeftRadius = '16px';
                            headerInfo.style.borderTopRightRadius = '16px';
                          }

                          // Ensure flag images inside cloned slip have crossOrigin
                          const slipImages = clonedDoc.querySelectorAll('#bet-slip-capture img');
                          slipImages.forEach(img => {
                            (img as HTMLImageElement).crossOrigin = 'anonymous';
                          });

                          // Ensure lottery name has normal line-height and no clipping in clone
                          const lotteryNameEl = clonedDoc.querySelector('.capture-lottery-name') as HTMLElement;
                          if (lotteryNameEl) {
                            lotteryNameEl.style.lineHeight = '1.4';
                            lotteryNameEl.style.overflow = 'visible';
                            lotteryNameEl.style.paddingTop = '4px';
                            lotteryNameEl.style.paddingBottom = '4px';
                          }

                          // Ensure red trash icons are shown in cloned slip
                          const trashButtons = clonedDoc.querySelectorAll('button[data-testid^="button-remove-row-"]');
                          trashButtons.forEach(btn => {
                            (btn as HTMLElement).style.display = 'inline-flex';
                            (btn as HTMLElement).style.opacity = '1';
                            const svg = btn.querySelector('svg');
                            if (svg) {
                              svg.style.color = '#ef4444';
                            }
                          });
                          
                          // Manually remove elements with ignore attribute to ensure they are gone
                          const ignored = clonedDoc.querySelectorAll('[data-html2canvas-ignore]');
                          ignored.forEach(el => (el as HTMLElement).style.display = 'none');
                          
                          const noteDisplay = clonedDoc.getElementById("capture-note-display");
                          if (noteDisplay) {
                            noteDisplay.classList.remove("hidden");
                            noteDisplay.style.display = "block";
                            noteDisplay.style.width = "100%";
                          }
                        }
                      });

                      const blob = await new Promise<Blob | null>((resolve) => {
                        canvas.toBlob((b) => resolve(b), "image/png");
                      });

                      if (!blob) {
                        toast({ title: "ไม่สามารถสร้างรูปได้", variant: "destructive" });
                        return;
                      }

                      // Only copy to clipboard, no download fallback
                      await navigator.clipboard.write([
                        new ClipboardItem({ "image/png": blob })
                      ]);
                      toast({ title: "✅ คัดลอกรูปโพยแล้ว", description: "วางได้เลย (Ctrl+V)" });
                      sound.playCopySuccess();
                    } catch (err) {
                      console.error("Capture error:", err);
                      toast({ title: "ไม่สามารถคัดลอกได้", description: "ลองใช้ Chrome หรือ Edge", variant: "destructive" });
                    }
                  }}
                  data-testid="button-capture"
                >
                  📋 แคปโพย (คัดลอก)
                </Button>

                {totalNetCharged > userCredit && (
                  <p className="text-sm text-destructive text-center">
                    เครดิตไม่เพียงพอ (ยอดหักสุทธิ {formatNumber(totalNetCharged)} บาท / คงเหลือ {formatNumber(userCredit)})
                  </p>
                )}
              </div>
            );
          })()}

          {/* Recent Bills with Cancel Button */}
          <Card className="mt-4">
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4" />
                บิลล่าสุด ({recentBets?.length || 0} รายการ) {lottery.name ? ` - ${lottery.name}` : ""} {isValid(roundDate) ? `งวด ${formatThaiRoundDate(roundDate)}` : ""}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {recentBetsLoading ? (
                <div className="space-y-2 py-4">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : !recentBets || recentBets.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">ยังไม่มีบิล</p>
              ) : (
                <div>
                  {(() => {
                    const itemsPerPage = 30;
                    const totalPages = Math.ceil(recentBets.length / itemsPerPage);
                    const activePage = Math.min(recentBillsPage, Math.max(1, totalPages));
                    const startIndex = (activePage - 1) * itemsPerPage;
                    const pageBets = recentBets.slice(startIndex, startIndex + itemsPerPage);

                    const col1 = pageBets.slice(0, 10);
                    const col2 = pageBets.slice(10, 20);
                    const col3 = pageBets.slice(20, 30);

                    const renderRecentBetItem = (bet: RecentBet) => (
                      <div
                        key={bet.id}
                        className={`px-2.5 py-2 rounded-md border space-y-1 ${bet.status === "cancelled" ? "bg-destructive/20 border-destructive" : "bg-muted/50"}`}
                        data-testid={`recent-bet-${bet.id}`}
                      >
                        {/* Row 1: Note + action buttons */}
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                          <div
                            className="text-base font-semibold truncate min-w-0"
                            title={bet.note || "-"}
                          >
                            {bet.note || "-"}
                          </div>
                          <div className="flex items-center gap-0.5">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => setViewingBet(bet)}
                              data-testid={`button-view-bet-${bet.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {bet.roundIsOpen && bet.status === "pending" && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive"
                                onClick={() => setCancelBetId(bet.id)}
                                disabled={cancelBetMutation.isPending}
                                data-testid={`button-cancel-bet-${bet.id}`}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                        {/* Row 2: Amount + Date */}
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-semibold text-primary">
                            {formatNumber(parseFloat(bet.totalAmount))}
                          </span>
                          <span className="text-muted-foreground">|</span>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {format(new Date(bet.createdAt), "dd/MM HH:mm", { locale: th })}
                          </span>
                        </div>
                      </div>
                    );

                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="space-y-1.5">
                            {col1.map(renderRecentBetItem)}
                          </div>
                          <div className="space-y-1.5">
                            {col2.map(renderRecentBetItem)}
                          </div>
                          <div className="space-y-1.5">
                            {col3.map(renderRecentBetItem)}
                          </div>
                        </div>

                        {totalPages > 1 && (
                          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-3 border-t border-border/50">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => setRecentBillsPage(p => Math.max(1, p - 1))}
                              disabled={activePage === 1}
                              data-testid="pagination-prev"
                            >
                              <ArrowLeft className="h-4 w-4" />
                            </Button>

                            <span className="text-xs text-muted-foreground px-1.5">หน้า:</span>

                            {Array.from({ length: totalPages }).map((_, i) => {
                              const pageNum = i + 1;
                              const isCurrent = pageNum === activePage;
                              return (
                                <Button
                                  key={pageNum}
                                  variant={isCurrent ? "default" : "outline"}
                                  size="sm"
                                  className={`h-8 w-8 p-0 text-xs ${isCurrent ? "font-bold" : ""}`}
                                  onClick={() => setRecentBillsPage(pageNum)}
                                  data-testid={`pagination-page-${pageNum}`}
                                >
                                  {pageNum}
                                </Button>
                              );
                            })}

                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => setRecentBillsPage(p => Math.min(totalPages, p + 1))}
                              disabled={activePage === totalPages}
                              data-testid="pagination-next"
                            >
                              <ArrowRight className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Capacity, Blocked Numbers & Recent Bills */}
        <div className="w-full lg:w-80 space-y-4 lg:shrink-0">





          {/* Betting Capacity - Per-number ceiling per bet type (hidden for members; ไม่ใช้ isIndependentBranch แล้ว) */}
          {user?.level !== "member" && capacityData && Object.keys(capacityData.betTypeCapacity).length > 0 && (
            <Card>
              <CardHeader className="py-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <CircleDollarSign className="h-4 w-4 text-primary" />
                  เพดานต่อเลข
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs text-muted-foreground mb-2">
                  เพดานสายอิสระ - ใช้ได้ต่อเลขในแต่ละประเภท
                </p>
                <div className="space-y-1.5 text-sm">
                  {Object.entries(capacityData.betTypeCapacity).map(([betType, cap]) => {
                    const typeNames: Record<string, string> = {
                      top2: "2ตัวบน",
                      bottom2: "2ตัวล่าง",
                      top3: "3ตัวตรง",
                      toad3: "3ตัวโต๊ด",
                      runTop: "วิ่งบน",
                      runBottom: "วิ่งล่าง",
                    };
                    const isUnlimited = cap.total === -1;

                    // Calculate total usage of this betType in current draft (betItems)
                    const betTypeDraftUsage = betItems
                      .filter(item => item.betType === betType && !item.isBlocked)
                      .reduce((sum, item) => sum + parseFloat(item.amount || "0"), 0);

                    const effectiveTotalDisplay = isUnlimited ? -1 : Math.max(0, cap.total - betTypeDraftUsage);

                    return (
                      <div key={betType} className="flex items-center justify-between gap-2">
                        <span className="w-16 shrink-0 font-medium">{typeNames[betType] || betType}</span>
                        <div className="flex-1 text-right">
                          {isUnlimited ? (
                            <span className="text-muted-foreground">ไม่จำกัด</span>
                          ) : (
                            <span className={cn(
                              "font-semibold tabular-nums",
                              betTypeDraftUsage > 0 ? "text-cyan-600 dark:text-cyan-400" : ""
                            )}>
                              {formatNumber(effectiveTotalDisplay)} บาท/เลข
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Blocked Numbers - Grouped by Bet Type */}
          <Card id="capture-blocked-numbers">
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ban className="h-4 w-4 text-destructive" />
                  เลขปิดรับ
                </div>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-7 px-2 text-xs bg-muted/50 hover:bg-muted"
                  data-html2canvas-ignore
                  onClick={async () => {
                    const el = document.getElementById("capture-blocked-numbers");
                    if (!el) return;
                    try {
                      const html2canvas = (await import("html2canvas")).default;
                      const canvas = await html2canvas(el, {
                        backgroundColor: "#ffffff",
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        onclone: (clonedDoc, element) => {
                          element.style.fontFamily = "'Inter', 'Sarabun', sans-serif";
                          const ignored = clonedDoc.querySelectorAll('[data-html2canvas-ignore]');
                          ignored.forEach(e => (e as HTMLElement).style.display = 'none');
                        }
                      });
                      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/png"));
                      if (blob) {
                        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
                        toast({ title: "✅ คัดลอกรูปแล้ว", description: "นำไปวางได้เลย" });
                      }
                    } catch (e) {
                      toast({ title: "ไม่สามารถคัดลอกได้", variant: "destructive" });
                    }
                  }}
                >
                  📸 แคป
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {blockedLoading ? (
                <div className="space-y-2 py-4">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              ) : allBlockedNumbers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">ไม่มีเลขปิดรับ</p>
              ) : (
                <div>
                  <div className="space-y-2">
                    {groupedBlockedNumbers.top2.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">2ตัวบน</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.top2.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.top2.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {groupedBlockedNumbers.bottom2.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">2ตัวล่าง</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.bottom2.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.bottom2.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {groupedBlockedNumbers.top3.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">3ตัวตรง</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.top3.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.top3.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {groupedBlockedNumbers.toad3.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">3ตัวโต๊ด</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.toad3.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.toad3.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {groupedBlockedNumbers.runTop.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">วิ่งบน</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.runTop.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.runTop.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {groupedBlockedNumbers.runBottom.length > 0 && (
                      <div className="flex items-start gap-2">
                        <span className="text-sm font-medium w-16 shrink-0">วิ่งล่าง</span>
                        <div className="flex flex-wrap gap-1">
                          {groupedBlockedNumbers.runBottom.map((b, i) => (
                            <span key={i} className="font-mono text-sm text-destructive font-semibold">
                              {b.number}{i < groupedBlockedNumbers.runBottom.length - 1 && ", "}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Half Payment Numbers - Grouped by Bet Type */}
          <Card id="capture-half-payment" className="border-yellow-200 dark:border-yellow-900/50 bg-yellow-50/30 dark:bg-yellow-950/20">
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center justify-between text-yellow-700 dark:text-yellow-400">
                <div className="flex items-center gap-2">
                  <Percent className="h-4 w-4" />
                  เลขจ่ายครึ่ง
                </div>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-7 px-2 text-xs bg-yellow-100 dark:bg-yellow-900/40 hover:bg-yellow-200 dark:hover:bg-yellow-900/60 text-yellow-800 dark:text-yellow-300"
                  data-html2canvas-ignore
                  onClick={async () => {
                    const el = document.getElementById("capture-half-payment");
                    if (!el) return;
                    try {
                      const html2canvas = (await import("html2canvas")).default;
                      const canvas = await html2canvas(el, {
                        backgroundColor: "#ffffff", // Can be customized if needed
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        onclone: (clonedDoc, element) => {
                          element.style.fontFamily = "'Inter', 'Sarabun', sans-serif";
                          // ensure correct background color for the cloned element since it uses tailwind bg-yellow-50/30 which might not render correctly on #ffffff bg
                          element.style.backgroundColor = "#fefce8"; 
                          const ignored = clonedDoc.querySelectorAll('[data-html2canvas-ignore]');
                          ignored.forEach(e => (e as HTMLElement).style.display = 'none');
                        }
                      });
                      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/png"));
                      if (blob) {
                        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
                        toast({ title: "✅ คัดลอกรูปแล้ว", description: "นำไปวางได้เลย" });
                      }
                    } catch (e) {
                      toast({ title: "ไม่สามารถคัดลอกได้", variant: "destructive" });
                    }
                  }}
                >
                  📸 แคป
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {blockedLoading ? (
                <div className="space-y-2 py-4">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              ) : allHalfPaymentNumbers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">ไม่มีเลขจ่ายครึ่ง</p>
              ) : (
                <div>
                  <div className="space-y-2">
                    {Object.entries(groupedHalfPaymentNumbers).map(([type, list]) => {
                      if (list.length === 0) return null;
                      const typeNames: Record<string, string> = {
                        top2: "2ตัวบน", bottom2: "2ตัวล่าง", top3: "3ตัวตรง",
                        toad3: "3ตัวโต๊ด", runTop: "วิ่งบน", runBottom: "วิ่งล่าง"
                      };
                      return (
                        <div key={type} className="flex items-start gap-2">
                          <span className="text-sm font-medium w-16 shrink-0 text-yellow-700 dark:text-yellow-400">{typeNames[type]}</span>
                          <div className="flex flex-wrap gap-1">
                            {list.map((b, i) => (
                              <span key={i} className="font-mono text-sm text-yellow-600 dark:text-yellow-500 font-bold">
                                {b.number}{i < list.length - 1 && ", "}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Results - 5 most recent rounds */}
          <Card id="capture-recent-results">
            <CardHeader className="py-3">
              <CardTitle className="text-base flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4" />
                  ผลย้อนหลัง (5 งวด)
                </div>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-7 px-2 text-xs bg-muted/50 hover:bg-muted"
                  data-html2canvas-ignore
                  onClick={async () => {
                    const el = document.getElementById("capture-recent-results");
                    if (!el) return;
                    try {
                      const html2canvas = (await import("html2canvas")).default;
                      const canvas = await html2canvas(el, {
                        backgroundColor: "#ffffff",
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        onclone: (clonedDoc, element) => {
                          element.style.fontFamily = "'Inter', 'Sarabun', sans-serif";
                          const ignored = clonedDoc.querySelectorAll('[data-html2canvas-ignore]');
                          ignored.forEach(e => (e as HTMLElement).style.display = 'none');
                        }
                      });
                      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/png"));
                      if (blob) {
                        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
                        toast({ title: "✅ คัดลอกรูปแล้ว", description: "นำไปวางได้เลย" });
                      }
                    } catch (e) {
                      toast({ title: "ไม่สามารถคัดลอกได้", variant: "destructive" });
                    }
                  }}
                >
                  📸 แคป
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {recentResultsLoading ? (
                <div className="space-y-2 py-4">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : !recentResults || recentResults.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">ยังไม่มีผลย้อนหลัง</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs px-2">งวด</TableHead>
                      <TableHead className="text-xs text-center px-1">3บน</TableHead>
                      <TableHead className="text-xs text-center px-1">2บน</TableHead>
                      <TableHead className="text-xs text-center px-1">2ล่าง</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentResults.map((round) => (
                      <TableRow key={round.id}>
                        <TableCell className="text-xs py-1.5 px-2">
                          {format(new Date(round.roundDate), "d/M/yy")}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-sm py-1.5 px-1">
                          {round.top3Result || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-sm py-1.5 px-1">
                          {round.top2Result || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-sm py-1.5 px-1">
                          {round.bottom2Result || "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>


        </div>
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent
          className="max-w-lg max-h-[90vh] overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !submitBetMutation.isPending) {
              e.preventDefault();
              handleConfirmSubmit();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>กรุณายืนยันรายการ</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {(() => {
              const validItems = betItems.filter(item => !item.isBlocked);
              const blockedItems = betItems.filter(item => item.isBlocked);

              const typeLabels: Record<string, string> = {
                top2: "2 ตัวบน",
                bottom2: "2 ตัวล่าง",
                top3: "3 ตัวตรง",
                toad3: "3 ตัวโต๊ด",
                runTop: "วิ่งบน",
                runBottom: "วิ่งล่าง"
              };

              // Calculate totals
              let totalBet = 0;
              let totalDiscount = 0;

              // Build table rows
              const tableRows = validItems.map((item, idx) => {
                const amount = parseFloat(item.amount || "0");
                let payRate = lotteryRates.pay[item.betType as keyof typeof lotteryRates.pay] || 0;

                // Check Half Payment
                const isHalfPayment = allHalfPaymentNumbers.some(h => h.betType === item.betType && h.number === item.number);
                if (isHalfPayment) {
                  payRate = payRate / 2;
                }

                const commRate = lotteryRates.comm[item.betType as keyof typeof lotteryRates.comm] || 0;
                const discount = amount * commRate / 100;

                totalBet += amount;
                totalDiscount += discount;

                return {
                  idx,
                  type: typeLabels[item.betType] || item.betType,
                  number: item.number,
                  amount,
                  payRate,
                  discount,
                  isHalfPayment,
                };
              });

              const netTotal = totalBet - totalDiscount;

              return (
                <>
                  {/* Blocked/Skipped items at top */}
                  {skippedBlockedItems.length > 0 && (
                    <div className="rounded-lg bg-destructive/10 p-3 text-sm border border-destructive/30">
                      <div className="flex items-center gap-1 text-destructive mb-1">
                        <Ban className="h-4 w-4" />
                        <span className="font-medium">เลขปิดรับ</span>
                      </div>
                      <div className="text-foreground">
                        {(() => {
                          const groupedByType: Record<string, string[]> = {};
                          skippedBlockedItems.forEach(item => {
                            const label = typeLabels[item.betType] || item.betType;
                            if (!groupedByType[label]) groupedByType[label] = [];
                            if (!groupedByType[label].includes(item.number)) {
                              groupedByType[label].push(item.number);
                            }
                          });
                          return Object.entries(groupedByType).map(([type, numbers], idx) => (
                            <span key={type}>
                              {idx > 0 && <span className="mx-2">|</span>}
                              <span className="text-muted-foreground">{type}</span>
                              <span className="mx-1">|</span>
                              <span className="font-mono">{numbers.join(" ")}</span>
                            </span>
                          ));
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Summary at top */}
                  <div className="space-y-1 text-right text-sm">
                    <div>
                      <span className="text-muted-foreground">ยอดเดิมพัน </span>
                      <span className="font-bold text-lg">{formatNumber(totalBet)}</span>
                      <span className="text-muted-foreground"> บาท</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">ส่วนลด </span>
                      <span className="font-bold text-lg text-cyan-600 dark:text-cyan-400">{formatNumber(totalDiscount)}</span>
                      <span className="text-muted-foreground"> บาท</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">รวม </span>
                      <span className="font-bold text-xl text-primary">{formatNumber(netTotal)}</span>
                      <span className="text-muted-foreground"> บาท</span>
                    </div>
                    {note && (
                      <div className="text-left pt-2 border-t mt-2">
                        <span className="text-muted-foreground">หมายเหตุ: {note}</span>
                      </div>
                    )}
                  </div>

                  {/* Action buttons at top */}
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      className="flex-1"
                      onClick={() => {
                        setIsConfirmOpen(false);
                        setFailedBlockedItems([]);
                      }}
                    >
                      ยกเลิก
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setIsConfirmOpen(false);
                        setFailedBlockedItems([]);
                      }}
                    >
                      ย้อนกลับ
                    </Button>

                    {failedBlockedItems.length > 0 && (
                      <Button
                        className="flex-1 bg-orange-600 hover:bg-orange-700 text-white"
                        onClick={() => {
                          const newBetItems: typeof betItems = [];
                          const newSkipped = [...skippedBlockedItems];
                          let adjustedCount = 0;

                          // Process each item against blocked/failed list
                          // [FIX] Use mutable copy to consume blocked items 1-by-1
                          const remainingFailedItems = [...failedBlockedItems];

                          betItems.forEach(item => {
                            const failedItemIndex = remainingFailedItems.findIndex(f =>
                              f.betType === item.betType && f.number === item.number
                            );
                            const failedItem = failedItemIndex !== -1 ? remainingFailedItems[failedItemIndex] : undefined;

                            if (failedItem) {
                              remainingFailedItems.splice(failedItemIndex, 1);

                              // [FIX] Use maxAcceptable from backend (exact max via binary search)
                              // instead of (currentAmount - blockedAmount) which causes infinite loop
                              const maxAcceptable = failedItem.maxAcceptable != null
                                ? parseFloat(failedItem.maxAcceptable.toString())
                                : 0;

                              if (maxAcceptable > 0) {
                                // Adjust amount to exact max that backend will accept
                                newBetItems.push({
                                  ...item,
                                  amount: maxAcceptable.toString()
                                });
                                adjustedCount++;
                              } else {
                                // Full Block -> Remove
                                newSkipped.push({
                                  betType: item.betType,
                                  number: item.number,
                                  reason: failedItem.reason || "เต็ม/ปิดรับ"
                                });
                              }
                            } else {
                              // Not blocked -> Keep as is
                              newBetItems.push(item);
                            }
                          });

                          setBetItems(newBetItems);
                          setSkippedBlockedItems(newSkipped);
                          setFailedBlockedItems([]); // Clear failed state

                          // Close dialog and return to betting page with adjusted items
                          setIsConfirmOpen(false);

                          toast({ title: "ตัดลงใหม่แล้ว", description: `ปรับปรุงยอดเงิน ${adjustedCount} รายการ เท่าที่เพดานรับได้ กรุณาตรวจสอบและกดยืนยันอีกครั้ง` });
                        }}
                      >
                        <Scissors className="mr-2 h-4 w-4" />
                        ตัดลงใหม่
                      </Button>
                    )}

                    <Button
                      className="flex-1"
                      onClick={handleConfirmSubmit}
                      disabled={submitBetMutation.isPending || failedBlockedItems.length > 0}
                      data-testid="button-confirm"
                    >
                      {submitBetMutation.isPending ? "กำลังบันทึก..." : (
                        <>
                          <Check className="mr-2 h-4 w-4" />
                          ยืนยัน
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Items Table */}
                  <div className="rounded-lg border overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50">
                        <tr className="border-b">
                          <th className="py-2 px-2 text-left font-medium text-muted-foreground">ประเภท</th>
                          <th className="py-2 px-2 text-center font-medium text-muted-foreground">หมายเลข</th>
                          <th className="py-2 px-2 text-right font-medium text-muted-foreground">ยอดเดิมพัน</th>
                          <th className="py-2 px-2 text-right font-medium text-muted-foreground">เรทจ่าย</th>
                          <th className="py-2 px-2 text-right font-medium text-cyan-600 dark:text-cyan-400">ส่วนลด</th>
                          <th className="py-2 px-2 text-right font-medium text-orange-600 dark:text-orange-400">ลงได้</th>
                          <th className="py-2 px-1 w-8"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableRows.map((row) => {
                          const failedItem = failedBlockedItems.find(f =>
                            f.betType === validItems[row.idx].betType &&
                            f.number === validItems[row.idx].number
                          );
                          const isBlocked = !!failedItem;
                          // [FIX] Use maxAcceptable from backend (exact max via binary search)
                          const acceptedAmount = isBlocked
                            ? Math.max(0, parseFloat(failedItem.maxAcceptable?.toString() || "0"))
                            : null;

                          return (
                            <tr key={row.idx} className={`border-b last:border-0 ${isBlocked && acceptedAmount === 0 ? "bg-red-100 dark:bg-red-900/30" : ""}`}>
                              <td className="py-2 px-2 text-muted-foreground">
                                {row.type}
                                {isBlocked && acceptedAmount === 0 && (
                                  <div className="text-[10px] text-destructive leading-tight font-medium mt-0.5">
                                    {failedItem.reason || "ปิดรับ/เต็ม"}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-medium">@ {row.number}</td>
                              <td className="py-2 px-2 text-right">{formatNumber(row.amount)}</td>
                              <td className="py-2 px-2 text-right">
                                {formatNumber(row.payRate)}
                                {row.isHalfPayment && <span className="ml-1 text-xs text-yellow-600 font-bold">(จ่ายครึ่ง)</span>}
                              </td>
                              <td className="py-2 px-2 text-right text-cyan-600 dark:text-cyan-400">{formatNumber(row.discount)}</td>
                              <td className="py-2 px-2 text-right">
                                {isBlocked ? (
                                  acceptedAmount === 0 ? (
                                    <span className="text-destructive font-bold">0.00</span>
                                  ) : (
                                    <div className="flex flex-col items-end">
                                      <span className="text-orange-600 dark:text-orange-400 font-medium">{formatNumber(acceptedAmount!)}</span>
                                      <span className="text-[10px] text-destructive leading-tight font-medium mt-0.5">ถูกตัดยอดเนื่องจากเกินเพดาน</span>
                                    </div>
                                  )
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                              <td className="py-2 px-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-destructive"
                                  onClick={() => {
                                    const newItems = [...betItems];
                                    const realIdx = betItems.findIndex(
                                      (b) => b.number === validItems[row.idx].number &&
                                        b.betType === validItems[row.idx].betType
                                    );
                                    if (realIdx !== -1) {
                                      newItems.splice(realIdx, 1);
                                      setBetItems(newItems);
                                    }
                                  }}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        </DialogContent>
      </Dialog>



      {/* Lottery Closed Dialog */}
      <Dialog open={isLotteryClosedDialogOpen} onOpenChange={() => { }}>
        <DialogContent
          className="sm:max-w-md"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              หวยปิดรับแล้ว
            </DialogTitle>
            <DialogDescription>
              {lottery.name} ปิดรับแทงแล้ว กรุณาเลือกหวยอื่น
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => {
                setIsLotteryClosedDialogOpen(false);
                onBack();
              }}
              data-testid="button-back-to-lottery-selection"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              กลับไปเลือกหวย
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Bet Details Dialog */}
      <Dialog open={!!viewingBet} onOpenChange={() => setViewingBet(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>รายละเอียดบิล</DialogTitle>
            {viewingBet && (
              <DialogDescription>
                {viewingBet.createdAt && isValid(new Date(viewingBet.createdAt))
                  ? format(new Date(viewingBet.createdAt), "dd/MM/yyyy HH:mm", { locale: th })
                  : "-"}
              </DialogDescription>
            )}
          </DialogHeader>
          {viewingBet && (
            <div className="space-y-4">
              {(() => {
                const typeLabels: Record<string, string> = {
                  top2: "2 ตัวบน",
                  bottom2: "2 ตัวล่าง",
                  top3: "3 ตัวตรง",
                  toad3: "3 ตัวโต๊ด",
                  runTop: "วิ่งบน",
                  runBottom: "วิ่งล่าง"
                };

                let totalBet = 0;
                let totalDiscount = 0;
                let totalPay = 0;
                let totalNet = 0;

                // Build all rows - blocked items included but marked
                const tableRows = viewingBet.items.map((item, idx) => {
                  const origAmount = parseFloat(item.amount || "0");
                  const payRate = parseFloat(item.payoutRate || "0");
                  const commRate = parseFloat(item.commissionRate || "0");
                  const isBlocked = item.status === "cancelled";

                  // Blocked items show 0.00 for all values
                  const amount = isBlocked ? 0 : origAmount;
                  const discount = isBlocked ? 0 : (origAmount * commRate / 100);
                  const net = amount - discount;
                  const pay = payRate;
                  const totalAmount = isBlocked ? 0 : (net * payRate);

                  // Only count non-blocked items in totals
                  if (!isBlocked) {
                    totalBet += amount;
                    totalDiscount += discount;
                    totalNet += net;
                    totalPay += totalAmount;
                  }

                  return {
                    idx,
                    type: typeLabels[item.betType] || item.betType,
                    number: item.number,
                    amount,
                    discount,
                    net,
                    pay,
                    totalAmount,
                    isBlocked,
                  };
                });

                return (
                  <>
                    {/* Items Table - matching the reference image format */}
                    <div className="rounded-lg border overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-primary text-primary-foreground">
                          <tr>
                            <th className="py-2 px-2 text-left font-medium">ประเภท @ หมายเลข</th>
                            <th className="py-2 px-2 text-right font-medium">ยอด</th>
                            <th className="py-2 px-2 text-right font-medium">ส่วนลด</th>
                            <th className="py-2 px-2 text-right font-medium">รวม</th>
                            <th className="py-2 px-2 text-right font-medium text-emerald-300">จ่าย</th>
                            <th className="py-2 px-2 text-right font-medium text-emerald-300">รวม</th>
                            <th className="py-2 px-2 text-center font-medium">สถานะ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tableRows.map((row) => (
                            <tr
                              key={row.idx}
                              className={`border-b last:border-0 ${row.isBlocked ? "bg-red-100 dark:bg-red-900/40" : ""}`}
                            >
                              <td className={`py-2 px-2 ${row.isBlocked ? "text-destructive" : ""}`}>
                                {row.type} @ {row.number}
                              </td>
                              <td className={`py-2 px-2 text-right ${row.isBlocked ? "text-destructive" : ""}`}>
                                {formatNumber(row.amount)}
                              </td>
                              <td className={`py-2 px-2 text-right ${row.isBlocked ? "text-destructive" : "text-cyan-600 dark:text-cyan-400"}`}>
                                {formatNumber(row.discount)}
                              </td>
                              <td className={`py-2 px-2 text-right ${row.isBlocked ? "text-destructive" : ""}`}>
                                {formatNumber(row.net)}
                              </td>
                              <td className={`py-2 px-2 text-right ${row.isBlocked ? "text-destructive" : "text-green-600"}`}>
                                {formatNumber(row.pay)}
                              </td>
                              <td className={`py-2 px-2 text-right ${row.isBlocked ? "text-destructive" : "text-green-600"}`}>
                                {formatNumber(row.totalAmount)}
                              </td>
                              <td className="py-2 px-2 text-center">
                                {row.isBlocked ? (
                                  <span className="text-destructive font-medium">ปิดรับ</span>
                                ) : (
                                  <span className="text-green-600">รับ</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        {/* Summary Row */}
                        <tfoot className="bg-muted/50 font-medium">
                          <tr>
                            <td className="py-2 px-2">รวม @ {tableRows.length} รายการ</td>
                            <td className="py-2 px-2 text-right">{formatNumber(totalBet)}</td>
                            <td className="py-2 px-2 text-right text-cyan-600 dark:text-cyan-400">{formatNumber(totalDiscount)}</td>
                            <td className="py-2 px-2 text-right">{formatNumber(totalNet)}</td>
                            <td className="py-2 px-2 text-right text-green-600"></td>
                            <td className="py-2 px-2 text-right text-green-600">{formatNumber(totalPay)}</td>
                            <td className="py-2 px-2"></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {viewingBet.note && (
                      <div className="text-sm text-muted-foreground">
                        หมายเหตุ: {viewingBet.note}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingBet(null)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Capacity Overflow Warning Dialog */}
      <Dialog open={isCapacityWarningOpen} onOpenChange={setIsCapacityWarningOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertCircle className="h-5 w-5" />
              เพดานเหลือน้อยกว่ายอดแทง
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              เลขต่อไปนี้มียอดแทงเกินกว่าเพดานที่รับได้:
            </p>
            <div className="max-h-60 overflow-y-auto space-y-1 bg-muted/50 rounded-lg p-3">
              {(() => {
                const typeLabels: Record<string, string> = {
                  top2: "2ตัวบน",
                  bottom2: "2ตัวล่าง",
                  top3: "3ตัวตรง",
                  toad3: "3ตัวโต๊ด",
                  runTop: "วิ่งบน",
                  runBottom: "วิ่งล่าง"
                };

                return capacityOverflowItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-sm py-1 border-b border-border/50 last:border-0">
                    <span className="font-medium">
                      {typeLabels[item.betType] || item.betType} @ <span className="font-mono">{item.number}</span>
                    </span>
                    <div className="text-right">
                      <span className="text-destructive line-through mr-2">{item.requestedAmount.toLocaleString()}</span>
                      <span className="text-green-600 font-bold">→ {item.remaining.toLocaleString()}</span>
                    </div>
                  </div>
                ));
              })()}
            </div>
            <p className="text-xs text-muted-foreground">
              กด <strong>"ตัดลง"</strong> เพื่อลดราคาลงเท่าที่เพดานเหลือ หรือ <strong>"ย้อนกลับ"</strong> เพื่อแก้ไขเอง
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setIsCapacityWarningOpen(false);
                // Clear pending items, let user re-enter amounts
                setPendingNewItems([]);
                setCapacityOverflowItems([]);
              }}
            >
              <ArrowLeft className="mr-1 h-4 w-4" />
              ย้อนกลับ
            </Button>
            <Button
              onClick={() => {
                // Use existing handleBetRemainingCapacity function
                handleBetRemainingCapacity();
                setIsCapacityWarningOpen(false);
                setPendingNumbers([]);
                setSessionBatchId(Date.now().toString() + Math.random().toString(36).substr(2, 9));
                setAmountTop("");
                setAmountBottom("");
                numberInputRef.current?.focus();
              }}
              className="bg-green-600 hover:bg-green-700"
            >
              <Check className="mr-1 h-4 w-4" />
              ตัดลง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Bet Confirmation Dialog */}
      <AlertDialog open={!!cancelBetId} onOpenChange={(open) => !open && setCancelBetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการยกเลิกบิล</AlertDialogTitle>
            <AlertDialogDescription>คุณต้องการยกเลิกบิลนี้หรือไม่? ยอดเงินจะถูกคืนกลับไปยังเครดิตของคุณ</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ไม่</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancelBetId && cancelBetMutation.mutate(cancelBetId)} className="bg-destructive text-destructive-foreground">ยืนยันยกเลิก</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div >
  );
}

export default function Betting() {
  const [selectedLottery, setSelectedLottery] = useState<TodayLottery | null>(null);
  const [location, setLocation] = useLocation();

  const { data: lotteries, isLoading: lotteriesLoading } = useQuery<TodayLottery[]>({
    queryKey: ["/api/lotteries/today/member"],
    staleTime: 30000,
  });

  const { data: groups } = useQuery<LotteryGroup[]>({
    queryKey: ["/api/lottery-groups"],
    staleTime: 60000,
  });

  const lotteriesWithGroups = useMemo(() => {
    if (!lotteries || !groups) return [];

    return lotteries.map((lottery) => ({
      ...lottery,
      group: groups.find((g) => g.id === lottery.groupId),
    }));
  }, [lotteries, groups]);

  // Sync state with URL query parameters
  useEffect(() => {
    if (lotteries && lotteries.length > 0) {
      const searchParams = new URLSearchParams(window.location.search);
      const lotteryId = searchParams.get("lottery_id");

      if (lotteryId) {
        const found = lotteries.find(l => l.id === lotteryId);
        if (found) {
          setSelectedLottery({
            ...found,
            group: groups?.find(g => g.id === found.groupId)
          });
        }
      } else {
        setSelectedLottery(null);
      }
    } else if (lotteries && !window.location.search.includes("lottery_id")) {
      // Also reset if we have data but no query param
      setSelectedLottery(null);
    }
  }, [lotteries, groups, location, window.location.search]);

  const handleSelectLottery = (lottery: TodayLottery) => {
    // 1. Set state immediately for instant navigation
    setSelectedLottery(lottery);

    // 2. Update URL query parameter for persistence (in case of F5)
    // We use history.pushState to avoid triggering a full router re-render if unnecessary,
    // but wouter's setLocation is also fine.
    const searchParams = new URLSearchParams(window.location.search);
    searchParams.set("lottery_id", lottery.id);
    const newSearch = searchParams.toString();
    setLocation(window.location.pathname + "?" + newSearch);
  };

  const handleBack = () => {
    // 1. Clear state immediately
    setSelectedLottery(null);

    // 2. Remove query parameter
    setLocation(window.location.pathname);
  };

  // Only show skeleton on first load (no cached data)
  if (lotteriesLoading && !lotteries) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  if (selectedLottery) {
    return (
      <BettingForm
        lottery={selectedLottery}
        onBack={handleBack}
      />
    );
  }

  return (
    <LotterySelection
      lotteries={lotteriesWithGroups}
      groups={groups || []}
      onSelect={handleSelectLottery}
      showClosingSoon={false}
      showClosed={true}
      showResults={true}
    />
  );
}
