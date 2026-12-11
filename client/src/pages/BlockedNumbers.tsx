import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Switch } from "@/components/ui/switch";
import {
    Plus,
    Trash2,
    Calendar,
    CheckCircle,
    AlertTriangle,
    RotateCcw,
    Ban,
    ArrowLeft,
    Clock,
} from "lucide-react";
import type { Lottery, LotteryRound, NumberLimit } from "@shared/schema";
import { BET_TYPE_NAMES } from "@shared/schema";
import { cn } from "@/lib/utils";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { RiskNavHeader } from "@/components/navigation/RiskNavHeader";
import { getLotteryFlagCode } from "@/lib/lottery-utils";
import { format } from "date-fns";
import { th } from "date-fns/locale";

type LotteryWithRound = Lottery & { round?: LotteryRound };
type RoundUsage = { betType: string; number: string; usedAmount: number };

const BET_TYPE_GROUPS = [
    {
        keys: ["top2", "bottom2"],
        labels: ["2ตัวบน", "2ตัวล่าง"],
        digits: 2
    },
    {
        keys: ["top3", "toad3"],
        labels: ["3ตัวตรง", "3ตัวโต๊ด"],
        digits: 3
    },
];

function getReversedNumbers(number: string, digits: number): string[] {
    if (digits === 2) {
        if (number.length !== 2) return [number];
        const reversed = number[1] + number[0];
        if (reversed === number) return [number];
        return [number, reversed];
    } else if (digits === 3) {
        if (number.length !== 3) return [number];
        const perms = new Set<string>();
        const chars = number.split('');
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                if (j === i) continue;
                for (let k = 0; k < 3; k++) {
                    if (k === i || k === j) continue;
                    perms.add(chars[i] + chars[j] + chars[k]);
                }
            }
        }
        return Array.from(perms);
    }
    return [number];
}

type QueuedNumber = {
    number: string;
    betTypes: string[];
};

