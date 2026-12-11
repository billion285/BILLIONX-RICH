import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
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
} from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { ReportsNavHeader } from "@/components/navigation/ReportsNavHeader";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Calendar as CalendarIcon,
  Eye,
  FileText,
  Receipt,
  X,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  Wallet,
  Trophy,
  Percent,
  RefreshCw,
  Copy,
  Filter,
  SlidersHorizontal,
  Download,
  BarChart3,
  TrendingUp,
  Download as DownloadIcon,
} from "lucide-react";
import {
  format,
  subDays,
  isSameDay,
} from "date-fns";
import { th } from "date-fns/locale";
import { BET_TYPE_NAMES, type Lottery, type BetItem } from "@shared/schema";
import { cn } from "@/lib/utils";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { getLotteryFlagCode } from "@/lib/lottery-utils";
import { ScrollArea } from "@/components/ui/scroll-area";


interface BillData {
  id: string;
  userId: string;
  roundId: string;
  totalAmount: string;
  totalWin: string;
  totalCommission: string;
  status: string;
  note: string | null;
  createdAt: string;
  items?: BetItem[];
  itemCount?: number;
  user: { id: string; username: string; name: string | null; level?: string } | null;
  lottery: { id: string; name: string; closeTime: string } | null;
  round: { id: string; roundDate: string; resultAnnounced: boolean; isOpen: boolean } | null;
  responsibleLine: { id: string; username: string; name: string | null } | null;
  cancellerLevel?: string;
  cancellerUsername?: string;
}

