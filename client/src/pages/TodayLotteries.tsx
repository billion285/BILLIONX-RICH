import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FlagIcon, CountdownTimer } from "@/components/lottery/LotteryComponents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { LotteryNavHeader } from "@/components/navigation/LotteryNavHeader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Clock,
  Trophy,
  Lock,
  Unlock,
  AlertCircle,
  Check,
  Timer,
  Bell,
  Key,
  Ban,
  Plus,
  Trash2,
  RotateCcw,
  Globe,
  Percent,
  Save,
  Eye,
  X,
  Ticket,
} from "lucide-react";

import {
  isLotteryStillOpen,
  getLotteryFlagCode,
  getLotteryCategory,
} from "@/lib/lottery-utils";
import { LotteryIdentity } from "@/components/lottery/LotteryIdentity";

import { format } from "date-fns";
import { th } from "date-fns/locale";
import type { Lottery, LotteryRound, BlockedNumber, HalfPaymentNumber, User } from "@shared/schema";

interface TodayLottery extends Lottery {
  round?: LotteryRound;
}

const resultSchema = z.object({
  top3Result: z.string().length(3, "กรุณากรอก 3 ตัวเลข").regex(/^\d{3}$/, "ต้องเป็นตัวเลขเท่านั้น"),
  bottom2Result: z.string().length(2, "กรุณากรอก 2 ตัวเลข").regex(/^\d{2}$/, "ต้องเป็นตัวเลขเท่านั้น"),
  roundKey: z.string(),
});



const BET_TYPES = [
  { value: "top3", label: "3 ตัวบน", digits: 3 },
  { value: "top2", label: "2 ตัวบน", digits: 2 },
  { value: "bottom2", label: "2 ตัวล่าง", digits: 2 },
  { value: "toad3", label: "3 ตัวโต๊ด", digits: 3 },
  { value: "runTop", label: "วิ่งบน", digits: 1 },
  { value: "runBottom", label: "วิ่งล่าง", digits: 1 },
];

const BET_TYPE_GROUPS = [
  { keys: ["top2", "bottom2"], labels: ["2ตัวบน", "2ตัวล่าง"], digits: 2 },
  { keys: ["top3", "toad3"], labels: ["3ตัวตรง", "3ตัวโต๊ด"], digits: 3 },
  { keys: ["runTop", "runBottom"], labels: ["วิ่งบน", "วิ่งล่าง"], digits: 1 },
];

const BET_TYPE_NAMES: Record<string, string> = {
  top2: "2ตัวบน",
  bottom2: "2ตัวล่าง",
  top3: "3ตัวตรง",
  toad3: "3ตัวโต๊ด",
  runTop: "วิ่งบน",
  runBottom: "วิ่งล่าง",
};



interface RoundSummary {
  round: {
    id: string;
    roundKey: string;
    roundDate: string;
    resultAnnounced: boolean;
    top3Result: string;
    top2Result: string;
    bottom2Result: string;
  };
  lottery: {
    id: string;
    name: string;
  };
  summary: {
    totalBets: number;
    totalAmount: string;
    totalWinAmount: string;
    profit: string;
    profitPercent: string;
    winnersCount: number;
    losersCount: number;
    pendingCount: number;
  };
  betTypeStats: Record<string, { count: number; amount: number; winAmount: number; winners: number }>;
  winningBets: Array<{
    memberId: string;
    memberUsername: string;
    betType: string;
    number: string;
    amount: string;
    winAmount: string;
  }>;
}

