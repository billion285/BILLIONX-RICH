import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { DateRange } from "react-day-picker";
import { Calendar as CalendarIcon, ClipboardList, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { format, addDays, startOfYear, endOfYear } from "date-fns";
import { th } from "date-fns/locale";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { RiskNavHeader } from "@/components/navigation/RiskNavHeader";

interface NoteSummary {
    note: string;
    username: string;
    level: string;
    lineage: { username: string; level: string }[];
    totalBet: number;
    totalWin: number;
    netProfit: number;
    count: number;
    winCount: number;
}

interface NoteDetail {
    lotteryId: string;
    lotteryName: string;
    count: number;
    winCount: number;
    totalBet: number;
    totalWin: number;
    netProfit: number;
}

interface WinningItem {
    lotteryName: string;
    number: string;
    betType: string;
    roundDate: string;
    amount: number;
    winAmount: number;
}

export default function WinLossByNote() {
    const { user } = useAuth();
    const [dateRange, setDateRange] = useState("today");
    const [selectedRange, setSelectedRange] = useState<DateRange | undefined>({
        from: new Date(),
        to: new Date()
    });
    const [activeTab, setActiveTab] = useState<"top" | "search">("search");
    const [topMode, setTopMode] = useState<"profit" | "loss">("profit");
    const [searchText, setSearchText] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedNote, setSelectedNote] = useState<string | null>(null);
    const [selectedDetailLottery, setSelectedDetailLottery] = useState<{ id: string, name: string } | null>(null);

    // Helper: Date Logic
    const getDates = () => {
        const now = new Date();
        let start = now;
        let end = now;

        if (dateRange === 'yesterday') {
            const d = addDays(now, -1);
            start = d; end = d;
        } else if (dateRange === 'week') {
            const d = new Date(now);
            const day = d.getDay();
            const diff = d.getDate() - day + (day === 0 ? -6 : 1);
            d.setDate(diff);
            start = d;
            end = addDays(d, 6);
        } else if (dateRange === 'lastWeek') {
            const d = new Date(now);
            const day = d.getDay();
            const diff = d.getDate() - day + (day === 0 ? -6 : 1) - 7;
            d.setDate(diff);
            start = d;
            end = addDays(d, 6);
        } else if (dateRange === 'month') {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
            end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        } else if (dateRange === 'lastMonth') {
            start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            end = new Date(now.getFullYear(), now.getMonth(), 0);
        } else if (dateRange === 'year') {
            start = startOfYear(now);
            end = endOfYear(now);
        } else if (dateRange === 'custom' && selectedRange?.from) {
            start = selectedRange.from;
            end = selectedRange.to || selectedRange.from;
        }

        return {
            startDate: format(start, 'yyyy-MM-dd'),
            endDate: format(end, 'yyyy-MM-dd'),
            label: `${format(start, 'd MMM yyyy', { locale: th })} - ${format(end, 'd MMM yyyy', { locale: th })}`
        };
    };

    const { startDate, endDate, label } = getDates();

    // Query Summary
    const { data: summary, isLoading, refetch } = useQuery<NoteSummary[]>({
        queryKey: ["/api/reports/win-loss-by-note", rangeStringKey(startDate, endDate), activeTab === "search" ? searchQuery : "", topMode],
        queryFn: async () => {
            let url = `/api/reports/win-loss-by-note?startDate=${startDate}&endDate=${endDate}&sortOrder=${topMode}`;
            if (activeTab === "search" && searchQuery) {
                url += `&note=${encodeURIComponent(searchQuery)}`;
            }
            const res = await fetch(url);
            if (!res.ok) throw new Error("Failed");
            return res.json();
        },
        enabled: !!user && user.level !== 'member'
    });

    // Query Detail (Only when note selected)
    const { data: detail, isLoading: isLoadingDetail } = useQuery<NoteDetail[]>({
        queryKey: ["/api/reports/win-loss-by-note-detail", rangeStringKey(startDate, endDate), selectedNote],
        queryFn: async () => {
            if (!selectedNote) return [];
            const res = await fetch(`/api/reports/win-loss-by-note-detail?startDate=${startDate}&endDate=${endDate}&note=${encodeURIComponent(selectedNote)}`);
            if (!res.ok) throw new Error("Failed");
            return res.json();
        },
        enabled: !!selectedNote
    });

    const { data: winningItems, isLoading: isLoadingWinningItems } = useQuery<WinningItem[]>({
        queryKey: ["/api/reports/win-loss-by-note-winning-items", rangeStringKey(startDate, endDate), selectedNote, selectedDetailLottery?.id],
        queryFn: async () => {
            if (!selectedNote || !selectedDetailLottery) return [];
            const res = await fetch(`/api/reports/win-loss-by-note-winning-items?startDate=${startDate}&endDate=${endDate}&note=${encodeURIComponent(selectedNote)}&lotteryId=${selectedDetailLottery.id}`);
            if (!res.ok) throw new Error("Failed");
            return res.json();
        },
        enabled: !!selectedNote && !!selectedDetailLottery
    });

    function rangeStringKey(s: string, e: string) {
        return `${s}_${e}`;
    }

    const formatNumber = (num: number) => {
        return new Intl.NumberFormat("th-TH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(num);
    };

    if (!user || user.level === 'member') {
        return <div className="p-8 text-center">ไม่มีสิทธิ์เข้าถึง (Access Denied)</div>;
    }

    return (
        <div className="space-y-6">
            <RiskNavHeader />
            <div className="flex items-center gap-2 mb-6">
                <h1 className="text-2xl font-bold">เช็ค ได้-เสีย (By Note)</h1>
            </div>

            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "top" | "search")} className="mb-6">
                <TabsList>
                    <TabsTrigger value="search" className="gap-2">
                        <Search className="h-4 w-4" />
                        ตรวจสอบหมายเหตุ
                    </TabsTrigger>
                    <TabsTrigger value="top">
                        TOP หมายเหตุ (Top 100)
                    </TabsTrigger>
                </TabsList>

                {activeTab === "search" && (
                    <div className="flex gap-2 max-w-sm mb-4 mt-4">
                        <Input
                            placeholder="ระบุหมายเหตุที่ต้องการค้นหา..."
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    setSearchQuery(searchText);
                                }
                            }}
                        />
                        <Button onClick={() => setSearchQuery(searchText)}>
                            ค้นหา
                        </Button>
                    </div>
                )}
            </Tabs>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">เช็ค ได้-เสีย (By Note)</h1>
                    <p className="text-muted-foreground">สรุปยอดตามหมายเหตุ ลูกค้าสายงาน</p>
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex rounded-md overflow-hidden border">
                        <button
                            onClick={() => setTopMode("profit")}
                            className={cn(
                                "px-3 py-1 text-sm font-bold transition-colors",
                                topMode === "profit"
                                    ? "bg-green-600 text-white"
                                    : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                            )}
                        >
                            <TrendingUp className="inline-block w-3.5 h-3.5 mr-1" />
                            Top 100 กำไร
                        </button>
                        <button
                            onClick={() => setTopMode("loss")}
                            className={cn(
                                "px-3 py-1 text-sm font-bold transition-colors",
                                topMode === "loss"
                                    ? "bg-red-600 text-white"
                                    : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                            )}
                        >
                            <TrendingDown className="inline-block w-3.5 h-3.5 mr-1" />
                            Top 100 ขาดทุน
                        </button>
                    </div>

                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-[160px]">
                            <SelectValue placeholder="เลือกช่วงเวลา" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="today">วันนี้</SelectItem>
                            <SelectItem value="yesterday">เมื่อวาน</SelectItem>
                            <SelectItem value="week">สัปดาห์นี้</SelectItem>
                            <SelectItem value="lastWeek">สัปดาห์ที่แล้ว</SelectItem>
                            <SelectItem value="month">เดือนนี้</SelectItem>
                            <SelectItem value="lastMonth">เดือนที่แล้ว</SelectItem>
                            <SelectItem value="year">ปีนี้</SelectItem>
                            <SelectItem value="custom">เลือกวัน</SelectItem>
                        </SelectContent>
                    </Select>

                    {/* Date Display / Custom Picker */}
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
                            <PopoverContent className="w-auto p-0" align="end">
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
                        <div className="w-[260px] px-3 py-2 border rounded-md bg-muted/20 text-sm flex items-center">
                            <CalendarIcon className="mr-2 h-4 w-4 text-muted-foreground" />
                            {label}
                        </div>
                    )}
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <ClipboardList className="w-4 h-4" />
                        รายการหมายเหตุ
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Member (User)</TableHead>
                                    <TableHead>Level</TableHead>
                                    <TableHead>หัวสาย (Head)</TableHead>
                                    <TableHead>หมายเหตุ (Note)</TableHead>
                                    <TableHead className="text-right">บิลทั้งหมด</TableHead>
                                    <TableHead className="text-right">ถูกรางวัล</TableHead>
                                    <TableHead className="text-right">ยอดแทง</TableHead>
                                    <TableHead className="text-right">ยอดถูกรางวัล</TableHead>
                                    <TableHead className="text-right text-black font-bold">ผลต่าง (Net)</TableHead>
                                    <TableHead className="w-[100px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    <TableRow><TableCell colSpan={10} className="text-center h-24">Loading...</TableCell></TableRow>
                                ) : summary?.length === 0 ? (
                                    <TableRow><TableCell colSpan={10} className="text-center h-24">ไม่พบข้อมูล</TableCell></TableRow>
                                ) : (
                                    summary?.map((item, idx) => (
                                        <TableRow key={`${item.note}_${idx}`} className="hover:bg-muted/50">
                                            <TableCell className="font-bold">{item.username}</TableCell>
                                            <TableCell className="text-muted-foreground">{item.level}</TableCell>
                                            <TableCell>
                                                {item.lineage && item.lineage.length > 0 ? (
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <Button variant="ghost" className="p-0 h-auto text-blue-600 font-normal hover:no-underline hover:text-blue-800">
                                                                {item.lineage[0].username}
                                                                {item.lineage.length > 1 && (
                                                                    <span className="ml-1 text-xs text-muted-foreground">(+{item.lineage.length - 1})</span>
                                                                )}
                                                            </Button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-80">
                                                            <div className="space-y-2">
                                                                <h4 className="font-medium text-sm border-b pb-2">ลำดับหัวสาย (Lineage)</h4>
                                                                <div className="space-y-1">
                                                                    {item.lineage.map((l, i) => (
                                                                        <div key={i} className="flex justify-between text-sm py-1 border-b border-dashed last:border-0">
                                                                            <span className="text-muted-foreground capitalize">{l.level}</span>
                                                                            <span className="font-medium">{l.username}</span>
                                                                        </div>
                                                                    ))}
                                                                    <div className="flex justify-between text-sm py-1 pt-2 font-bold bg-muted/20 px-2 rounded -mx-2">
                                                                        <span className="capitalize">{item.level}</span>
                                                                        <span>{item.username}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                ) : (
                                                    <span className="text-muted-foreground">-</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="font-medium">{item.note}</TableCell>
                                            <TableCell className="text-right">{item.count}</TableCell>
                                            <TableCell className="text-right text-green-600">{item.winCount}</TableCell>
                                            <TableCell className="text-right text-blue-600">{formatNumber(item.totalBet)}</TableCell>
                                            <TableCell className="text-right text-green-600">{formatNumber(item.totalWin)}</TableCell>
                                            <TableCell className={cn(
                                                "text-right font-bold",
                                                item.netProfit >= 0 ? "text-green-600" : "text-red-600"
                                            )}>
                                                {formatNumber(item.netProfit)}
                                            </TableCell>
                                            <TableCell>
                                                <Button variant="outline" size="sm" onClick={() => setSelectedNote(item.note)}>
                                                    ดูรายละเอียด
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* Detail Dialog */}
            <Dialog open={!!selectedNote} onOpenChange={(open) => !open && setSelectedNote(null)}>
                <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>รายละเอียด: {selectedNote}</DialogTitle>
                        <p className="text-sm text-muted-foreground">แยกตามหวย — เรียงตามจำนวนถูกรางวัลมากสุด</p>
                    </DialogHeader>
                    <div className="py-4">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>หวย</TableHead>
                                    <TableHead className="text-right">จำนวนบิล</TableHead>
                                    <TableHead className="text-right">ถูกรางวัล</TableHead>
                                    <TableHead className="text-right">ยอดแทง</TableHead>
                                    <TableHead className="text-right">ยอดถูกรางวัล</TableHead>
                                    <TableHead className="text-right">กำไร (Net)</TableHead>
                                    <TableHead className="text-center w-[100px]">จัดการ</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoadingDetail ? (
                                    <TableRow><TableCell colSpan={6} className="text-center h-24">Loading...</TableCell></TableRow>
                                ) : detail?.length === 0 ? (
                                    <TableRow><TableCell colSpan={6} className="text-center h-24">ไม่พบข้อมูล</TableCell></TableRow>
                                ) : (
                                    <>
                                        {detail?.map((d) => (
                                            <TableRow key={d.lotteryId} className="hover:bg-muted/50">
                                                <TableCell className="font-bold">{d.lotteryName}</TableCell>
                                                <TableCell className="text-right">{d.count}</TableCell>
                                                <TableCell className="text-right text-green-600">{d.winCount}</TableCell>
                                                <TableCell className="text-right text-blue-600">{formatNumber(d.totalBet)}</TableCell>
                                                <TableCell className="text-right text-green-600">{formatNumber(d.totalWin)}</TableCell>
                                                <TableCell className={cn(
                                                    "text-right font-bold",
                                                    d.netProfit >= 0 ? "text-green-600" : "text-red-600"
                                                )}>
                                                    {formatNumber(d.netProfit)}
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    {d.winCount > 0 && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs bg-primary/10 hover:bg-primary/20 border-primary/30"
                                                            onClick={() => setSelectedDetailLottery({ id: d.lotteryId, name: d.lotteryName })}
                                                        >
                                                            ดูรายการ
                                                        </Button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {/* สรุปรวม */}
                                        <TableRow className="border-t-2 font-bold bg-muted/30">
                                            <TableCell>รวมทั้งหมด</TableCell>
                                            <TableCell className="text-right">{detail?.reduce((s, d) => s + d.count, 0)}</TableCell>
                                            <TableCell className="text-right text-green-600">{detail?.reduce((s, d) => s + d.winCount, 0)}</TableCell>
                                            <TableCell className="text-right text-blue-600">{formatNumber(detail?.reduce((s, d) => s + d.totalBet, 0) || 0)}</TableCell>
                                            <TableCell className="text-right text-green-600">{formatNumber(detail?.reduce((s, d) => s + d.totalWin, 0) || 0)}</TableCell>
                                            <TableCell className={cn(
                                                "text-right font-bold",
                                                (detail?.reduce((s, d) => s + d.netProfit, 0) || 0) >= 0 ? "text-green-600" : "text-red-600"
                                            )}>
                                                {formatNumber(detail?.reduce((s, d) => s + d.netProfit, 0) || 0)}
                                            </TableCell>
                                            <TableCell></TableCell>
                                        </TableRow>
                                    </>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Winning Items Dialog */}
            <Dialog open={!!selectedDetailLottery} onOpenChange={(open) => !open && setSelectedDetailLottery(null)}>
                <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>รายการที่ถูกรางวัล: {selectedDetailLottery?.name}</DialogTitle>
                        <p className="text-xs text-muted-foreground">{selectedNote}</p>
                    </DialogHeader>
                    <div className="py-2">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>เลขที่ถูกรางวัล</TableHead>
                                    <TableHead>ประเภท</TableHead>
                                    <TableHead>งวดที่ถูกรางวัล</TableHead>
                                    <TableHead className="text-right">จำนวนที่ถูกรางวัล</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoadingWinningItems ? (
                                    <TableRow><TableCell colSpan={4} className="text-center h-24">Loading...</TableCell></TableRow>
                                ) : winningItems?.length === 0 ? (
                                    <TableRow><TableCell colSpan={4} className="text-center h-24">ไม่พบข้อมูล</TableCell></TableRow>
                                ) : (
                                    winningItems?.map((item, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell className="font-mono text-lg font-bold text-primary">{item.number}</TableCell>
                                            <TableCell>{item.betType}</TableCell>
                                            <TableCell>{format(new Date(item.roundDate), "d MMM yyyy", { locale: th })}</TableCell>
                                            <TableCell className="text-right font-bold text-green-600">{formatNumber(item.winAmount)}</TableCell>
                                        </TableRow>
                                    ))
                                )}
                                {!isLoadingWinningItems && winningItems && winningItems.length > 0 && (
                                    <TableRow className="border-t-2 font-bold bg-muted/30">
                                        <TableCell colSpan={3}>รวมทั้งหมด</TableCell>
                                        <TableCell className="text-right text-green-600">
                                            {formatNumber(winningItems.reduce((s, i) => s + i.winAmount, 0))}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="flex justify-end mt-4">
                        <Button onClick={() => setSelectedDetailLottery(null)}>ปิด</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
