import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  XCircle,
  HourglassIcon,
  ReceiptText,
  X,
  Copy,
  Check,
  Ban,
  Search,
  Ticket,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { BET_TYPE_NAMES, type Bet, type BetItem, type Lottery, type LotteryGroup } from "@shared/schema";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { LotteryFlag } from "@/components/lottery/LotteryIdentity";
import { useAuth } from "@/hooks/useAuth";

interface BetWithItems extends Bet {
  items: BetItem[];
  lottery: { id: string; name: string; closeTime: string };
  round: { roundDate: string; resultAnnounced: boolean; isOpen: boolean; roundName: string };
}

interface HalfPaymentNumber {
  id: string;
  lotteryId: string;
  betType: string;
  number: string;
}

type BillFilter = "all" | "won" | "lost" | "pending" | "cancelled";
const ITEMS_PER_PAGE = 20;

// Status Badge
function StatusBadge({ bet }: { bet: any }) {
  if (bet.status === "cancelled" && bet.cancellerLevel && bet.cancellerLevel !== "member") {
    const isSystemOrAdmin = bet.cancellerLevel === "admin" || bet.cancellerLevel === "system";
    const msg = isSystemOrAdmin ? "ผู้ดูแลระบบ" : "หัวสาย";
    
    return (
      <Badge className="bg-red-600 hover:bg-red-700 inline-flex items-center gap-1 shadow-sm text-[11px] whitespace-nowrap w-fit">
        <span className="text-[10px]">🚫</span> ถูกยกเลิก: {msg}
      </Badge>
    );
  }

  const config = {
    won: { label: "ถูกรางวัล", className: "bg-emerald-500" },
    lost: { label: "ไม่ถูก", className: "bg-muted text-muted-foreground" },
    cancelled: { label: "ยกเลิก", className: "bg-red-500/80" },
    pending: { label: "รอผล", className: "bg-blue-500" },
  };
  const { label, className } = config[bet.status as keyof typeof config] || config.pending;
  return <Badge className={cn("text-xs whitespace-nowrap w-fit", className)}>{label}</Badge>;
}

// Stat Card  
function StatCard({ label, value, icon: Icon, variant = "default" }: {
  label: string; value: string | number; icon: React.ElementType; variant?: "default" | "success" | "danger" | "info";
}) {
  const bgClass = {
    default: "bg-card border-border",
    success: "bg-gradient-to-br from-emerald-500 to-green-600",
    danger: "bg-gradient-to-br from-red-500 to-rose-600",
    info: "bg-gradient-to-br from-blue-500 to-indigo-600",
  }[variant];

  return (
    <Card className={cn("overflow-hidden border shadow-sm", bgClass, variant === "default" ? "text-foreground" : "text-white border-0")}>
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className={cn("text-xs", variant === "default" ? "text-muted-foreground" : "text-white/80")}>{label}</p>
          <p className={cn("text-xl font-bold", variant === "default" ? "text-foreground" : "text-white")}>{value}</p>
        </div>
        <div className={cn("w-10 h-10 rounded-full flex items-center justify-center", variant === "default" ? "bg-muted" : "bg-white/20")}>
          <Icon className={cn("w-5 h-5", variant === "default" ? "text-muted-foreground" : "text-white")} />
        </div>
      </CardContent>
    </Card>
  );
}


// Filter Button
function FilterBtn({ active, onClick, icon: Icon, label, count, activeColor }: {
  active: boolean; onClick: () => void; icon: React.ElementType; label: string; count: number; activeColor?: string;
}) {
  return (
    <Button variant={active ? "default" : "outline"} onClick={onClick} className={cn("gap-1.5", active && activeColor)} size="sm">
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{label}</span>
      <Badge variant="secondary" className="text-xs ml-1">{count}</Badge>
    </Button>
  );
}

