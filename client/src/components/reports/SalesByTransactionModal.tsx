import React, { useState, Fragment } from "react";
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BET_TYPE_NAMES } from "@shared/schema";
import { Button } from "@/components/ui/button";

interface SalesByTransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    lotteryId: string;
    lotteryName: string;
    date: Date;
    status?: string;
    roundId?: string;
}

export function SalesByTransactionModal({ isOpen, onClose, lotteryId, lotteryName, date, status, roundId }: SalesByTransactionModalProps) {
    const [page, setPage] = useState(1);
    const dateStr = format(date, "yyyy-MM-dd");
    const displayDate = format(date, "EEEE d/MM/yy", { locale: th });
    const [expandedBillId, setExpandedBillId] = useState<string | null>(null);

    // Reset pagination when modal closes/opens
    React.useEffect(() => {
        if (!isOpen) {
            setPage(1);
            setExpandedBillId(null);
        }
    }, [isOpen]);

    const { data, isLoading } = useQuery({
        queryKey: ["/api/all-bills", lotteryId, dateStr, status, page, roundId],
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
            params.append("limit", "50");
            params.append("page", page.toString());
            if (status) {
                params.append("status", status);
            }

            const res = await fetch(`/api/all-bills?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to fetch bills");
            return res.json();
        }
    });

    const formatNumber = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-[1200px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        <FileText className="h-5 w-5" />
                        รายการแทง - <span className="text-primary">{lotteryName}</span> - {displayDate}
                    </DialogTitle>
                </DialogHeader>

                <div className="rounded-md border mt-4">
                    <ScrollArea className="h-[550px]">
                        <Table>
                            <TableHeader className="bg-muted sticky top-0 z-10">
                                <TableRow>
                                    <TableHead className="w-[140px]">เลขที่บิล</TableHead>
                                    <TableHead>สมาชิก</TableHead>
                                    <TableHead>งวดหวย</TableHead>
                                    <TableHead>เวลา</TableHead>
                                    <TableHead className="text-right">ยอดแทง</TableHead>
                                    <TableHead className="text-right">ถูกรางวัล</TableHead>
                                    <TableHead className="text-right">ค่าคอม</TableHead>
                                    <TableHead className="text-right">สรุป</TableHead>
                                    <TableHead>หมายเหตุ</TableHead>
                                    <TableHead className="text-center">สถานะ</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={10} className="h-24 text-center">
                                            <Skeleton className="h-4 w-full" />
                                        </TableCell>
                                    </TableRow>
                                ) : data && data.bills && data.bills.length > 0 ? (
                                    data.bills.map((bill: any) => (
                                        <Fragment key={bill.id}>
                                            <TableRow
                                                className="hover:bg-muted/50 cursor-pointer transition-colors border-b"
                                                onClick={() => setExpandedBillId(expandedBillId === bill.id ? null : bill.id)}
                                            >
                                                <TableCell className="font-mono text-xs font-bold text-primary">
                                                    <div className="flex items-center gap-1">
                                                        {expandedBillId === bill.id ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                                        {bill.id.slice(0, 8)}...
                                                    </div>
                                                </TableCell>
                                                <TableCell className="font-medium">
                                                    <div className="flex flex-col">
                                                        <span>{bill.user?.username || "-"}</span>
                                                        <span className="text-xs text-muted-foreground">{bill.user?.name}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {format(date, "dd/MM/yy")}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">
                                                    {format(new Date(bill.createdAt), "HH:mm:ss")}
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-blue-600 bg-blue-50/30">
                                                    {formatNumber(parseFloat(bill.totalAmount))}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {parseFloat(bill.totalWin) > 0 ? (
                                                        <span className="text-green-600 font-bold">+{formatNumber(parseFloat(bill.totalWin))}</span>
                                                    ) : "-"}
                                                </TableCell>
                                                <TableCell className="text-right text-muted-foreground text-xs">
                                                    {formatNumber(parseFloat(bill.totalCommission))}
                                                </TableCell>
                                                <TableCell className={cn("text-right font-bold", (parseFloat(bill.totalWin) - (parseFloat(bill.totalAmount) - parseFloat(bill.totalCommission))) >= 0 ? "text-emerald-600" : "text-red-500")}>
                                                    {formatNumber(parseFloat(bill.totalWin) - (parseFloat(bill.totalAmount) - parseFloat(bill.totalCommission)))}
                                                </TableCell>
                                                <TableCell className="text-xs max-w-[120px] truncate">
                                                    {bill.note || "-"}
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant={bill.status === 'won' ? 'default' : bill.status === 'lost' ? 'secondary' : 'outline'}
                                                        className={cn(
                                                            "text-[10px] h-5 px-1.5",
                                                            bill.status === 'won' && "bg-green-500 hover:bg-green-600",
                                                            bill.status === 'lost' && "bg-slate-500 hover:bg-slate-600",
                                                            bill.status === 'pending' && "bg-blue-500 hover:bg-blue-600",
                                                            bill.status === 'cancelled' && "bg-red-500 hover:bg-red-600"
                                                        )}
                                                    >
                                                        {bill.status === 'won' ? 'ถูกรางวัล' :
                                                            bill.status === 'lost' ? 'ไม่ถูก' :
                                                                bill.status === 'pending' ? 'รอผล' : 'ยกเลิก'}
                                                    </Badge>
                                                </TableCell>
                                            </TableRow>
                                            {expandedBillId === bill.id && (
                                                <TableRow className="bg-muted/5 border-b-2 border-primary/10">
                                                    <TableCell colSpan={10} className="p-0">
                                                        <BillDetails billId={bill.id} />
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </Fragment>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                                            ไม่พบรายการบิล
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </ScrollArea>
                </div>

                {data?.pagination?.totalPages && data.pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between p-4 border-t mt-4">
                        <div className="text-sm text-muted-foreground">
                            หน้า {page} / {data.pagination.totalPages}
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={() => { setPage(p => Math.max(1, p - 1)); setExpandedBillId(null); }} disabled={page === 1}>ก่อนหน้า</Button>
                            <Button variant="outline" size="sm" onClick={() => { setPage(p => Math.min(data.pagination!.totalPages, p + 1)); setExpandedBillId(null); }} disabled={page === data.pagination!.totalPages}>ถัดไป</Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

// Sub-component to fetch and show items
function BillDetails({ billId }: { billId: string }) {
    const { data: bill, isLoading } = useQuery({
        queryKey: ["/api/all-bills", billId],
        queryFn: async () => {
            const res = await fetch(`/api/all-bills/${billId}`);
            if (!res.ok) throw new Error("Failed to fetch bill details");
            return res.json();
        }
    });

    if (isLoading) return <Skeleton className="h-20 w-full" />;
    if (!bill) return <div>ไม่พบข้อมูล</div>;

    const formatMoney = (num: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2 }).format(num);

    return (
        <div className="rounded border bg-card p-4 border-white/10">
            <h4 className="font-bold mb-3 text-sm flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> รายละเอียดรายการแทง
            </h4>
            <Table>
                <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-white/10">
                        <TableHead className="h-8 text-xs">ประเภท</TableHead>
                        <TableHead className="h-8 text-xs">เลข</TableHead>
                        <TableHead className="h-8 text-xs text-right">ราคาจ่าย</TableHead>
                        <TableHead className="h-8 text-xs text-right">ยอดแทง</TableHead>
                        <TableHead className="h-8 text-xs text-right">ค่าคอมส่วนลด</TableHead>
                        <TableHead className="h-8 text-xs text-right">ถูกรางวัล</TableHead>
                        <TableHead className="h-8 text-xs text-right">สรุป</TableHead>
                        <TableHead className="h-8 text-xs text-center">สถานะ</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {[...(bill.items || [])].sort((a: any, b: any) => {
                        if (a.status === 'won' && b.status !== 'won') return -1;
                        if (a.status !== 'won' && b.status === 'won') return 1;
                        return 0;
                    }).map((item: any, i) => {
                        const amount = parseFloat(item.amount || 0);
                        const payRate = parseFloat(item.payRate || 0);
                        const commission = parseFloat(item.commission || 0);
                        const winAmount = parseFloat(item.winAmount || 0);
                        const isWon = item.status === 'won';
                        // Net total row summary:
                        const rowSummary = isWon ? (winAmount + commission - amount) : (commission - amount);

                        return (
                            <TableRow key={item.id || i} className={cn("hover:bg-muted/10 border-b border-white/5", isWon && "bg-emerald-500/10")}>
                                <TableCell className="py-2 text-xs">{BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType}</TableCell>
                                <TableCell className="py-2 text-xs font-mono font-bold tracking-wider">{item.number}</TableCell>
                                <TableCell className="py-2 text-xs text-right">{formatMoney(payRate)}</TableCell>
                                <TableCell className="py-2 text-xs text-right font-medium">{formatMoney(amount)}</TableCell>
                                <TableCell className="py-2 text-xs text-right text-muted-foreground">{formatMoney(commission)}</TableCell>
                                <TableCell className="py-2 text-xs text-right text-emerald-600 font-bold">
                                    {isWon ? `+${formatMoney(winAmount)}` : '0.00'}
                                </TableCell>
                                <TableCell className={cn("py-2 text-xs text-right font-medium", rowSummary >= 0 ? "text-green-600" : "text-red-500")}>
                                    {rowSummary >= 0 ? "+" : ""}{formatMoney(rowSummary)}
                                </TableCell>
                                <TableCell className="py-2 text-center">
                                    <Badge variant={item.status === 'won' ? 'default' : item.status === 'lost' ? 'secondary' : 'outline'}
                                        className={cn(
                                            "text-[10px] h-5 px-1.5",
                                            item.status === 'won' && "bg-green-500 hover:bg-green-600",
                                            item.status === 'lost' && "bg-slate-500 hover:bg-slate-600",
                                            item.status === 'pending' && "bg-blue-500 hover:bg-blue-600",
                                            item.status === 'cancelled' && "bg-red-500 hover:bg-red-600"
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
