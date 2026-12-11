import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { th } from "date-fns/locale";

interface SalesByMemberModalProps {
    isOpen: boolean;
    onClose: () => void;
    lotteryId: string;
    lotteryName: string;
    date: Date;
}

export function SalesByMemberModal({ isOpen, onClose, lotteryId, lotteryName, date }: SalesByMemberModalProps) {
    const dateStr = format(date, "yyyy-MM-dd");
    const displayDate = format(date, "EEEE d/MM/yy", { locale: th });

    const { data, isLoading } = useQuery({
        queryKey: ["/api/reports/breakdown/member", lotteryId, dateStr],
        enabled: isOpen && !!lotteryId,
        staleTime: 60_000,
        queryFn: async () => {
            const res = await fetch(`/api/reports/breakdown/member?lotteryId=${lotteryId}&startDate=${dateStr}&endDate=${dateStr}`);
            if (!res.ok) throw new Error("Failed to fetch breakdown");
            return res.json();
        }
    });

    const formatNumber = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        รายงานแพ้ชนะ (แยกสมาชิก) - <span className="text-primary">{lotteryName}</span> - {displayDate}
                    </DialogTitle>
                </DialogHeader>

                <div className="rounded-md border mt-4">
                    <Table>
                        <TableHeader className="bg-primary text-primary-foreground hover:bg-primary">
                            <TableRow>
                                <TableHead rowSpan={2} className="text-white font-bold w-[120px] align-top pt-4">ชื่อผู้ใช้</TableHead>
                                <TableHead rowSpan={2} className="text-white font-bold align-top pt-4">ชื่อ</TableHead>
                                <TableHead rowSpan={2} className="text-white font-bold align-top pt-4">ระดับ</TableHead>
                                <TableHead rowSpan={2} className="text-white font-bold text-right bg-blue-500 align-top pt-4">ยอดทั้งหมด</TableHead>
                                <TableHead rowSpan={2} className="text-white font-bold text-right bg-blue-500 align-top pt-4">ยอดสุทธิ</TableHead>

                                {/* Member Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-sky-600 border-l border-white/20 h-8 py-1">สมาชิก</TableHead>

                                {/* Agent Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-blue-700 border-l border-white/20 h-8 py-1">AGENT</TableHead>

                                {/* Company Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-blue-800 border-l border-white/20 h-8 py-1">บริษัท</TableHead>
                            </TableRow>
                            <TableRow>
                                {/* Member Sub-headers */}
                                <TableHead className="text-right text-white bg-sky-600 text-xs h-8 border-l border-white/20">ยอดแทง</TableHead>
                                <TableHead className="text-right text-white bg-sky-600 text-xs h-8">ค่าคอม</TableHead>
                                <TableHead className="text-right text-white bg-sky-600 text-xs h-8">ถูกรางวัล</TableHead>
                                <TableHead className="text-right text-white bg-sky-600 text-xs h-8 font-bold">รวม</TableHead>

                                {/* Agent Sub-headers */}
                                <TableHead className="text-right text-white bg-blue-700 text-xs h-8 border-l border-white/20">ถือสู้</TableHead>
                                <TableHead className="text-right text-white bg-blue-700 text-xs h-8">ค่าคอม</TableHead>
                                <TableHead className="text-right text-white bg-blue-700 text-xs h-8">ถูกรางวัล</TableHead>
                                <TableHead className="text-right text-white bg-blue-700 text-xs h-8 font-bold">รวม</TableHead>

                                {/* Company Sub-headers */}
                                <TableHead className="text-right text-white bg-blue-800 text-xs h-8 border-l border-white/20">ส่งยอด</TableHead>
                                <TableHead className="text-right text-white bg-blue-800 text-xs h-8">ค่าคอม</TableHead>
                                <TableHead className="text-right text-white bg-blue-800 text-xs h-8">ถูกรางวัล</TableHead>
                                <TableHead className="text-right text-white bg-blue-800 text-xs h-8 font-bold">รวม</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={17} className="h-24 text-center">
                                        <Skeleton className="h-4 w-full" />
                                    </TableCell>
                                </TableRow>
                            ) : data && data.length > 0 ? (
                                data.map((row: any) => (
                                    <TableRow key={row.userId} className="hover:bg-muted/50 border-b border-white/5">
                                        <TableCell className="font-medium border-r border-white/5">{row.username}</TableCell>
                                        <TableCell className="border-r border-white/5">{row.name || "-"}</TableCell>
                                        <TableCell className="border-r border-white/5 text-xs">{row.level}</TableCell>

                                        {/* Grand Totals (Use Member Bet as Base?) Actually 'totalBet' usually maps to memberBet */}
                                        <TableCell className="text-right font-bold text-blue-400 bg-blue-500/10 border-r border-white/5">{formatNumber(row.totalBet || row.memberBet)}</TableCell>
                                        <TableCell className="text-right font-bold text-emerald-400 bg-emerald-500/10 border-r border-white/5">{formatNumber(row.netTotal)}</TableCell>

                                        {/* Member Columns */}
                                        <TableCell className="text-right border-l border-white/5">{formatNumber(row.memberBet)}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(row.memberDiscount)}</TableCell>
                                        <TableCell className="text-right text-green-400">{formatNumber(row.memberWin)}</TableCell>
                                        <TableCell className="text-right font-bold bg-slate-500/10">{formatNumber(row.memberTotal)}</TableCell>

                                        {/* Agent Columns */}
                                        <TableCell className="text-right border-l border-white/5 bg-orange-500/10">{formatNumber(row.agentHold)}</TableCell>
                                        <TableCell className="text-right bg-orange-500/10">{formatNumber(row.agentDiscount)}</TableCell>
                                        <TableCell className="text-right bg-orange-500/10">{formatNumber(row.agentWin)}</TableCell>
                                        <TableCell className="text-right font-bold bg-orange-500/20">{formatNumber(row.agentTotal)}</TableCell>

                                        {/* Company Columns */}
                                        <TableCell className="text-right border-l border-white/5">{formatNumber(row.companySend)}</TableCell>
                                        <TableCell className="text-right">{formatNumber(row.companyDiscount)}</TableCell>
                                        <TableCell className="text-right">{formatNumber(row.companyWin)}</TableCell>
                                        <TableCell className="text-right font-bold bg-slate-500/10">{formatNumber(row.companyTotal)}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={17} className="h-24 text-center text-muted-foreground">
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