export default function BetHistory() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<string>("today");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [page, setPage] = useState(1);
  const [selectedBet, setSelectedBet] = useState<BetWithItems | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [billFilter, setBillFilter] = useState<BillFilter>("all");
  const [selectedLotteryId, setSelectedLotteryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cancelBetId, setCancelBetId] = useState<string | null>(null);
  const [copiedWinId, setCopiedWinId] = useState<string | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [loadingCopyId, setLoadingCopyId] = useState<string | null>(null);

  const handleViewDetail = async (bet: BetWithItems) => {
    setLoadingDetailId(bet.id);
    try {
      const res = await fetch(`/api/all-bills/${bet.id}`);
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายละเอียดบิลได้");
      const data = await res.json();
      setSelectedBet(data);
      setIsDetailOpen(true);
    } catch (err: any) {
      toast({
        title: "เกิดข้อผิดพลาด",
        description: err.message || "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้",
        variant: "destructive"
      });
    } finally {
      setLoadingDetailId(null);
    }
  };

  const { data: bets, isLoading } = useQuery<BetWithItems[]>({
    queryKey: ["/api/bets/history", dateRange, selectedDate ? format(selectedDate, "yyyy-MM-dd") : ""],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (dateRange) params.append("dateRange", dateRange);
      if (dateRange === "custom" && selectedDate) {
        params.append("customDate", format(selectedDate, "yyyy-MM-dd"));
      }
      const res = await fetch(`/api/bets/history?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch history");
      return res.json();
    }
  });

  const { data: blockedForBetting } = useQuery<{ halfPaymentNumbers: HalfPaymentNumber[] }>({
    queryKey: [`/api/blocked-for-betting/${selectedBet?.lottery?.id}`, selectedBet?.roundId],
    queryFn: async () => {
      const res = await fetch(`/api/blocked-for-betting/${selectedBet?.lottery?.id}?roundId=${selectedBet?.roundId || ''}`, { credentials: "include" });
      return res.json();
    },
    enabled: !!selectedBet?.lottery?.id && isDetailOpen,
  });
  const halfPaymentNumbers = blockedForBetting?.halfPaymentNumbers;

  const cancelBetMutation = useMutation({
    mutationFn: async (betId: string) => (await apiRequest("DELETE", `/api/bets/${betId}`)).json(),
    onSuccess: (data) => {
      const amount = data?.refundedAmount != null ? Number(data.refundedAmount) : 0;
      toast({ title: "ยกเลิกบิลสำเร็จ", description: `คืนเครดิต ${formatNumber(amount)} บาท` });
      queryClient.invalidateQueries({ queryKey: ["/api/bets/history"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bets/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setCancelBetId(null);
    },
    onError: (error: any) => {
      toast({ title: "ไม่สามารถยกเลิกบิลได้", description: error.message, variant: "destructive" });
      setCancelBetId(null);
    },
  });

  const formatNumber = (num: number | string) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(num));

  const getLotteryAbbr = (name: string): string => {
    if (!name) return "";
    let cleanName = name.replace(/^หวย/, "").trim();

    const exactMap: Record<string, string> = {
      "รัฐบาลไทย": "รบ",
      "รัฐบาล": "รบ",
      "ออมสิน": "อส",
      "ธ.ก.ส.": "ธกส",
      "ธกส": "ธกส",
      "ลาว": "ล",
      "ลาวพัฒนา": "ลพ",
      "ลาวสตาร์": "ลสต",
      "ลาวสามัคคี": "ลสม",
      "ฮานอย": "ฮน",
      "ฮานอยปกติ": "ฮน",
      "ฮานอยพิเศษ": "ฮนพ",
      "ฮานอย VIP": "ฮนV",
      "ฮานอยวีไอพี": "ฮนV",
      "ฮานอย HD": "ฮนHD",
      "นิเคอิ": "นค",
      "นิเคอิเช้า": "นคช",
      "นิเคอิบ่าย": "นคบ",
      "ฮั่งเส็ง": "ฮส",
      "ฮั่งเส็งเช้า": "ฮสช",
      "ฮั่งเส็งบ่าย": "ฮสบ",
      "จีนเช้า": "จช",
      "จีนบ่าย": "จบ",
      "ดาวโจนส์": "ดจ",
      "สิงคโปร์": "สป",
      "ไต้หวัน": "ตห",
      "เกาหลี": "กล",
      "อินเดีย": "อด",
      "อียิปต์": "อย",
      "รัสเซีย": "รซ",
      "เยอรมัน": "ยม",
      "อังกฤษ": "อก",
    };

    if (exactMap[cleanName]) return exactMap[cleanName];

    let abbr = cleanName;
    abbr = abbr.replace(/ฮานอย/g, "ฮน");
    abbr = abbr.replace(/ลาว/g, "ล");
    abbr = abbr.replace(/นิเคอิ/g, "นค");
    abbr = abbr.replace(/ฮั่งเส็ง/g, "ฮส");
    abbr = abbr.replace(/ดาวโจนส์/g, "ดจ");
    abbr = abbr.replace(/สิงคโปร์/g, "สป");
    abbr = abbr.replace(/ไต้หวัน/g, "ตห");
    abbr = abbr.replace(/เกาหลี/g, "กล");
    abbr = abbr.replace(/อินเดีย/g, "อด");
    abbr = abbr.replace(/อียิปต์/g, "อย");
    abbr = abbr.replace(/รัสเซีย/g, "รซ");
    abbr = abbr.replace(/เยอรมัน/g, "ยม");
    abbr = abbr.replace(/อังกฤษ/g, "อก");
    abbr = abbr.replace(/จีน/g, "จ");
    abbr = abbr.replace(/ไทย/g, "ท");

    abbr = abbr.replace(/พิเศษ/g, "พ");
    abbr = abbr.replace(/พัฒนา/g, "พฒ");
    abbr = abbr.replace(/วีไอพี/gi, "V");
    abbr = abbr.replace(/VIP/gi, "V");
    abbr = abbr.replace(/สตาร์/g, "สต");
    abbr = abbr.replace(/สามัคคี/g, "สม");
    abbr = abbr.replace(/เช้า/g, "ช");
    abbr = abbr.replace(/บ่าย/g, "บ");
    abbr = abbr.replace(/เย็น/g, "ย");
    abbr = abbr.replace(/ปกติ/g, "");

    abbr = abbr.replace(/\s+/g, "").trim();
    return abbr || cleanName;
  };

  const handleCopyWinAmount = async (bet: BetWithItems) => {
    setLoadingCopyId(bet.id);
    try {
      let winItemsText = '';
      let betDetails = bet;
      if (!bet.items || bet.items.length === 0) {
        const res = await fetch(`/api/all-bills/${bet.id}`);
        if (!res.ok) throw new Error();
        betDetails = await res.json();
      }

      if (betDetails.items && betDetails.items.length > 0) {
        const winItems = betDetails.items.filter(item => item.status === 'won');
        winItemsText = winItems.map(item => {
          const typeName = BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType;
          return `[ เลข ${item.number} ] ${typeName} +${new Intl.NumberFormat("th-TH").format(Number(item.winAmount))}`;
        }).join('\n');
      }
      
      const abbreviatedName = getLotteryAbbr(betDetails.lottery?.name || '');
      const msg = `🎉ถูกรางวัล (${abbreviatedName})\n${winItemsText}\n\n✅ยอดรวม +${new Intl.NumberFormat("th-TH").format(Number(betDetails.totalWin))}`;
      await navigator.clipboard.writeText(msg);
      setCopiedWinId(bet.id);
      toast({ title: "คัดลอกแล้ว" });
      setTimeout(() => setCopiedWinId(null), 2000);
    } catch { 
      toast({ title: "ไม่สามารถคัดลอกได้", variant: "destructive" }); 
    } finally {
      setLoadingCopyId(null);
    }
  };

  const uniqueLotteries = useMemo(() => bets?.reduce((acc, bet) => {
    if (bet.lottery && !acc.find(l => l.id === bet.lottery.id)) acc.push({ id: bet.lottery.id, name: bet.lottery.name });
    return acc;
  }, [] as { id: string; name: string }[]) || [], [bets]);

  const filterByDate = (bet: BetWithItems) => {
    // 1. ถ้าบิลยังรอผล (pending) ให้รอดผ่านตัวกรองวันที่ไปเลย (ให้แสดงทุกวันจนกว่าจะออกผล)
    if (bet.status === "pending") return true;

    // 2. ถ้าออกผลแล้ว ให้ใช้วันที่ของงวด (roundDate) ในการกรอง ถ้าไม่มีให้ใช้วันที่แทง (createdAt)
    const targetDateStr = bet.round?.roundDate || bet.createdAt;
    if (!targetDateStr) return true;
    
    const targetDate = new Date(targetDateStr);

    // [NEW] ย้ายวันที่สำหรับหวยที่ออกหลังเที่ยงคืน (บัญชีวันถัดไป)
    // ตามกฎที่ระบบใช้: ถ้าปิดรับก่อน 04:00 น. ให้ถือเป็นยอดของวันถัดไป
    const closeTime = bet.lottery?.closeTime || "23:59";
    if (closeTime < "04:00") {
      targetDate.setDate(targetDate.getDate() + 1);
    }

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    const weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - today.getDay());
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    switch (dateRange) {
      case "today": return targetDate >= today;
      case "yesterday": return targetDate >= yesterday && targetDate < today;
      case "week": return targetDate >= weekStart;
      case "month": return targetDate >= monthStart;
      case "custom":
        if (selectedDate) {
          const start = new Date(selectedDate); start.setHours(0, 0, 0, 0);
          const end = new Date(start); end.setDate(end.getDate() + 1);
          return targetDate >= start && targetDate < end;
        }
        return true;
      default: return true;
    }
  };

  const { filteredBets, paginatedBets, totalPages, filterCounts, summary } = useMemo(() => {
    if (!bets) return { filteredBets: [], paginatedBets: [], totalPages: 1, filterCounts: { all: 0, won: 0, lost: 0, pending: 0, cancelled: 0 }, summary: { totalBets: 0, totalAmount: 0, totalWin: 0, profit: 0 } };

    let filtered = bets.filter(bet => {
      if (!filterByDate(bet)) return false;
      if (billFilter !== "all" && bet.status !== billFilter) return false;
      if (selectedLotteryId !== "all" && bet.lottery?.id !== selectedLotteryId) return false;
      if (searchQuery && !bet.lottery?.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());

    const dateFiltered = bets.filter(filterByDate);
    const lotteryFiltered = dateFiltered.filter(b => selectedLotteryId === "all" || b.lottery?.id === selectedLotteryId);
    const counts = {
      all: lotteryFiltered.length,
      won: lotteryFiltered.filter(b => b.status === "won").length,
      lost: lotteryFiltered.filter(b => b.status === "lost").length,
      pending: lotteryFiltered.filter(b => b.status === "pending").length,
      cancelled: lotteryFiltered.filter(b => b.status === "cancelled").length,
    };

    const activeBets = filtered.filter(b => b.status !== "cancelled");
    const summaryData = {
      totalBets: activeBets.length,
      totalAmount: activeBets.reduce((sum, b) => sum + parseFloat(b.totalAmount || "0"), 0),
      totalWin: activeBets.reduce((sum, b) => sum + parseFloat(b.totalWin || "0"), 0),
      profit: 0,
    };
    summaryData.profit = summaryData.totalWin - summaryData.totalAmount;

    const total = Math.ceil(filtered.length / ITEMS_PER_PAGE);
    const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

    return { filteredBets: filtered, paginatedBets: paginated, totalPages: total || 1, filterCounts: counts, summary: summaryData };
  }, [bets, dateRange, selectedDate, billFilter, selectedLotteryId, searchQuery, page]);

  const handleFilterChange = (f: BillFilter) => { setBillFilter(f); setPage(1); };

  const groupedBets = useMemo(() => {
    const groups: { key: string, lotteryName: string, roundStr: string, bets: BetWithItems[] }[] = [];
    const map = new Map<string, typeof groups[0]>();
    paginatedBets.forEach(bet => {
      const roundStr = bet.round?.roundDate ? format(new Date(bet.round.roundDate), "dd/MM/yy") : "-";
      const key = `${bet.lottery?.id || 'unknown'}-${roundStr}`;
      if (!map.has(key)) {
        const newGroup = { key, lotteryName: bet.lottery?.name || "ไม่ทราบ", roundStr, bets: [] };
        map.set(key, newGroup);
        groups.push(newGroup);
      }
      map.get(key)!.bets.push(bet);
    });
    return groups;
  }, [paginatedBets]);

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">รายการบิล</h1>
        <p className="text-sm text-muted-foreground">ดูประวัติและผลการแทงหวย</p>
      </div>

      {/* Stats */}
      {user?.level !== "member" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="จำนวนบิล" value={summary.totalBets} icon={ReceiptText} />
          <StatCard label="ยอดแทงรวม" value={formatNumber(summary.totalAmount)} icon={Ticket} />
          <StatCard label="ยอดถูกรางวัล" value={formatNumber(summary.totalWin)} icon={TrendingUp} variant="success" />
          <StatCard label="กำไร/ขาดทุน" value={formatNumber(summary.profit)} icon={summary.profit >= 0 ? TrendingUp : TrendingDown} variant={summary.profit >= 0 ? "success" : "danger"} />
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="ค้นหาหวย..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }} className="pl-9" />
            </div>
            <Select value={selectedLotteryId} onValueChange={(v) => { setSelectedLotteryId(v); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="เลือกหวย" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ทุกหวย</SelectItem>
                {uniqueLotteries.map(l => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={dateRange} onValueChange={(v) => { setDateRange(v); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="ช่วงเวลา" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="today">วันนี้</SelectItem>
                <SelectItem value="yesterday">เมื่อวาน</SelectItem>
                <SelectItem value="week">สัปดาห์นี้</SelectItem>
                <SelectItem value="month">เดือนนี้</SelectItem>
                <SelectItem value="custom">เลือกวัน</SelectItem>
              </SelectContent>
            </Select>
            {dateRange === "custom" && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm"><CalendarIcon className="mr-2 h-4 w-4" />{selectedDate ? format(selectedDate, "d MMM", { locale: th }) : "เลือก"}</Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={selectedDate} onSelect={(d) => { setSelectedDate(d); setPage(1); }} locale={th} /></PopoverContent>
              </Popover>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <FilterBtn active={billFilter === "all"} onClick={() => handleFilterChange("all")} icon={ReceiptText} label="ทั้งหมด" count={filterCounts.all} />
            <FilterBtn active={billFilter === "won"} onClick={() => handleFilterChange("won")} icon={CheckCircle} label="ถูกรางวัล" count={filterCounts.won} activeColor="bg-emerald-600 hover:bg-emerald-700" />
            <FilterBtn active={billFilter === "lost"} onClick={() => handleFilterChange("lost")} icon={XCircle} label="ไม่ถูก" count={filterCounts.lost} activeColor="bg-muted hover:bg-muted text-muted-foreground" />
            <FilterBtn active={billFilter === "pending"} onClick={() => handleFilterChange("pending")} icon={HourglassIcon} label="รอผล" count={filterCounts.pending} activeColor="bg-blue-600 hover:bg-blue-700" />
            <FilterBtn active={billFilter === "cancelled"} onClick={() => handleFilterChange("cancelled")} icon={Ban} label="ยกเลิก" count={filterCounts.cancelled} activeColor="bg-red-600 hover:bg-red-700" />
          </div>
        </CardContent>
      </Card>

      {/* Grouped Tables */}
      <div className="space-y-4">
        {isLoading ? (
          <Card><CardContent className="p-4 space-y-3">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}</CardContent></Card>
        ) : groupedBets.length > 0 ? (
          <>
            {groupedBets.map((group) => (
              <div key={group.key} className="overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm">
                <div className="bg-muted/80 dark:bg-muted/30 px-4 py-3 flex items-center justify-between border-b">
                  <div className="flex items-center gap-2.5">
                    <div className="w-5 h-3.5 rounded overflow-hidden shrink-0 shadow-sm"><LotteryFlag name={group.lotteryName} size="sm" /></div>
                    <span className="font-bold text-sm">{group.lotteryName} • งวด {group.roundStr}</span>
                  </div>
                  <Badge variant="secondary" className="text-xs bg-background/50">{group.bets.length} บิล</Badge>
                </div>
                <div className="overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent border-b-0">
                        <TableHead className="w-[120px] px-4 py-2.5 text-xs text-muted-foreground font-medium">วันที่แทง</TableHead>
                        <TableHead className="text-right px-3 py-2.5 text-xs text-muted-foreground font-medium">ยอดแทง</TableHead>
                        <TableHead className="text-right px-3 py-2.5 text-xs text-muted-foreground font-medium">ค่าคอม</TableHead>
                        <TableHead className="text-right px-3 py-2.5 text-xs text-muted-foreground font-medium">รวม</TableHead>
                        <TableHead className="text-right px-3 py-2.5 text-xs text-muted-foreground font-medium">ถูกรางวัล</TableHead>
                        <TableHead className="text-right px-3 py-2.5 text-xs text-muted-foreground font-medium">สรุป</TableHead>
                        <TableHead className="text-center px-3 py-2.5 text-xs text-muted-foreground font-medium">สถานะ</TableHead>
                        <TableHead className="px-3 py-2.5 text-xs text-muted-foreground font-medium">โน๊ต</TableHead>
                        <TableHead className="w-[80px] px-3 py-2.5 border-l"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.bets.map((bet) => {
                        const netAmount = parseFloat(bet.totalAmount || "0") - parseFloat(bet.totalCommission || "0");
                        const profit = parseFloat(bet.totalWin || "0") - netAmount;
                        return (
                          <TableRow key={bet.id} className={cn("group hover:bg-muted/50 transition-colors text-xs border-t border-border/50", bet.status === "cancelled" && "opacity-60", bet.status === "won" && "bg-emerald-500/10 dark:bg-emerald-500/10")}>
                            <TableCell className="px-4 py-3 whitespace-nowrap text-muted-foreground">{format(new Date(bet.createdAt!), "dd/MM/yy HH:mm")}</TableCell>
                            <TableCell className="text-right px-3 py-3 font-bold">{formatNumber(bet.totalAmount)}</TableCell>
                            <TableCell className="text-right px-3 py-3 text-muted-foreground">{formatNumber(bet.totalCommission || 0)}</TableCell>
                            <TableCell className="text-right px-3 py-3 font-bold text-cyan-600 dark:text-cyan-400">{formatNumber(netAmount)}</TableCell>
                            <TableCell className="text-right px-3 py-3">
                              {bet.status === "won" ? (
                                <div className="flex items-center justify-end gap-1">
                                  <span className="font-bold text-emerald-600">+{formatNumber(bet.totalWin)}</span>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-6 w-6" 
                                        onClick={() => handleCopyWinAmount(bet)}
                                        disabled={loadingCopyId !== null}
                                      >
                                        {loadingCopyId === bet.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                                        ) : copiedWinId === bet.id ? (
                                          <Check className="h-3 w-3 text-emerald-500" />
                                        ) : (
                                          <Copy className="h-3 w-3" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>คัดลอก</TooltipContent>
                                  </Tooltip>
                                </div>
                              ) : <span className="text-muted-foreground">-</span>}
                            </TableCell>
                            <TableCell className={cn("text-right px-3 py-3 font-bold", profit > 0 ? "text-emerald-600" : profit < 0 ? "text-red-500" : "text-muted-foreground")}>
                              {formatNumber(profit)}
                            </TableCell>
                            <TableCell className="text-center px-3 py-3"><StatusBadge bet={bet} /></TableCell>
                            <TableCell className="px-3 py-3">
                              {bet.note ? (
                                <div className="flex items-center gap-1">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="text-muted-foreground truncate max-w-[100px] cursor-help">{bet.note}</span>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-[300px]">
                                      <p className="whitespace-pre-wrap">{bet.note}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 shrink-0"
                                        onClick={async () => {
                                          try {
                                            await navigator.clipboard.writeText(bet.note || "");
                                            setCopiedNoteId(bet.id);
                                            toast({ title: "คัดลอกโน๊ตแล้ว" });
                                            setTimeout(() => setCopiedNoteId(null), 2000);
                                          } catch {
                                            toast({ title: "ไม่สามารถคัดลอกได้", variant: "destructive" });
                                          }
                                        }}
                                      >
                                        {copiedNoteId === bet.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>คัดลอกโน๊ต</TooltipContent>
                                  </Tooltip>
                                </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                              <TableCell className="px-3 py-3 border-l">
                                <div className="flex items-center justify-center gap-1">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-7 w-7" 
                                        onClick={() => handleViewDetail(bet)}
                                        disabled={loadingDetailId !== null}
                                      >
                                        {loadingDetailId === bet.id ? (
                                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                                        ) : (
                                          <Eye className="h-4 w-4 text-muted-foreground" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>ดูรายละเอียด</TooltipContent>
                                  </Tooltip>
                                  {bet.status === "pending" && bet.round?.isOpen && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => setCancelBetId(bet.id)}><X className="h-4 w-4" /></Button>
                                      </TooltipTrigger>
                                      <TooltipContent>ยกเลิก</TooltipContent>
                                    </Tooltip>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ))}

            {/* Pagination Container */}
            <div className="flex items-center justify-between px-4 py-3 bg-card rounded-lg border shadow-sm mt-4">
              <p className="text-xs text-muted-foreground">แสดง {(page - 1) * ITEMS_PER_PAGE + 1}-{Math.min(page * ITEMS_PER_PAGE, filteredBets.length)} / {filteredBets.length}</p>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
                <span className="text-sm font-medium px-2">{page} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </>
        ) : (
          <Card>
            <CardContent className="py-16 text-center p-0">
              <ReceiptText className="mx-auto h-12 w-12 text-muted-foreground/30 mb-4 mt-8" />
              <p className="text-muted-foreground mb-8">ไม่พบรายการบิล</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-8 h-6 rounded overflow-hidden"><LotteryFlag name={selectedBet?.lottery?.name || ""} size="md" /></div>
              {selectedBet?.lottery?.name}
              <StatusBadge bet={selectedBet || { status: "pending" }} />
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            {selectedBet && (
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
                  let totalNet = 0;
                  let totalWinAmount = 0;
                  let totalProfit = 0;

                  // Build all rows
                  const tableRows = [...selectedBet.items].sort((a, b) => {
                    if (a.status === 'won' && b.status !== 'won') return -1;
                    if (a.status !== 'won' && b.status === 'won') return 1;
                    return 0;
                  }).map((item, idx) => {
                    const amount = parseFloat(item.amount || "0");
                    const payRate = parseFloat(item.payRate || "0");
                    const commRate = parseFloat(item.commissionRate || "0");
                    const winAmount = parseFloat(item.winAmount || "0");
                    const isCancelled = item.status === "cancelled";
                    const isWon = item.status === "won";

                    const discount = isCancelled ? 0 : (amount * commRate / 100);
                    const net = amount - discount;
                    const rowWin = isCancelled ? 0 : winAmount;
                    const rowSummary = isCancelled ? 0 : (rowWin - net);

                    if (!isCancelled) {
                      totalBet += amount;
                      totalDiscount += discount;
                      totalNet += net;
                      totalWinAmount += rowWin;
                      totalProfit += rowSummary;
                    }

                    return {
                      idx,
                      type: typeLabels[item.betType] || item.betType,
                      number: item.number,
                      amount,
                      discount,
                      net,
                      pay: payRate,
                      rowWin,
                      rowSummary,
                      isCancelled,
                      isWon,
                      status: item.status
                    };
                  });

                  return (
                    <>
                      <div className="rounded-lg border overflow-hidden">
                        <table className="w-full text-[12px]">
                          <thead className="bg-amber-400 dark:bg-amber-500">
                            <tr>
                              <th className="py-2 px-2 text-left font-medium text-black">ประเภท</th>
                              <th className="py-2 px-1 text-center font-medium text-black">เลข</th>
                              <th className="py-2 px-2 text-right font-medium text-black">ยอด</th>
                              <th className="py-2 px-2 text-right font-medium text-black">คอม</th>
                              <th className="py-2 px-2 text-right font-medium text-black">สุทธิ</th>
                              <th className="py-2 px-2 text-right font-medium text-green-900">จ่าย</th>
                              <th className="py-2 px-2 text-right font-medium text-red-700">ถูกรางวัล</th>
                              <th className="py-2 px-2 text-right font-medium text-purple-800">สรุป</th>
                              <th className="py-2 px-2 text-center font-medium text-black">สถานะ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tableRows.map((row) => (
                              <tr
                                key={row.idx}
                                className={cn(
                                  "border-b last:border-0",
                                  row.isCancelled && "bg-red-100 dark:bg-red-900/40",
                                  row.isWon && "bg-emerald-500/20"
                                )}
                              >
                                <td className={`py-1.5 px-2 ${row.isCancelled ? "text-destructive" : ""}`}>
                                  {row.type}
                                </td>
                                <td className={cn(
                                  "py-1.5 px-1 text-center font-bold",
                                  row.isWon && "text-emerald-700 dark:text-emerald-400",
                                  row.isCancelled && "text-destructive"
                                )}>
                                  {row.number}
                                </td>
                                <td className={`py-1.5 px-2 text-right ${row.isCancelled ? "text-destructive" : ""}`}>
                                  {formatNumber(row.amount)}
                                </td>
                                <td className={`py-1.5 px-2 text-right ${row.isCancelled ? "text-destructive" : "text-cyan-600 dark:text-cyan-400"}`}>
                                  {formatNumber(row.discount)}
                                </td>
                                <td className={`py-1.5 px-2 text-right ${row.isCancelled ? "text-destructive" : ""}`}>
                                  {formatNumber(row.net)}
                                </td>
                                <td className={`py-1.5 px-2 text-right ${row.isCancelled ? "text-destructive" : "text-muted-foreground"}`}>
                                  {formatNumber(row.pay)}
                                </td>
                                <td className={cn(
                                  "py-1.5 px-2 text-right font-bold",
                                  row.rowWin > 0 ? "text-red-500" : "text-muted-foreground/50",
                                  row.isCancelled && "text-destructive"
                                )}>
                                  {formatNumber(row.rowWin)}
                                </td>
                                <td className={cn(
                                  "py-1.5 px-2 text-right font-bold",
                                  row.rowSummary > 0 ? "text-emerald-600" : row.rowSummary < 0 ? "text-red-500" : "text-muted-foreground/50",
                                  row.isCancelled && "text-destructive"
                                )}>
                                  {formatNumber(row.rowSummary)}
                                </td>
                                <td className="py-1.5 px-2 text-center">
                                  {row.status === "cancelled" ? (
                                    <span className="text-destructive font-medium text-[10px]">ยกเลิก</span>
                                  ) : (
                                    <span className="text-green-600 font-medium text-[10px]">รับ</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-muted font-bold text-[12px]">
                            <tr>
                              <td className="py-2 px-2" colSpan={2}>รวม @ {tableRows.length} รายการ</td>
                              <td className="py-2 px-2 text-right">{formatNumber(totalBet)}</td>
                              <td className="py-2 px-2 text-right">{formatNumber(totalDiscount)}</td>
                              <td className="py-2 px-2 text-right">{formatNumber(totalNet)}</td>
                              <td className="py-2 px-2"></td>
                              <td className="py-2 px-2 text-right text-red-600">{formatNumber(totalWinAmount)}</td>
                              <td className={cn(
                                "py-2 px-2 text-right",
                                totalProfit >= 0 ? "text-emerald-600" : "text-red-600"
                              )}>
                                {formatNumber(totalProfit)}
                              </td>
                              <td className="py-2 px-2"></td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                      {selectedBet.note && (
                        <div className="p-3 bg-muted rounded-lg border-l-4 border-primary">
                          <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-bold">หมายเหตุ</p>
                          <p className="text-sm">{selectedBet.note}</p>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </ScrollArea>
          <DialogFooter className="flex justify-between items-center sm:justify-between">
            <div>
              {selectedBet?.status === "pending" && selectedBet?.round?.isOpen && (
                <Button
                  variant="destructive"
                  onClick={() => {
                    setCancelBetId(selectedBet.id);
                    setIsDetailOpen(false);
                  }}
                >
                  <X className="mr-2 h-4 w-4" />
                  ยกเลิกบิลนี้
                </Button>
              )}
            </div>
            <Button variant="outline" onClick={() => setIsDetailOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <AlertDialog open={!!cancelBetId} onOpenChange={() => setCancelBetId(null)}>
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
    </div>
  );
}
