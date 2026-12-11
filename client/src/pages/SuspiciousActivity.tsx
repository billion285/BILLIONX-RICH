import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Search, TrendingUp, DollarSign, Target, Calendar, ShieldAlert, Siren, Calculator, LineChart } from "lucide-react";
import { format, subDays } from "date-fns";
import { th } from "date-fns/locale";

const formatNumber = (num: number) => {
    return new Intl.NumberFormat("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);
};

export default function SuspiciousActivity() {
    const [dateRange, setDateRange] = useState({
        start: format(subDays(new Date(), 30), "yyyy-MM-dd"),
        end: format(new Date(), "yyyy-MM-dd"),
    });
    const [commissionThreshold, setCommissionThreshold] = useState(80);
    const [minWinRate, setMinWinRate] = useState(70);

    // Query for commission farming
    const { data: commissionFarming, isLoading: isLoadingCommission, refetch: refetchCommission } = useQuery({
        queryKey: ["/api/suspicious-activity/commission-farming", dateRange.start, dateRange.end, commissionThreshold],
        queryFn: async () => {
            const res = await fetch(
                `/api/suspicious-activity/commission-farming?startDate=${dateRange.start}&endDate=${dateRange.end}&threshold=${commissionThreshold}`,
                { credentials: "include" }
            );
            if (!res.ok) throw new Error("Failed to fetch");
            return res.json();
        },
    });

    // Query for suspicious notes (high win rate)
    const { data: lockedNumbers, isLoading: isLoadingLocked, refetch: refetchLocked } = useQuery({
        queryKey: ["/api/suspicious-activity/locked-numbers", dateRange.start, dateRange.end, minWinRate],
        queryFn: async () => {
            const res = await fetch(
                `/api/suspicious-activity/locked-numbers?startDate=${dateRange.start}&endDate=${dateRange.end}&minWinRate=${minWinRate}`,
                { credentials: "include" }
            );
            if (!res.ok) throw new Error("Failed to fetch");
            return res.json();
        },
    });

    const handleRefresh = () => {
        refetchCommission();
        refetchLocked();
    };

    // Calculate Stats
    const totalCommissionCases = commissionFarming?.length || 0;
    const totalLockedCases = lockedNumbers?.length || 0;
    const highRiskCommission = commissionFarming?.filter((i: any) => i.riskLevel === 'high').length || 0;
    const highRiskLocked = lockedNumbers?.filter((i: any) => i.riskLevel === 'high').length || 0;
    const totalHighRisk = highRiskCommission + highRiskLocked;
    const totalMediumRisk = (totalCommissionCases + totalLockedCases) - totalHighRisk;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-primary text-primary-foreground rounded-xl p-6 shadow-lg">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-primary-foreground/10 rounded-xl backdrop-blur-sm">
                            <ShieldAlert className="h-8 w-8" />
                        </div>
                        <div>
                            <p className="text-sm opacity-80 uppercase tracking-wider font-semibold">SECURITY CENTER</p>
                            <h1 className="text-2xl font-bold">ตรวจจับพฤติกรรมน่าสงสัย</h1>
                        </div>
                    </div>
                </div>

                <div className="mt-6 p-4 bg-primary-foreground/10 rounded-xl border border-primary-foreground/20 backdrop-blur-sm flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 opacity-80" />
                        <span className="text-sm font-medium opacity-90">ช่วงวันที่:</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Input
                            type="date"
                            value={dateRange.start}
                            onChange={(e) => setDateRange((prev) => ({ ...prev, start: e.target.value }))}
                            className="w-auto bg-white/90 text-black border-0 h-9"
                        />
                        <span className="opacity-80 text-sm">ถึง</span>
                        <Input
                            type="date"
                            value={dateRange.end}
                            onChange={(e) => setDateRange((prev) => ({ ...prev, end: e.target.value }))}
                            className="w-auto bg-white/90 text-black border-0 h-9"
                        />
                    </div>
                    <Button onClick={handleRefresh} variant="secondary" size="sm" className="ml-auto lg:ml-0 shadow-sm">
                        <Search className="h-4 w-4 mr-2" />
                        วิเคราะห์ข้อมูล
                    </Button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                <Card className="bg-gradient-to-br from-red-500/10 to-red-600/5 border-0 shadow-sm">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-red-500/10 shadow-sm">
                                <Siren className="h-5 w-5 text-red-600" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground font-medium">ความเสี่ยงสูง (High Risk)</p>
                                <p className="text-2xl font-bold text-red-600">{totalHighRisk}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-amber-500/10 to-amber-600/5 border-0 shadow-sm">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-amber-500/10 shadow-sm">
                                <AlertTriangle className="h-5 w-5 text-amber-600" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground font-medium">ความเสี่ยงปานกลาง</p>
                                <p className="text-2xl font-bold text-amber-600">{totalMediumRisk}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-0 shadow-sm">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-blue-500/10 shadow-sm">
                                <Calculator className="h-5 w-5 text-blue-600" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground font-medium">ปั่นค่าคอมฯ (รายการ)</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{totalCommissionCases}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-0 shadow-sm">
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-purple-500/10 shadow-sm">
                                <Target className="h-5 w-5 text-purple-600" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground font-medium">เลขล็อค/กำไรสูง (รายการ)</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{totalLockedCases}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="commission" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3 lg:w-[600px] p-1 bg-muted/50 rounded-xl">
                    <TabsTrigger value="commission" className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                        <DollarSign className="h-4 w-4" />
                        ปั่นคอม (Commission)
                        {totalCommissionCases > 0 && (
                            <Badge variant="destructive" className="ml-1 px-1.5 h-5">{totalCommissionCases}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="locked" className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                        <Target className="h-4 w-4" />
                        เลขล็อค (High WinRate)
                        {totalLockedCases > 0 && (
                            <Badge variant="destructive" className="ml-1 px-1.5 h-5">{totalLockedCases}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="winloss" className="gap-2 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
                        <TrendingUp className="h-4 w-4" />
                        ได้-เสีย (Analyze Note)
                    </TabsTrigger>
                </TabsList>

                {/* Commission Farming Tab */}
                <TabsContent value="commission">
                    <Card className="border-0 shadow-sm">
                        <CardHeader>
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-primary">
                                        <DollarSign className="h-5 w-5" />
                                        ตรวจจับการปั่นค่าคอมมิชชั่น
                                    </CardTitle>
                                    <CardDescription className="mt-1">
                                        ผู้เล่นที่แทงเลขเดิมซ้ำๆ เพื่อหวังผลค่าคอมมิชชั่นโดยไม่สนผลรางวัล
                                    </CardDescription>
                                </div>
                                <div className="flex items-center gap-3 bg-muted/30 p-2 rounded-lg border">
                                    <span className="text-sm font-medium">Threshold (เลข/งวด):</span>
                                    <Input
                                        type="number"
                                        value={commissionThreshold}
                                        onChange={(e) => setCommissionThreshold(parseInt(e.target.value) || 80)}
                                        className="w-20 h-8"
                                        min={10}
                                        max={100}
                                    />
                                </div>
                            </div>

                            {/* Detection Criteria Box */}
                            <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/10 text-yellow-800 dark:text-yellow-200 rounded-lg border border-yellow-100 dark:border-yellow-800/20 text-sm">
                                <h4 className="font-semibold mb-2 flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4" />
                                    เงื่อนไขการตรวจจับ (Algorithm Criteria)
                                </h4>
                                <ul className="space-y-1 list-disc list-inside opacity-90 ml-1">
                                    <li>Member ตรงภายใต้ <strong>หัวสายเดียวกัน</strong> แทงรวมกัน <strong>≥{commissionThreshold} เลข</strong></li>
                                    <li>แทงแบบนี้ <strong>ติดต่อกัน ≥3 งวด</strong> (นับทุกหวยที่มีการแทง)</li>
                                    <li><span className="text-red-600 dark:text-red-400 font-bold">🔴 High Risk</span> = ติดต่อกัน ≥6 งวด</li>
                                    <li><span className="text-amber-600 dark:text-amber-400 font-bold">🟡 Medium Risk</span> = ติดต่อกัน 3-5 งวด</li>
                                </ul>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {isLoadingCommission ? (
                                <div className="space-y-2">
                                    {[1, 2, 3].map((i) => (
                                        <Skeleton key={i} className="h-12 w-full" />
                                    ))}
                                </div>
                            ) : commissionFarming?.length > 0 ? (
                                <div className="rounded-md border">
                                    <Table>
                                        <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                                            <TableRow>
                                                <TableHead>Risk Level</TableHead>
                                                <TableHead>หัวสาย (Upline)</TableHead>
                                                <TableHead>ระดับ</TableHead>
                                                <TableHead className="text-center">Members</TableHead>
                                                <TableHead>หวยที่พบ</TableHead>
                                                <TableHead className="text-center">ติดต่อกัน (งวด)</TableHead>
                                                <TableHead className="text-right">เฉลี่ย (เลข/งวด)</TableHead>
                                                <TableHead className="text-right">ยอดแทงรวม</TableHead>
                                                <TableHead className="text-right">ค่าคอมที่ได้</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {commissionFarming.map((item: any, idx: number) => (
                                                <TableRow key={idx}>
                                                    <TableCell>
                                                        <Badge variant={item.riskLevel === "high" ? "destructive" : "outline"} className={item.riskLevel === "medium" ? "bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-200" : ""}>
                                                            {item.riskLevel === "high" ? "🔴 HIGH" : "🟡 MEDIUM"}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="font-medium">{item.uplineUsername}</TableCell>
                                                    <TableCell>
                                                        <Badge variant="secondary" className="font-mono text-xs">{item.uplineLevel}</Badge>
                                                    </TableCell>
                                                    <TableCell className="text-center font-bold text-blue-600">{item.memberCount}</TableCell>
                                                    <TableCell>
                                                        <div className="max-w-[180px] truncate text-xs text-muted-foreground" title={item.lotteryNames}>
                                                            {item.lotteryNames}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-center font-bold text-red-600">{item.consecutiveRounds}</TableCell>
                                                    <TableCell className="text-right font-mono">{formatNumber(item.avgNumbersPerRound)}</TableCell>
                                                    <TableCell className="text-right font-mono text-muted-foreground">{formatNumber(item.totalBet)}</TableCell>
                                                    <TableCell className="text-right font-bold text-green-600">+{formatNumber(item.totalCommission)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground bg-muted/10 rounded-lg border border-dashed">
                                    <ShieldAlert className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p className="font-medium">ไม่พบพฤติกรรมน่าสงสัย</p>
                                    <p className="text-sm mt-1">ในช่วงเวลานี้ไม่มีสายงานใดเข้าข่ายปั่นค่าคอมมิชชั่น</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Suspicious Notes Tab - High Win Rate */}
                <TabsContent value="locked">
                    <Card className="border-0 shadow-sm">
                        <CardHeader>
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-primary">
                                        <Target className="h-5 w-5" />
                                        ตรวจจับเลขล็อค (High Win Rate)
                                    </CardTitle>
                                    <CardDescription className="mt-1">
                                        หมายเหตุที่มีอัตราการถูกรางวัลสูงผิดปกติ และมีกำไรในระยะยาว
                                    </CardDescription>
                                </div>
                                <div className="flex items-center gap-3 bg-muted/30 p-2 rounded-lg border">
                                    <span className="text-sm font-medium">Min Win Rate (%):</span>
                                    <Input
                                        type="number"
                                        value={minWinRate}
                                        onChange={(e) => setMinWinRate(parseInt(e.target.value) || 70)}
                                        className="w-20 h-8"
                                        min={50}
                                        max={100}
                                    />
                                </div>
                            </div>

                            {/* Detection Criteria Box */}
                            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/10 text-blue-800 dark:text-blue-200 rounded-lg border border-blue-100 dark:border-blue-800/20 text-sm">
                                <h4 className="font-semibold mb-2 flex items-center gap-2">
                                    <Target className="h-4 w-4" />
                                    เงื่อนไขการตรวจจับ
                                </h4>
                                <ul className="space-y-1 list-disc list-inside opacity-90 ml-1">
                                    <li>หมายเหตุที่มี <strong>Win Rate ≥{minWinRate}%</strong></li>
                                    <li>ซื้อ ≥3 ครั้ง และมี <strong>กำไร (ยอดถูก &gt; ยอดแทง)</strong></li>
                                    <li><span className="text-red-600 dark:text-red-400 font-bold">🔴 High Risk</span> = Win Rate ≥80%</li>
                                    <li><span className="text-amber-600 dark:text-amber-400 font-bold">🟡 Medium Risk</span> = Win Rate 70-79%</li>
                                </ul>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {isLoadingLocked ? (
                                <div className="space-y-2">
                                    {[1, 2, 3].map((i) => (
                                        <Skeleton key={i} className="h-12 w-full" />
                                    ))}
                                </div>
                            ) : lockedNumbers?.length > 0 ? (
                                <div className="rounded-md border">
                                    <Table>
                                        <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                                            <TableRow>
                                                <TableHead>Risk</TableHead>
                                                <TableHead>Note (หมายเหตุ)</TableHead>
                                                <TableHead>Username (Owner)</TableHead>
                                                <TableHead>Upline</TableHead>
                                                <TableHead className="text-right">ซื้อ/ถูก (ครั้ง)</TableHead>
                                                <TableHead className="text-right">Win Rate</TableHead>
                                                <TableHead className="text-right">ยอดแทง</TableHead>
                                                <TableHead className="text-right">ยอดถูก</TableHead>
                                                <TableHead className="text-right">กำไรสุทธิ</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {lockedNumbers.map((item: any, idx: number) => (
                                                <TableRow key={idx}>
                                                    <TableCell>
                                                        <Badge variant={item.riskLevel === "high" ? "destructive" : "outline"} className={item.riskLevel === "medium" ? "bg-amber-100 text-amber-800 hover:bg-amber-200 border-amber-200" : ""}>
                                                            {item.riskLevel === "high" ? "🔴 HIGH" : "🟡 MEDIUM"}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="font-medium max-w-[150px] truncate">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                                                            {item.note}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-sm">{item.username}</TableCell>
                                                    <TableCell>
                                                        {item.uplineUsername !== "-" ? (
                                                            <Badge variant="outline" className="font-normal text-xs">{item.uplineUsername}</Badge>
                                                        ) : "-"}
                                                    </TableCell>
                                                    <TableCell className="text-right font-mono">
                                                        {item.totalBets} / <span className="text-green-600 font-bold">{item.winBets}</span>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Badge variant={item.winRate >= 80 ? "destructive" : "secondary"}>
                                                            {item.winRate}%
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right text-muted-foreground text-xs">{formatNumber(item.totalBetAmount)}</TableCell>
                                                    <TableCell className="text-right text-xs">{formatNumber(item.totalWinAmount)}</TableCell>
                                                    <TableCell className="text-right text-green-600 font-bold text-sm">
                                                        +{formatNumber(item.profit)}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground bg-muted/10 rounded-lg border border-dashed">
                                    <Target className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p className="font-medium">ไม่พบเลขล็อคหรือพฤติกรรมน่าสงสัย</p>
                                    <p className="text-sm mt-1">ไม่มีหมายเหตุใดที่มี Win Rate สูงเกินเกณฑ์ที่กำหนด</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Win-Loss Note Tab */}
                <TabsContent value="winloss">
                    <Card className="border-0 shadow-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-primary">
                                <LineChart className="h-5 w-5" />
                                ตรวจสอบได้-เสีย (Win/Loss Analysis)
                            </CardTitle>
                            <CardDescription>
                                เครื่องมือช่วยวิเคราะห์ยอดได้เสียแยกตามหมายเหตุ เพื่อดูภาพรวมกำไรขาดทุน
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="text-center py-12 bg-muted/5 rounded-xl border border-dashed">
                                <div className="p-4 bg-primary/5 rounded-full w-20 h-20 mx-auto mb-6 flex items-center justify-center">
                                    <LineChart className="h-10 w-10 text-primary" />
                                </div>
                                <h3 className="text-xl font-bold mb-2">ระบบวิเคราะห์ ธุรกรรมขั้นสูง</h3>
                                <p className="text-muted-foreground max-w-md mx-auto mb-8">
                                    ตรวจสอบยอดได้-เสียแบบ Real-time แยกตาม User และ Note เพื่อประสิทธิภาพในการบริหารความเสี่ยงสูงสุด
                                </p>
                                <a href="/win-loss-note">
                                    <Button size="lg" className="gap-2 shadow-lg hover:translate-y-[-2px] transition-all">
                                        <TrendingUp className="h-4 w-4" />
                                        เปิดหน้าตรวจสอบได้-เสีย (Full Report)
                                    </Button>
                                </a>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