export default function BlockedNumbers() {
    const { toast } = useToast();
    const { user } = useAuth();
    const [selectedLottery, setSelectedLottery] = useState<string>("");
    const [selectedRound, setSelectedRound] = useState<string>("");
    const [isSelectedLotteryOpen, setIsSelectedLotteryOpen] = useState<boolean>(true);
    const [isNumberLimitOpen, setIsNumberLimitOpen] = useState(false);
    const [selectedBetTypes, setSelectedBetTypes] = useState<string[]>(["top2", "bottom2"]);
    const [quickNumber, setQuickNumber] = useState<string>("");
    const [includeReverse, setIncludeReverse] = useState<boolean>(false);
    const [isQuickAdding, setIsQuickAdding] = useState<boolean>(false);
    const [queuedNumbers, setQueuedNumbers] = useState<QueuedNumber[]>([]);

    const sharePercent = parseFloat(user?.sharePercent || "0");
    const isZeroShare = sharePercent === 0;
    const isReadOnly = isZeroShare || !isSelectedLotteryOpen;

    const { data: todayLotteries, isLoading: lotteriesLoading } = useQuery<LotteryWithRound[]>({
        queryKey: ["/api/lotteries/today"],
        staleTime: 30000,
    });

    const { data: numberLimits, isLoading: limitsLoading } = useQuery<NumberLimit[]>({
        queryKey: [`/api/number-limits/${selectedRound}`],
        enabled: !!selectedRound,
        staleTime: 10000,
    });

    const { data: roundUsage } = useQuery<RoundUsage[]>({
        queryKey: [`/api/round-usage/${selectedRound}`],
        enabled: !!selectedRound,
        staleTime: 10000,
    });

    const groupedLimits = useMemo(() => {
        if (!numberLimits) return {} as Record<string, typeof numberLimits>;
        return numberLimits.reduce((acc, limit) => {
            if (!acc[limit.betType]) acc[limit.betType] = [];
            acc[limit.betType]!.push(limit);
            return acc;
        }, {} as Record<string, NonNullable<typeof numberLimits>>);
    }, [numberLimits]);

    const deleteNumberLimitMutation = useMutation({
        mutationFn: async (id: string) => {
            return apiRequest("DELETE", `/api/number-limits/${id}`);
        },
        onSuccess: () => {
            toast({ title: "สำเร็จ", description: "ลบเลขจำกัดเรียบร้อยแล้ว" });
            queryClient.invalidateQueries({ queryKey: [`/api/number-limits/${selectedRound}`] });
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    const getExpectedDigits = (): number => {
        const group = BET_TYPE_GROUPS.find(g => g.keys.some(k => selectedBetTypes.includes(k)));
        return group?.digits || 2;
    };

    const toggleBetType = (key: string) => {
        if (isReadOnly) return;
        const group = BET_TYPE_GROUPS.find(g => g.keys.includes(key));
        if (!group) return;

        if (selectedBetTypes.includes(key)) {
            const remaining = selectedBetTypes.filter(t => t !== key);
            if (remaining.length === 0 || !group.keys.some(k => remaining.includes(k))) {
                return;
            }
            setSelectedBetTypes(remaining);
        } else {
            const otherGroupKeys = BET_TYPE_GROUPS.filter(g => g !== group).flatMap(g => g.keys);
            const filtered = selectedBetTypes.filter(t => !otherGroupKeys.includes(t));
            setSelectedBetTypes([...filtered, key]);
        }
        setQueuedNumbers([]);
    };

    const handleNumberInput = (val: string) => {
        if (isReadOnly) return;
        const cleanVal = val.replace(/\D/g, '');
        const digits = getExpectedDigits();

        if (cleanVal.length >= digits) {
            const numberToAdd = cleanVal.slice(0, digits);
            let numbersToQueue = includeReverse
                ? getReversedNumbers(numberToAdd, digits)
                : [numberToAdd];

            const existingInQueue = queuedNumbers.filter(q =>
                q.betTypes.some(bt => selectedBetTypes.includes(bt))
            ).map(q => q.number);

            const existingInLimits = numberLimits?.filter(limit => 
                selectedBetTypes.includes(limit.betType) && limit.isClosed
            ).map(limit => limit.number) || [];

            numbersToQueue = numbersToQueue.filter(n => !existingInQueue.includes(n) && !existingInLimits.includes(n));

            if (numbersToQueue.length > 0) {
                const newQueued: QueuedNumber[] = numbersToQueue.map(num => ({
                    number: num,
                    betTypes: [...selectedBetTypes],
                }));
                setQueuedNumbers(prev => [...prev, ...newQueued]);
            }

            setQuickNumber("");
        } else {
            setQuickNumber(cleanVal);
        }
    };

    const removeQueuedNumber = (index: number) => {
        if (isReadOnly) return;
        setQueuedNumbers(prev => prev.filter((_, i) => i !== index));
    };

    const handleQuickAdd = async () => {
        if (isReadOnly) return;
        if (queuedNumbers.length === 0) {
            toast({
                title: "ไม่มีเลขที่จะเพิ่ม",
                description: "กรุณากรอกเลขก่อน",
                variant: "destructive"
            });
            return;
        }

        setIsQuickAdding(true);

        try {
            // Build flat list of all items to add
            const items: { betType: string; number: string; maxAmount: string }[] = [];
            for (const queued of queuedNumbers) {
                for (const betType of queued.betTypes) {
                    items.push({ betType, number: queued.number, maxAmount: "0" });
                }
            }

            // Single bulk API call instead of N sequential calls
            const result: any = await apiRequest("POST", `/api/number-limits-bulk/${selectedRound}`, { items });
            const data = await result.json?.() || result;

            toast({
                title: "สำเร็จ",
                description: `เพิ่มเลขจำกัด ${data.added || items.length} รายการ${data.skipped > 0 ? ` (ข้าม ${data.skipped} รายการที่ซ้ำ)` : ""}`
            });
            queryClient.invalidateQueries({ queryKey: [`/api/number-limits/${selectedRound}`] });
            setQueuedNumbers([]);
        } catch (error: any) {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        } finally {
            setIsQuickAdding(false);
        }
    };

    const getTotalItemsToAdd = (): number => {
        return queuedNumbers.reduce((sum, q) => sum + q.betTypes.length, 0);
    };

    const sortedLotteries = useMemo(() => {
        if (!todayLotteries) return [];
        return [...todayLotteries].sort((a, b) => {
            const dateA = a.round?.roundDate ? new Date(a.round.roundDate).getTime() : 0;
            const dateB = b.round?.roundDate ? new Date(b.round.roundDate).getTime() : 0;
            if (dateA !== dateB) return dateA - dateB;
            return a.closeTime.localeCompare(b.closeTime);
        });
    }, [todayLotteries]);

    const selectedLotteryData = todayLotteries?.find(l => l.id === selectedLottery);

    return (
        <div className="space-y-6">
            <RiskNavHeader />
            {/* Header */}
            <div className="bg-red-600 text-white rounded-xl p-6 shadow-lg">
                <div className="flex items-center gap-3 mb-2">
                    <Ban className="h-8 w-8" />
                    <div>
                        <p className="text-sm opacity-80 uppercase tracking-wider">ระบบบล็อคเลข</p>
                        <h1 className="text-2xl font-bold">บล็อคเลข (Block Numbers)</h1>
                    </div>
                </div>
                <p className="opacity-90 mt-2">
                    เมื่อตั้งบล็อคเลข เพดานความเสี่ยงสำหรับเลขนั้นจะกลายเป็น 0 ทันที ยอดแทงทั้งหมดจะถูกผลักผ่านตัวคุณไปหาหัวสายด้านบน (ลูกสายของคุณจะยังคงแทงเลขนี้ได้ตามปกติ จนกว่าหัวสายด้านบนจะเต็มหรือบล็อคด้วยเช่นกัน)
                </p>
            </div>

            {isZeroShare && (
                <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>ไม่สามารถตั้งค่าได้</AlertTitle>
                    <AlertDescription>
                        คุณมีหุ้น 0% จึงไม่สามารถบล็อกเลขได้ ยอดเดิมพันทั้งหมดจะใช้การบล็อกของหัวสาย
                    </AlertDescription>
                </Alert>
            )}

            {!selectedLottery ? (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Calendar className="h-5 w-5 text-primary" />
                            เลือกหวยและงวด
                        </CardTitle>
                        <CardDescription>เลือกหวยที่ต้องการบล็อกเลข (เฉพาะงวดที่เปิดรับ)</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {lotteriesLoading ? (
                            <div className="space-y-3">
                                {[1, 2, 3].map((i) => (
                                    <Skeleton key={i} className="h-16 w-full" />
                                ))}
                            </div>
                        ) : !todayLotteries || todayLotteries.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                <Calendar className="mx-auto h-12 w-12 opacity-50 mb-3" />
                                <p>ไม่มีงวดที่เปิดรับในขณะนี้</p>
                            </div>
                        ) : (
                            <div className="w-full">
                                <Table>
                                    <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                                        <TableRow className="bg-muted/30">
                                            <TableHead>หวย</TableHead>
                                            <TableHead>งวดวันที่</TableHead>
                                            <TableHead className="text-center">ปิดรับ</TableHead>
                                            <TableHead className="text-center">สถานะ</TableHead>
                                            <TableHead className="text-right">จัดการ</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {sortedLotteries.map((lottery) => {
                                            const hasRound = !!lottery.round;
                                            const isOpen = lottery.round?.isOpen;
                                            return (
                                                <TableRow
                                                    key={lottery.id}
                                                    className={cn(
                                                        "cursor-pointer transition-colors",
                                                        hasRound && isOpen && "hover:bg-muted/50"
                                                    )}
                                                    onClick={() => {
                                                        if (lottery.round) {
                                                            setSelectedLottery(lottery.id);
                                                            setSelectedRound(lottery.round.id);
                                                            setIsSelectedLotteryOpen(!!lottery.round.isOpen);
                                                        }
                                                    }}
                                                >
                                                    <TableCell>
                                                        <div className="flex items-center gap-2">
                                                            <FlagIcon
                                                                code={getLotteryFlagCode(lottery.name)}
                                                                size={28}
                                                                className="rounded shadow-sm"
                                                            />
                                                            <span className="font-medium">{lottery.name}</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        {lottery.round ? (
                                                            <div className="flex flex-col">
                                                                <span>{format(new Date(lottery.round.roundDate), "d MMM yy", { locale: th })}</span>
                                                                <span className="text-xs text-muted-foreground font-mono">{lottery.round.roundKey}</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-muted-foreground">-</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        <Badge variant="outline">{lottery.closeTime} น.</Badge>
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        {hasRound && isOpen ? (
                                                            <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                                                                <CheckCircle className="w-3 h-3 mr-1" />
                                                                เปิดรับ
                                                            </Badge>
                                                        ) : hasRound ? (
                                                            <Badge variant="secondary">ปิดรับ</Badge>
                                                        ) : (
                                                            <span className="text-muted-foreground">-</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            size="sm"
                                                            variant={hasRound && isOpen ? "default" : "outline"}
                                                            disabled={!hasRound}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (lottery.round) {
                                                                    setSelectedLottery(lottery.id);
                                                                    setSelectedRound(lottery.round.id);
                                                                    setIsSelectedLotteryOpen(!!lottery.round.isOpen);
                                                                }
                                                            }}
                                                        >
                                                            <Ban className="mr-2 h-3.5 w-3.5" />
                                                            {hasRound && isOpen ? "บล็อกเลข" : "ดูเลขบล็อก"}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    <Button
                        variant="ghost"
                        onClick={() => {
                            setSelectedLottery("");
                            setSelectedRound("");
                            setIsSelectedLotteryOpen(true);
                        }}
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        ย้อนกลับไปเลือกหวย
                    </Button>

                    <Card className="bg-primary/5 border-primary/20">
                        <CardContent className="p-4">
                            <div className="flex items-center gap-3">
                                <FlagIcon
                                    code={getLotteryFlagCode(selectedLotteryData?.name || "")}
                                    size={40}
                                    className="rounded shadow"
                                />
                                <div className="flex-1">
                                    <h3 className="font-semibold text-lg">{selectedLotteryData?.name}</h3>
                                    <p className="text-sm text-muted-foreground">
                                        งวด {selectedLotteryData?.round?.roundDate
                                            ? format(new Date(selectedLotteryData.round.roundDate), "d MMMM yyyy", { locale: th })
                                            : "-"
                                        }
                                    </p>
                                </div>
                                <Badge variant="outline" className="font-mono">
                                    {selectedLotteryData?.round?.roundKey}
                                </Badge>
                            </div>
                        </CardContent>
                    </Card>

                    {!isSelectedLotteryOpen && (
                        <Alert className="border-yellow-500/30 bg-yellow-500/10">
                            <Clock className="h-4 w-4 text-yellow-500" />
                            <AlertTitle className="text-yellow-500">หวยปิดรับแล้ว</AlertTitle>
                            <AlertDescription className="text-yellow-400/80">
                                งวดนี้ปิดรับแล้ว ไม่สามารถเพิ่มหรือลบเลขบล็อกได้ (ดูอย่างเดียว)
                            </AlertDescription>
                        </Alert>
                    )}

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <div>
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Ban className="h-5 w-5 text-red-500" />
                                    รายการบล็อกเลข
                                </CardTitle>
                                <CardDescription>เลขที่ปิดรับสำหรับงวดนี้</CardDescription>
                            </div>
                            <Button onClick={() => setIsNumberLimitOpen(true)} disabled={isReadOnly}>
                                <Plus className="mr-2 h-4 w-4" />
                                บล็อกเลข
                            </Button>
                        </CardHeader>
                        
                        <div className="px-6 pb-2 text-sm text-muted-foreground">
                            <span className="inline-block w-3 h-3 rounded-full bg-slate-200 mr-1"></span>
                            ตัวเลขสีเทาคือเลขปิดรับจากหัวสาย ไม่สามารถลบออกได้
                        </div>

                        <CardContent>
                            {limitsLoading ? (
                                <div className="space-y-3">
                                    {[1, 2, 3].map((i) => (
                                        <Skeleton key={i} className="h-16 w-full" />
                                    ))}
                                </div>
                            ) : (
                                <div className="w-full">
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                                        {["top2", "bottom2", "top3", "toad3"].map((betType) => {
                                            const limits = groupedLimits[betType] || [];
                                            const sortedLimits = [...limits].sort((a: any, b: any) => {
                                                if (a.isGlobalBlock && !b.isGlobalBlock) return -1;
                                                if (!a.isGlobalBlock && b.isGlobalBlock) return 1;
                                                return a.number.localeCompare(b.number);
                                            });

                                            return (
                                            <Card key={betType} className="border shadow-sm overflow-hidden">
                                                <CardHeader className="p-3 bg-muted/40 border-b pb-2">
                                                    <CardTitle className="text-sm flex items-center justify-between">
                                                        <span>{BET_TYPE_NAMES[betType]}</span>
                                                        <Badge variant="secondary" className="text-xs">{limits.length} เลข</Badge>
                                                    </CardTitle>
                                                </CardHeader>
                                                <CardContent className="p-3">
                                                    <div className="flex flex-wrap gap-2">
                                                        {sortedLimits.length === 0 ? (
                                                            <span className="text-xs text-muted-foreground italic">ไม่มีเลขบล็อก</span>
                                                        ) : sortedLimits.map((limit: any) => (
                                                            <Badge 
                                                                key={limit.id} 
                                                                variant="outline" 
                                                                className={cn(
                                                                    "flex items-center gap-1 font-mono text-base",
                                                                    limit.isGlobalBlock 
                                                                        ? "border-transparent text-slate-500 bg-transparent px-2 font-medium" 
                                                                        : "pr-1 border-destructive/30 text-destructive bg-destructive/5"
                                                                )}
                                                            >
                                                                {limit.number}
                                                                {!limit.isGlobalBlock && (
                                                                    <Button 
                                                                        size="icon" 
                                                                        variant="ghost" 
                                                                        className="h-5 w-5 ml-1 hover:bg-destructive hover:text-destructive-foreground rounded-full transition-colors" 
                                                                        onClick={() => deleteNumberLimitMutation.mutate(limit.id)} 
                                                                        disabled={deleteNumberLimitMutation.isPending || isReadOnly}
                                                                    >
                                                                        <Trash2 className="h-3 w-3" />
                                                                    </Button>
                                                                )}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                </CardContent>
                                            </Card>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Add Number Limit Dialog */}
            <Dialog open={isNumberLimitOpen} onOpenChange={(open) => {
                setIsNumberLimitOpen(open);
                if (!open) {
                    setQuickNumber("");
                    setIncludeReverse(false);
                    setQueuedNumbers([]);
                }
            }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Ban className="h-5 w-5 text-red-500" />
                            บล็อกเลข
                        </DialogTitle>
                        <DialogDescription>
                            เลือกประเภทและกรอกเลขที่ต้องการปิดรับ
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-5">
                        {/* Bet Type Selection */}
                        <div>
                            <Label className="mb-3 block">ประเภท</Label>
                            <div className="space-y-2">
                                {BET_TYPE_GROUPS.map((group, gIdx) => (
                                    <div key={gIdx} className="flex gap-2">
                                        {group.keys.map((key, kIdx) => (
                                            <Button
                                                key={key}
                                                type="button"
                                                variant={selectedBetTypes.includes(key) ? "default" : "outline"}
                                                onClick={() => toggleBetType(key)}
                                                className="flex-1"
                                            >
                                                {group.labels[kIdx]}
                                                <Badge variant="secondary" className="ml-2 text-xs">
                                                    {group.digits} หลัก
                                                </Badge>
                                            </Button>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Include Reverse Toggle */}
                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                            <div className="flex items-center gap-2">
                                <RotateCcw className="h-4 w-4 text-muted-foreground" />
                                <div>
                                    <p className="text-sm font-medium">กลับเลข</p>
                                    <p className="text-xs text-muted-foreground">
                                        {getExpectedDigits() === 2 ? "เพิ่มเลขกลับด้วย" : "เพิ่มทุกการสลับตำแหน่ง"}
                                    </p>
                                </div>
                            </div>
                            <Switch checked={includeReverse} onCheckedChange={setIncludeReverse} />
                        </div>

                        {/* Number Input */}
                        <div>
                            <Label className="mb-2 block">เลข ({getExpectedDigits()} หลัก)</Label>
                            <Input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={quickNumber}
                                onChange={(e) => handleNumberInput(e.target.value)}
                                placeholder={`กรอกเลข ${getExpectedDigits()} หลัก`}
                                className="font-mono text-2xl text-center tracking-widest"
                            />
                        </div>

                        {/* Queued Numbers Preview */}
                        {queuedNumbers.length > 0 && (
                            <div className="p-3 rounded-lg border bg-card">
                                <Label className="text-xs text-muted-foreground mb-2 block">
                                    เลขที่จะบล็อก ({getTotalItemsToAdd()} รายการ)
                                </Label>
                                <div className="flex flex-wrap gap-2">
                                    {queuedNumbers.map((queued, idx) => (
                                        <Badge
                                            key={idx}
                                            variant="destructive"
                                            className="font-mono text-sm cursor-pointer gap-1"
                                            onClick={() => removeQueuedNumber(idx)}
                                        >
                                            {queued.number}
                                            <span className="text-xs opacity-70">({queued.betTypes.length})</span>
                                            <Trash2 className="h-3 w-3 ml-1" />
                                        </Badge>
                                    ))}
                                </div>
                                <p className="text-xs text-muted-foreground mt-2">คลิกที่เลขเพื่อลบ</p>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="mt-4">
                        <Button variant="outline" onClick={() => setIsNumberLimitOpen(false)}>
                            ยกเลิก
                        </Button>
                        <Button
                            onClick={handleQuickAdd}
                            disabled={isQuickAdding || queuedNumbers.length === 0}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {isQuickAdding ? "กำลังบันทึก..." : `บล็อก ${getTotalItemsToAdd()} รายการ`}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
