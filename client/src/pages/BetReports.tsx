import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Calendar as CalendarIcon,
  Search,
  ChevronDown,
  ChevronUp,
  Filter,
  ArrowUpDown,
  Hash,
  FileText,
  LayoutGrid,
  TrendingUp,
  Expand,
  Minimize2,
  Table2,
  Grid3x3,
  Download,
  BarChart3,
  Eye,
  EyeOff,
} from "lucide-react";
import { format, addDays } from "date-fns";
import { th } from "date-fns/locale";
import { type DateRange } from "react-day-picker";
import { BET_TYPE_NAMES, type Lottery } from "@shared/schema";
import { cn } from "@/lib/utils";
import { LotteryFlag, LotteryCategoryBadge } from "@/components/lottery/LotteryIdentity";
import { motion, AnimatePresence } from "framer-motion";

// ============ Types ============
interface NumberSummary {
  betType: string;
  number: string;
  totalAmount: number;
  count: number;
}

interface TypeSummary {
  [key: string]: {
    totalAmount: number;
    totalWin: number;
    betCount: number;
  };
}

interface BetReportResponse {
  date: string;
  lotteryId: string;
  byNumber: NumberSummary[];
  byType: TypeSummary;
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

// ============ Utils ============
const formatNumber = (num: number | string) => {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(num));
};

