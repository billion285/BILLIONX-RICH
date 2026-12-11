import React, { useState, useMemo, useCallback, useEffect, Fragment } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { ReportsNavHeader } from "@/components/navigation/ReportsNavHeader";
import {
  Calendar as CalendarIcon,
  TrendingUp,
  TrendingDown,
  Users,
  CircleDollarSign,
  Trophy,
  Percent,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Home,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Receipt,
  HelpCircle,
  FileText,
  Filter,
  CheckCircle2,
  Circle,
  ListFilter,
  Search,
  RefreshCw,
  X,
  Grid,
  Layout,
  LayoutGrid,
} from "lucide-react";
import { format, addDays } from "date-fns";
import { th } from "date-fns/locale";
import { SalesByNumberModal } from "@/components/reports/SalesByNumberModal";
import { SalesByTransactionModal } from "@/components/reports/SalesByTransactionModal";
import { type DateRange } from "react-day-picker";
import { useAuth } from "@/hooks/useAuth";
import { USER_LEVEL_NAMES, type UserLevel, BET_TYPE_NAMES, type Lottery } from "@shared/schema";
import { cn } from "@/lib/utils";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { groupAndSortLotteries } from "@/lib/lottery-utils";


// ============ Member Bill List Component ============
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
  items?: any[];
  user: { id: string; username: string; name: string | null; level?: string } | null;
  lottery: { id: string; name: string } | null;
  round: { id: string; roundDate: string } | null;
}

interface BillsResponse {
  bills: BillData[];
  summary: {
    totalBills: number;
    totalAmount: number;
  };
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}