interface BillsResponse {
  bills: BillData[];
  summary: {
    totalBills: number;
    totalAmount: number;
    totalWin: number;
    totalCommission: number;
    statusCounts?: Record<string, number>;
    activeLotteryIds?: string[];
  };
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

function getStatusBadge(bet: any, currentUser: any) {
  const status = bet?.status || "pending";
  if (status === "won") {
    return (
      <Badge className="bg-green-500/10 text-green-600 border-green-500/20 hover:bg-green-500/20">
        <CheckCircle className="w-3 h-3 mr-1" />
        ถูกรางวัล
      </Badge>
    );
  }
  if (status === "lost") {
    return (
      <Badge variant="secondary" className="bg-muted">
        <XCircle className="w-3 h-3 mr-1" />
        ไม่ถูก
      </Badge>
    );
  }
  if (status === "cancelled") {
    if (bet.cancellerLevel && bet.cancellerLevel !== "member") {
      const LEVELS = { admin: 4, partner: 3, agent: 2, member: 1 };
      const viewerScore = LEVELS[(currentUser?.level || "member") as keyof typeof LEVELS] || 1;
      const cancellerScore = LEVELS[bet.cancellerLevel as keyof typeof LEVELS] || 1;

      // ถ้ายูสเซอร์ที่กำลังดู เป็นคนกดยกเลิกเอง
      if (bet.cancelledBy === currentUser?.id) {
        return (
          <Badge variant="destructive" className="bg-red-500/10 text-red-600 hover:bg-red-500/20 border-red-500/20">
            <span className="text-[10px] mr-1">🚫</span> ยกเลิกเอง
          </Badge>
        );
      }

      // ถ้าคนดู ยศต่ำกว่า คนยกเลิก (เช่น Agent ดูบิลที่ Partner/Admin ยกเลิก) -> ซ่อนชื่อ
      if (viewerScore < cancellerScore) {
        const isSystemOrAdmin = cancellerScore >= 4;
        const msg = isSystemOrAdmin ? "ผู้ดูแลระบบ" : "หัวสาย";
        return (
          <Badge className="bg-red-600 hover:bg-red-700 inline-flex items-center gap-1 shadow-sm text-[11px] whitespace-nowrap text-white w-fit">
            <span className="text-[10px]">🚫</span> ถูกยกเลิก: {msg}
          </Badge>
        );
      }

      // ถ้าคนดู ยศสูงกว่าหรือเท่ากับ คนยกเลิก (เช่น Partner ดูบิลที่ Agent ยกเลิก) -> โชว์ชื่อ
      const msg = bet.cancellerUsername || "ระบบ";
      return (
        <Badge className="bg-red-600 hover:bg-red-700 inline-flex items-center gap-1 shadow-sm text-[11px] whitespace-nowrap text-white w-fit">
          <span className="text-[10px]">🚫</span> ยกเลิกโดย: {msg}
        </Badge>
      );
    }
    
    // กรณีที่ MEMBER ยกเลิกบิลของตัวเอง
    return (
      <Badge variant="destructive" className="bg-red-500/10 text-red-600 hover:bg-red-500/20 border-red-500/20">
        <span className="text-[10px] mr-1">🚫</span> ยกเลิก
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-blue-500 border-blue-500/30">
      <Clock className="w-3 h-3 mr-1" />
      รอผล
    </Badge>
  );
}

type StatusFilter = "all" | "won" | "lost" | "pending" | "cancelled";

const ITEMS_PER_PAGE = 20;

export default function AllBills() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isMember = user?.level === "member";
  const isAdmin = user?.level === "admin";
  const canDeleteBill = isAdmin || user?.level === "partner";

  const [dateRange, setDateRange] = useState<{ from: Date; to: Date } | undefined>({
    from: new Date(),
    to: new Date(),
  });
  const [selectedLotteryId, setSelectedLotteryId] = useState<string>("all");
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [cancelBillId, setCancelBillId] = useState<string | null>(null);
  const [deleteBillId, setDeleteBillId] = useState<string | null>(null);
  const [presetRange, setPresetRange] = useState<string>("today");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showOpenRoundsOnly, setShowOpenRoundsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<string>("latest");

  const startDateStr = dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : "";
  const endDateStr = dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : "";

  const { data: lotteries } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
    staleTime: 60000,
  });

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearchQuery(searchInput), 300);
    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  const { data: billsData, isLoading, isFetching, refetch } = useQuery<BillsResponse>({
    queryKey: [
      "/api/all-bills",
      startDateStr,
      endDateStr,
      selectedLotteryId,
      statusFilter,
      currentPage,
      showOpenRoundsOnly,
      sortBy,
      searchQuery
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (startDateStr) params.append("startDate", startDateStr);
      if (endDateStr) params.append("endDate", endDateStr);
      if (selectedLotteryId !== "all") params.append("lotteryId", selectedLotteryId);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (showOpenRoundsOnly) params.append("openOnly", "true");
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (sortBy) params.append("sortBy", sortBy);
      params.append("page", currentPage.toString());
      params.append("limit", ITEMS_PER_PAGE.toString());
      const response = await fetch(`/api/all-bills?${params.toString()}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch bills");
      return response.json();
    },
    enabled: !isMember,
    staleTime: 30000,
    placeholderData: (previousData) => previousData,
    refetchOnWindowFocus: false,
  });

  const filteredLotteries = useMemo(() => {
    if (!lotteries) return [];
    
    // 1. Filter by activeLotteryIds if provided (shows only lotteries with bills for selected day/filters)
    const summary = billsData?.summary as any;
    const activeIds = summary?.activeLotteryIds as string[] | undefined;
    
    let list = lotteries;
    if (activeIds && activeIds.length > 0) {
      list = lotteries.filter(l => activeIds.includes(l.id));
    }
    
    // 2. Sort by resultTime descending (latest to earliest)
    return [...list].sort((a, b) => {
      const timeA = a.resultTime || "00:00";
      const timeB = b.resultTime || "00:00";
      return timeB.localeCompare(timeA);
    });
  }, [lotteries, billsData?.summary]);

  const cancelBillMutation = useMutation({
    mutationFn: async (billId: string) => {
      return apiRequest("DELETE", `/api/bets/${billId}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ยกเลิกบิลเรียบร้อยแล้ว" });
      queryClient.invalidateQueries({ queryKey: ["/api/all-bills"] });
      setCancelBillId(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
      setCancelBillId(null);
    },
  });

  const deleteBillMutation = useMutation({
    mutationFn: async (billId: string) => {
      const res = await apiRequest("DELETE", `/api/admin/bills/${billId}`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "ลบบิลสำเร็จ",
        description: data.refundedTo
          ? `คืนเครดิต ${formatNumber(data.refundedAmount)} บาท ให้ ${data.refundedTo}`
          : "ลบบิลเรียบร้อยแล้ว",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/all-bills"] });
      setDeleteBillId(null);
    },
    onError: (error: any) => {
      toast({
        title: "ไม่สามารถลบบิลได้",
        description: error.message || "เกิดข้อผิดพลาด",
        variant: "destructive",
      });
      setDeleteBillId(null);
    },
  });

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };

  const statusCounts = useMemo(() => ({
    all: billsData?.summary?.statusCounts?.all ?? billsData?.summary?.totalBills ?? 0,
    won: billsData?.summary?.statusCounts?.won ?? 0,
    lost: billsData?.summary?.statusCounts?.lost ?? 0,
    pending: billsData?.summary?.statusCounts?.pending ?? 0,
    cancelled: billsData?.summary?.statusCounts?.cancelled ?? 0,
  }), [billsData]);

  const totalPages = billsData?.pagination?.totalPages || 0;

  const selectedBill = useMemo(
    () => billsData?.bills.find((bill) => bill.id === selectedBillId) || null,
    [billsData?.bills, selectedBillId]
  );

  const { data: billDetail, isLoading: billDetailLoading } = useQuery<BillData>({
    queryKey: ["/api/all-bills", selectedBillId],
    queryFn: async () => {
      const response = await fetch(`/api/all-bills/${selectedBillId}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch bill detail");
      return response.json();
    },
    enabled: !!selectedBillId,
    staleTime: 30000,
  });

  const detailBill = billDetail || selectedBill;

  const handlePresetChange = (value: string) => {
    setPresetRange(value);
    setCurrentPage(1);
    const today = new Date();

    switch (value) {
      case "today":
        setDateRange({ from: today, to: today });
        break;
      default:
        break;
    }
  };

  const navigateDay = (amount: number) => {
    if (dateRange?.from) {
      const newDate = amount > 0 ? subDays(dateRange.from, -amount) : subDays(dateRange.from, Math.abs(amount));
      // Better to use addDays if it was imported, but it's not. subDays(d, -1) works for next day.
      // Wait, let me check imports. subDays is imported.
      const current = dateRange.from;
      const target = amount > 0 ? new Date(current.getTime() + (amount * 24 * 60 * 60 * 1000)) : subDays(current, Math.abs(amount));
      setDateRange({ from: target, to: target });
      setPresetRange("custom");
      setCurrentPage(1);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "คัดลอกแล้ว", description: text });
  };

  if (isMember) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">คุณไม่มีสิทธิ์เข้าถึงหน้านี้</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ReportsNavHeader />
      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6">
        <p className="text-sm opacity-80 uppercase tracking-wider">ALL BILLS</p>
        <h1 className="text-2xl font-bold">รายการบิล</h1>
        <p className="opacity-80">ดูบิลย้อนหลังทั้งหมดของลูกสาย พร้อมตัวกรองครบครัน</p>
      </div>

      {/* Filter Card */}
      <Card>
        <CardContent className="p-6 space-y-4">
          {/* Title Row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-primary" />
              <div>
                <h2 className="font-semibold">รายการบิล</h2>
                <p className="text-sm text-muted-foreground">เลือกวันที่และตัวกรองที่ต้องการดู</p>
              </div>
            </div>
            {/* Removed extra filters and refresh buttons as per request */}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-lg">
              <Button
                variant={presetRange === "today" ? "default" : "ghost"}
                size="sm"
                onClick={() => handlePresetChange("today")}
                className="h-8 px-3"
              >
                วันนี้
              </Button>
            </div>

            <div className="flex items-center gap-1 ml-4 pr-1 border-r border-muted h-8 pr-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigateDay(-1)}
                className="h-8 w-8 rounded-full"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 px-3 gap-2 border-primary/20 hover:border-primary">
                    <CalendarIcon className="h-3.5 w-3.5 text-primary" />
                    {dateRange?.from ? (
                      format(dateRange.from, "d MMM yy", { locale: th })
                    ) : (
                      "เลือกวันที่"
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateRange?.from}
                    onSelect={(date: any) => {
                      if (date) {
                        setDateRange({ from: date, to: date });
                        setPresetRange("custom");
                        setCurrentPage(1);
                      }
                    }}
                    locale={th}
                  />
                </PopoverContent>
              </Popover>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigateDay(1)}
                className="h-8 w-8 rounded-full"
                disabled={dateRange?.from && isSameDay(dateRange.from, new Date())}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Filters Row */}
          <div className="flex flex-wrap gap-3 items-center">
            <Select value={selectedLotteryId} onValueChange={(v) => { setSelectedLotteryId(v); setCurrentPage(1); }}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="ทุกหวย" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ทุกหวย</SelectItem>
                {filteredLotteries.map((lottery) => (
                  <SelectItem key={lottery.id} value={lottery.id}>
                    {lottery.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative flex-1 min-w-[200px] max-w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหาเลขบิล/สมาชิก..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap gap-2 pt-2 border-t">
            <Button
              variant={statusFilter === "all" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setStatusFilter("all"); setCurrentPage(1); }}
              className="gap-1"
            >
              <Filter className="h-4 w-4" />
              ทั้งหมด
              <Badge variant="secondary" className="ml-1 bg-muted">{statusCounts.all}</Badge>
            </Button>
            <Button
              variant={statusFilter === "won" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setStatusFilter("won"); setCurrentPage(1); }}
              className={cn("gap-1", statusFilter === "won" && "bg-green-600 hover:bg-green-700")}
            >
              <Trophy className="h-4 w-4" />
              ถูกรางวัล
              <Badge variant="secondary" className="ml-1">{statusCounts.won}</Badge>
            </Button>
            <Button
              variant={statusFilter === "lost" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setStatusFilter("lost"); setCurrentPage(1); }}
            >
              <XCircle className="h-4 w-4" />
              ไม่ถูก
              <Badge variant="secondary" className="ml-1">{statusCounts.lost}</Badge>
            </Button>
            <Button
              variant={statusFilter === "pending" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setStatusFilter("pending"); setCurrentPage(1); }}
              className={cn("gap-1", statusFilter === "pending" && "bg-blue-600 hover:bg-blue-700")}
            >
              <Clock className="h-4 w-4" />
              รอผล
              <Badge variant="secondary" className="ml-1">{statusCounts.pending}</Badge>
            </Button>
            <Button
              variant={statusFilter === "cancelled" ? "default" : "ghost"}
              size="sm"
              onClick={() => { setStatusFilter("cancelled"); setCurrentPage(1); }}
              className={cn("gap-1", statusFilter === "cancelled" && "bg-red-600 hover:bg-red-700")}
            >
              <X className="h-4 w-4" />
              ยกเลิก
              <Badge variant="secondary" className="ml-1">{statusCounts.cancelled}</Badge>
            </Button>
          </div>
        </CardContent>
      </Card>



      {/* Bills Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : billsData && billsData.bills.length > 0 ? (
            <>
              <ScrollArea className="w-full">
                <div className="w-full">
                  <Table className="[&_th]:px-2 [&_td]:px-2 [&_td]:py-2 text-[13px]">
                    <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                      <TableRow className="bg-muted/30">
                        <TableHead className="whitespace-nowrap">เลขที่บิล</TableHead>
                        <TableHead className="whitespace-nowrap">สมาชิก</TableHead>
                        <TableHead className="whitespace-nowrap">หวย</TableHead>
                        <TableHead className="whitespace-nowrap">วันที่คีย์</TableHead>
                        <TableHead className="text-right whitespace-nowrap">ยอดแทง</TableHead>
                        <TableHead className="text-right whitespace-nowrap">ค่าคอม</TableHead>
                        <TableHead className="text-right whitespace-nowrap">ถูกรางวัล</TableHead>
                        <TableHead className="text-right whitespace-nowrap">สรุป</TableHead>
                        <TableHead className="whitespace-nowrap">หมายเหตุ</TableHead>
                        <TableHead className="whitespace-nowrap">สถานะ</TableHead>
                        <TableHead className="w-[120px] text-center border-l">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {billsData.bills.map((bill) => (
                        <TableRow
                          key={bill.id}
                          className="group cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => setSelectedBillId(bill.id)}
                        >
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-xs text-muted-foreground">
                                {bill.id.slice(0, 7)}...
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={(e) => { e.stopPropagation(); copyToClipboard(bill.id); }}
                              >
                                <Copy className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <span className="font-medium">{bill.user?.username || "-"}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <FlagIcon
                                code={getLotteryFlagCode(bill.lottery?.name || "")}
                                size={24}
                                className="rounded shadow-sm shrink-0"
                              />
                              <div className="flex flex-col">
                                <span className="font-medium leading-tight">{bill.lottery?.name || "-"}</span>
                                <span className="text-[11px] text-muted-foreground mt-0.5">
                                  งวด: {bill.round?.roundDate ? format(new Date(bill.round.roundDate), "d MMM yy", { locale: th }) : "-"}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {bill.createdAt ? format(new Date(bill.createdAt), "dd/MM/yy") : "-"}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatNumber(parseFloat(bill.totalAmount || "0"))}
                          </TableCell>
                          <TableCell className="text-right text-emerald-600">
                            {formatNumber(parseFloat(bill.totalCommission || "0"))}
                          </TableCell>
                          <TableCell className="text-right">
                            {parseFloat(bill.totalWin || "0") > 0 ? (
                              <span className="text-amber-600 font-medium">
                                {formatNumber(parseFloat(bill.totalWin))}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className={cn("text-right font-bold", (parseFloat(bill.totalWin || "0") - (parseFloat(bill.totalAmount || "0") - parseFloat(bill.totalCommission || "0"))) >= 0 ? "text-emerald-600" : "text-red-500")}>
                            {formatNumber(parseFloat(bill.totalWin || "0") - (parseFloat(bill.totalAmount || "0") - parseFloat(bill.totalCommission || "0")))}
                          </TableCell>
                          <TableCell className="max-w-[170px]">
                            <div className="flex items-center gap-1 group/note">
                              <span className="text-xs truncate flex-1">{bill.note || "-"}</span>
                              {bill.note && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 opacity-0 group-hover/note:opacity-100 transition-opacity"
                                  onClick={(e) => { e.stopPropagation(); copyToClipboard(bill.note!); }}
                                  title="คัดลอกหมายเหตุ"
                                >
                                  <Copy className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{getStatusBadge(bill, user)}</TableCell>
                          <TableCell className="border-l">
                            <div className="flex gap-1 justify-center" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setSelectedBillId(bill.id)}
                                className="h-8 w-8"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {bill.status === "pending" && bill.round?.isOpen && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setCancelBillId(bill.id)}
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  onClick={() => setDeleteBillId(bill.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </ScrollArea>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between p-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    แสดง {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, billsData.pagination?.total || 0)} จาก {billsData.pagination?.total || 0} รายการ
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1 || isFetching}
                      className="h-8 w-8"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1 || isFetching}
                      className="h-8 w-8"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>

                    <div className="flex items-center gap-1 mx-2">
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (currentPage <= 3) {
                          pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = currentPage - 2 + i;
                        }
                        return (
                          <Button
                            key={pageNum}
                            variant={currentPage === pageNum ? "default" : "outline"}
                            size="icon"
                            onClick={() => setCurrentPage(pageNum)}
                            disabled={isFetching}
                            className="h-8 w-8"
                          >
                            {pageNum}
                          </Button>
                        );
                      })}
                    </div>

                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages || isFetching}
                      className="h-8 w-8"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages || isFetching}
                      className="h-8 w-8"
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-16 text-center text-muted-foreground">
              <FileText className="mx-auto h-12 w-12 opacity-50 mb-4" />
              <p className="text-lg font-medium">ไม่พบรายการบิล</p>
              <p className="text-sm">ลองเปลี่ยนช่วงวันที่หรือตัวกรองอื่น</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bill Detail Dialog */}
      <Dialog open={!!selectedBillId} onOpenChange={() => setSelectedBillId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              รายละเอียดบิล
            </DialogTitle>
          </DialogHeader>
          {detailBill && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                <FlagIcon
                  code={getLotteryFlagCode(detailBill.lottery?.name || "")}
                  size={40}
                  className="rounded shadow"
                />
                <div className="flex-1">
                  <h3 className="font-semibold">{detailBill.lottery?.name || "-"}</h3>
                  <p className="text-sm text-muted-foreground">
                    งวด {detailBill.round?.roundDate
                      ? format(new Date(detailBill.round.roundDate), "d MMMM yyyy", { locale: th })
                      : "-"
                    }
                  </p>
                </div>
                {getStatusBadge(detailBill, user)}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">เลขที่บิล</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => copyToClipboard(detailBill.id)}
                      title="คัดลอกเลขที่บิล"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                  <p className="font-mono text-xs bg-muted px-2 py-1 rounded truncate">{detailBill.id}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">Member</span>
                  <p className="font-medium">{detailBill.user?.name || detailBill.user?.username}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">เวลาแทง</span>
                  <p className="font-medium">
                    {format(new Date(detailBill.createdAt), "d MMM yyyy HH:mm:ss น.", { locale: th })}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">ยอดแทง</span>
                  <p className="font-bold text-lg">{formatNumber(parseFloat(detailBill.totalAmount))} บาท</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">ค่าคอม</span>
                  <p className="font-bold text-emerald-600">
                    +{formatNumber(parseFloat(detailBill.totalCommission || "0"))}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">ถูกรางวัล</span>
                  <p className="font-bold text-green-600">
                    {formatNumber(parseFloat(detailBill.totalWin || "0"))}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground">สรุป</span>
                  <p className={cn("font-bold text-lg", (parseFloat(detailBill.totalWin || "0") - (parseFloat(detailBill.totalAmount || "0") - parseFloat(detailBill.totalCommission || "0"))) >= 0 ? "text-green-600" : "text-red-500")}>
                    {formatNumber(parseFloat(detailBill.totalWin || "0") - (parseFloat(detailBill.totalAmount || "0") - parseFloat(detailBill.totalCommission || "0")))}
                  </p>
                </div>
                {detailBill.note && (
                  <div className="col-span-2 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">หมายเหตุ</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => copyToClipboard(detailBill.note!)}
                        title="คัดลอกหมายเหตุ"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    <p className="font-medium bg-muted px-2 py-1 rounded">{detailBill.note}</p>
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-medium mb-2 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  รายการแทง ({detailBill.items?.length || 0} รายการ)
                </h4>
                <ScrollArea className="h-[200px] border rounded-lg">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ประเภท</TableHead>
                        <TableHead>เลข</TableHead>
                        <TableHead className="text-right">ยอด</TableHead>
                        <TableHead className="text-right">สุทธิ</TableHead>
                        <TableHead className="text-right">ถูกรางวัล</TableHead>
                        <TableHead className="text-right">สรุป</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...(detailBill.items || [])].sort((a, b) => {
                        if (a.status === 'won' && b.status !== 'won') return -1;
                        if (a.status !== 'won' && b.status === 'won') return 1;
                        return 0;
                      }).map((item, idx) => {
                        const winAmount = Number(item.winAmount || 0);
                        const amount = Number(item.amount || 0);
                        const commission = Number(item.commission || 0);
                        const net = amount - commission;
                        const isWon = winAmount > 0;
                        const rowSummary = winAmount - net;

                        return (
                          <TableRow key={idx} className={cn(isWon && "bg-emerald-500/20")}>
                            <TableCell>
                              <Badge variant="outline">
                                {BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono font-bold text-lg">{item.number}</TableCell>
                            <TableCell className="text-right">{formatNumber(amount)}</TableCell>
                            <TableCell className="text-right text-emerald-600">
                              {formatNumber(net)}
                            </TableCell>
                            <TableCell className="text-right">
                              {isWon ? (
                                <span className="text-green-600 font-bold">{formatNumber(winAmount)}</span>
                              ) : (
                                "0.00"
                              )}
                            </TableCell>
                            <TableCell className={cn("text-right font-medium", rowSummary >= 0 ? "text-green-600" : "text-red-500")}>
                              {formatNumber(rowSummary)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
                {billDetailLoading && (
                  <div className="py-3 text-sm text-muted-foreground">กำลังโหลดรายละเอียด...</div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Bill Dialog */}
      <AlertDialog open={!!deleteBillId} onOpenChange={() => setDeleteBillId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบบิล</AlertDialogTitle>
            <AlertDialogDescription>
              คุณแน่ใจหรือไม่ที่จะลบบิลนี้? การกระทำนี้ไม่สามารถย้อนกลับได้
              เครดิตจะถูกคืนให้สมาชิกที่แทงบิลนี้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => deleteBillId && deleteBillMutation.mutate(deleteBillId)}
              disabled={deleteBillMutation.isPending}
            >
              {deleteBillMutation.isPending ? "กำลังลบ..." : "ลบบิล"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel Bill Dialog */}
      <AlertDialog open={!!cancelBillId} onOpenChange={() => setCancelBillId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการยกเลิกบิล</AlertDialogTitle>
            <AlertDialogDescription>
              คุณต้องการยกเลิกบิลนี้หรือไม่? การยกเลิกจะคืนเครดิตให้ Member และลบยอดออกจากการคำนวณทั้งหมด
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ไม่ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancelBillId && cancelBillMutation.mutate(cancelBillId)}
              className="bg-destructive text-destructive-foreground"
            >
              {cancelBillMutation.isPending ? "กำลังยกเลิก..." : "ยืนยันยกเลิก"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