// ============ Lottery Report Item ============
function LotteryReportItem({
  lottery,
  rangeFrom,
  rangeTo,
  isOpen,
  onToggle,
  globalFilters
}: {
  lottery: Lottery;
  rangeFrom: Date;
  rangeTo: Date;
  isOpen: boolean;
  onToggle: () => void;
  globalFilters: {
    betType: string;
    search: string;
    sortBy: string;
    sortOrder: "asc" | "desc";
  };
}) {
  const [page, setPage] = useState(1);
  const [limitCount, setLimitCount] = useState(50);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  useEffect(() => {
    setPage(1);
  }, [rangeFrom, rangeTo, globalFilters.betType, globalFilters.search, globalFilters.sortBy, globalFilters.sortOrder, limitCount]);

  const { data: reportData, isLoading: reportLoading } = useQuery<BetReportResponse>({
    queryKey: [
      "/api/betting-reports/by-number",
      lottery.id,
      rangeFrom.toISOString(),
      rangeTo.toISOString(),
      page,
      limitCount,
      globalFilters,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: format(rangeFrom, "yyyy-MM-dd"),
        endDate: format(rangeTo, "yyyy-MM-dd"),
        page: page.toString(),
        limit: limitCount.toString(),
        betType: globalFilters.betType,
        search: globalFilters.search,
        sortBy: globalFilters.sortBy,
        sortOrder: globalFilters.sortOrder,
      });
      const res = await fetch(`/api/betting-reports/by-number/${lottery.id}?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch report");
      return res.json();
    },
    enabled: isOpen,
    staleTime: 30000,
    placeholderData: (previousData) => previousData,
  });

  const totalExposure = reportData?.byType
    ? Object.values(reportData.byType).reduce((s, t) => s + (t as any).totalAmount, 0)
    : 0;

  const totalBets = reportData?.byNumber
    ? reportData.byNumber.reduce((sum: number, item: any) => sum + item.count, 0)
    : 0;

  const exportData = () => {
    if (!reportData?.byNumber) return;

    const csv = [
      ["เลข", "ประเภท", "ยอดแทง", "จำนวนบิล"].join(","),
      ...reportData.byNumber.map(item => [
        item.number,
        BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType,
        item.totalAmount.toFixed(2),
        item.count
      ].join(","))
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${lottery.name}_${format(rangeFrom, "yyyy-MM-dd")}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Card className={cn(
      "overflow-hidden transition-all duration-200",
      isOpen ? "ring-2 ring-primary/20" : "hover:border-primary/30"
    )}>
      {/* Header */}
      <button
        onClick={onToggle}
        className={cn(
          "flex w-full items-center justify-between p-4 transition-colors text-left",
          isOpen ? "bg-accent" : "hover:bg-accent/50"
        )}
      >
        <div className="flex items-center gap-3">
          <LotteryFlag name={lottery.name} size="md" />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg">{lottery.name}</span>
              <LotteryCategoryBadge name={lottery.name} />
            </div>
            {isOpen && reportData && (
              <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <BarChart3 className="h-3 w-3" />
                  {reportData.totalItems.toLocaleString("th-TH")} รายการ
                </span>
                <span className="flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  {formatNumber(totalExposure)} บาท
                </span>
                <span className="flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  {totalBets.toLocaleString("th-TH")} บิล
                </span>
              </div>
            )}
            {!isOpen && (
              <span className="text-xs text-muted-foreground">
                คลิกเพื่อดูรายละเอียด
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOpen && reportData && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewMode(viewMode === "grid" ? "table" : "grid");
                }}
                className="hidden sm:flex gap-1.5"
              >
                {viewMode === "grid" ? <Table2 className="h-4 w-4" /> : <Grid3x3 className="h-4 w-4" />}
                <span className="text-xs">{viewMode === "grid" ? "ตาราง" : "กริด"}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  exportData();
                }}
                className="hidden sm:flex gap-1.5"
                disabled={!reportData?.byNumber?.length}
              >
                <Download className="h-4 w-4" />
                <span className="text-xs">Export</span>
              </Button>
            </>
          )}
          <div className={cn(
            "p-2 rounded-lg transition-colors",
            isOpen ? "bg-primary text-primary-foreground" : "bg-muted"
          )}>
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </div>
      </button>

      {/* Content */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <CardContent className="p-4 pt-0">
              {reportLoading ? (
                <div className="space-y-3 py-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-32 w-full" />
                </div>
              ) : !reportData?.byNumber?.length ? (
                <div className="flex flex-col items-center py-8 text-muted-foreground">
                  <FileText className="h-8 w-8 opacity-30 mb-2" />
                  <p className="text-sm font-medium">ไม่มีรายการแทงสำหรับหวยนี้</p>
                </div>
              ) : (
                <div className="space-y-4 pt-4">
                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {Object.entries(reportData?.byType || {}).map(([type, stats]) => (
                      <Card key={type} className="bg-gradient-to-br from-accent/50 to-accent/20 border-2">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground mb-1">
                                {BET_TYPE_NAMES[type as keyof typeof BET_TYPE_NAMES] || type}
                              </p>
                              <p className="text-2xl font-bold text-primary">
                                {formatNumber(stats.totalAmount)}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {stats.betCount.toLocaleString("th-TH")} บิล
                              </p>
                            </div>
                            <div className="p-3 rounded-full bg-primary/10">
                              <TrendingUp className="h-6 w-6 text-primary" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-2 border-primary/20">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground mb-1">
                              ยอดรวมทั้งหมด
                            </p>
                            <p className="text-2xl font-bold text-primary">
                              {formatNumber(totalExposure)}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {totalBets.toLocaleString("th-TH")} บิล
                            </p>
                          </div>
                          <div className="p-3 rounded-full bg-primary/20">
                            <BarChart3 className="h-6 w-6 text-primary" />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* View Mode Toggle & Limit Selector */}
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">แสดง:</span>
                      <Select value={limitCount.toString()} onValueChange={(v) => setLimitCount(Number(v))}>
                        <SelectTrigger className="w-20 h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="20">20</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                          <SelectItem value="100">100</SelectItem>
                          <SelectItem value="200">200</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-sm text-muted-foreground">รายการ/หน้า</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant={viewMode === "grid" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setViewMode("grid")}
                        className="gap-1.5"
                      >
                        <Grid3x3 className="h-4 w-4" />
                        <span className="text-xs">กริด</span>
                      </Button>
                      <Button
                        variant={viewMode === "table" ? "default" : "outline"}
                        size="sm"
                        onClick={() => setViewMode("table")}
                        className="gap-1.5"
                      >
                        <Table2 className="h-4 w-4" />
                        <span className="text-xs">ตาราง</span>
                      </Button>
                    </div>
                  </div>

                  {/* Content Area */}
                  {viewMode === "grid" ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                        {reportData?.byNumber.map((item: NumberSummary, idx: number) => (
                          <Card
                            key={`${item.betType}-${item.number}-${idx}`}
                            className="hover:shadow-md transition-all duration-200 border-2 hover:border-primary/50"
                          >
                            <CardContent className="p-3">
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-mono text-xl font-bold text-primary">
                                  {item.number}
                                </span>
                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0.5">
                                  {BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType}
                                </Badge>
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-muted-foreground">ยอดแทง:</span>
                                  <span className="font-semibold text-primary">{formatNumber(item.totalAmount)}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-muted-foreground">จำนวน:</span>
                                  <span className="font-medium">{item.count} บิล</span>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <Card>
                      <div>
                        <Table>
                          <TableHeader className="sticky top-0 bg-background z-10 shadow-sm">
                            <TableRow>
                              <TableHead className="w-20">เลข</TableHead>
                              <TableHead className="w-32">ประเภท</TableHead>
                              <TableHead className="text-right">ยอดแทง</TableHead>
                              <TableHead className="text-right">จำนวนบิล</TableHead>
                              <TableHead className="text-right">เฉลี่ย/บิล</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {reportData?.byNumber.map((item: NumberSummary, idx: number) => (
                              <TableRow key={`${item.betType}-${item.number}-${idx}`} className="hover:bg-accent/50">
                                <TableCell className="font-mono font-bold text-lg text-primary">
                                  {item.number}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline">
                                    {BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-semibold">
                                  {formatNumber(item.totalAmount)}
                                </TableCell>
                                <TableCell className="text-right">
                                  {item.count.toLocaleString("th-TH")}
                                </TableCell>
                                <TableCell className="text-right text-muted-foreground">
                                  {formatNumber(item.totalAmount / item.count)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  )}

                  {/* Pagination */}
                  {reportData && reportData.totalPages > 1 && (
                    <div className="flex items-center justify-between">
                      <div className="text-sm text-muted-foreground">
                        แสดง {((page - 1) * limitCount + 1).toLocaleString("th-TH")} - {Math.min(page * limitCount, reportData.totalItems).toLocaleString("th-TH")} จาก {reportData.totalItems.toLocaleString("th-TH")} รายการ
                      </div>
                      <Pagination>
                        <PaginationContent>
                          <PaginationItem>
                            <PaginationPrevious
                              onClick={() => setPage(p => Math.max(1, p - 1))}
                              className={cn("cursor-pointer", page === 1 && "pointer-events-none opacity-50")}
                            />
                          </PaginationItem>
                          <PaginationItem>
                            <span className="text-sm font-medium px-3">
                              หน้า {page} / {reportData.totalPages}
                            </span>
                          </PaginationItem>
                          <PaginationItem>
                            <PaginationNext
                              onClick={() => setPage(p => Math.min(reportData.totalPages, p + 1))}
                              className={cn("cursor-pointer", page === reportData.totalPages && "pointer-events-none opacity-50")}
                            />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

// ============ Main Component ============
export default function BetReports() {
  const { user } = useAuth();

  // States
  const [dateRange, setDateRange] = useState<string>("today");
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  });
  const [expandedLotteryIds, setExpandedLotteryIds] = useState<Set<string>>(new Set());
  const [betType, setBetType] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<string>("totalAmount");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    const timeoutId = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  const { rangeFrom, rangeTo, rangeLabel } = useMemo(() => {
    const now = new Date();
    let from = now;
    let to = now;

    if (dateRange === "yesterday") {
      const d = addDays(now, -1);
      from = d;
      to = d;
    } else if (dateRange === "week") {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === "lastWeek") {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1) - 7;
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === "month") {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (dateRange === "lastMonth") {
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (dateRange === "custom") {
      if (selectedRange?.from) {
        from = selectedRange.from;
        to = selectedRange.to || selectedRange.from;
      }
    }

    const label = dateRange === "custom"
      ? selectedRange?.from
        ? selectedRange.to
          ? `${format(selectedRange.from, "d MMM yyyy", { locale: th })} - ${format(selectedRange.to, "d MMM yyyy", { locale: th })}`
          : format(selectedRange.from, "d MMM yyyy", { locale: th })
        : "เลือกช่วงเวลา"
      : `${format(from, "d MMM yyyy", { locale: th })} - ${format(to, "d MMM yyyy", { locale: th })}`;

    return { rangeFrom: from, rangeTo: to, rangeLabel: label };
  }, [dateRange, selectedRange]);

  // Queries
  const { data: lotteryGroups, isLoading: groupsLoading } = useQuery<{ id: string; name: string }[]>({
    queryKey: ["/api/lottery-groups"],
  });

  const { data: lotteries, isLoading: lotteriesLoading } = useQuery<Lottery[]>({
    queryKey: ["/api/betting-reports/lotteries"],
  });

  const toggleLottery = (id: string) => {
    setExpandedLotteryIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    if (lotteries) {
      setExpandedLotteryIds(new Set(lotteries.map(l => l.id)));
    }
  };

  const collapseAll = () => setExpandedLotteryIds(new Set());

  return (
    <div className="space-y-6 pb-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">รายการเลข</h1>
          <p className="text-sm text-muted-foreground">
            ยอดความเสี่ยงและรายการเลขสู้ ช่วง {rangeLabel}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { value: "today", label: "วันนี้" },
            { value: "yesterday", label: "เมื่อวาน" },
            { value: "week", label: "สัปดาห์นี้" },
            { value: "lastWeek", label: "สัปดาห์ที่แล้ว" },
            { value: "month", label: "เดือนนี้" },
            { value: "lastMonth", label: "เดือนที่แล้ว" },
            { value: "custom", label: "เลือกวัน" },
          ].map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={dateRange === option.value ? "default" : "outline"}
              size="sm"
              onClick={() => setDateRange(option.value)}
              data-testid={`button-date-range-${option.value}`}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {dateRange === "custom" && (
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-[260px] justify-start text-left font-normal", !selectedRange && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {rangeLabel}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                selected={selectedRange}
                onSelect={setSelectedRange}
                numberOfMonths={2}
                pagedNavigation
                locale={th}
              />
            </PopoverContent>
          </Popover>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Search */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Hash className="h-3 w-3" /> ค้นหาเลข
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="กรองด้วยหมายเลข..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Bet Type */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Filter className="h-3 w-3" /> ประเภท
              </label>
              <Select value={betType} onValueChange={setBetType}>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกประเภท" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">ทั้งหมด</SelectItem>
                  {Object.entries(BET_TYPE_NAMES).map(([key, name]) => (
                    <SelectItem key={key} value={key}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sort By */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <ArrowUpDown className="h-3 w-3" /> เรียงตาม
              </label>
              <div className="flex gap-2">
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="totalAmount">ยอดเดิมพัน</SelectItem>
                    <SelectItem value="count">จำนวนบิล</SelectItem>
                    <SelectItem value="number">เลขที่แทง</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setSortOrder(prev => prev === "asc" ? "desc" : "asc")}
                >
                  <ArrowUpDown className={cn("h-4 w-4 transition-transform", sortOrder === "asc" && "rotate-180")} />
                </Button>
              </div>
            </div>

            {/* Expand/Collapse */}
            <div className="sm:col-span-2 lg:col-span-2 flex items-end gap-2">
              <Button variant="outline" className="flex-1 gap-2" onClick={expandAll}>
                <Expand className="h-4 w-4" /> ขยายทั้งหมด
              </Button>
              <Button variant="outline" className="flex-1 gap-2" onClick={collapseAll}>
                <Minimize2 className="h-4 w-4" /> ยุบทั้งหมด
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lottery Groups */}
      <div className="space-y-6">
        {(groupsLoading || lotteriesLoading) ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : (
          <>
            {lotteryGroups?.map(group => {
              const groupLotteries = lotteries?.filter(l => l.groupId === group.id) || [];
              if (groupLotteries.length === 0) return null;

              return (
                <div key={group.id} className="space-y-3">
                  <div className="flex items-center gap-2 px-1">
                    <LayoutGrid className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                      {group.name}
                    </h3>
                    <Badge variant="secondary" className="text-xs">
                      {groupLotteries.length} หวย
                    </Badge>
                  </div>
                  <div className="space-y-2">
                    {groupLotteries.map(lottery => (
                      <LotteryReportItem
                        key={lottery.id}
                        lottery={lottery}
                        rangeFrom={rangeFrom}
                        rangeTo={rangeTo}
                        isOpen={expandedLotteryIds.has(lottery.id)}
                        onToggle={() => toggleLottery(lottery.id)}
                        globalFilters={{ betType, search, sortBy, sortOrder }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Ungrouped */}
            {lotteries?.filter(l => !l.groupId).length ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <LayoutGrid className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                    อื่นๆ
                  </h3>
                </div>
                <div className="space-y-2">
                  {lotteries.filter(l => !l.groupId).map(lottery => (
                    <LotteryReportItem
                      key={lottery.id}
                      lottery={lottery}
                      rangeFrom={rangeFrom}
                      rangeTo={rangeTo}
                      isOpen={expandedLotteryIds.has(lottery.id)}
                      onToggle={() => toggleLottery(lottery.id)}
                      globalFilters={{ betType, search, sortBy, sortOrder }}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