function BillItemsList({ billId }: { billId: string }) {
  const { data: items, isLoading } = useQuery<any[]>({
    queryKey: ["/api/bills", billId, "items"],
    enabled: !!billId,
    queryFn: async () => {
      const baseUrl = import.meta.env.VITE_API_URL || "";
      const res = await fetch(`${baseUrl}/api/bills/${billId}/items`, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Failed to fetch bill items");
      return res.json();
    }
  });

  if (isLoading) return <div className="p-4"><Skeleton className="h-8 w-full" /></div>;
  if (!items || items.length === 0) return <div className="p-4 text-center text-muted-foreground text-sm">ไม่พบรายการแทง</div>;

  return (
    <div className="bg-muted/30 p-4 rounded-lg">
      <h4 className="font-semibold mb-2 text-sm flex items-center gap-2">
        <Receipt className="h-4 w-4" /> รายละเอียดรายการแทง
      </h4>
      <Table>
        <TableHeader className="sticky top-0 bg-background z-10 shadow-sm">
          <TableRow className="bg-background hover:bg-background">
            <TableHead className="h-8 text-xs">ประเภท</TableHead>
            <TableHead className="h-8 text-xs">เลข</TableHead>
            <TableHead className="h-8 text-xs text-right">ราคาจ่าย</TableHead>
            <TableHead className="h-8 text-xs text-right">ยอดแทง</TableHead>
            <TableHead className="h-8 text-xs text-right">ถูกรางวัล</TableHead>
            <TableHead className="h-8 text-xs text-right">สรุป</TableHead>
            <TableHead className="h-8 text-xs text-center">สถานะ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...items].sort((a: any, b: any) => {
            if (a.status === 'won' && b.status !== 'won') return -1;
            if (a.status !== 'won' && b.status === 'won') return 1;
            return 0;
          }).map((item: any, i) => {
            const winAmount = parseFloat(item.winAmount || 0);
            const amount = parseFloat(item.amount || 0);
            const isWon = item.status === 'won';
            const rowSummary = isWon ? winAmount - amount : -amount;

            return (
              <TableRow key={item.id || i} className={cn("hover:bg-background border-none", isWon && "bg-emerald-500/20")}>
                <TableCell className="py-2 text-xs">{BET_TYPE_NAMES[item.betType] || item.betType}</TableCell>
                <TableCell className="py-2 text-xs font-mono font-bold tracking-wider">{item.number}</TableCell>
                <TableCell className="py-2 text-xs text-right">{item.payRate}</TableCell>
                <TableCell className="py-2 text-xs text-right">{new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(amount)}</TableCell>
                <TableCell className="py-2 text-xs text-right text-emerald-600 font-bold">
                  {isWon ? `+${new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(winAmount)}` : '0.00'}
                </TableCell>
                <TableCell className={cn("py-2 text-xs text-right font-medium", rowSummary >= 0 ? "text-green-600" : "text-red-500")}>
                  {new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(rowSummary)}
                </TableCell>
                <TableCell className="py-2 text-center">
                  <Badge variant={item.status === 'won' ? 'default' : item.status === 'lost' ? 'secondary' : 'outline'}
                    className={cn(
                      "text-[10px] h-5 px-1.5",
                      item.status === 'won' && "bg-green-500",
                      item.status === 'lost' && "bg-slate-500",
                      item.status === 'pending' && "bg-blue-500",
                      item.status === 'cancelled' && "bg-red-500"
                    )}
                  >
                    {item.status === 'won' ? 'ถูกรางวัล' :
                      item.status === 'lost' ? 'ไม่ถูก' :
                        item.status === 'pending' ? 'รอผล' : 'ยกเลิก'}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function MemberBillList({ userId, username, dateRange, status }: { userId: string, username: string, dateRange: { from: Date, to: Date }, status: string }) {
  const [page, setPage] = useState(1);
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null);

  const startDateStr = format(dateRange.from, "yyyy-MM-dd");
  const endDateStr = format(dateRange.to, "yyyy-MM-dd");

  const { data, isLoading } = useQuery<BillsResponse>({
    queryKey: ["/api/all-bills", userId, startDateStr, endDateStr, page, status],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("startDate", startDateStr);
      params.append("endDate", endDateStr);
      params.append("targetUserId", userId); // Fetch specifically by ID instead of username substring
      params.append("page", page.toString());
      params.append("limit", "20");
      params.append("status", status); // Filter by status

      const baseUrl = import.meta.env.VITE_API_URL || "";
      const res = await fetch(`${baseUrl}/api/all-bills?${params.toString()}`, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Failed to fetch bills");
      return res.json();
    },
  });

  // Group bills by Lottery Name
  const billsByLottery = React.useMemo(() => {
    if (!data?.bills) return {};
    const groups: Record<string, any[]> = {};
    data.bills.forEach(bill => {
      const lotteryName = bill.lottery?.name || "Unknown Lottery";
      if (!groups[lotteryName]) groups[lotteryName] = [];
      groups[lotteryName].push(bill);
    });
    return groups;
  }, [data?.bills]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          รายการบิลของ {username}
        </CardTitle>
        <CardDescription>
          รายการบิลทั้งหมดในช่วงเวลาที่เลือก แยกตามหวย (สรุปผล)
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : data && data.bills.length > 0 ? (
          <>
            <div className="space-y-8">
              {Object.entries(billsByLottery).map(([lotteryName, bills]) => (
                <div key={lotteryName} className="border rounded-lg overflow-hidden">
                  <div className="bg-primary/5 px-4 py-2 border-b font-medium text-primary flex items-center gap-2">
                    <Trophy className="h-4 w-4" />
                    {lotteryName} ({bills.filter(b => b.status !== 'cancelled').length} บิล)
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>เลขที่บิล</TableHead>
                        <TableHead>งวดหวย</TableHead>
                        <TableHead>วันที่/เวลา</TableHead>
                        <TableHead className="text-right">ยอดแทง</TableHead>
                        <TableHead className="text-right">ค่าคอม</TableHead>
                        <TableHead className="text-right">ถูกรางวัล</TableHead>
                        <TableHead className="text-right">สรุป</TableHead>
                        <TableHead>หมายเหตุ</TableHead>
                        <TableHead>สถานะ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bills.map((bill) => (
                        <Fragment key={bill.id}>
                          <TableRow
                            className="hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => setExpandedBillId(expandedBillId === bill.id ? null : bill.id)}
                          >
                            <TableCell className="font-mono text-xs">
                              <div className="flex items-center gap-1">
                                {expandedBillId === bill.id ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                                {bill.id.slice(0, 8)}...
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {bill.round?.roundDate ? format(new Date(bill.round.roundDate), "dd/MM/yy") : "-"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {format(new Date(bill.createdAt), "dd/MM/yy HH:mm")}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(parseFloat(bill.totalAmount))}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground text-xs">
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(parseFloat(bill.totalCommission))}
                            </TableCell>
                            <TableCell className="text-right">
                              {parseFloat(bill.totalWin) > 0 ? (
                                <span className="text-emerald-600 font-bold">+{new Intl.NumberFormat("th-TH").format(parseFloat(bill.totalWin))}</span>
                              ) : "-"}
                            </TableCell>
                            <TableCell className={cn("text-right font-bold", (parseFloat(bill.totalWin) - (parseFloat(bill.totalAmount) - parseFloat(bill.totalCommission))) >= 0 ? "text-emerald-600" : "text-red-500")}>
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(parseFloat(bill.totalWin) - (parseFloat(bill.totalAmount) - parseFloat(bill.totalCommission)))}
                            </TableCell>
                            <TableCell className="text-xs max-w-[150px] truncate">
                              {bill.note || "-"}
                            </TableCell>
                            <TableCell>
                              <Badge variant={bill.status === 'won' ? 'default' : bill.status === 'lost' ? 'secondary' : 'outline'}
                                className={cn(
                                  bill.status === 'won' && "bg-green-500",
                                  bill.status === 'lost' && "bg-slate-500",
                                  bill.status === 'pending' && "bg-blue-500",
                                  bill.status === 'cancelled' && "bg-red-500"
                                )}
                              >
                                {bill.status === 'won' ? 'ถูกรางวัล' :
                                  bill.status === 'lost' ? 'ไม่ถูก' :
                                    bill.status === 'pending' ? 'รอผล' : 'ยกเลิก'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                          {expandedBillId === bill.id && (
                            <TableRow className="bg-muted/20 hover:bg-muted/20">
                              <TableCell colSpan={8} className="p-0">
                                <BillItemsList billId={bill.id} />
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      ))}
                    </TableBody>
                    <TableBody className="border-t-2 border-primary/20 bg-muted/30">
                      {(() => {
                        const activeBills = bills.filter((b) => b.status !== "cancelled");
                        const totalBet = activeBills.reduce((sum, b) => sum + parseFloat(b.totalAmount), 0);
                        const totalComm = activeBills.reduce((sum, b) => sum + parseFloat(b.totalCommission), 0);
                        const totalWin = activeBills.reduce((sum, b) => sum + parseFloat(b.totalWin), 0);
                        const netTotal = totalWin - (totalBet - totalComm);
                        return (
                          <TableRow className="font-bold text-xs">
                            <TableCell colSpan={3} className="text-center">รวมทั้งหมด (ไม่นับบิลยกเลิก)</TableCell>
                            <TableCell className="text-right">
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(totalBet)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground text-xs">
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(totalComm)}
                            </TableCell>
                            <TableCell className="text-right text-emerald-600">
                              {totalWin > 0 ? `+${new Intl.NumberFormat("th-TH").format(totalWin)}` : "-"}
                            </TableCell>
                            <TableCell className={cn("text-right", netTotal >= 0 ? "text-emerald-600" : "text-red-500")}>
                              {new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(netTotal)}
                            </TableCell>
                            <TableCell colSpan={2}></TableCell>
                          </TableRow>
                        );
                      })()}
                    </TableBody>
                  </Table>
                </div>
              ))}
            </div>

            {data.pagination?.totalPages && data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t mt-4">
                <div className="text-sm text-muted-foreground">
                  หน้า {page} / {data.pagination.totalPages}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>ก่อนหน้า</Button>
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(data.pagination!.totalPages, p + 1))} disabled={page === data.pagination!.totalPages}>ถัดไป</Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-8 text-muted-foreground border border-dashed rounded-lg">
            ไม่พบรายการบิลในช่วงเวลานี้ (สรุปผล)
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface ChildSummary {
  userId: string;
  username: string;
  name: string | null;
  level: UserLevel;
  sharePercent: number;
  isIndependent: boolean;
  originalBet?: number;

  // Granular Breakdown
  memberBet: number;
  memberDiscount: number;
  memberWin: number;
  memberTotal: number;

  agentHold: number;
  agentDiscount: number;
  agentWin: number;
  agentTotal: number;

  companySend: number;
  companyDiscount: number;
  companyWin: number;
  companyTotal: number;

  // Legacy / Computed
  totalBet: number;
  heldAmount: number;
  commission: number;
  winAmount: number;
  netTotal: number;
  clearDownline: number;
  clearUpline: number;
  mySharePercent?: number;
  myHeldAmount?: number;
}

interface LotterySummary {
  lotteryId: string;
  lotteryName: string;
  roundDate: string;
  closeTime: string;
  roundId?: string;
  originalBet?: number;
  totalBet?: number;
  memberBet: number;
  memberDiscount: number;
  memberWin: number;
  memberTotal: number;
  agentHold: number;
  agentDiscount: number;
  agentWin: number;
  agentTotal: number;
  companySend: number;
  companyDiscount: number;
  companyWin: number;
  companyTotal: number;
  netTotal: number;
}

interface SummaryReportData {
  children: ChildSummary[];
  byLottery: LotterySummary[];
  byRound?: LotterySummary[];
  totals: {
    totalBet: number;
    heldAmount: number;
    commission: number;
    winAmount: number;
    netTotal: number;
    clearDownline: number;
    clearUpline: number;
    originalBet?: number;

    // Granular Totals
    memberBet?: number; // Optional because legacy calls might not have it yet? No, backend sends it.
    memberDiscount: number;
    memberWin: number;
    memberTotal: number;
    agentHold: number;
    agentDiscount: number;
    agentWin: number;
    agentTotal: number;
    companySend: number;
    companyDiscount: number;
    companyWin: number;
    companyTotal: number;
  };
  currentUserSharePercent: number;
  currentUserLevel: string;
  isMemberView?: boolean;
  pendingRounds?: {
    id: string;
    lotteryName: string;
    roundDate: string;
    billCount: number;
    totalBet: number;
    heldAmount: number;
    commission: number;
    netTotal: number;
  }[];
}

function getLevelColor(level: UserLevel): string {
  const colors: Record<UserLevel, string> = {
    admin: "bg-red-500",
    partner: "bg-blue-500",
    super: "bg-cyan-500",
    senior: "bg-teal-500",
    master: "bg-green-500",
    superagent: "bg-purple-500",
    agent: "bg-yellow-500 text-black",
    member: "bg-gray-500",
  };
  return colors[level] || "bg-gray-500";
}

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock } from "lucide-react";

// Memoized formatter
const formatNumber = (num: number | string) => {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(num));
};

// Summary Card Component for better organization
interface SummaryCardProps {
  title: string;
  value: number;
  subtitle: string;
  icon: React.ReactNode;
  colorClass?: string;
  bgClass?: string;
  showSign?: boolean;
  positiveLabel?: string;
  negativeLabel?: string;
  testId?: string;
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  colorClass,
  bgClass,
  showSign = false,
  positiveLabel,
  negativeLabel,
  testId
}: SummaryCardProps) {
  const isPositive = value >= 0;
  const displayColor = colorClass || (showSign ? (isPositive ? "text-green-600 dark:text-green-500" : "text-red-600 dark:text-red-500") : "text-foreground");
  const displaySubtitle = showSign
    ? (isPositive ? positiveLabel : negativeLabel) || subtitle
    : subtitle;

  return (
    <Card className={cn("relative overflow-hidden transition-all hover:shadow-md border-0", bgClass || "bg-gradient-to-br from-muted/50 to-muted")}>
      <div className="absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full bg-white/10 dark:bg-white/5" />
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <div className="p-2 rounded-lg bg-muted">
          {icon}
        </div>
      </CardHeader>
      <CardContent>
        <p className={cn("text-2xl font-bold", displayColor)} data-testid={testId}>
          {showSign && isPositive && value !== 0 ? "+" : ""}{formatNumber(value)}
        </p>
        <p className="text-xs text-muted-foreground mt-1">{displaySubtitle}</p>
      </CardContent>
    </Card>
  );
}

interface LotterySelectionFilterProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  allLotteries: Lottery[];
}

function LotterySelectionFilter({ selectedIds, onChange, allLotteries, lotteryGroups }: LotterySelectionFilterProps & { lotteryGroups: any[] }) {
  const groupedLotteries = useMemo(() => groupAndSortLotteries(allLotteries, lotteryGroups || []), [allLotteries, lotteryGroups]);

  const toggleLottery = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter(item => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const selectAll = () => {
    onChange(allLotteries.map(l => l.id));
  };

  const clearAll = () => {
    onChange([]);
  };

  const isAllSelected = selectedIds.length === allLotteries.length && allLotteries.length > 0;
  const selectedCount = selectedIds.length;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          size="sm" 
          className={cn(
            "h-9 px-3 gap-2 border-primary/20 hover:border-primary/50 transition-all shadow-sm",
            selectedCount > 0 ? "bg-primary/5 text-primary border-primary/30" : "bg-background"
          )}
        >
          <Filter className="h-4 w-4" />
          <span className="text-xs font-semibold">กรองตามหวย</span>
          {selectedCount > 0 && (
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] bg-primary text-primary-foreground border-none">
              {isAllSelected ? "ทั้งหมด" : selectedCount}
            </Badge>
          )}
          <ChevronDown className="h-3 w-3 opacity-50" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[1000px] w-[95vw] p-0 overflow-hidden border-primary/20 shadow-2xl bg-[#0f172a]">
        <DialogHeader className="p-6 border-b border-primary/10 bg-muted/20">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <DialogTitle className="text-xl font-bold flex items-center gap-2 text-primary">
                <Grid className="h-5 w-5" />
                เลือกหวยเพื่อดูรายงาน
              </DialogTitle>
              <p className="text-xs text-muted-foreground italic">
                * เลือกหวยที่คุณต้องการกรองข้อมูล หากไม่เลือกจะแสดงทั้งหมด
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button 
                variant="outline" 
                size="sm" 
                className="h-9 text-xs px-3 gap-2 border-primary/30 text-primary hover:bg-primary/10" 
                onClick={selectAll}
              >
                <CheckCircle2 className="h-4 w-4" /> เลือกทั้งหมด
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="h-9 text-xs px-3 gap-2 border-muted-foreground/30 text-muted-foreground hover:bg-red-500/10 hover:text-red-500" 
                onClick={clearAll}
              >
                <X className="h-4 w-4" /> ล้างทั้งหมด
              </Button>
            </div>
          </div>
        </DialogHeader>
        
        <ScrollArea className="h-[65vh] p-6 lg:p-8">
          <div className="flex flex-col gap-10">
            {groupedLotteries.map((group) => (
              <div key={group.groupId} className="space-y-5">
                <div className="flex items-center gap-3 border-l-4 border-primary pl-4">
                  <span className="text-sm font-black text-foreground/90 tracking-[0.2em] uppercase">{group.groupName}</span>
                  <Badge variant="secondary" className="text-[11px] h-5 px-2 font-bold bg-primary/20 text-primary border-none">{group.lotteries.length}</Badge>
                  <Separator className="flex-1 ml-4 opacity-10" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {group.lotteries.map((lottery) => {
                    const isSelected = selectedIds.includes(lottery.id);
                    return (
                      <div 
                        key={lottery.id} 
                        className={cn(
                          "flex items-center space-x-3 py-3 px-4 rounded-xl transition-all cursor-pointer group border-2 shadow-sm",
                          isSelected 
                            ? "bg-primary/10 border-primary/40 ring-2 ring-primary/10" 
                            : "bg-[#1e293b] border-white/5 hover:border-primary/30 hover:bg-[#334155]"
                        )}
                        onClick={() => toggleLottery(lottery.id)}
                      >
                        <Checkbox 
                          id={`lottery-${lottery.id}`} 
                          checked={isSelected}
                          onCheckedChange={() => toggleLottery(lottery.id)}
                          className="h-4.5 w-4.5 rounded-md border-2 border-muted-foreground/50 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                        />
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <FlagIcon 
                            code={(lottery as any).flagCode || (lottery as any).countryCode} 
                            className="h-4 w-6 rounded-[2px] object-cover shadow-sm flex-shrink-0" 
                          />
                          <label
                            htmlFor={`lottery-${lottery.id}`}
                            className={cn(
                              "text-[13px] leading-tight font-bold cursor-pointer truncate",
                              isSelected ? "text-primary" : "text-foreground/70 group-hover:text-foreground"
                            )}
                          >
                            {lottery.name}
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const [dateRange, setDateRange] = useState<string>("today");
  const [selectedRange, setSelectedRange] = useState<DateRange | undefined>({
    from: new Date(),
    to: new Date(),
  });
  // Fixed to settled as pending results moved to its own page
  const reportStatus = "settled";
  const [viewStack, setViewStack] = useState<{ id: string, name: string, level?: string }[]>([]);
  const currentView = viewStack.length > 0 ? viewStack[viewStack.length - 1] : null;

  // Tab state to control logic for date picker
  const [activeTab, setActiveTab] = useState("downline");
  const [selectedLotteryIds, setSelectedLotteryIds] = useState<string[]>([]);
  const [expandedLotteries, setExpandedLotteries] = useState<Record<string, boolean>>({});

  // กรองเฉพาะสายที่มียอดแทงจริง (Default: ON)
  const [onlyWithBets, setOnlyWithBets] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("report_only_with_bets");
      return saved !== null ? saved === "true" : true; // Default: ON
    } catch {
      return true;
    }
  });

  const handleToggleOnlyWithBets = (checked: boolean) => {
    setOnlyWithBets(checked);
    try {
      localStorage.setItem("report_only_with_bets", String(checked));
    } catch {}
  };

  const toggleLotteryExpanded = (lotteryId: string) => {
    setExpandedLotteries(prev => ({ ...prev, [lotteryId]: !prev[lotteryId] }));
  };

  const { data: allLotteriesData } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
    queryFn: async () => {
      const res = await fetch("/api/lotteries", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch lotteries");
      return res.json();
    }
  });

  const { data: lotteryGroups } = useQuery<any[]>({
    queryKey: ["/api/lottery-groups"],
    queryFn: async () => {
      const res = await fetch("/api/lottery-groups", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch lottery groups");
      return res.json();
    }
  });

  // Date selection is now allowed for both tabs to support range viewing in Lottery Summary


  const rangeData = useMemo(() => {
    // Standard Calendar Day (00:00 cutoff) logic as requested
    const now = new Date();
    let from = now;
    let to = now;

    if (dateRange === 'yesterday') {
      const d = addDays(now, -1);
      from = d; to = d;
    } else if (dateRange === 'week') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === 'lastWeek') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1) - 7;
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === 'month') {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (dateRange === 'lastMonth') {
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (dateRange === 'custom') {
      if (selectedRange?.from) {
        from = selectedRange.from;
        to = selectedRange.to || selectedRange.from;
      }
    }
    return { from, to };
  }, [dateRange, selectedRange]);

  const { data: report, isLoading } = useQuery<SummaryReportData>({
    queryKey: [
      "/api/summary-report",
      dateRange,
      dateRange === "custom" ? selectedRange?.from?.toISOString() : null,
      dateRange === "custom" ? selectedRange?.to?.toISOString() : null,
      reportStatus,
      viewStack.length > 0 ? viewStack[viewStack.length - 1].id : "root",
      selectedLotteryIds.sort().join(",")
    ],
    queryFn: async () => {
      const queryParams = new URLSearchParams();
      queryParams.append("range", dateRange);
      queryParams.append("status", reportStatus);
      if (dateRange === "custom") {
        if (selectedRange?.from) {
          queryParams.append("startDate", format(selectedRange.from, "yyyy-MM-dd"));
        }
        const endDate = selectedRange?.to || selectedRange?.from;
        if (endDate) {
          queryParams.append("endDate", format(endDate, "yyyy-MM-dd"));
        }
      }

      if (viewStack.length > 0) {
        queryParams.append("targetUserId", viewStack[viewStack.length - 1].id);
      }

      if (selectedLotteryIds.length > 0) {
        queryParams.append("lotteryIds", selectedLotteryIds.join(","));
      }

      const baseUrl = import.meta.env.VITE_API_URL || "";
      const res = await fetch(`${baseUrl}/api/summary-report?${queryParams.toString()}`, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Failed to fetch report");
      return res.json() as Promise<SummaryReportData>;
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes (prevents reloading when switching tabs back and forth)
    refetchOnWindowFocus: false,
  });

  const getDateRangeLabel = useCallback(() => {
    // if (reportStatus === 'pending') return "รอผลรางวัล (ทั้งหมด)"; // Allow date selection label for pending too
    switch (dateRange) {
      case "today": return "วันนี้";
      case "yesterday": return "เมื่อวาน";
      case "week": return "สัปดาห์นี้";
      case "lastWeek": return "สัปดาห์ที่แล้ว";
      case "month": return "เดือนนี้";
      case "lastMonth": return "เดือนที่แล้ว";
      case "custom":
        if (selectedRange?.from) {
          if (selectedRange.to) {
            return `${format(selectedRange.from, "d MMM yyyy", { locale: th })} - ${format(selectedRange.to, "d MMM yyyy", { locale: th })}`;
          }
          return format(selectedRange.from, "d MMM yyyy", { locale: th });
        }
        return "เลือกช่วงเวลา";
      default: return "วันนี้";
    }
  }, [reportStatus, dateRange, selectedRange]);

  const dateDisplayText = useMemo(() => {
    // Standard Calendar Day (00:00 cutoff) logic as requested
    const now = new Date();
    let from = now;
    let to = now;

    if (dateRange === 'yesterday') {
      const d = addDays(now, -1);
      from = d; to = d;
    } else if (dateRange === 'week') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === 'lastWeek') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1) - 7;
      start.setDate(diff);
      from = start;
      to = addDays(start, 6);
    } else if (dateRange === 'month') {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    } else if (dateRange === 'lastMonth') {
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 0);
    }

    return `${format(from, "d MMM yyyy", { locale: th })} - ${format(to, "d MMM yyyy", { locale: th })}`;
  }, [dateRange]);

  // Generate date options for the last 30 days
  const dateOptions = useMemo(() => {
    const options = [];
    const today = new Date();
    for (let i = 0; i < 30; i++) {
      const date = addDays(today, -i);
      options.push({
        value: format(date, "yyyy-MM-dd"),
        label: format(date, "d MMM yyyy (EEEE)", { locale: th }),
        date: date
      });
    }
    return options;
  }, []);

  // Handle dropdown date change
  const handleDateDropdownChange = (value: string) => {
    if (value === "today") {
      setDateRange("today");
      setSelectedRange({ from: new Date(), to: new Date() });
    } else {
      setDateRange("custom");
      const selectedDate = new Date(value);
      setSelectedRange({ from: selectedDate, to: selectedDate });
    }
  };

  const myProfit = report?.totals.netTotal || 0;

  // กรองเฉพาะสายที่มียอดแทงจริงในช่วงเวลาที่เลือก
  const hasActiveBet = useCallback((child: ChildSummary) => {
    const orig = Number(child.originalBet || 0);
    const total = Number(child.totalBet || 0);
    const member = Number(child.memberBet || 0);
    const hold = Number(child.agentHold || 0);
    const send = Number(child.companySend || 0);
    return orig > 0 || total > 0 || member > 0 || hold > 0 || send > 0;
  }, []);

  const totalChildrenCount = report?.children?.length || 0;
  const activeChildrenCount = useMemo(() => {
    if (!report?.children) return 0;
    return report.children.filter(hasActiveBet).length;
  }, [report?.children, hasActiveBet]);

  const displayedChildren = useMemo(() => {
    if (!report?.children) return [];
    if (!onlyWithBets) return report.children;
    return report.children.filter(hasActiveBet);
  }, [report?.children, onlyWithBets, hasActiveBet]);

  return (
    <div className="space-y-6">
      <ReportsNavHeader />
      {/* Header Section */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-primary" />
              รายงานสรุป
            </h1>
            <p className="text-muted-foreground">
              {report?.isMemberView
                ? "สรุปยอดการแทงของคุณ และยอดที่ต้องเคลียร์กับหัวสาย"
                : `สรุปยอดสายงานของคุณ - หุ้นที่คุณถือ: ${report?.currentUserSharePercent || user?.sharePercent || 0}%`
              }
            </p>
          </div>

        </div>

        {/* Date Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex gap-2 flex-wrap items-center">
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

              {dateRange === "custom" ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" data-testid="button-date-picker" className={cn("w-[260px] justify-start text-left font-normal", !selectedRange && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {selectedRange?.from ? (
                        selectedRange.to ? (
                          <>
                            {format(selectedRange.from, "d MMM yyyy", { locale: th })} -{" "}
                            {format(selectedRange.to, "d MMM yyyy", { locale: th })}
                          </>
                        ) : (
                          format(selectedRange.from, "d MMM yyyy", { locale: th })
                        )
                      ) : (
                        <span>เลือกช่วงเวลา</span>
                      )}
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
              ) : (
                <Button variant="outline" className="w-[260px] justify-start text-left font-normal cursor-default hover:bg-background">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateDisplayText}
                </Button>
              )}

              <div className="flex-1" />

              <Button variant="outline" data-testid="button-export">
                <Download className="mr-2 h-4 w-4" />
                ส่งออก
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navigation Breadcrumb */}
      {viewStack.length > 0 && (
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            className="gap-1"
            onClick={() => setViewStack(prev => prev.slice(0, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
            ย้อนกลับ
          </Button>

          <div className="flex items-center gap-1 text-sm text-muted-foreground bg-muted/50 p-1 px-3 rounded-md border">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 flex gap-1 hover:text-primary"
              onClick={() => setViewStack([])}
            >
              <Home className="w-3 h-3" />
              Main
            </Button>
            {viewStack.map((item, index) => (
              <div key={item.id} className="flex items-center gap-0">
                <ChevronRight className="w-3 h-3 opacity-50" />
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "h-6 px-2",
                    index === viewStack.length - 1 ? "font-bold text-foreground pointer-events-none" : "hover:text-primary"
                  )}
                  onClick={() => setViewStack(prev => prev.slice(0, index + 1))}
                  disabled={index === viewStack.length - 1}
                >
                  {item.name}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}


      {/* Member View Summary & Bill List */}
      {report?.isMemberView && (
        <div className="space-y-6">
          {/* Global Totals */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">ยอดแทงรวม</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-2xl font-bold">{formatNumber(report.totals.originalBet || report.totals.totalBet)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">ค่าคอมมิชชั่น</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-2xl font-bold text-green-600">+{formatNumber(report.totals.commission)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">ถูกรางวัล</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="text-2xl font-bold text-emerald-600">+{formatNumber(report.totals.winAmount)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">ยอดสุทธิ</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className={cn("text-2xl font-bold", report.totals.netTotal >= 0 ? "text-green-600" : "text-red-600")}>
                  {report.totals.netTotal >= 0 ? "+" : ""}{formatNumber(report.totals.netTotal)}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Global Bill List */}
          <MemberBillList
            userId={user?.id || ""}
            username={user?.username || ""}
            dateRange={rangeData}
            status={reportStatus}
          />
        </div>
      )}


      {/* Children Summary Table OR Member Bill List */}
      {!report?.isMemberView && (
        currentView?.level === 'member' && currentView ? (
          <MemberBillList
            userId={currentView.id}
            username={currentView.name}
            dateRange={rangeData}
            status={reportStatus}
          />
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6 gap-4 bg-transparent h-auto p-0">
              <TabsTrigger
                value="downline"
                className="gap-2 h-14 border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 data-[state=active]:from-indigo-500/20 data-[state=active]:to-purple-500/20 data-[state=active]:border-indigo-500 text-foreground animate-pulse hover:animate-none transition-all duration-500"
              >
                <div className="p-2 rounded-full bg-indigo-500/20">
                  <Users className="h-5 w-5 text-indigo-500" />
                </div>
                <div className="flex flex-col items-start">
                  <span className="font-bold text-base">สรุปตามลูกสาย</span>
                  <span className="text-[10px] text-muted-foreground font-normal">ดูยอดแยกรายบุคคล</span>
                </div>
              </TabsTrigger>
              <TabsTrigger
                value="lottery"
                className="gap-2 h-14 border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 data-[state=active]:from-emerald-500/20 data-[state=active]:to-teal-500/20 data-[state=active]:border-emerald-500 text-foreground animate-pulse hover:animate-none transition-all duration-500"
              >
                <div className="p-2 rounded-full bg-emerald-500/20">
                  <Trophy className="h-5 w-5 text-emerald-500" />
                </div>
                <div className="flex flex-col items-start">
                  <span className="font-bold text-base">สรุปตามหวย</span>
                  <span className="text-[10px] text-muted-foreground font-normal">ดูยอดแยกประเภทหวย</span>
                </div>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="downline">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      สรุปยอดแยกตามลูกสาย
                    </CardTitle>
                  </div>
                  <div className="flex items-center gap-3">
                    {/* Toggle สวิตช์: กรองเฉพาะสายที่มียอดแทงจริง (Default: ON) */}
                    <div className="flex items-center gap-2 bg-muted/60 hover:bg-muted/80 transition-colors px-3 py-1.5 rounded-lg border border-border/50 text-xs">
                      <Switch
                        id="only-with-bets-toggle"
                        checked={onlyWithBets}
                        onCheckedChange={handleToggleOnlyWithBets}
                        className="scale-90 data-[state=checked]:bg-primary"
                      />
                      <label
                        htmlFor="only-with-bets-toggle"
                        className="cursor-pointer font-medium select-none text-foreground flex items-center gap-1.5"
                      >
                        <span>เฉพาะสายที่มียอดแทง</span>
                        {totalChildrenCount > 0 && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 font-mono font-bold">
                            {onlyWithBets ? `${activeChildrenCount}/${totalChildrenCount}` : `${totalChildrenCount}`}
                          </Badge>
                        )}
                      </label>
                    </div>

                    {viewStack.length === 0 && allLotteriesData && (
                      <LotterySelectionFilter 
                        selectedIds={selectedLotteryIds} 
                        onChange={setSelectedLotteryIds}
                        allLotteries={allLotteriesData}
                        lotteryGroups={lotteryGroups || []}
                      />
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {isLoading ? (
                    <div className="p-4 space-y-3">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-12 w-full" />
                      ))}
                    </div>
                  ) : report?.children && report.children.length > 0 ? (
                    <div className="overflow-x-auto -mx-1 overscroll-x-contain touch-pan-x">
                      <div className="min-w-[1200px]">
                        <Table className="border border-border w-full text-[10px] tracking-tight">
                          <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                            <TableRow className="bg-muted">
                              <TableHead colSpan={2} className="text-center align-middle border-r border-border/60 font-bold text-[11px] p-1 h-8">ตลาด</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold border-r border-border/60 bg-blue-500/15 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 p-1 text-[11px] h-8">สมาชิก</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold border-r border-border/60 bg-purple-500/15 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 p-1 text-[11px] h-8">{currentView ? currentView.name : user?.username} (คุณ)</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold bg-orange-500/15 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 p-1 text-[11px] h-8">บริษัท(หัวสาย)</TableHead>
                            </TableRow>
                            <TableRow className="bg-muted/50 text-[11px]">
                              <TableHead className="text-center border-r border-border/40 h-8 px-1 pl-2">ชื่อลูกสาย</TableHead>
                              <TableHead className="text-center border-r border-border/60 h-8 px-1 font-bold">ยอดรวม</TableHead>

                              {/* ลูกสาย(รับเข้า) Columns */}
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ยอดรับ</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center border-r border-border/60 font-bold bg-blue-500/5 h-8 px-1">รวม</TableHead>

                              {/* Agent Columns */}
                              <TableHead className="text-center border-r border-border/40 font-bold text-purple-700 dark:text-purple-400 h-8 px-1">ถือสู้</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center border-r border-border/60 font-bold bg-purple-500/5 h-8 px-1">รวม</TableHead>

                              {/* Company Columns */}
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ถือสู้</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r border-border/40 h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center font-bold bg-orange-500/5 h-8 px-1">รวม</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {displayedChildren.length > 0 ? (
                              displayedChildren.map((child, index) => {

                                // ยอดที่ลูกสายส่งเข้ามา (Member Column) - ใช้ค่าจาก Backend โดยตรง
                                const receivedAmount = child.memberBet;
                                // ส่วนลดของลูกสาย
                                const receivedDiscount = child.memberDiscount;
                                // ถูกรางวัลของลูกสาย
                                const receivedWin = child.memberWin;
                                const receivedTotal = child.memberTotal;

                                return (
                                  <TableRow
                                    key={child.userId}
                                    className={cn(index % 2 === 0 ? "bg-muted/15" : "bg-transparent", "hover:bg-muted/30 border-b border-border/40")}
                                  >
                                    <TableCell className="font-medium border-r border-border/40 py-1 px-1">
                                      <div className="flex flex-col">
                                        <button
                                          className="text-left font-bold text-primary hover:underline truncate max-w-[80px] text-[11px]"
                                          onClick={() => setViewStack(prev => [...prev, { id: child.userId, name: child.username, level: child.level }])}
                                        >
                                          {child.username}
                                        </button>
                                        <div className="flex flex-col gap-0.5 text-[9px] text-muted-foreground mt-0.5">
                                          {child.name && <span className="font-medium text-foreground">{child.name}</span>}
                                          <span>{USER_LEVEL_NAMES[child.level]}</span>
                                        </div>
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right border-r border-border/40 tabular-nums py-1 px-1 font-bold whitespace-nowrap">{formatNumber(child.originalBet || child.totalBet)}</TableCell>

                                    {/* ลูกสาย(รับเข้า) - ยอดที่ลูกสายส่งมาให้เรา */}
                                    <TableCell className="text-right border-r border-border/40 tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(receivedAmount)}</TableCell>
                                    <TableCell className="text-right border-r border-border/40 tabular-nums text-red-600 dark:text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(receivedDiscount)}</TableCell>
                                    <TableCell className="text-right border-r border-border/40 tabular-nums text-red-600 dark:text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(receivedWin)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/40 font-bold tabular-nums bg-blue-500/10 py-1 px-1 whitespace-nowrap", receivedTotal >= 0 ? "text-emerald-600 dark:text-green-400" : "text-red-600 dark:text-red-500")}>
                                      {formatNumber(receivedTotal)}
                                    </TableCell>

                                    {/* Agent Data */}
                                    <TableCell className="text-right border-r border-border/40 font-bold text-purple-700 dark:text-purple-400 tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(child.agentHold)}</TableCell>
                                    <TableCell className="text-right border-r border-border/40 tabular-nums text-red-600 dark:text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(child.agentDiscount)}</TableCell>
                                    <TableCell className="text-right border-r border-border/40 tabular-nums text-red-600 dark:text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(child.agentWin)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/40 font-bold tabular-nums bg-purple-500/10 py-1 px-1 whitespace-nowrap", child.agentTotal >= 0 ? "text-emerald-600 dark:text-green-400" : "text-red-600 dark:text-red-500")}>
                                      {formatNumber(child.agentTotal)}
                                    </TableCell>

                                    {/* Company Data */}
                                    <TableCell className="text-right border-r border-border/40 tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(child.companySend)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/40 tabular-nums py-1 px-1 whitespace-nowrap", child.companyDiscount >= 0 ? "text-emerald-600 dark:text-green-400" : "text-red-600 dark:text-red-500")}>{formatNumber(child.companyDiscount)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/40 tabular-nums py-1 px-1 whitespace-nowrap", child.companyWin >= 0 ? "text-emerald-600 dark:text-green-400" : "text-red-600 dark:text-red-500")}>{formatNumber(child.companyWin)}</TableCell>
                                    <TableCell className={cn("text-right font-bold tabular-nums bg-orange-500/10 py-1 px-1 whitespace-nowrap", child.companyTotal >= 0 ? "text-emerald-600 dark:text-green-400" : "text-red-600 dark:text-red-500")}>
                                      {formatNumber(child.companyTotal)}
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            ) : (
                              <TableRow>
                                <TableCell colSpan={14} className="text-center py-10">
                                  <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                    <Filter className="h-8 w-8 text-muted-foreground/40" />
                                    <p className="text-sm font-medium">ไม่พบสายที่มียอดแทงจริงในช่วงเวลานี้</p>
                                    {totalChildrenCount > 0 ? (
                                      <>
                                        <p className="text-xs text-muted-foreground/80">
                                          (มีลูกสายทั้งหมด {totalChildrenCount} คน ที่ไม่มีการแทงในช่วงเวลานี้)
                                        </p>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          className="mt-2 text-xs h-7"
                                          onClick={() => handleToggleOnlyWithBets(false)}
                                        >
                                          แสดงลูกสายทั้งหมด ({totalChildrenCount} คน)
                                        </Button>
                                      </>
                                    ) : (
                                      <p className="text-xs text-muted-foreground/80">ไม่พบข้อมูลลูกสาย</p>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                          {!isLoading && report?.totals && (
                            <TableBody className="border-t-2 border-primary/20">
                              {(() => {
                                // คำนวณยอดรับเข้าจากลูกสาย
                                const totalReceivedAmount = (report.totals.memberBet || 0); // Use memberBet directly
                                const totalReceivedDiscount = (report.totals.memberDiscount || 0);
                                const totalReceivedWin = (report.totals.memberWin || 0);
                                const totalReceivedTotal = (report.totals.memberTotal || 0);

                                return (
                                  <TableRow className="bg-muted font-bold text-[10px] border-b border-border/60">
                                    <TableCell className="border-r border-border/60 py-2 text-center">รวมทั้งหมด</TableCell>
                                    {/* Original Total Bet */}
                                    <TableCell className="text-right border-r border-border/60 py-2">{formatNumber(report.totals.originalBet || report.totals.totalBet)}</TableCell>
                                    {/* ลูกสาย(รับเข้า) Totals */}
                                    <TableCell className="text-right border-r border-border/60 py-2">{formatNumber(totalReceivedAmount)}</TableCell>
                                    <TableCell className="text-right border-r border-border/60 text-red-700 dark:text-red-500 py-2">{formatNumber(totalReceivedDiscount)}</TableCell>
                                    <TableCell className="text-right border-r border-border/60 text-red-700 dark:text-red-500 py-2">{formatNumber(totalReceivedWin)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", totalReceivedTotal >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(totalReceivedTotal)}</TableCell>
                                    {/* Agent Totals */}
                                    <TableCell className="text-right border-r border-border/60 text-purple-750 dark:text-purple-400 py-2">{formatNumber(report.totals.agentHold)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentDiscount >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentDiscount)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentWin >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentWin)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentTotal >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentTotal)}</TableCell>
                                    {/* Company Totals */}
                                    <TableCell className="text-right border-r border-border/60 py-2">{formatNumber(report.totals.companySend)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.companyDiscount >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.companyDiscount)}</TableCell>
                                    <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.companyWin >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.companyWin)}</TableCell>
                                    <TableCell className={cn("text-right py-2", report.totals.companyTotal >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.companyTotal)}</TableCell>
                                  </TableRow>
                                );
                              })()}
                            </TableBody>
                          )}
                        </Table>
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <FileText className="h-12 w-12 text-muted-foreground/30" />
                        <p className="text-muted-foreground">ยังไม่มีข้อมูลลูกสายในสายงานของคุณ</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="lottery" className="space-y-6">
              {/* ตารางสรุปรายหวยแบบรวม (Table View) */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Trophy className="h-5 w-5" />
                      สรุปยอดแยกตามรายหวย
                    </CardTitle>
                  </div>
                  <div className="flex items-center gap-4">
                    {viewStack.length === 0 && allLotteriesData && (
                      <LotterySelectionFilter 
                        selectedIds={selectedLotteryIds} 
                        onChange={setSelectedLotteryIds}
                        allLotteries={allLotteriesData}
                        lotteryGroups={lotteryGroups || []}
                      />
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {isLoading ? (
                    <div className="p-4 space-y-3">
                      {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-12 w-full" />
                      ))}
                    </div>
                  ) : report?.byLottery && report.byLottery.length > 0 ? (
                    <div className="overflow-x-auto -mx-1 overscroll-x-contain touch-pan-x">
                      <div className="min-w-[1200px]">
                        <Table className="border-collapse w-full text-[10px] tracking-tight">
                          <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                            <TableRow className="bg-muted">
                              <TableHead colSpan={2} className="text-center align-middle border-r border-white/20 font-bold text-[11px] p-1 h-8">ตลาด</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold border-r border-white/20 bg-blue-500/10 text-blue-400 p-1 text-[11px] h-8">สมาชิก (รับเข้า)</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold border-r border-white/20 bg-purple-500/10 text-purple-400 p-1 text-[11px] h-8">{currentView ? currentView.name : user?.username} (คุณ/ถือสู้)</TableHead>
                              <TableHead colSpan={4} className="text-center font-bold bg-orange-500/10 text-orange-400 p-1 text-[11px] h-8">บริษัท (หัวสาย/ส่งต่อ)</TableHead>
                            </TableRow>
                            <TableRow className="bg-muted/50 text-[11px]">
                              <TableHead className="text-center border-r h-8 px-1 pl-2">ชื่อหวย</TableHead>
                              <TableHead className="text-center border-r border-white/20 h-8 px-1 font-bold">ยอดรายการ</TableHead>

                              {/* Member Columns */}
                              <TableHead className="text-center border-r h-8 px-1">ยอดรับ</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center border-r border-white/20 font-bold bg-blue-500/5 h-8 px-1">รวม</TableHead>

                              {/* Agent Columns */}
                              <TableHead className="text-center border-r font-bold text-purple-400 h-8 px-1">ถือสู้</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center border-r border-white/20 font-bold bg-purple-500/5 h-8 px-1">รวม</TableHead>

                              {/* Company Columns */}
                              <TableHead className="text-center border-r h-8 px-1">ส่งต่อ</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ส่วนลด</TableHead>
                              <TableHead className="text-center border-r h-8 px-1">ถูกรางวัล</TableHead>
                              <TableHead className="text-center font-bold bg-orange-500/5 h-8 px-1">รวม</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {[...report.byLottery].sort((a, b) => (a.closeTime || "00:00").localeCompare(b.closeTime || "00:00")).map((lot, index) => (
                              <React.Fragment key={lot.lotteryId}>
                                <TableRow
                                  className={cn(index % 2 === 0 ? "bg-black/20" : "bg-black/10", "hover:bg-white/5 cursor-pointer")}
                                  onClick={() => toggleLotteryExpanded(lot.lotteryId)}
                                >
                                  <TableCell className="font-bold border-r py-2 px-1 text-[11px] text-foreground">
                                    <div className="flex items-center gap-1">
                                      {expandedLotteries[lot.lotteryId] ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                                      <span className="truncate">{lot.lotteryName}</span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right border-r tabular-nums py-1 px-1 font-bold whitespace-nowrap">
                                    {formatNumber(lot.originalBet || lot.totalBet || 0)}
                                  </TableCell>

                                  {/* Member (รับเข้า) */}
                                  <TableCell className="text-right border-r tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(lot.memberBet)}</TableCell>
                                  <TableCell className="text-right border-r tabular-nums text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(lot.memberDiscount)}</TableCell>
                                  <TableCell className="text-right border-r tabular-nums text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(lot.memberWin)}</TableCell>
                                  <TableCell className={cn("text-right border-r font-bold tabular-nums bg-blue-500/10 py-1 px-1 whitespace-nowrap", lot.memberTotal >= 0 ? "text-green-500" : "text-red-500")}>
                                    {formatNumber(lot.memberTotal)}
                                  </TableCell>

                                  {/* Agent (ถือสู้) */}
                                  <TableCell className="text-right border-r font-bold text-purple-400 tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(lot.agentHold)}</TableCell>
                                  <TableCell className="text-right border-r tabular-nums text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(lot.agentDiscount)}</TableCell>
                                  <TableCell className="text-right border-r tabular-nums text-red-400 py-1 px-1 whitespace-nowrap">{formatNumber(lot.agentWin)}</TableCell>
                                  <TableCell className={cn("text-right border-r font-bold tabular-nums bg-purple-500/10 py-1 px-1 whitespace-nowrap", lot.agentTotal >= 0 ? "text-green-500" : "text-red-500")}>
                                    {formatNumber(lot.agentTotal)}
                                  </TableCell>

                                  {/* Company (ส่งต่อ) */}
                                  <TableCell className="text-right border-r tabular-nums py-1 px-1 whitespace-nowrap">{formatNumber(lot.companySend)}</TableCell>
                                  <TableCell className={cn("text-right border-r tabular-nums py-1 px-1 whitespace-nowrap", lot.companyDiscount >= 0 ? "text-green-500" : "text-red-400")}>{formatNumber(lot.companyDiscount)}</TableCell>
                                  <TableCell className={cn("text-right border-r tabular-nums py-1 px-1 whitespace-nowrap", lot.companyWin >= 0 ? "text-green-500" : "text-red-400")}>{formatNumber(lot.companyWin)}</TableCell>
                                  <TableCell className={cn("text-right font-bold tabular-nums bg-orange-500/10 py-1 px-1 whitespace-nowrap", lot.companyTotal >= 0 ? "text-green-500" : "text-red-500")}>
                                    {formatNumber(lot.companyTotal)}
                                  </TableCell>
                                </TableRow>
                                
                                {expandedLotteries[lot.lotteryId] && (lot as any).children && (lot as any).children.map((child: any) => {
                                  if (!child.totalBet && !child.agentHold) return null; // Skip children with no activity for this lottery
                                  
                                  const childAgentTotal = child.agentHold - child.agentDiscount - child.agentWin;
                                  const childCompanyTotal = child.companySend - child.companyDiscount - child.companyWin;
                                  const childMemberTotal = child.memberBet - child.memberDiscount - child.memberWin;
                                  
                                  return (
                                    <TableRow key={`${lot.lotteryId}-${child.userId}`} className="bg-black/5 hover:bg-black/10">
                                      <TableCell className="border-r py-1 px-1 pl-6 text-[10px]">
                                        <div className="flex flex-col">
                                          <span className="font-medium text-blue-600 dark:text-blue-400 truncate max-w-[80px]">{child.username}</span>
                                          {child.name && <span className="text-[9px] text-muted-foreground truncate max-w-[80px]">{child.name}</span>}
                                        </div>
                                      </TableCell>
                                      <TableCell className="text-right border-r tabular-nums py-1 px-1">{formatNumber(child.totalBet)}</TableCell>
                                      
                                      {/* Member */}
                                      <TableCell className="text-right border-r tabular-nums py-1 px-1">{formatNumber(child.memberBet)}</TableCell>
                                      <TableCell className="text-right border-r tabular-nums py-1 px-1 text-red-400">{formatNumber(child.memberDiscount)}</TableCell>
                                      <TableCell className="text-right border-r tabular-nums py-1 px-1 text-red-400">{formatNumber(child.memberWin)}</TableCell>
                                      <TableCell className={cn("text-right border-r tabular-nums py-1 px-1", childMemberTotal >= 0 ? "text-green-500" : "text-red-500")}>{formatNumber(childMemberTotal)}</TableCell>
                                      
                                      {/* Agent */}
                                      <TableCell className="text-right border-r text-purple-400 tabular-nums py-1 px-1">{formatNumber(child.agentHold)}</TableCell>
                                      <TableCell className="text-right border-r text-red-400 tabular-nums py-1 px-1">{formatNumber(child.agentDiscount)}</TableCell>
                                      <TableCell className="text-right border-r text-red-400 tabular-nums py-1 px-1">{formatNumber(child.agentWin)}</TableCell>
                                      <TableCell className={cn("text-right border-r tabular-nums py-1 px-1", childAgentTotal >= 0 ? "text-green-500" : "text-red-500")}>{formatNumber(childAgentTotal)}</TableCell>
                                      
                                      {/* Company */}
                                      <TableCell className="text-right border-r tabular-nums py-1 px-1">{formatNumber(child.companySend)}</TableCell>
                                      <TableCell className={cn("text-right border-r tabular-nums py-1 px-1", child.companyDiscount >= 0 ? "text-green-500" : "text-red-400")}>{formatNumber(child.companyDiscount)}</TableCell>
                                      <TableCell className={cn("text-right border-r tabular-nums py-1 px-1", child.companyWin >= 0 ? "text-green-500" : "text-red-400")}>{formatNumber(child.companyWin)}</TableCell>
                                      <TableCell className={cn("text-right tabular-nums py-1 px-1", childCompanyTotal >= 0 ? "text-green-500" : "text-red-500")}>{formatNumber(childCompanyTotal)}</TableCell>
                                    </TableRow>
                                  );
                                })}
                              </React.Fragment>
                            ))}
                          </TableBody>
                          {/* Totals Row */}
                          <TableBody className="border-t-2 border-primary/20 bg-muted">
                            <TableRow className="font-bold text-[10px]">
                              <TableCell className="border-r py-2 text-center">รวมทั้งหมด</TableCell>
                              <TableCell className="text-right border-r border-white/20 py-2">{formatNumber(report.totals.originalBet || report.totals.totalBet)}</TableCell>
                              {/* Member Totals */}
                              <TableCell className="text-right border-r py-2">{formatNumber(report.totals.memberBet || 0)}</TableCell>
                              <TableCell className="text-right border-r text-red-600 py-2">{formatNumber(report.totals.memberDiscount || 0)}</TableCell>
                              <TableCell className="text-right border-r text-red-600 py-2">{formatNumber(report.totals.memberWin || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r border-white/20 py-2", (report.totals.memberTotal || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.memberTotal || 0)}</TableCell>
                              {/* Agent Totals */}
                              <TableCell className="text-right border-r text-purple-600 py-2">{formatNumber(report.totals.agentHold || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r py-2", (report.totals.agentDiscount || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.agentDiscount || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r py-2", (report.totals.agentWin || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.agentWin || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r border-white/20 py-2", (report.totals.agentTotal || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.agentTotal || 0)}</TableCell>
                              {/* Company Totals */}
                              <TableCell className="text-right border-r py-2">{formatNumber(report.totals.companySend || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r py-2", (report.totals.companyDiscount || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.companyDiscount || 0)}</TableCell>
                              <TableCell className={cn("text-right border-r py-2", (report.totals.companyWin || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.companyWin || 0)}</TableCell>
                              <TableCell className={cn("text-right py-2", (report.totals.companyTotal || 0) >= 0 ? "text-green-600" : "text-red-600")}>{formatNumber(report.totals.companyTotal || 0)}</TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-muted-foreground">ยังไม่มีข้อมูลหวยสำหรับช่วงเวลานี้</div>
                  )}
                </CardContent>
              </Card>

              {/* การ์ดรายหวยแบบเดิม (Card View) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-[200px] w-full rounded-lg" />
                  ))
                ) : (report?.byRound || report?.byLottery) && (report.byRound || report.byLottery)!.length > 0 ? (
                  [...(report.byRound || report.byLottery)!].sort((a, b) => {
                    const dateA = new Date(a.roundDate).getTime();
                    const dateB = new Date(b.roundDate).getTime();
                    if (dateA !== dateB) return dateB - dateA;
                    return (b.closeTime || "00:00").localeCompare(a.closeTime || "00:00");
                  }).map((lottery) => (
                    <LotteryReportCard
                      key={lottery.roundId || lottery.lotteryId}
                      lottery={lottery}
                      date={new Date(lottery.roundDate)}
                      onViewDetails={() => {}}
                    />
                  ))
                ) : (
                  <div className="col-span-full py-12 text-center text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
                    <Trophy className="h-12 w-12 mx-auto mb-3 opacity-20" />
                    <p>ไม่พบข้อมูลรายวันสำหรับช่วงเวลานี้</p>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        )
      )}

      {/* Calculation Guide */}
      <Card className="bg-muted/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">สรุปความหมาย</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5 text-sm text-muted-foreground">
          <p><strong>ยอดแทง</strong> = ยอดเดิมพันทั้งหมดที่รับเข้ามา</p>
          <p><strong className="text-purple-500">ถือสู้</strong> = ยอดที่คุณรับสู้เอง (หลังหักส่วนที่ส่งต่อให้หัวสาย)</p>
          <p><strong>ค่าคอม</strong> = คอมรับ - คอมจ่าย (<span className="text-green-600">+กำไร</span> / <span className="text-red-600">-ขาดทุน</span>)</p>
          <p><strong>ถูกรางวัล</strong> = ยอดเคลมจากหัวสาย - ยอดจ่ายลูกสาย (<span className="text-green-600">+ได้คืน</span> / <span className="text-red-600">-จ่ายออก</span>)</p>
          <p><strong>รวมสุทธิ</strong> = ค่าคอม + ถูกรางวัล = <span className="text-green-600 font-bold">+กำไร</span> หรือ <span className="text-red-600 font-bold">-ขาดทุน</span> ของแต่ละฝ่าย</p>
        </CardContent>
      </Card>


    </div>
  );
}

// Helper Components
// Note: Transaction modal reuses the existing bill list logic or needs a new simple one?
// For now we can reuse MemberBillList but filtered by lottery??
// Or purely a new simple "All Transactions for Lottery" modal.
// Let's create a simple wrapper or placeholder.

function LotteryReportCard({ lottery, date, onViewDetails }: { lottery: LotterySummary, date: Date, onViewDetails: (type: string) => void }) {
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const qc = useQueryClient();

  const formatMoney = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

  const incomingBet = lottery.agentHold + lottery.companySend;

  // Prefetch breakdown API for number
  const dateStr = lottery.roundDate; // Use roundDate from backend directly
  useEffect(() => {
    const lotteryId = lottery.lotteryId;
    if (!dateStr) return;
    // Prefetch: by number
    qc.prefetchQuery({
      queryKey: ["/api/reports/breakdown/number", lotteryId, dateStr],
      queryFn: () => fetch(`/api/reports/breakdown/number?lotteryId=${lotteryId}&startDate=${dateStr}&endDate=${dateStr}&limit=10000`).then(r => r.json()),
      staleTime: 60_000,
    });
  }, [lottery.lotteryId, dateStr, qc]);

  return (
    <>
      <Card className="overflow-hidden border shadow-sm">
        <div className="p-4 border-b bg-muted/10 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              {/* Flag or Icon */}
              <Trophy className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold text-lg">{lottery.lotteryName}</h3>
              <p className="text-xs text-muted-foreground">{format(date, "EEEE d/MM/yy", { locale: th })}</p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs text-muted-foreground">ยอดรวมทั้งหมด</div>
            <div className={cn("text-lg font-bold", (lottery.netTotal ?? lottery.agentTotal) >= 0 ? "text-green-600" : "text-red-600")}>
              {formatMoney(lottery.netTotal ?? lottery.agentTotal)}
            </div>
          </div>
        </div>

        <div className="p-4 grid grid-cols-2 gap-y-2 text-sm">
          <div className="text-muted-foreground">ถือสู้:</div>
          <div className="text-right font-medium text-blue-600">{formatMoney(lottery.agentHold)}</div>

          <div className="text-muted-foreground">ส่วนลด:</div>
          <div className="text-right font-medium text-red-500">{formatMoney(lottery.agentDiscount)}</div>

          <div className="text-muted-foreground">รางวัล:</div>
          <div className="text-right font-medium text-red-500">{formatMoney(lottery.agentWin)}</div>

          <div className="text-muted-foreground font-bold pt-1 border-t">กำไรสุทธิ:</div>
          <div className={cn("text-right font-bold pt-1 border-t", (lottery.netTotal ?? lottery.agentTotal) >= 0 ? "text-green-600" : "text-red-600")}>
            {formatMoney(lottery.netTotal ?? lottery.agentTotal)}
          </div>
        </div>

        <div className="p-3 bg-muted/5">
          <Button
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white"
            size="sm"
            onClick={() => setActiveModal("number")}
          >
            ยอดตามหมายเลข
          </Button>
        </div>
      </Card>

      {/* Modals */}
      {activeModal === "number" && (
        <SalesByNumberModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          lotteryId={lottery.lotteryId}
          lotteryName={lottery.lotteryName}
          date={date}
          roundId={lottery.roundId}
        />
      )}
    </>
  );
}

function MemberLotteryCard({ lottery, date }: { lottery: any, date: Date }) {
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const formatMoney = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

  return (
    <>
      <Card className="overflow-hidden border shadow-sm">
        <div className="p-4 border-b bg-muted/10 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Trophy className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold text-lg">{lottery.lotteryName}</h3>
              <p className="text-xs text-muted-foreground">{format(date, "EEEE d/MM/yy", { locale: th })}</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">ยอดสุทธิ</div>
            <div className={cn("text-lg font-bold", lottery.netTotal >= 0 ? "text-green-600" : "text-red-600")}>
              {formatMoney(lottery.netTotal)}
            </div>
          </div>
        </div>

        <div className="p-4 grid grid-cols-2 gap-y-2 text-sm">
          <div className="text-muted-foreground">ยอดแทง:</div>
          <div className="text-right font-medium">{formatMoney(lottery.totalBet)}</div>

          <div className="text-muted-foreground">ค่าคอม:</div>
          <div className="text-right font-medium text-green-600">+{formatMoney(lottery.commission)}</div>

          <div className="text-muted-foreground">ถูกรางวัล:</div>
          <div className="text-right font-medium text-emerald-600">+{formatMoney(lottery.winAmount)}</div>

          <div className="text-muted-foreground font-bold pt-1 border-t">ยอดสุทธิ:</div>
          <div className={cn("text-right font-bold pt-1 border-t", lottery.netTotal >= 0 ? "text-green-600" : "text-red-600")}>
            {formatMoney(lottery.netTotal)}
          </div>
        </div>

        <div className="p-3 bg-muted/5">
          <Button
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white"
            size="sm"
            onClick={() => setActiveModal("number")}
          >
            ยอดตามหมายเลข
          </Button>
        </div>
      </Card>

      {/* Modals */}
      {activeModal === "number" && (
        <SalesByNumberModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          lotteryId={lottery.lotteryId}
          lotteryName={lottery.lotteryName}
          date={date}
        />
      )}
    </>
  );
}
