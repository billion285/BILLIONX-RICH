import React, { useState, useMemo, useCallback, Fragment, useEffect } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useSocket } from "@/components/providers/SocketContext";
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
    Clock, // Changed Icon
} from "lucide-react";
import { format, addDays } from "date-fns";
import { th } from "date-fns/locale";
import { SalesByNumberModal } from "@/components/reports/SalesByNumberModal";
import { type DateRange } from "react-day-picker";
import { useAuth } from "@/hooks/useAuth";
import { USER_LEVEL_NAMES, type UserLevel, BET_TYPE_NAMES } from "@shared/schema";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";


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
                <TableHeader>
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
            // For pending, we might want to ignore date range, but API respects it. 
            // Ideally "Pending" page shows ALL pending regardless of date range.
            params.append("startDate", startDateStr);
            params.append("endDate", endDateStr);
            params.append("targetUserId", userId);
            params.append("page", page.toString());
            params.append("limit", "20");
            params.append("status", status);

            const baseUrl = import.meta.env.VITE_API_URL || "";
            const res = await fetch(`${baseUrl}/api/all-bills?${params.toString()}`, {
                credentials: "include"
            });
            if (!res.ok) throw new Error("Failed to fetch bills");
            return res.json();
        },
        placeholderData: keepPreviousData,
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
                    รายการบิลทั้งหมดในช่วงเวลาที่เลือก แยกตามหวย ({status === 'pending' ? 'รอผล' : 'สรุปผล'})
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
                                        {lotteryName} ({bills.length} บิล)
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
                        ไม่พบรายการบิลในช่วงเวลานี้ ({status === 'pending' ? 'รอผล' : 'สรุปผล'})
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
    roundId: string;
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
        memberBet?: number;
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


