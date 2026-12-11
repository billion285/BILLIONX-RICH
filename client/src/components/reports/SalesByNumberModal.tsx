import React, { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSocket } from "@/components/providers/SocketContext";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { format } from "date-fns";
import { th } from "date-fns/locale";

interface SalesByNumberModalProps {
    isOpen: boolean;
    onClose: () => void;
    lotteryId: string;
    lotteryName: string;
    date: Date;
    status?: string;
    roundId?: string;
}

export function SalesByNumberModal({ isOpen, onClose, lotteryId, lotteryName, date, status, roundId }: SalesByNumberModalProps) {
    const dateStr = format(date, "yyyy-MM-dd");
    const displayDate = format(date, "EEEE d/MM/yy", { locale: th });

    const queryClient = useQueryClient();
    const { socket } = useSocket();

    useEffect(() => {
        if (!socket || !isOpen) return;

        const handleRealtimeUpdate = () => {
            queryClient.invalidateQueries({ queryKey: ["/api/reports/breakdown/number"] });
        };

        socket.on("stats:update", handleRealtimeUpdate);
        return () => {
            socket.off("stats:update", handleRealtimeUpdate);
        };
    }, [socket, isOpen, queryClient]);

    const { data, isLoading } = useQuery({
        queryKey: ["/api/reports/breakdown/number", lotteryId, dateStr, status, roundId],
        enabled: isOpen && !!lotteryId,
        staleTime: 10_000,
        queryFn: async () => {
            const params = new URLSearchParams();
            params.append("lotteryId", lotteryId);
            if (roundId) {
                params.append("roundId", roundId);
            } else {
                params.append("startDate", dateStr);
                params.append("endDate", dateStr);
            }
            params.append("limit", "10000");
            if (status) {
                params.append("status", status);
            }
            const res = await fetch(`/api/reports/breakdown/number?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to fetch breakdown");
            return res.json();
        }
    });

    // Fetch Breakdown by Type for the Summary Header
    const { data: typeData, isLoading: isSummaryLoading } = useQuery({
        queryKey: ["/api/reports/breakdown/type", lotteryId, dateStr, status, roundId],
        enabled: isOpen && !!lotteryId,
        staleTime: 60_000,
        queryFn: async () => {
            const params = new URLSearchParams();
            params.append("lotteryId", lotteryId);
            if (roundId) {
                params.append("roundId", roundId);
            } else {
                params.append("startDate", dateStr);
                params.append("endDate", dateStr);
            }
            if (status) {
                params.append("status", status);
            }
            const res = await fetch(`/api/reports/breakdown/type?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to fetch breakdown");
            return res.json();
        }
    });

    const formatNumber = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

    // Process Type Data for Summary Matrix
    const summaryMatrix = React.useMemo(() => {
        if (!typeData || !Array.isArray(typeData)) return {};
        const matrix: Record<string, { bet: number, comm: number, win: number, net: number }> = {};

        typeData.forEach((item: any) => {
            // Use "agent" data to show "My Hold" (totals of myself)
            if (item.agent) {
                matrix[item.betType] = {
                    bet: item.agent.hold || 0,
                    comm: item.agent.comm || 0,
                    win: item.agent.win || 0,
                    net: item.agent.total || 0
                };
            }
        });
        return matrix;
    }, [typeData]);

    const getTypeData = (type: string) => summaryMatrix[type] || { bet: 0, comm: 0, win: 0, net: 0 };
    // Update betTypes to match DB Schema Enum
    const betTypes = ["top3", "toad3", "top2", "bottom2", "runTop", "runBottom"];

    // Group by bet type columns for better visualization (like the heatmap mockup)
    // The mockup shows columns: Rank | 3 Top | 3 Toad | 2 Top | 2 Bottom | Run Top | Run Bottom

    // We need to transform the flat list into this matrix
    const processedData = React.useMemo(() => {
        if (!data) return [];
        // Match DB Enums
        const types = ["top3", "toad3", "top2", "bottom2", "runTop", "runBottom"];
        const groupedByType: Record<string, any[]> = {};

        types.forEach(t => {
            // Filter data for this type and sort by amount desc
            groupedByType[t] = data.filter((d: any) => d.betType === t).sort((a: any, b: any) => b.totalAmount - a.totalAmount);
        });

        const maxRows = Math.max(...Object.values(groupedByType).map(arr => arr.length));
        const rows = [];

        for (let i = 0; i < maxRows; i++) {
            rows.push({
                rank: i + 1,
                t3Top: groupedByType["top3"]?.[i],
                t3Toad: groupedByType["toad3"]?.[i],
                t2Top: groupedByType["top2"]?.[i],
                t2Bottom: groupedByType["bottom2"]?.[i],
                rTop: groupedByType["runTop"]?.[i],
                rBottom: groupedByType["runBottom"]?.[i],
            });
        }
        return rows;
    }, [data]);

    const CellContent = ({ item }: { item: any }) => {
        if (!item) return <span className="text-muted-foreground">-</span>;
        
        const isWin = item.totalWin > 0;
        
        let bgClass = "bg-transparent";
        if (isWin) {
            bgClass = "bg-green-500/20 text-green-700 dark:text-green-400";
        }

        return (
            <HoverCard>
                <HoverCardTrigger asChild>
                    <div className={`flex flex-col items-center justify-center w-full h-full p-2 rounded cursor-pointer ${bgClass}`}>
                        <span className="font-bold text-lg">{item.number}</span>
                        <span className="text-xs opacity-80">฿{formatNumber(item.totalAmount)}</span>
                    </div>
                </HoverCardTrigger>
                <HoverCardContent className="w-56" align="center">
                    <div className="space-y-2">
                        <h4 className="text-sm font-semibold border-b pb-2">รายละเอียดเรทจ่าย (เลข {item.number})</h4>
                        <div className="text-xs">
                            {item.details && item.details.length > 0 ? (
                                item.details.map((d: any, idx: number) => (
                                    <div key={idx} className="flex justify-between py-1">
                                        <span className="text-muted-foreground">เรท {d.payRate}</span>
                                        <span className="font-medium">฿{formatNumber(d.amount)}</span>
                                    </div>
                                ))
                            ) : (
                                <span className="text-muted-foreground">ไม่มีข้อมูลเพิ่มเติม</span>
                            )}
                        </div>
                    </div>
                </HoverCardContent>
            </HoverCard>
        );
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        แพ้-ชนะ ตามหมายเลข - <span className="text-primary">{lotteryName}</span> - {displayDate}
                    </DialogTitle>
                </DialogHeader>

                {/* Summary Matrix Table */}
                <div className="rounded-md border mb-4">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-sky-500 hover:bg-sky-600">
                                <TableHead className="text-white w-[150px] font-bold">รายการ</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">3 ตัวบน</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">3 ตัวโต๊ด</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">2 ตัวบน</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">2 ตัวล่าง</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">วิ่งบน</TableHead>
                                <TableHead className="text-center text-white border-l border-white/20">วิ่งล่าง</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isSummaryLoading ? (
                                Array.from({ length: 4 }).map((_, idx) => (
                                    <TableRow key={`skl-${idx}`}>
                                        <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                                        {betTypes.map(t => (
                                            <TableCell key={t}><Skeleton className="h-4 w-full" /></TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : (
                                <>
                                    {/* Total Bet Row */}
                                    <TableRow className="bg-card hover:bg-muted/10 border-b border-white/5">
                                        <TableCell className="font-bold border-r border-white/5">เดิมพัน</TableCell>
                                        {betTypes.map(t => (
                                            <TableCell key={t} className="text-center border-l border-white/5 bg-sky-500/10 text-sky-400">
                                                {formatNumber(getTypeData(t).bet)}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                    {/* Commission Row */}
                                    <TableRow className="bg-card hover:bg-muted/10 border-b border-white/5">
                                        <TableCell className="font-bold border-r border-white/5 text-red-400">ค่าคอม</TableCell>
                                        {betTypes.map(t => (
                                            <TableCell key={t} className="text-center border-l border-white/5 text-red-400">
                                                {formatNumber(getTypeData(t).comm)}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                    {/* Win Row */}
                                    <TableRow className="bg-card hover:bg-muted/10 border-b border-white/5">
                                        <TableCell className="font-bold border-r border-white/5 text-red-400">ถูกรางวัล</TableCell>
                                        {betTypes.map(t => (
                                            <TableCell key={t} className="text-center border-l border-white/5 text-red-400">
                                                {formatNumber(getTypeData(t).win)}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                    {/* Net Row */}
                                    <TableRow className="bg-slate-500/10 hover:bg-slate-500/20 font-bold">
                                        <TableCell className="border-r border-white/5">สรุป</TableCell>
                                        {betTypes.map(t => (
                                            <TableCell key={t} className={`text-center border-l border-white/5 ${getTypeData(t).net < 0 ? 'text-red-400' : 'text-green-400'}`}>
                                                {formatNumber(getTypeData(t).net)}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </>
                            )}
                        </TableBody>
                    </Table>
                </div>


                <div className="bg-green-500/10 p-2 text-xs text-green-600 dark:text-green-400 border border-green-500/20 rounded mb-2">
                    พื้นหลังสีเขียว = ถูกรางวัล (กด Ctrl+F เพื่อค้นหา)
                </div>

                <div className="rounded-md border">
                    <Table>
                        <TableHeader className="bg-blue-500 text-white hover:bg-blue-600">
                            <TableRow>
                                <TableHead className="text-white w-[50px]">ลำดับ</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">3 ตัวบน</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">3 ตัวโต๊ด</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">2 ตัวบน</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">2 ตัวล่าง</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">วิ่งบน</TableHead>
                                <TableHead className="text-white text-center border-l border-white/20">วิ่งล่าง</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
                                        <Skeleton className="h-4 w-full" />
                                    </TableCell>
                                </TableRow>
                            ) : processedData.length > 0 ? (
                                processedData.map((row) => (
                                    <TableRow key={row.rank} className="border-b border-white/5 hover:bg-muted/50">
                                        <TableCell className="font-bold text-center bg-blue-500/10 text-blue-400">{row.rank}</TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.t3Top} /></TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.t3Toad} /></TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.t2Top} /></TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.t2Bottom} /></TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.rTop} /></TableCell>
                                        <TableCell className="text-center border-l border-white/5"><CellContent item={row.rBottom} /></TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                                        ไม่พบข้อมูล
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </DialogContent>
        </Dialog>
    );
}
