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

interface SalesByTypeModalProps {
    isOpen: boolean;
    onClose: () => void;
    lotteryId: string;
    lotteryName: string;
    date: Date;
}

const BET_TYPE_LABELS: Record<string, string> = {
    "3_digits_top": "3 ตัวบน",
    "3_digits_toad": "3 ตัวโต๊ด",
    "2_digits_top": "2 ตัวบน",
    "2_digits_bottom": "2 ตัวล่าง",
    "run_top": "วิ่งบน",
    "run_bottom": "วิ่งล่าง",
};

export function SalesByTypeModal({ isOpen, onClose, lotteryId, lotteryName, date }: SalesByTypeModalProps) {
    const dateStr = format(date, "yyyy-MM-dd");
    const displayDate = format(date, "EEEE d/MM/yy", { locale: th });

    const { data, isLoading } = useQuery({
        queryKey: ["/api/reports/breakdown/type", lotteryId, dateStr],
        enabled: isOpen && !!lotteryId,
        staleTime: 60_000,
        queryFn: async () => {
            const res = await fetch(`/api/reports/breakdown/type?lotteryId=${lotteryId}&startDate=${dateStr}&endDate=${dateStr}`);
            if (!res.ok) throw new Error("Failed to fetch breakdown");
            return res.json();
        }
    });

    const formatNumber = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

    const totalBet = data ? data.reduce((sum: number, item: any) => sum + item.totalBet, 0) : 0;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        รายงานแพ้ชนะ (แยกประเภท) - <span className="text-primary">{lotteryName}</span> - {displayDate}
                    </DialogTitle>
                </DialogHeader>

                <div className="rounded-md border mt-4">
                    <Table>
                        <TableHeader className="bg-primary text-primary-foreground hover:bg-primary">
                            <TableRow>
                                <TableHead className="text-white font-bold w-[120px] bg-primary">ประเภท</TableHead>

                                {/* Member Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-sky-600 border-l border-white/20">สมาชิก</TableHead>

                                {/* Agent Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-blue-700 border-l border-white/20">ส่วนของฉัน</TableHead>

                                {/* Company Section */}
                                <TableHead colSpan={4} className="text-center text-white bg-blue-800 border-l border-white/20">บริษัท</TableHead>
                            </TableRow>
                            <TableRow className="text-xs bg-muted/50 text-muted-foreground">
                                <TableHead></TableHead>

                                {/* Member Columns */}
                                <TableHead className="text-right h-8 border-l">ยอดแทง</TableHead>
                                <TableHead className="text-right h-8">ส่วนลด</TableHead>
                                <TableHead className="text-right h-8">ถูกรางวัล</TableHead>
                                <TableHead className="text-right h-8 font-bold">รวม</TableHead>

                                {/* Agent Columns */}
                                <TableHead className="text-right h-8 border-l bg-orange-100/30 text-orange-800">ถือสู้</TableHead>
                                <TableHead className="text-right h-8 bg-orange-100/30 text-orange-800">ส่วนลด</TableHead>
                                <TableHead className="text-right h-8 bg-orange-100/30 text-orange-800">ถูกรางวัล</TableHead>
                                <TableHead className="text-right h-8 font-bold bg-orange-100/30 text-orange-800">รวม</TableHead>

                                {/* Company Columns */}
                                <TableHead className="text-right h-8 border-l">ยอดส่ง</TableHead>
                                <TableHead className="text-right h-8">ส่วนลด</TableHead>
                                <TableHead className="text-right h-8">ถูกรางวัล</TableHead>
                                <TableHead className="text-right h-8 font-bold">รวม</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={13} className="h-24 text-center">
                                        <Skeleton className="h-4 w-full" />
                                    </TableCell>
                                </TableRow>
                            ) : data && data.length > 0 ? (
                                <>
                                    {data.map((row: any) => (
                                        <TableRow key={row.betType} className="hover:bg-muted/50 border-b border-white/5">
                                            <TableCell className="font-medium bg-muted/20 border-r border-white/5">{BET_TYPE_LABELS[row.betType] || row.betType}</TableCell>

                                            {/* Member Transaction (What I received) */}
                                            <TableCell className="text-right font-bold text-blue-400 bg-blue-500/10 border-r border-white/5">{formatNumber(row.member?.send || 0)}</TableCell>
                                            <TableCell className="text-right text-red-400">{formatNumber(row.member?.comm || 0)}</TableCell>
                                            <TableCell className="text-right text-red-400">{formatNumber(row.member?.win || 0)}</TableCell>
                                            <TableCell className="text-right font-bold bg-slate-500/10">{formatNumber(row.member?.total || 0)}</TableCell>

                                            {/* My Position (What I kept) */}
                                            <TableCell className="text-right border-l border-white/5 bg-orange-500/10">{formatNumber(row.agent?.hold || 0)}</TableCell>
                                            <TableCell className="text-right bg-orange-500/10 text-red-400">{formatNumber(row.agent?.comm || 0)}</TableCell>
                                            <TableCell className="text-right bg-orange-500/10 text-red-400">{formatNumber(row.agent?.win || 0)}</TableCell>
                                            <TableCell className={`text-right font-bold bg-orange-500/20 ${(row.agent?.total || 0) < 0 ? "text-red-400" : "text-green-400"
                                                }`}>{formatNumber(row.agent?.total || 0)}</TableCell>

                                            {/* Company Transaction (What I sent) */}
                                            <TableCell className="text-right border-l border-white/5">{formatNumber(row.company?.hold || 0)}</TableCell>
                                            <TableCell className="text-right text-red-400">{formatNumber(row.company?.comm || 0)}</TableCell>
                                            <TableCell className="text-right text-red-400">{formatNumber(row.company?.win || 0)}</TableCell>
                                            <TableCell className="text-right font-bold bg-slate-500/10">{formatNumber(row.company?.total || 0)}</TableCell>
                                        </TableRow>
                                    ))}
                                    <TableRow className="font-bold bg-muted/50 border-t-2 border-white/10">
                                        <TableCell className="border-r border-white/5">รวม:</TableCell>

                                        {/* Member Sums */}
                                        <TableCell className="text-right font-bold text-blue-400 bg-blue-500/20 border-r border-white/5">{formatNumber(data.reduce((s: number, r: any) => s + (r.member?.send || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.member?.comm || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.member?.win || 0), 0))}</TableCell>
                                        <TableCell className="text-right">{formatNumber(data.reduce((s: number, r: any) => s + (r.member?.total || 0), 0))}</TableCell>

                                        {/* Agent Sums */}
                                        <TableCell className="text-right border-l border-white/5">{formatNumber(data.reduce((s: number, r: any) => s + (r.agent?.hold || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.agent?.comm || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.agent?.win || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-green-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.agent?.total || 0), 0))}</TableCell>

                                        {/* Company Sums */}
                                        <TableCell className="text-right border-l border-white/5">{formatNumber(data.reduce((s: number, r: any) => s + (r.company?.hold || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.company?.comm || 0), 0))}</TableCell>
                                        <TableCell className="text-right text-red-400">{formatNumber(data.reduce((s: number, r: any) => s + (r.company?.win || 0), 0))}</TableCell>
                                        <TableCell className="text-right">{formatNumber(data.reduce((s: number, r: any) => s + (r.company?.total || 0), 0))}</TableCell>
                                    </TableRow>
                                </>
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={14} className="h-24 text-center text-muted-foreground">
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