// Memoized formatter
const formatNumber = (num: number | string) => {
    return new Intl.NumberFormat("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number(num));
};

// Summary Card Component (reused)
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

export default function PendingResults() {
    const { user } = useAuth();
    // For pending results, we might default to "all" (meaning all pending) or stick to date range if user wants pending for specific period
    // Usually "Pending" implies everything that hasn't been drawn yet.
    // But let's keep dateRange flexibility but default to "all" conceptually if needed.
    // We'll set a special "all" mode for pending? Or just large date range.
    // Let's stick to "today" default but maybe Pending API handles "all" with status=pending.
    const [dateRange, setDateRange] = useState<string>("today");
    const [selectedRange, setSelectedRange] = useState<DateRange | undefined>({
        from: new Date(),
        to: new Date(),
    });

    // FIXED: Status is always pending
    const reportStatus = "pending";

    const [viewStack, setViewStack] = useState<{ id: string, name: string, level?: string }[]>([]);
    const currentView = viewStack.length > 0 ? viewStack[viewStack.length - 1] : null;

    // Tab state to control logic for date picker
    const [activeTab, setActiveTab] = useState("downline");

    // Reset date to today when switching to lottery tab if current selection is a range
    React.useEffect(() => {
        if (activeTab === 'lottery') {
            const isRangeSelection = ['week', 'lastWeek', 'month', 'lastMonth', 'all'].includes(dateRange);
            if (isRangeSelection) {
                setDateRange('today');
                setSelectedRange({ from: new Date(), to: new Date() });
            }
        }
    }, [activeTab]);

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

    const rangeData = useMemo(() => {
        // Reuse date logic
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
        } else if (dateRange === 'all') {
            // Special case for ALL time if API supports it, or just use wide range
            from = new Date(2020, 0, 1);
            to = new Date(2030, 0, 1);
        }

        return { from, to };
    }, [dateRange, selectedRange]);

    const queryClient = useQueryClient();
    const { socket } = useSocket();

    // Listen to WebSocket events to update stats & bills in real-time (debounced to prevent burst refetches)
    useEffect(() => {
        if (!socket) return;

        let debounceTimer: ReturnType<typeof setTimeout> | null = null;
        const handleRealtimeUpdate = () => {
            if (debounceTimer) return;
            debounceTimer = setTimeout(() => {
                debounceTimer = null;
                queryClient.invalidateQueries({ queryKey: ["/api/all-bills"] });
                queryClient.invalidateQueries({ queryKey: ["/api/summary-report"] });
            }, 1500);
        };

        socket.on("stats:update", handleRealtimeUpdate);
        return () => {
            socket.off("stats:update", handleRealtimeUpdate);
            if (debounceTimer) clearTimeout(debounceTimer);
        };
    }, [socket, queryClient]);

    const { data: report, isLoading } = useQuery<SummaryReportData>({
        queryKey: [
            "/api/summary-report",
            dateRange,
            dateRange === "custom" ? selectedRange?.from?.toISOString() : null,
            dateRange === "custom" ? selectedRange?.to?.toISOString() : null,
            reportStatus,
            viewStack.length > 0 ? viewStack[viewStack.length - 1].id : "root"
        ],
        queryFn: async () => {
            const queryParams = new URLSearchParams();
            // If we want ALL pending, we might pass a special flag or just large date range
            // For now using the dateRange logic. 
            // User requested "Pending Results" page. Usually "Pending" ignores date and shows ALL pending.
            // So let's override params for pending status to ignore date if backend supports it OR pass 'all'.

            // We'll trust the wrapper to select "all" range logic or just stick to date filters.
            // Let's force "range=all" if we want to show ALL pending items regardless of date.
            // But user might want to see pending for today only?
            // Let's stick to the current UI filters for flexibility, but default to 'today'.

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

            const baseUrl = import.meta.env.VITE_API_URL || "";
            const res = await fetch(`${baseUrl}/api/summary-report?${queryParams.toString()}`, {
                credentials: "include"
            });
            if (!res.ok) throw new Error("Failed to fetch report");
            return res.json() as Promise<SummaryReportData>;
        },
        staleTime: 30000,
        refetchOnWindowFocus: false,
        placeholderData: keepPreviousData,
    });


    return (
        <div className="space-y-6">
            <ReportsNavHeader />
            {/* Header Section */}
            <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                            <Clock className="h-6 w-6 text-primary" />
                            รายการรอผลรางวัล
                        </h1>
                        <p className="text-muted-foreground">
                            {report?.isMemberView
                                ? "สรุปยอดรายการเดิมพันที่กำลังรอผลรางวัล"
                                : `สรุปยอดรอผลสายงานของคุณ - หุ้นที่คุณถือ: ${report?.currentUserSharePercent || user?.sharePercent || 0}%`
                            }
                        </p>
                    </div>
                </div>

                {/* Date Filters - Optional for Pending? User might want to filter pending by date if many days pending. */}
                <Card>
                    <CardContent className="p-4">
                        <div className="flex gap-2 flex-wrap items-center">

                            {activeTab === 'lottery' ? (
                                <Select
                                    value={dateRange === "today" ? format(new Date(), "yyyy-MM-dd") : (selectedRange?.from ? format(selectedRange.from, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"))}
                                    onValueChange={handleDateDropdownChange}
                                >
                                    <SelectTrigger className="w-[280px]">
                                        <SelectValue placeholder="เลือกวันที่" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {dateOptions.map((option) => (
                                            <SelectItem key={option.value} value={option.value}>
                                                {option.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                <>
                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            { value: "today", label: "วันนี้" },
                                            { value: "yesterday", label: "เมื่อวาน" },
                                            { value: "week", label: "สัปดาห์นี้" },
                                            { value: "month", label: "เดือนนี้" },
                                            { value: "custom", label: "เลือกวัน" },
                                        ].map((option) => (
                                            <Button
                                                key={option.value}
                                                type="button"
                                                variant={dateRange === option.value ? "default" : "outline"}
                                                size="sm"
                                                onClick={() => setDateRange(option.value)}
                                            >
                                                {option.label}
                                            </Button>
                                        ))}
                                    </div>

                                    {dateRange === "custom" ? (
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <Button variant="outline" className={cn("w-[260px] justify-start text-left font-normal", !selectedRange && "text-muted-foreground")}>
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
                                    ) : null}
                                </>
                            )}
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
                                <CardTitle className="text-sm font-medium text-muted-foreground">ยอดแทงรวม (รอผล)</CardTitle>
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
                                <CardTitle className="text-sm font-medium text-muted-foreground">คาดการณ์รางวัล</CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="text-2xl font-bold text-muted-foreground">-</div>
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
                                className="gap-3 h-14 border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 data-[state=active]:from-indigo-500/20 data-[state=active]:to-purple-500/20 data-[state=active]:border-indigo-500 text-foreground transition-all duration-500"
                            >
                                <div className="p-2 rounded-full bg-indigo-500/20">
                                    <Users className="h-5 w-5 text-indigo-500" />
                                </div>
                                <div className="flex flex-col items-start">
                                    <span className="font-bold text-base">สรุปตามลูกสาย (รอผล)</span>
                                    <span className="text-[10px] text-muted-foreground font-normal">ดูยอดแยกรายบุคคล</span>
                                </div>
                            </TabsTrigger>
                            <TabsTrigger
                                value="lottery"
                                className="gap-3 h-14 border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 data-[state=active]:from-emerald-500/20 data-[state=active]:to-teal-500/20 data-[state=active]:border-emerald-500 text-foreground transition-all duration-500"
                            >
                                <div className="p-2 rounded-full bg-emerald-500/20">
                                    <Clock className="h-5 w-5 text-emerald-500" />
                                </div>
                                <div className="flex flex-col items-start">
                                    <span className="font-bold text-base">สรุปตามหวย (รอผล)</span>
                                    <span className="text-[10px] text-muted-foreground font-normal">ดูยอดแยกประเภทหวย</span>
                                </div>
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="downline">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Users className="h-5 w-5" />
                                        สรุปยอดแยกตามลูกสาย
                                    </CardTitle>
                                    <CardDescription>
                                        รายละเอียดแยกตาม Member, Agent (บัญชีนี้), และ Company (หัวสาย)
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="p-0">
                                    {isLoading ? (
                                        <div className="p-4 space-y-3">
                                            {[1, 2, 3, 4, 5].map((i) => (
                                                <Skeleton key={i} className="h-12 w-full" />
                                            ))}
                                        </div>
                                    ) : report?.children && report.children.length > 0 ? (
                                        <ScrollArea className="w-full">
                                            <div>
                                                {/* REUSED TABLE FROM REPORTS - Ensure columns match Pending Results Requirements */}
                                                <Table className="border border-border w-full text-[10px] tracking-tight">
                                                    <TableHeader>
                                                        <TableRow className="bg-muted">
                                                            <TableHead colSpan={2} className="text-center align-middle border-r border-border/60 font-bold text-[11px] p-1 h-8">ตลาด</TableHead>
                                                            <TableHead colSpan={4} className="text-center font-bold border-r border-border/60 bg-blue-500/15 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 p-1 text-[11px] h-8">สมาชิก</TableHead>
                                                            <TableHead colSpan={4} className="text-center font-bold border-r border-border/60 bg-purple-500/15 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 p-1 text-[11px] h-8">{user?.username} (คุณ)</TableHead>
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
                                                        {report?.children && report.children.filter(child => (child.originalBet || child.totalBet || 0) > 0).length > 0 ?
                                                            report.children.filter(child => (child.originalBet || child.totalBet || 0) > 0).map((child, index) => {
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

                                                                        {/* ลูกสาย(รับเข้า) */}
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
                                                            : (
                                                                <TableRow>
                                                                    <TableCell colSpan={14} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell>
                                                                </TableRow>
                                                            )}
                                                    </TableBody>
                                                    {!isLoading && report?.totals && (
                                                        <TableBody className="border-t-2 border-primary/20">
                                                            {(() => {
                                                                const totalReceivedAmount = (report.totals.memberBet || 0); // Use memberBet directly
                                                                const totalReceivedDiscount = (report.totals.memberDiscount || 0);
                                                                const totalReceivedWin = (report.totals.memberWin || 0);
                                                                const totalReceivedTotal = (report.totals.memberTotal || 0);

                                                                return (
                                                                    <TableRow className="bg-muted font-bold text-[10px] border-b border-border/60">
                                                                        <TableCell className="border-r border-border/60 py-2 text-center">รวมทั้งหมด</TableCell>
                                                                        <TableCell className="text-right border-r border-border/60 py-2">{formatNumber(report.totals.originalBet || report.totals.totalBet)}</TableCell>

                                                                        <TableCell className="text-right border-r border-border/60 py-2">{formatNumber(totalReceivedAmount)}</TableCell>
                                                                        <TableCell className="text-right border-r border-border/60 text-red-700 dark:text-red-500 py-2">{formatNumber(totalReceivedDiscount)}</TableCell>
                                                                        <TableCell className="text-right border-r border-border/60 text-red-700 dark:text-red-500 py-2">{formatNumber(totalReceivedWin)}</TableCell>
                                                                        <TableCell className={cn("text-right border-r border-border/60 py-2", totalReceivedTotal >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(totalReceivedTotal)}</TableCell>

                                                                        <TableCell className="text-right border-r border-border/60 text-purple-750 dark:text-purple-400 py-2">{formatNumber(report.totals.agentHold)}</TableCell>
                                                                        <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentDiscount >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentDiscount)}</TableCell>
                                                                        <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentWin >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentWin)}</TableCell>
                                                                        <TableCell className={cn("text-right border-r border-border/60 py-2", report.totals.agentTotal >= 0 ? "text-emerald-700 dark:text-green-400" : "text-red-700 dark:text-red-500")}>{formatNumber(report.totals.agentTotal)}</TableCell>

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
                                        </ScrollArea>
                                    ) : (
                                        <div className="py-12 text-center">
                                            <div className="flex flex-col items-center gap-3">
                                                <Clock className="h-12 w-12 text-muted-foreground/30" />
                                                <p className="text-muted-foreground">ยังไม่มีรายการรอผลรางวัล</p>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </TabsContent>

                        <TabsContent value="lottery">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {isLoading ? (
                                    Array.from({ length: 4 }).map((_, i) => (
                                        <Skeleton key={i} className="h-[200px] w-full rounded-lg" />
                                    ))
                                ) : report?.byLottery && report.byLottery.length > 0 ? (
                                    report.byLottery.map((lottery) => {
                                        return (
                                            <LotteryReportCard
                                                key={`${lottery.lotteryId}-${lottery.roundDate}`}
                                                lottery={lottery}
                                                date={new Date(lottery.roundDate)}
                                                onViewDetails={(type) => { }}
                                            />
                                        );
                                    })
                                ) : (
                                    <div className="col-span-full py-12 text-center text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
                                        <Trophy className="h-12 w-12 mx-auto mb-3 opacity-20" />
                                        <p>ไม่พบรายการรอผลตามหวย</p>
                                    </div>
                                )}
                            </div>
                        </TabsContent>
                    </Tabs>
                )
            )}

            {/* Guide */}
            <Card className="bg-muted/30">
                <CardHeader>
                    <CardTitle className="text-base">ข้อมูลรายการรอผล</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                    <p>หน้านี้แสดงยอดเดิมพันที่ <strong>ยังไม่ได้ตรวจรางวัล</strong> หรือกำลังรอดำเนินการ</p>
                    <p>ข้อมูลถูกต้อง ณ เวลาปัจจุบัน โดยจะนำยอดแทงและส่วนลดมาคำนวณกำไร/ขาดทุนเบื้องต้น (Net Exposure)</p>
                </CardContent>
            </Card>
        </div>
    );
}

// Reuse Helper Components
function LotteryReportCard({ lottery, date, onViewDetails }: { lottery: LotterySummary, date: Date, onViewDetails: (type: string) => void }) {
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
                            <p className="text-xs text-muted-foreground">
                                ยอดรอผล {date && !isNaN(date.getTime()) ? `• งวดวันที่ ${format(date, "d MMM yyyy", { locale: th })}` : ""}
                            </p>
                        </div>
                    </div>

                    <div className="text-right">
                        <div className="text-xs text-muted-foreground">Net Exposure</div>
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

                    <div className="text-muted-foreground">รางวัล (ประมาณการ):</div>
                    <div className="text-right font-medium text-red-500">{formatMoney(lottery.agentWin)}</div>

                    <div className="text-muted-foreground font-bold pt-1 border-t">ยอดสุทธิ:</div>
                    <div className={cn("text-right font-bold pt-1 border-t", (lottery.netTotal ?? lottery.agentTotal) >= 0 ? "text-green-600" : "text-red-600")}>
                        {formatMoney(lottery.netTotal ?? lottery.agentTotal)}
                    </div>
                </div>

                <div className="p-3 bg-muted/5 grid grid-cols-1 gap-2">
                    <Button
                        className="bg-emerald-500 hover:bg-emerald-600 text-white w-full"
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
                    status="pending"
                    roundId={lottery.roundId}
                />
            )}
        </>
    );
}