export default function TodayLotteries() {
  const { toast } = useToast();
  const [selectedLottery, setSelectedLottery] = useState<TodayLottery | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);
  const [isBlockNumberOpen, setIsBlockNumberOpen] = useState(false);
  const [isHalfPaymentOpen, setIsHalfPaymentOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summaryRoundId, setSummaryRoundId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string>("today"); // "today" or "YYYY-MM-DD"

  // Block number quick add states
  // Removed old states


  const { data: user } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const { data: pendingDates } = useQuery<string[]>({
    queryKey: ["/api/lotteries/pending-dates"],
  });

  // Generate past date options (last 14 days and dynamic pending dates)
  const pastDateOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [
      { value: "today", label: "วันนี้" }
    ];
    const today = new Date();
    const includedDates = new Set<string>();

    for (let i = 1; i <= 14; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = format(d, "yyyy-MM-dd");
      const label = format(d, "d MMM yyyy (EEEE)", { locale: th });
      options.push({ value: dateStr, label });
      includedDates.add(dateStr);
    }

    // Add pending dates if they are not already in the last 14 days
    const todayStr = format(today, "yyyy-MM-dd");
    if (pendingDates && Array.isArray(pendingDates)) {
      pendingDates.forEach((dateStr) => {
        if (dateStr !== todayStr && !includedDates.has(dateStr)) {
          try {
            const [year, month, day] = dateStr.split("-").map(Number);
            const d = new Date(year, month - 1, day);
            const label = `${format(d, "d MMM yyyy", { locale: th })} (รอเคลียร์บิล)`;
            options.push({ value: dateStr, label });
            includedDates.add(dateStr);
          } catch (e) {
            console.error("Error parsing pending date:", dateStr, e);
          }
        }
      });
    }

    return options;
  }, [pendingDates]);

  const apiUrl = selectedDate === "today"
    ? "/api/lotteries/today"
    : `/api/lotteries/today?date=${selectedDate}`;

  const { data: lotteries, isLoading } = useQuery<TodayLottery[]>({
    queryKey: ["/api/lotteries/today", selectedDate],
    queryFn: async () => {
      const res = await fetch(apiUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch lotteries");
      return res.json();
    },
    refetchInterval: selectedDate === "today" ? 60000 : false, // Only auto-refresh for today
  });

  const { data: blockedNumbers, refetch: refetchBlockedNumbers } = useQuery<BlockedNumber[]>({
    queryKey: ["/api/blocked-numbers", selectedLottery?.id, selectedLottery?.round?.id],
    queryFn: async () => {
      if (!selectedLottery?.id) return [];
      const url = `/api/blocked-numbers/${selectedLottery.id}?roundId=${selectedLottery.round?.id || ''}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch blocked numbers");
      return res.json();
    },
    enabled: !!selectedLottery?.id && (isBlockNumberOpen || isHalfPaymentOpen),
  });

  const { data: halfPaymentNumbers, refetch: refetchHalfPaymentNumbers } = useQuery<HalfPaymentNumber[]>({
    queryKey: ["/api/half-payment-numbers", selectedLottery?.id, selectedLottery?.round?.id],
    queryFn: async () => {
      if (!selectedLottery?.id) return [];
      const roundId = selectedLottery.round?.id || '';
      const url = `/api/half-payment-numbers/${selectedLottery.id}?roundId=${roundId}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch half-payment numbers");
      return res.json();
    },
    enabled: !!selectedLottery?.id && (isBlockNumberOpen || isHalfPaymentOpen),
    staleTime: 0,
    refetchOnMount: true,
  });

  const { data: roundSummary, isLoading: isSummaryLoading } = useQuery<RoundSummary>({
    queryKey: ["/api/lottery-rounds", summaryRoundId, "summary"],
    enabled: !!summaryRoundId && isSummaryOpen,
    staleTime: 0,
    refetchInterval: isSummaryOpen ? 3000 : false,
  });

  // Web Audio API Context Ref
  const audioCtxRef = useRef<AudioContext | null>(null);
  const beepIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const [isSoundEnabled, setIsSoundEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem("lottery_sound_enabled") === "true";
      } catch (e) {
        console.error("Failed to access localStorage for sound enabled:", e);
      }
    }
    return false;
  });

  // Function to generate a beep sound
  const playBeep = () => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const ctx = audioCtxRef.current;

      // Create oscillator (the sound source)
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = "square"; // Tone type
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1); // Drop pitch

      gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.error("Web Audio API Error:", e);
    }
  };

  const startAlarm = () => {
    if (beepIntervalRef.current) return;
    console.log("Audio: Starting Alarm Loop");
    playBeep(); // Play immediately
    beepIntervalRef.current = setInterval(playBeep, 2000); // Repeat every 2 seconds
  };

  const stopAlarm = () => {
    if (beepIntervalRef.current) {
      console.log("Audio: Stopping Alarm Loop");
      clearInterval(beepIntervalRef.current);
      beepIntervalRef.current = null;
    }
  };

  useEffect(() => {
    // Cleanup on unmount
    return () => stopAlarm();
  }, []);

  const toggleSound = async () => {
    if (isSoundEnabled) {
      // Disable
      stopAlarm();
      setIsSoundEnabled(false);
      try {
        localStorage.setItem("lottery_sound_enabled", "false");
      } catch (e) {
        console.error("Failed to save sound preference:", e);
      }
      toast({ description: "ปิดเสียงแจ้งเตือนแล้ว" });
    } else {
      // Enable
      try {
        // Initialize Audio Context on user interaction (Critical for Autoplay)
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }

        // Resume if suspended (browser policy)
        if (audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume();
        }

        setIsSoundEnabled(true);
        try {
          localStorage.setItem("lottery_sound_enabled", "true");
        } catch (e) {
          console.error("Failed to save sound preference:", e);
        }

        // Test sound
        playBeep();

        const viewedDateString = selectedDate === "today"
          ? format(currentTime, "yyyy-MM-dd")
          : selectedDate;
        const hasPending = checkPendingResults(lotteries, currentTime, viewedDateString);
        if (hasPending) {
          toast({ title: "เปิดเสียงแล้ว", description: "กำลังแจ้งเตือน (มีรายการรอผล)" });
        } else {
          toast({ title: "เปิดเสียงแล้ว", description: "ระบบจะส่งเสียงเมื่อมีรายการรอผล" });
        }
      } catch (e) {
        console.error("Audio Context Resume Error:", e);
        toast({ title: "ไม่สามารถเปิดเสียงได้", description: "กรุณาลองใหม่อีกครั้ง", variant: "destructive" });
      }
    }
  };

  // Helper function to check pending status
  const checkPendingResults = (requestLotteries: TodayLottery[] | undefined, now: Date, viewedDateString: string) => {
    if (!requestLotteries) return false;

    return requestLotteries.some(lottery => {
      // 0. Only sound for the viewing date
      if (!lottery.round?.roundDate) return false;
      const lotteryDateString = format(new Date(lottery.round.roundDate), "yyyy-MM-dd");
      if (lotteryDateString !== viewedDateString) return false;

      const hasResult = lottery.round?.resultAnnounced;
      const isRefunded = (lottery.round as any)?.isRefunded;
      if (hasResult || isRefunded) return false;

      // Use the same logic as isLotteryStillOpen but for resultTime
      const [rHours, rMinutes] = (lottery.resultTime || "00:00").split(":").map(Number);
      const baseDate = new Date(lottery.round.roundDate);
      const resultDate = new Date(baseDate);
      resultDate.setHours(rHours, rMinutes, 0, 0);

      // Handle cross-day (same as isLotteryStillOpen in lottery-utils.ts)
      if (rHours < 4) {
        resultDate.setDate(resultDate.getDate() + 1);
      }

      // Special case: if no roundDate and currentHour < 4 and resultHours >= 4 (from lottery-utils.ts)
      // but here we have the roundDate so it's more accurate

      return now >= resultDate;
    });
  };

  useEffect(() => {
    // 1. Check Conditions
    const isAdmin = user?.level === 'admin';
    const viewedDateString = selectedDate === "today"
      ? format(currentTime, "yyyy-MM-dd")
      : selectedDate;

    const hasPending = checkPendingResults(lotteries, currentTime, viewedDateString);

    // Only play alarm when notifications are enabled and there are pending items for the VIEWED date
    if (isAdmin && isSoundEnabled && hasPending) {
      // Start Alarm if not running
      startAlarm();
    } else {
      // Stop Alarm
      stopAlarm();
    }
  }, [lotteries, user, isSoundEnabled, selectedDate, currentTime]);


  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const sortedLotteries = useMemo(() => {
    if (!lotteries) return [];

    // Sort only by close time - don't move result-announced lotteries
    return [...lotteries].sort((a, b) => {
      const getCloseDate = (closeTime: string) => {
        const [hours, minutes] = closeTime.split(":").map(Number);
        const closeDate = new Date();
        closeDate.setHours(hours, minutes, 0, 0);
        return closeDate;
      };

      return getCloseDate(a.closeTime).getTime() - getCloseDate(b.closeTime).getTime();
    });
  }, [lotteries]);

  const resultForm = useForm<z.infer<typeof resultSchema>>({
    resolver: zodResolver(resultSchema),
    defaultValues: {
      top3Result: "",
      bottom2Result: "",
      roundKey: "",
    },
  });



  const toggleLotteryMutation = useMutation({
    mutationFn: async ({ roundId, isOpen }: { roundId: string; isOpen: boolean }) => {
      return apiRequest("PATCH", `/api/lottery-rounds/${roundId}`, { isOpen });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      toast({ title: "สำเร็จ", description: "เปลี่ยนสถานะเรียบร้อยแล้ว" });
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });


  const submitResultMutation = useMutation({
    mutationFn: async (data: z.infer<typeof resultSchema> & { roundId: string }) => {
      // Auto-derive top2Result from last 2 digits of top3Result
      const top2Result = data.top3Result.slice(-2);
      const result = await apiRequest("POST", `/api/lottery-rounds/${data.roundId}/result`, {
        top3Result: data.top3Result,
        top2Result: top2Result,
        bottom2Result: data.bottom2Result,
        roundKey: data.roundKey,
      });
      return { ...result, roundId: data.roundId };
    },
    onSuccess: (response: any) => {
      const isCorrection = response.correction?.isCorrection;
      toast({
        title: isCorrection ? "แก้ไขผลรางวัลสำเร็จ" : "บันทึกผลรางวัลสำเร็จ",
        description: isCorrection
          ? `คำนวณบิลใหม่ทั้งหมด ${response.processed?.totalBets || 0} บิล (เปลี่ยนสถานะ ${response.correction.statusChanges} รายการ)`
          : "กำลังแสดงสรุปผล..."
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-rounds"] });
      setIsResultOpen(false);
      resultForm.reset();

      // Open summary dialog with the round ID
      setSummaryRoundId(response.roundId || response.id);
      setIsSummaryOpen(true);
      setSelectedLottery(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });



  const deleteBlockedNumberMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/blocked-numbers/${id}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ลบเลขปิดรับเรียบร้อยแล้ว" });
      refetchBlockedNumbers();
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const deleteHalfPaymentMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/half-payment-numbers/${id}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ลบเลขจ่ายครึ่งเรียบร้อยแล้ว" });
      refetchHalfPaymentNumbers();
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  // Refund round - งดผลรางวัล คืนโพยทั้งหมด
  const refundRoundMutation = useMutation({
    mutationFn: async (roundId: string) => {
      return apiRequest("POST", `/api/lottery-rounds/${roundId}/refund`);
    },
    onSuccess: (response: any) => {
      toast({
        title: "คืนโพยสำเร็จ",
        description: response.message || `คืนโพย ${response.refundCount} รายการ`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-rounds"] });
      setIsResultOpen(false);
      setSelectedLottery(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  // Undo refund - ยกเลิกการคืนโพย
  const undoRefundMutation = useMutation({
    mutationFn: async (roundId: string) => {
      return apiRequest("POST", `/api/lottery-rounds/${roundId}/undo-refund`);
    },
    onSuccess: (response: any) => {
      toast({
        title: "ยกเลิกคืนโพยสำเร็จ",
        description: response.message || `คืนสถานะ ${response.betCount} รายการ`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-rounds"] });
      setSelectedLottery(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  // Fetch blocked numbers from external API
  const [isFetchingApi, setIsFetchingApi] = useState(false);
  const fetchBlockedApiMutation = useMutation({
    mutationFn: async (lotteryId: string) => {
      setIsFetchingApi(true);
      const res = await apiRequest("POST", `/api/blocked-api/fetch/${lotteryId}`);
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "ดึงเลขปิดรับสำเร็จ",
        description: `${data.apiLotteryName || ""}: เพิ่ม ${data.added || 0} เลข, ลบ ${data.deleted || 0} เลข (ทั้งหมด ${data.totalNumbers || 0} เลข)`,
      });
      refetchBlockedNumbers();
      // Reset modal initialized to re-populate grid
      setBlockModalInitialized(false);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
    onSettled: () => {
      setIsFetchingApi(false);
    },
  });

  // Instant add for blocked numbers (on Enter)
  const addBlockedNumberInstant = async (betType: string, number: string) => {
    if (!selectedLottery?.id || !number.trim()) return;

    // Check for duplicates
    const isDuplicate = blockedNumbers?.some(
      b => b.number === number.trim() && b.betType === betType
    );
    if (isDuplicate) {
      // Optional: toast({ title: "เลขซ้ำ", description: "เลขนี้ถูกบันทึกไปแล้ว" });
      return;
    }

    try {
      await apiRequest("POST", `/api/blocked-numbers/${selectedLottery.id}`, {
        number: number.trim(),
        betType,
      });
      refetchBlockedNumbers();
    } catch (error: any) {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    }
  };

  // Instant add for half-payment numbers (on Enter)
  const addHalfPaymentInstant = async (betType: string, number: string) => {
    if (!selectedLottery?.id || !number.trim()) return;

    // Check for duplicates
    const isDuplicate = halfPaymentNumbers?.some(
      h => h.number === number.trim() && h.betType === betType
    );
    if (isDuplicate) {
      return;
    }

    try {
      await apiRequest("POST", `/api/half-payment-numbers`, {
        lotteryId: selectedLottery.id,
        roundId: selectedLottery.round?.id,
        number: number.trim(),
        betType,
      });
      refetchHalfPaymentNumbers();
    } catch (error: any) {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    }
  };

  // Force clear inputs on mount to remove any stale state
  useEffect(() => {
    setBlockGridValues({});
    setHalfPaymentGridValues({});
  }, []);

  const handleOpenResult = (lottery: TodayLottery) => {
    setSelectedLottery(lottery);
    if (lottery.round?.resultAnnounced) {
      resultForm.reset({
        top3Result: lottery.round.top3Result || "",
        bottom2Result: lottery.round.bottom2Result || "",
        roundKey: lottery.round.roundKey || "",
      });
    } else {
      resultForm.reset({
        top3Result: "",
        bottom2Result: "",
        roundKey: lottery.round?.roundKey || "",
      });
    }
    setIsResultOpen(true);
  };

  const handleOpenBlockNumber = (lottery: TodayLottery) => {
    setSelectedLottery(lottery);
    setIsBlockNumberOpen(true);
  };

  const handleOpenHalfPayment = (lottery: TodayLottery) => {
    setSelectedLottery(lottery);
    setIsHalfPaymentOpen(true);
  };

  // --- UI STATE: Block Number Grid ---
  // Store text value for each bet type: { "top2": "12 34", "bottom2": "56" }
  const [blockGridValues, setBlockGridValues] = useState<Record<string, string>>({});
  const [isSyncing, setIsSyncing] = useState(false);

  // --- UI STATE: Half Payment Grid ---
  const [halfPaymentGridValues, setHalfPaymentGridValues] = useState<Record<string, string>>({});
  const [isHalfPaymentSyncing, setIsHalfPaymentSyncing] = useState(false);

  // Track if modal was just opened (to prevent re-populating on refetch)
  const [blockModalInitialized, setBlockModalInitialized] = useState(false);

  // When modal opens for the FIRST time, populate the grid text from DB
  // Partner: เฉพาะเลขที่ตัวเองตั้ง (เลข Admin แสดงแยกเป็น read-only)
  // Admin: รวมทุกเลข
  useEffect(() => {
    if (isBlockNumberOpen && blockedNumbers && !blockModalInitialized) {
      const initialValues: Record<string, string> = {};
      BET_TYPE_GROUPS.forEach(group => {
        group.keys.forEach(key => initialValues[key] = "");
      });

      const isPartner = user?.level === "partner" && user?.id;
      blockedNumbers.forEach(blocked => {
        if (initialValues[blocked.betType] === undefined) return;
        if (isPartner && blocked.userId !== user.id) return; // Partner เห็นเฉพาะของตัวเองในช่องแก้ไข
        initialValues[blocked.betType] += (initialValues[blocked.betType] ? " " : "") + blocked.number;
      });

      setBlockGridValues(initialValues);
      setBlockModalInitialized(true);
    }

    if (!isBlockNumberOpen) {
      setBlockModalInitialized(false);
    }
  }, [isBlockNumberOpen, blockedNumbers, blockModalInitialized, user?.level, user?.id]);

  // Track if half payment modal was just opened
  const [halfPayModalInitialized, setHalfPayModalInitialized] = useState(false);

  // Sync Half Payment Grid - only on first open
  // Partner: เฉพาะเลขที่ตัวเองตั้ง (เลข Admin แสดงแยกเป็น read-only)
  useEffect(() => {
    const isModalOpen = isBlockNumberOpen || isHalfPaymentOpen;

    if (isModalOpen && halfPaymentNumbers && !halfPayModalInitialized) {
      const initialValues: Record<string, string> = {};
      BET_TYPE_GROUPS.forEach(group => {
        group.keys.forEach(key => initialValues[key] = "");
      });

      const isPartner = user?.level === "partner" && user?.id;
      halfPaymentNumbers.forEach(item => {
        if (initialValues[item.betType] === undefined) return;
        if (isPartner && item.addedBy !== user.id) return;
        initialValues[item.betType] += (initialValues[item.betType] ? " " : "") + item.number;
      });

      setHalfPaymentGridValues(initialValues);
      setHalfPayModalInitialized(true);
    }

    if (!isModalOpen) {
      setHalfPayModalInitialized(false);
    }
  }, [isBlockNumberOpen, isHalfPaymentOpen, halfPaymentNumbers, halfPayModalInitialized, user?.level, user?.id]);

  const handleBlockGridSync = async (betType: string, newValue: string) => {
    if (!selectedLottery || !user || !blockedNumbers) return;

    // 1. Parse Input
    const cleanValue = newValue.replace(/[\n,]/g, " ").replace(/[^0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const candidates = cleanValue ? cleanValue.split(" ") : [];

    // Filter valid by length
    let expectedDigits = 2;
    for (const group of BET_TYPE_GROUPS) {
      if (group.keys.includes(betType)) {
        expectedDigits = group.digits;
        break;
      }
    }

    const validCandidates = candidates.filter(num => num.length === expectedDigits && /^\d+$/.test(num));
    const uniqueCandidates = Array.from(new Set(validCandidates));

    // 2. Diff against DB (Partner เฉพาะรายการของตัวเอง; Admin ทุกรายการ)
    const isPartner = user?.level === "partner" && user?.id;
    const currentBlocked = isPartner
      ? blockedNumbers.filter(b => b.betType === betType && b.userId === user.id)
      : blockedNumbers.filter(b => b.betType === betType);
    const splitCurrentNumbers = currentBlocked.map(b => b.number);

    const toAdd = uniqueCandidates.filter(num => !splitCurrentNumbers.includes(num));
    const toDelete = currentBlocked.filter(b => !uniqueCandidates.includes(b.number));
    // Partner ลบได้เฉพาะรายการที่ตัวเองตั้ง (Admin ลบได้ทั้งหมด)
    const toDeleteAllowed = toDelete.filter(
      (b) => user?.level === "admin" || b.userId === user?.id
    );

    // Check for conflicts with Half Payment Numbers: If we BLOCK a number, it must NOT be in Half Payment
    // We must find existing half payments that match 'toAdd' numbers and DELETE them
    const conflictingHalfPayments = halfPaymentNumbers?.filter(h =>
      h.betType === betType && toAdd.includes(h.number)
    ) || [];

    if (toAdd.length === 0 && toDeleteAllowed.length === 0 && conflictingHalfPayments.length === 0) return;

    const promises = [];

    // Execute Deletes (Blocked) - only for items the user is allowed to delete
    for (const item of toDeleteAllowed) {
      promises.push(apiRequest("DELETE", `/api/blocked-numbers/${item.id}`).catch(err => {
        if (!err.message?.includes("404")) throw err;
      }));
    }

    // Execute Deletes (Conflicting Half Payment) - only those the user may delete
    const conflictingAllowed = conflictingHalfPayments.filter(
      (h) => user?.level === "admin" || h.addedBy === user?.id
    );
    for (const item of conflictingAllowed) {
      console.log(`[Auto-Resolve] Deleting Half-Payment ${item.number} because it is being Blocked`);
      promises.push(apiRequest("DELETE", `/api/half-payment-numbers/${item.id}`).catch(err => {
        if (!err.message?.includes("404")) throw err;
      }));
    }

    // Execute Adds (Blocked)
    for (const num of toAdd) {
      promises.push(
        apiRequest("POST", `/api/blocked-numbers/${selectedLottery.id}`, {
          userId: user.id,
          lotteryId: selectedLottery.id,
          roundId: selectedLottery.round?.id,
          betType,
          number: num
        })
      );
    }

    await Promise.all(promises);
    return { added: toAdd.length, deleted: toDelete.length, conflictResolved: conflictingHalfPayments.length };
  };

  const handleHalfPaymentGridSync = async (betType: string, newValue: string, overrideBlockedSet?: Set<string>) => {
    if (!selectedLottery || !user || !halfPaymentNumbers) return;

    const cleanValue = newValue.replace(/[\n,]/g, " ").replace(/[^0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const candidates = cleanValue ? cleanValue.split(" ") : [];

    let expectedDigits = 2;
    for (const group of BET_TYPE_GROUPS) {
      if (group.keys.includes(betType)) {
        expectedDigits = group.digits;
        break;
      }
    }

    const validCandidates = candidates.filter(num => num.length === expectedDigits && /^\d+$/.test(num));
    const uniqueCandidates = Array.from(new Set(validCandidates));

    // Debug: Log if numbers were filtered due to wrong digit count
    const invalidDigitCount = candidates.filter(num => num.length !== expectedDigits && /^\d+$/.test(num));
    if (invalidDigitCount.length > 0) {
      console.log(`[Half-Payment ${betType}] Skipped ${invalidDigitCount.length} numbers with wrong digit count (expected ${expectedDigits} digits): ${invalidDigitCount.join(", ")}`);
    }

    // Filter out numbers that are blocked
    let blockedSet: Set<string>;
    if (overrideBlockedSet) {
      blockedSet = overrideBlockedSet;
    } else {
      const blockedForThisType = blockedNumbers?.filter(b => b.betType === betType) || [];
      blockedSet = new Set(blockedForThisType.map(b => b.number));
    }

    const skippedAsBlocked = uniqueCandidates.filter(num => blockedSet.has(num));
    const allowedCandidates = uniqueCandidates.filter(num => !blockedSet.has(num));

    if (skippedAsBlocked.length > 0) {
      console.log(`[Validation] Skipped ${skippedAsBlocked.length} numbers for ${betType} as they are blocked.`);
    }

    // Partner เฉพาะรายการของตัวเอง; Admin ทุกรายการ
    const isPartner = user?.level === "partner" && user?.id;
    const currentItems = isPartner
      ? halfPaymentNumbers.filter(b => b.betType === betType && b.addedBy === user.id)
      : halfPaymentNumbers.filter(b => b.betType === betType);
    const splitCurrentNumbers = currentItems.map(b => b.number);

    const toAdd = allowedCandidates.filter(num => !splitCurrentNumbers.includes(num));
    const toDelete = currentItems.filter(b => !allowedCandidates.includes(b.number));
    const toDeleteAllowed = toDelete.filter(
      (h) => user?.level === "admin" || h.addedBy === user?.id
    );

    if (toAdd.length === 0 && toDeleteAllowed.length === 0) return { skipped: skippedAsBlocked.length };

    const promises = [];
    for (const item of toDeleteAllowed) {
      promises.push(apiRequest("DELETE", `/api/half-payment-numbers/${item.id}`).catch(err => {
        if (!err.message?.includes("404")) throw err;
      }));
    }

    for (const num of toAdd) {
      promises.push(
        apiRequest("POST", `/api/half-payment-numbers`, {
          lotteryId: selectedLottery.id,
          roundId: selectedLottery.round?.id,
          betType,
          number: num
        })
      );
    }
    await Promise.all(promises);
    return { added: toAdd.length, deleted: toDeleteAllowed.length, skipped: skippedAsBlocked.length, updated: 0 };
  };

  const saveAllNumbers = async () => {
    if (!blockedNumbers || !halfPaymentNumbers || !selectedLottery) return;

    setIsSyncing(true);
    setIsHalfPaymentSyncing(true);

    try {
      const isPartner = user?.level === "partner" && user?.id;

      // === BLOCKED NUMBERS: Compute all diffs locally ===
      const allBlockedToAdd: { betType: string; number: string; roundId?: string }[] = [];
      const allBlockedToDeleteIds: string[] = [];
      const cleanedBlockValues: Record<string, string> = {};
      const currentBlockedState = new Map<string, Set<string>>();

      const blockKeys = Object.keys(blockGridValues);
      blockKeys.forEach(key => {
        const clean = (blockGridValues[key] || '').replace(/[\n,]/g, " ").replace(/[^0-9 ]/g, " ").replace(/\s+/g, " ").trim();
        const candidates = clean ? clean.split(" ") : [];

        // Filter by expected digit count
        let expectedDigits = 2;
        for (const group of BET_TYPE_GROUPS) {
          if (group.keys.includes(key)) { expectedDigits = group.digits; break; }
        }
        const valid = candidates.filter(n => n.length === expectedDigits && /^\d+$/.test(n));
        const unique = Array.from(new Set(valid));
        cleanedBlockValues[key] = unique.join(" ");
        currentBlockedState.set(key, new Set(unique));

        // Diff against DB
        const current = isPartner
          ? blockedNumbers.filter(b => b.betType === key && b.userId === user?.id)
          : blockedNumbers.filter(b => b.betType === key);
        const currentNums = current.map(b => b.number);

        const toAdd = unique.filter(n => !currentNums.includes(n));
        const toDelete = current.filter(b => !unique.includes(b.number));
        const toDeleteAllowed = toDelete.filter(b => user?.level === "admin" || b.userId === user?.id);

        toAdd.forEach(n => allBlockedToAdd.push({ betType: key, number: n, roundId: selectedLottery.round?.id }));
        toDeleteAllowed.forEach(b => allBlockedToDeleteIds.push(b.id));
      });

      // === HALF-PAYMENT NUMBERS: Compute all diffs locally ===
      const allHalfPayToAdd: { betType: string; number: string; roundId?: string }[] = [];
      const allHalfPayToDeleteIds: string[] = [];
      const cleanedHalfPaymentValues: Record<string, string> = {};
      let skippedTotal = 0;

      // Also remove conflicting half-payments (that overlap with new blocked numbers)
      const conflictingHalfPayIds: string[] = [];
      blockKeys.forEach(key => {
        const blockedSet = currentBlockedState.get(key) || new Set();
        const conflicts = halfPaymentNumbers.filter(h =>
          h.betType === key && blockedSet.has(h.number) && (user?.level === "admin" || h.addedBy === user?.id)
        );
        conflicts.forEach(c => conflictingHalfPayIds.push(c.id));
      });

      const halfPayKeys = ['top2', 'bottom2', 'top3', 'toad3'];
      halfPayKeys.forEach(key => {
        const raw = halfPaymentGridValues[key] || '';
        const clean = raw.replace(/[\n,]/g, " ").replace(/[^0-9 ]/g, " ").replace(/\s+/g, " ").trim();
        const candidates = clean ? clean.split(" ") : [];

        let expectedDigits = 2;
        for (const group of BET_TYPE_GROUPS) {
          if (group.keys.includes(key)) { expectedDigits = group.digits; break; }
        }
        const valid = candidates.filter(n => n.length === expectedDigits && /^\d+$/.test(n));
        const unique = Array.from(new Set(valid));

        // Filter out numbers that are blocked
        const blockedSet = currentBlockedState.get(key) || new Set();
        const skipped = unique.filter(n => blockedSet.has(n));
        const allowed = unique.filter(n => !blockedSet.has(n));
        skippedTotal += skipped.length;
        cleanedHalfPaymentValues[key] = allowed.join(" ");

        // Diff against DB
        const current = isPartner
          ? halfPaymentNumbers.filter(b => b.betType === key && b.addedBy === user?.id)
          : halfPaymentNumbers.filter(b => b.betType === key);
        const currentNums = current.map(b => b.number);

        const toAdd = allowed.filter(n => !currentNums.includes(n));
        const toDelete = current.filter(b => !allowed.includes(b.number));
        const toDeleteAllowed = toDelete.filter(b => user?.level === "admin" || b.addedBy === user?.id);

        toAdd.forEach(n => allHalfPayToAdd.push({ betType: key, number: n, roundId: selectedLottery.round?.id }));
        toDeleteAllowed.forEach(b => allHalfPayToDeleteIds.push(b.id));
      });

      // Merge conflicting half-pay deletes
      const allHalfPayDeleteFinal = Array.from(new Set([...allHalfPayToDeleteIds, ...conflictingHalfPayIds]));

      // === SINGLE API CALL: Send all diffs at once ===
      const hasChanges = allBlockedToAdd.length > 0 || allBlockedToDeleteIds.length > 0 ||
        allHalfPayToAdd.length > 0 || allHalfPayDeleteFinal.length > 0;

      if (hasChanges) {
        await apiRequest("POST", `/api/blocked-numbers-sync/${selectedLottery.id}`, {
          blockedToAdd: allBlockedToAdd,
          blockedToDeleteIds: allBlockedToDeleteIds,
          halfPayToAdd: allHalfPayToAdd,
          halfPayToDeleteIds: allHalfPayDeleteFinal,
          roundId: selectedLottery.round?.id,
        });
      }

      // Update UI with cleaned values
      setBlockGridValues(cleanedBlockValues);
      setHalfPaymentGridValues(cleanedHalfPaymentValues);

      let description = "บันทึกข้อมูลทั้งหมดเรียบร้อย (ตัดเลขซ้ำอัตโนมัติ)";
      if (skippedTotal > 0) {
        description += ` และตัดเลขจ่ายครึ่ง ${skippedTotal} รายการที่ซ้ำกับเลขปิดรับออกแล้ว`;
      }

      toast({
        title: "สำเร็จ",
        description,
        duration: 3000,
        variant: "default"
      });

      // Refresh data
      refetchBlockedNumbers();
      refetchHalfPaymentNumbers();

    } catch (error) {
      console.error(error);
      toast({ title: "เกิดข้อผิดพลาด", description: "ไม่สามารถบันทึกข้อมูลได้", variant: "destructive" });
    } finally {
      setIsSyncing(false);
      setIsHalfPaymentSyncing(false);
    }
  };



  const isAdmin = user?.level === "admin";
  // Admin หรือ Partner สามารถจัดการเลขปิดรับได้ (ใช้ระบบ partner ตรง ไม่ใช้ partner แยกสาย)
  const canEditBlockedNumbers = isAdmin || user?.level === "partner";
  const displayDate = selectedDate === "today"
    ? format(new Date(), "EEEE d MMMM yyyy", { locale: th })
    : format(new Date(selectedDate), "EEEE d MMMM yyyy", { locale: th });
  const isViewingPastDate = selectedDate !== "today";

  const getStatusInfo = (lottery: TodayLottery) => {
    const hasResult = lottery.round?.resultAnnounced;
    const isOpen = lottery.round?.isOpen ?? lottery.isOpen;
    const isClosed = !isLotteryStillOpen(lottery.closeTime, lottery.round?.roundDate);
    const isRefunded = (lottery.round as any)?.isRefunded;

    // Check if round is refunded first (ngodผลรางวัล)
    if (isRefunded) {
      return { status: "refunded", label: "งดผลรางวัล", variant: "default" as const, className: "bg-orange-600", isClosed: true };
    }
    if (hasResult) {
      return { status: "result", label: "ออกผลแล้ว", variant: "default" as const, className: "bg-green-600", isClosed };
    }
    if (isClosed && !hasResult) {
      return { status: "pending", label: "รอกรอกผล", variant: "destructive" as const, className: "", isClosed };
    }
    if (isOpen) {
      return { status: "open", label: "เปิดรับ", variant: "default" as const, className: "bg-blue-600", isClosed };
    }
    return { status: "closed", label: "ปิดรับ", variant: "secondary" as const, className: "", isClosed };
  };

  return (
    <div className="space-y-6">
      <LotteryNavHeader />
      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Timer className="h-8 w-8" />
            <div>
              <p className="text-sm opacity-80 uppercase tracking-wider">
                {isViewingPastDate ? "PAST LOTTERIES" : "TODAY'S LOTTERIES"}
              </p>
              <h1 className="text-2xl font-bold">
                {isViewingPastDate ? "หวยย้อนหลัง" : "หวยวันนี้"}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {isAdmin && (
              <Button
                variant={isSoundEnabled ? "default" : "outline"}
                size="sm"
                onClick={toggleSound}
                className={isSoundEnabled ? "bg-green-600 hover:bg-green-700 data-[state=on]:bg-green-600" : ""}
              >
                {isSoundEnabled ? (
                  <>
                    <Bell className="h-4 w-4 mr-2" />
                    แจ้งเตือน: เปิด
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4 mr-2 opacity-50" />
                    แจ้งเตือน: ปิด
                  </>
                )}
              </Button>
            )}
            <Select value={selectedDate} onValueChange={setSelectedDate}>
              <SelectTrigger className="w-[200px] bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground">
                <SelectValue placeholder="เลือกวัน" />
              </SelectTrigger>
              <SelectContent>
                {pastDateOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 text-lg font-mono bg-primary-foreground/10 px-3 py-1.5 rounded-lg">
              <Clock className="h-5 w-5" />
              <span>{format(currentTime, "HH:mm:ss")}</span>
            </div>
          </div>
        </div>
        <p className="opacity-80 mt-2">{displayDate}</p>
      </div>

      {/* Summary Cards */}
      {!isLoading && sortedLotteries && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-0">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-500/20">
                  <Ticket className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">หวยทั้งหมด</p>
                  <p className="text-2xl font-bold">{sortedLotteries.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-0">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-green-500/20">
                  <Unlock className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">เปิดรับ</p>
                  <p className="text-2xl font-bold">
                    {sortedLotteries.filter(l => l.round?.isOpen && !l.round?.resultAnnounced && isLotteryStillOpen(l.closeTime, l.round?.roundDate)).length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-amber-500/10 to-amber-600/5 border-0">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/20">
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">รอกรอกผล</p>
                  <p className="text-2xl font-bold">
                    {sortedLotteries.filter(l => !l.round?.resultAnnounced && !isLotteryStillOpen(l.closeTime, l.round?.roundDate)).length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-0">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-500/20">
                  <Trophy className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">ออกผลแล้ว</p>
                  <p className="text-2xl font-bold">
                    {sortedLotteries.filter(l => l.round?.resultAnnounced).length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="p-6">
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : sortedLotteries && sortedLotteries.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="sticky top-0 bg-background z-10 shadow-sm">
                <TableRow className="bg-muted/50">
                  {isAdmin && <TableHead className="w-16 text-center">เปิด/ปิด</TableHead>}
                  <TableHead className="min-w-[180px]">หวย</TableHead>
                  <TableHead className="w-32 text-center">สถานะ</TableHead>
                  <TableHead className="w-24 text-center">ปิดรับ</TableHead>
                  <TableHead className="w-28 text-center">เวลานับถอยหลัง</TableHead>
                  <TableHead className="w-36 text-center">ผลรางวัล</TableHead>
                  {isAdmin && <TableHead className="w-48 text-center">จัดการ</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedLotteries.map((lottery) => {
                  const statusInfo = getStatusInfo(lottery);
                  const hasResult = lottery.round?.resultAnnounced;
                  const isOpen = lottery.round?.isOpen ?? lottery.isOpen;

                  return (
                    <TableRow
                      key={lottery.id}
                      className={statusInfo.status === "pending" ? "bg-destructive/10" : ""}
                      data-testid={`row-lottery-${lottery.id}`}
                    >
                      {/* Switch - Front */}
                      {isAdmin && (
                        <TableCell className="text-center">
                          <Switch
                            checked={isOpen && !statusInfo.isClosed}
                            onCheckedChange={(checked) => {
                              if (lottery.round) {
                                toggleLotteryMutation.mutate({ roundId: lottery.round.id, isOpen: checked });
                              }
                            }}
                            disabled={!lottery.round || hasResult || statusInfo.isClosed}
                            data-testid={`switch-lottery-${lottery.id}`}
                          />
                        </TableCell>
                      )}

                      {/* Lottery Name with Identity */}
                      <TableCell>
                        <LotteryIdentity name={lottery.name} className="scale-105 origin-left" />
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-1 px-1">
                          {lottery.round?.roundKey && (
                            <span className="flex items-center gap-1 font-mono">
                              <Key className="h-2.5 w-2.5" />
                              {lottery.round.roundKey}
                            </span>
                          )}
                          {lottery.round?.roundDate && (
                            <span>
                              งวด {format(new Date(lottery.round.roundDate), "d MMM", { locale: th })}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Status Badge */}
                      <TableCell className="text-center">
                        <Badge className={statusInfo.className} variant={statusInfo.variant}>
                          {statusInfo.label}
                        </Badge>
                      </TableCell>

                      {/* Close Time */}
                      <TableCell className="text-center">
                        <div className="text-sm">{lottery.closeTime} น.</div>
                        <div className="text-xs text-muted-foreground">{lottery.resultTime} น.</div>
                      </TableCell>

                      {/* Countdown */}
                      <TableCell className="text-center">
                        {!hasResult ? (
                          <CountdownTimer closeTime={lottery.closeTime} roundDate={lottery.round?.roundDate?.toString()} />
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>

                      {/* Results */}
                      <TableCell className="text-center">
                        {hasResult && lottery.round ? (
                          <div className="flex items-center justify-center gap-2 text-sm font-bold text-green-600 dark:text-green-400">
                            <span title="3ตัวบน">{lottery.round.top3Result}</span>
                            <span className="text-muted-foreground">/</span>
                            <span title="2ตัวล่าง">{lottery.round.bottom2Result}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>

                      {/* Admin Actions - Back */}
                      {isAdmin ? (
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenBlockNumber(lottery)}
                              disabled={hasResult}
                              data-testid={`button-block-${lottery.id}`}
                            >
                              <Ban className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant={statusInfo.status === "pending" ? "destructive" : "default"}
                              className={statusInfo.status === "pending" ? "animate-pulse" : ""}
                              onClick={() => handleOpenResult(lottery)}
                              disabled={!lottery.round || (!hasResult && !statusInfo.isClosed)}
                              data-testid={`button-result-${lottery.id}`}
                            >
                              <Trophy className="h-3 w-3 mr-1" />
                              {hasResult ? "แก้ไข" : "กรอกผล"}
                            </Button>
                            {hasResult && lottery.round && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setSummaryRoundId(lottery.round!.id);
                                  setIsSummaryOpen(true);
                                }}
                                data-testid={`button-summary-${lottery.id}`}
                              >
                                <Check className="h-3 w-3" />
                              </Button>
                            )}
                            {/* Undo refund button for refunded rounds */}
                            {statusInfo.status === "refunded" && lottery.round && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="border-orange-500 text-orange-500 hover:bg-orange-500/10"
                                disabled={undoRefundMutation.isPending}
                                onClick={() => {
                                  if (window.confirm('ยืนยันการยกเลิกคืนโพย?\n\nการดำเนินการนี้จะ:\n• หักเครดิตคืนจากสมาชิก\n• คืนสถานะบิลเป็น "รอผล"\n• ให้กรอกผลรางวัลใหม่ได้')) {
                                    undoRefundMutation.mutate(lottery.round!.id);
                                  }
                                }}
                                title="ยกเลิกคืนโพย"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      ) : (
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenBlockNumber(lottery)}
                              title={user?.level === "partner" ? "จัดการเลขปิดรับ" : "ดูเลขปิดรับ"}
                              data-testid={`button-view-block-${lottery.id}`}
                            >
                              {user?.level === "partner" ? (
                                <Ban className="h-3 w-3" />
                              ) : (
                                <Eye className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <AlertCircle className="mx-auto h-12 w-12 opacity-50 mb-4" />
            <p>ไม่มีหวยเปิดรับในวันนี้</p>
            <p className="text-sm">กรุณาตั้งค่าหวยในเมนู "จัดการหวย" ให้เปิดรับในวันนี้</p>
          </CardContent>
        </Card>
      )}

      <Dialog open={isResultOpen} onOpenChange={setIsResultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5" />
              {selectedLottery?.round?.resultAnnounced ? "แก้ไขผลหวย" : "กรอกผลหวย"}
            </DialogTitle>
            <DialogDescription>
              {selectedLottery?.name} - {displayDate}
            </DialogDescription>
          </DialogHeader>

          {selectedLottery?.round?.roundKey && (
            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
              <Key className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">คีย์งวด:</span>
              <span className="font-mono font-bold">{selectedLottery.round.roundKey}</span>
            </div>
          )}

          <Form {...resultForm}>
            <form
              onSubmit={resultForm.handleSubmit((data) =>
                submitResultMutation.mutate({ ...data, roundId: selectedLottery!.round!.id })
              )}
              className="space-y-4"
            >
              <div className="flex justify-end mb-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-500 hover:text-red-700 hover:bg-red-50 h-8 text-xs"
                  disabled={refundRoundMutation.isPending}
                  onClick={() => {
                    if (selectedLottery?.round?.id) {
                      if (window.confirm('ยืนยันการคืนโพย (งดผลรางวัล)?\n\nการดำเนินการนี้จะ:\n• คืนเครดิตทั้งหมดให้สมาชิก\n• ยกเลิกบิลทุกใบในงวดนี้\n• แสดงสถานะ "งดผลรางวัล"')) {
                        refundRoundMutation.mutate(selectedLottery.round.id);
                      }
                    }
                  }}
                >
                  {refundRoundMutation.isPending ? "กำลังดำเนินการ..." : (
                    <>
                      <RotateCcw className="mr-1 h-3 w-3" />
                      คืนโพย
                    </>
                  )}
                </Button>
              </div>

              <FormField
                control={resultForm.control}
                name="top3Result"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>3 ตัวบน (รางวัลที่ 1)</FormLabel>
                    <FormControl>
                      <Input
                        maxLength={3}
                        placeholder="XXX"
                        className="text-center text-2xl font-bold tracking-widest"
                        {...field}
                        data-testid="input-top3"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={resultForm.control}
                name="bottom2Result"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>2 ตัวล่าง</FormLabel>
                    <FormControl>
                      <Input
                        maxLength={2}
                        placeholder="XX"
                        className="text-center text-xl font-bold tracking-widest"
                        {...field}
                        data-testid="input-bottom2"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={resultForm.control}
                name="roundKey"
                render={({ field }) => (
                  <FormItem className="hidden">
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <DialogFooter className="flex flex-col sm:flex-row gap-2">
                <Button type="button" variant="outline" onClick={() => setIsResultOpen(false)}>
                  ยกเลิก
                </Button>
                <Button type="submit" disabled={submitResultMutation.isPending} data-testid="button-submit-result">
                  {submitResultMutation.isPending ? "กำลังประมวลผล..." : (
                    <>
                      <Check className="mr-2 h-4 w-4" />
                      บันทึกและตรวจรางวัล
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isBlockNumberOpen} onOpenChange={(open) => {
        setIsBlockNumberOpen(open);
      }}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="h-5 w-5" />
              {canEditBlockedNumbers ? "จัดการเลขปิดรับ/เลขจ่ายครึ่ง" : "ดูเลขปิดรับ/เลขจ่ายครึ่ง"} - {selectedLottery?.name}
            </DialogTitle>
            <DialogDescription>
              {canEditBlockedNumbers
                ? user?.level === "partner"
                  ? "เลขจาก Admin แก้ไข/ลบไม่ได้ — คุณเพิ่มเลขปิดรับต่อท้ายในช่อง «ที่คุณเพิ่ม» แล้วกดบันทึก"
                  : "กรอกเลขแล้วกดบันทึก เลขที่บันทึกแล้วจะแสดงด้านล่าง"
                : "แสดงรายการเลขปิดรับและเลขจ่ายครึ่งของหวยนี้"
              }
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Blocked Numbers Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Ban className="h-4 w-4 text-red-500" />
                เลขปิดรับ
                {isAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto text-xs"
                    disabled={isFetchingApi}
                    onClick={() => {
                      if (selectedLottery?.id) {
                        fetchBlockedApiMutation.mutate(selectedLottery.id);
                      }
                    }}
                  >
                    {isFetchingApi ? (
                      <>
                        <RotateCcw className="h-3 w-3 animate-spin mr-1" />
                        กำลังดึง...
                      </>
                    ) : (
                      <>
                        <Globe className="h-3 w-3 mr-1" />
                        ดึงเลขปิดรับ (API)
                      </>
                    )}
                  </Button>
                )}
              </h3>

              {/* 2 Digits */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">2 ตัวบน</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {blockedNumbers?.filter(b => b.betType === "top2" && b.userId !== user?.id).map((b) => (
                            <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                          ))}
                          {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "top2" && b.userId !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                          className="font-mono min-h-[80px]"
                          value={blockGridValues["top2"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setBlockGridValues(prev => ({ ...prev, top2: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                      className="font-mono min-h-[100px]"
                      value={blockGridValues["top2"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setBlockGridValues(prev => ({ ...prev, top2: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {blockedNumbers?.filter(b => b.betType === "top2").map((b) => (
                        <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                      ))}
                      {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "top2").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขปิดรับ</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">2 ตัวล่าง</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {blockedNumbers?.filter(b => b.betType === "bottom2" && b.userId !== user?.id).map((b) => (
                            <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                          ))}
                          {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "bottom2" && b.userId !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                          className="font-mono min-h-[80px]"
                          value={blockGridValues["bottom2"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setBlockGridValues(prev => ({ ...prev, bottom2: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                      className="font-mono min-h-[100px]"
                      value={blockGridValues["bottom2"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setBlockGridValues(prev => ({ ...prev, bottom2: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {blockedNumbers?.filter(b => b.betType === "bottom2").map((b) => (
                        <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                      ))}
                      {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "bottom2").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขปิดรับ</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 3 Digits */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">3 ตัวตรง</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {blockedNumbers?.filter(b => b.betType === "top3" && b.userId !== user?.id).map((b) => (
                            <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                          ))}
                          {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "top3" && b.userId !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                          className="font-mono min-h-[80px]"
                          value={blockGridValues["top3"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setBlockGridValues(prev => ({ ...prev, top3: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                      className="font-mono min-h-[100px]"
                      value={blockGridValues["top3"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setBlockGridValues(prev => ({ ...prev, top3: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {blockedNumbers?.filter(b => b.betType === "top3").map((b) => (
                        <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                      ))}
                      {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "top3").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขปิดรับ</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">3 ตัวโต๊ด</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {blockedNumbers?.filter(b => b.betType === "toad3" && b.userId !== user?.id).map((b) => (
                            <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                          ))}
                          {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "toad3" && b.userId !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                          className="font-mono min-h-[80px]"
                          value={blockGridValues["toad3"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setBlockGridValues(prev => ({ ...prev, toad3: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                      className="font-mono min-h-[100px]"
                      value={blockGridValues["toad3"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setBlockGridValues(prev => ({ ...prev, toad3: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {blockedNumbers?.filter(b => b.betType === "toad3").map((b) => (
                        <Badge key={b.id} variant="secondary" className="font-mono">{b.number}</Badge>
                      ))}
                      {(!blockedNumbers || blockedNumbers.filter(b => b.betType === "toad3").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขปิดรับ</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t pt-4" />

            {/* Half Payment Numbers Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Percent className="h-4 w-4 text-yellow-500" />
                เลขจ่ายครึ่ง
              </h3>

              {/* Bonus Ceiling Input */}



              {/* 2 Digits Half Pay */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">2 ตัวบน</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {halfPaymentNumbers?.filter(h => h.betType === "top2" && h.addedBy !== user?.id).map((h) => (
                            <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                          ))}
                          {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "top2" && h.addedBy !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                          className="font-mono min-h-[80px]"
                          value={halfPaymentGridValues["top2"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setHalfPaymentGridValues(prev => ({ ...prev, top2: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                      className="font-mono min-h-[100px]"
                      value={halfPaymentGridValues["top2"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setHalfPaymentGridValues(prev => ({ ...prev, top2: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {halfPaymentNumbers?.filter(h => h.betType === "top2").map((h) => (
                        <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                      ))}
                      {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "top2").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขจ่ายครึ่ง</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">2 ตัวล่าง</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {halfPaymentNumbers?.filter(h => h.betType === "bottom2" && h.addedBy !== user?.id).map((h) => (
                            <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                          ))}
                          {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "bottom2" && h.addedBy !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                          className="font-mono min-h-[80px]"
                          value={halfPaymentGridValues["bottom2"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setHalfPaymentGridValues(prev => ({ ...prev, bottom2: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 05 60..."
                      className="font-mono min-h-[100px]"
                      value={halfPaymentGridValues["bottom2"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setHalfPaymentGridValues(prev => ({ ...prev, bottom2: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {halfPaymentNumbers?.filter(h => h.betType === "bottom2").map((h) => (
                        <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                      ))}
                      {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "bottom2").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขจ่ายครึ่ง</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 3 Digits Half Pay */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">3 ตัวตรง</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {halfPaymentNumbers?.filter(h => h.betType === "top3" && h.addedBy !== user?.id).map((h) => (
                            <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                          ))}
                          {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "top3" && h.addedBy !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                          className="font-mono min-h-[80px]"
                          value={halfPaymentGridValues["top3"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setHalfPaymentGridValues(prev => ({ ...prev, top3: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                      className="font-mono min-h-[100px]"
                      value={halfPaymentGridValues["top3"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setHalfPaymentGridValues(prev => ({ ...prev, top3: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {halfPaymentNumbers?.filter(h => h.betType === "top3").map((h) => (
                        <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                      ))}
                      {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "top3").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขจ่ายครึ่ง</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">3 ตัวโต๊ด</label>
                  {canEditBlockedNumbers && user?.level === "partner" ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">จาก Admin (แก้ไขไม่ได้)</span>
                        <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                          {halfPaymentNumbers?.filter(h => h.betType === "toad3" && h.addedBy !== user?.id).map((h) => (
                            <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                          ))}
                          {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "toad3" && h.addedBy !== user?.id).length === 0) && (
                            <span className="text-xs text-muted-foreground">ไม่มี</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs text-muted-foreground">ที่คุณเพิ่ม</span>
                        <Textarea
                          placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                          className="font-mono min-h-[80px]"
                          value={halfPaymentGridValues["toad3"] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                            setHalfPaymentGridValues(prev => ({ ...prev, toad3: val }));
                          }}
                        />
                      </div>
                    </>
                  ) : canEditBlockedNumbers ? (
                    <Textarea
                      placeholder="พิมพ์เลขคั่นด้วยเว้นวรรค เช่น 123 456..."
                      className="font-mono min-h-[100px]"
                      value={halfPaymentGridValues["toad3"] || ""}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[\n\r,]/g, " ").replace(/[^0-9 ]/g, "").replace(/\s+/g, " ");
                        setHalfPaymentGridValues(prev => ({ ...prev, toad3: val }));
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap gap-1 min-h-[24px] p-2 border rounded-md bg-muted/50">
                      {halfPaymentNumbers?.filter(h => h.betType === "toad3").map((h) => (
                        <Badge key={h.id} variant="outline" className="font-mono text-yellow-600 border-yellow-400">{h.number}</Badge>
                      ))}
                      {(!halfPaymentNumbers || halfPaymentNumbers.filter(h => h.betType === "toad3").length === 0) && (
                        <span className="text-xs text-muted-foreground">ไม่มีเลขจ่ายครึ่ง</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {(isSyncing || isHalfPaymentSyncing) && (
              <div className="flex items-center justify-center gap-2 text-sm text-primary animate-pulse">
                <Clock className="w-4 h-4" /> กำลังบันทึกข้อมูล...
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBlockNumberOpen(false)}>
              ปิดหน้าต่าง
            </Button>
            {canEditBlockedNumbers && (
              <Button
                onClick={saveAllNumbers}
                disabled={isSyncing || isHalfPaymentSyncing}
              >
                {(isSyncing || isHalfPaymentSyncing) ? "กำลังบันทึก..." : "บันทึกทั้งหมด"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Summary Dialog - Real-time results */}
      <Dialog open={isSummaryOpen} onOpenChange={(open) => {
        setIsSummaryOpen(open);
        if (!open) setSummaryRoundId(null);
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              สรุปผลการตรวจบิล Real-time
            </DialogTitle>
            <DialogDescription>
              {roundSummary?.lottery?.name} - งวด {roundSummary?.round?.roundDate}
            </DialogDescription>
          </DialogHeader>

          {isSummaryLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : roundSummary ? (
            <div className="space-y-6">
              {/* Results Display */}
              <div className="flex justify-center gap-4 p-4 bg-muted rounded-lg">
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">3 ตัวบน</p>
                  <p className="text-3xl font-mono font-bold text-primary" data-testid="text-result-top3">
                    {roundSummary.round.top3Result}
                  </p>
                </div>
                <Separator orientation="vertical" className="h-16" />
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">2 ตัวบน</p>
                  <p className="text-3xl font-mono font-bold text-primary" data-testid="text-result-top2">
                    {roundSummary.round.top2Result}
                  </p>
                </div>
                <Separator orientation="vertical" className="h-16" />
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">2 ตัวล่าง</p>
                  <p className="text-3xl font-mono font-bold text-primary" data-testid="text-result-bottom2">
                    {roundSummary.round.bottom2Result}
                  </p>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">บิลทั้งหมด</p>
                  <p className="text-2xl font-bold" data-testid="text-total-bets">
                    {roundSummary.summary.totalBets}
                  </p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">ยอดเดิมพันรวม</p>
                  <p className="text-2xl font-bold text-blue-600" data-testid="text-total-amount">
                    {parseFloat(roundSummary.summary.totalAmount).toLocaleString()}
                  </p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">ยอดจ่ายรางวัล</p>
                  <p className="text-2xl font-bold text-red-600" data-testid="text-total-win">
                    {parseFloat(roundSummary.summary.totalWinAmount).toLocaleString()}
                  </p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">กำไร/ขาดทุน</p>
                  <p className={`text-2xl font-bold ${parseFloat(roundSummary.summary.profit) >= 0 ? 'text-green-600' : 'text-red-600'}`} data-testid="text-profit">
                    {parseFloat(roundSummary.summary.profit) >= 0 ? '+' : ''}{parseFloat(roundSummary.summary.profit).toLocaleString()}
                  </p>
                </Card>
              </div>

              {/* Winners/Losers Stats */}
              <div className="grid grid-cols-3 gap-3">
                <Card className="p-3 bg-green-50 dark:bg-green-950/30">
                  <p className="text-xs text-muted-foreground">บิลถูกรางวัล</p>
                  <p className="text-xl font-bold text-green-600" data-testid="text-winners">
                    {roundSummary.summary.winnersCount}
                  </p>
                </Card>
                <Card className="p-3 bg-red-50 dark:bg-red-950/30">
                  <p className="text-xs text-muted-foreground">บิลไม่ถูก</p>
                  <p className="text-xl font-bold text-red-600" data-testid="text-losers">
                    {roundSummary.summary.losersCount}
                  </p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">รอผล</p>
                  <p className="text-xl font-bold text-muted-foreground" data-testid="text-pending">
                    {roundSummary.summary.pendingCount}
                  </p>
                </Card>
              </div>

              {/* Bet Type Statistics */}
              <div>
                <p className="font-medium mb-2">สถิติตามประเภท</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ประเภท</TableHead>
                      <TableHead className="text-right">จำนวน</TableHead>
                      <TableHead className="text-right">ยอดเดิมพัน</TableHead>
                      <TableHead className="text-right">ถูกรางวัล</TableHead>
                      <TableHead className="text-right">จ่ายรางวัล</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(roundSummary.betTypeStats).map(([type, stats]) => (
                      <TableRow key={type}>
                        <TableCell>{BET_TYPES.find(t => t.value === type)?.label || type}</TableCell>
                        <TableCell className="text-right">{stats.count}</TableCell>
                        <TableCell className="text-right">{stats.amount.toLocaleString()}</TableCell>
                        <TableCell className="text-right text-green-600 font-medium">{stats.winners}</TableCell>
                        <TableCell className="text-right text-red-600">{stats.winAmount.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Winning Bets List */}
              {roundSummary.winningBets.length > 0 && (
                <div>
                  <p className="font-medium mb-2 flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-yellow-500" />
                    รายการถูกรางวัล ({roundSummary.winningBets.length} รายการ)
                  </p>
                  <div className="max-h-48 overflow-y-auto border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>สมาชิก</TableHead>
                          <TableHead>ประเภท</TableHead>
                          <TableHead className="font-mono">เลข</TableHead>
                          <TableHead className="text-right">เดิมพัน</TableHead>
                          <TableHead className="text-right">ได้รับ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {roundSummary.winningBets.map((bet, index) => (
                          <TableRow key={index}>
                            <TableCell>{bet.memberUsername}</TableCell>
                            <TableCell>{BET_TYPES.find(t => t.value === bet.betType)?.label || bet.betType}</TableCell>
                            <TableCell className="font-mono font-bold">{bet.number}</TableCell>
                            <TableCell className="text-right">{parseFloat(bet.amount).toLocaleString()}</TableCell>
                            <TableCell className="text-right text-green-600 font-bold">
                              +{parseFloat(bet.winAmount).toLocaleString()}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">ไม่พบข้อมูล</p>
          )}

          <DialogFooter>
            <Button onClick={() => setIsSummaryOpen(false)} data-testid="button-close-summary">
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
