import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Calendar as CalendarIcon,
  FileText,
  Eye,
  Trash2,
  HourglassIcon,
  CheckCircle,
  Trophy,
  Receipt,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { BET_TYPE_NAMES, type Bet, type BetItem, type Lottery } from "@shared/schema";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface AdminBillWithDetails extends Bet {
  items: BetItem[];
  user: { id: string; username: string; name: string | null } | null;
  lottery: { id: string; name: string; closeTime: string } | null;
  round: { id: string; roundDate: string; resultAnnounced: boolean; isOpen: boolean } | null;
  responsibleLine: { id: string; username: string; name: string | null } | null;
  cancellerLevel?: string;
  cancellerUsername?: string;
}

interface AdminBillsResponse {
  bills: AdminBillWithDetails[];
  summary: {
    totalBills: number;
    totalAmount: number;
    totalWin: number;
  };
}

type TabStatus = "pending" | "announced" | "won" | "cancelled";

function getStatusBadge(bet: any, resultAnnounced?: boolean) {
  const status = bet?.status || "pending";
  if (status === "cancelled") {
    if (bet.cancellerLevel && bet.cancellerLevel !== "member") {
      const msg = bet.cancellerUsername || "ระบบ";
      return (
        <Badge className="bg-red-600 hover:bg-red-700 inline-flex items-center gap-1 shadow-sm text-[11px] whitespace-nowrap text-white w-fit">
          <span className="text-[10px]">🚫</span> ยกเลิกโดย: {msg}
        </Badge>
      );
    }
    return (
      <Badge variant="destructive" className="bg-red-500/10 text-red-600 hover:bg-red-500/20 border-red-500/20">
        <span className="text-[10px] mr-1">🚫</span> ยกเลิก
      </Badge>
    );
  }
  if (status === "won") {
    return <Badge className="bg-green-500">ถูกรางวัล</Badge>;
  }
  if (status === "lost") {
    return <Badge variant="secondary">ไม่ถูก</Badge>;
  }
  if (resultAnnounced) {
    return <Badge variant="secondary">ออกผลแล้ว</Badge>;
  }
  return <Badge className="bg-blue-500">รอผล</Badge>;
}

export default function AdminBills() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<TabStatus>("pending");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedLotteryId, setSelectedLotteryId] = useState<string>("all");
  const [selectedBill, setSelectedBill] = useState<AdminBillWithDetails | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [deleteBillId, setDeleteBillId] = useState<string | null>(null);

  const { data: lotteries } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
  });

  const { data: billsData, isLoading } = useQuery<AdminBillsResponse>({
    queryKey: ["/api/admin/bills", activeTab, selectedLotteryId, selectedDate?.toISOString()],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("status", activeTab);
      if (selectedLotteryId !== "all") {
        params.append("lotteryId", selectedLotteryId);
      }
      if (selectedDate) {
        params.append("date", selectedDate.toISOString());
      }
      const response = await fetch(`/api/admin/bills?${params.toString()}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch bills");
      return response.json();
    },
  });

  const deleteBillMutation = useMutation({
    mutationFn: async (billId: string) => {
      const res = await apiRequest("DELETE", `/api/admin/bills/${billId}`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "ลบบิลสำเร็จ",
        description: data.refundedTo
          ? `คืนเครดิต ${formatNumber(data.refundedAmount)} บาท ให้ ${data.refundedTo}`
          : "ลบบิลเรียบร้อยแล้ว",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/bills"] });
      setDeleteBillId(null);
    },
    onError: (error: any) => {
      toast({
        title: "ไม่สามารถลบบิลได้",
        description: error.message || "เกิดข้อผิดพลาด",
        variant: "destructive",
      });
      setDeleteBillId(null);
    },
  });

  const formatNumber = (num: number | string) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(num));
  };

  const handleViewDetails = (bill: AdminBillWithDetails) => {
    setSelectedBill(bill);
    setIsDetailOpen(true);
  };

  const bills = billsData?.bills || [];
  const summary = billsData?.summary || { totalBills: 0, totalAmount: 0, totalWin: 0 };

  const tabCounts = {
    pending: 0,
    announced: 0,
    won: 0,
    cancelled: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">จัดการบิลทั้งหมด</h1>
          <p className="text-muted-foreground">ดูและจัดการบิลทั้งหมดในระบบ (Admin เท่านั้น)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={selectedLotteryId} onValueChange={setSelectedLotteryId}>
            <SelectTrigger className="w-[180px]" data-testid="select-lottery">
              <SelectValue placeholder="เลือกหวย" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" data-testid="option-lottery-all">ทุกหวย</SelectItem>
              {lotteries?.map((lottery) => (
                <SelectItem key={lottery.id} value={lottery.id} data-testid={`option-lottery-${lottery.id}`}>
                  {lottery.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" data-testid="button-date-filter">
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedDate ? format(selectedDate, "d MMM yyyy", { locale: th }) : "เลือกวัน"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                locale={th}
              />
              {selectedDate && (
                <div className="p-2 border-t">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => setSelectedDate(undefined)}
                    data-testid="button-clear-date"
                  >
                    ล้างวันที่
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              จำนวนบิล
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold" data-testid="text-total-bills">{summary.totalBills}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <FileText className="h-4 w-4" />
              ยอดแทงรวม
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold" data-testid="text-total-amount">{formatNumber(summary.totalAmount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Trophy className="h-4 w-4" />
              ถูกรางวัลรวม
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-500" data-testid="text-total-win">{formatNumber(summary.totalWin)}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabStatus)}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="pending" className="gap-2" data-testid="tab-pending">
            <HourglassIcon className="h-4 w-4" />
            รอผล
          </TabsTrigger>
          <TabsTrigger value="announced" className="gap-2" data-testid="tab-announced">
            <CheckCircle className="h-4 w-4" />
            ออกผลแล้ว
          </TabsTrigger>
          <TabsTrigger value="won" className="gap-2" data-testid="tab-won">
            <Trophy className="h-4 w-4" />
            ถูกรางวัล
          </TabsTrigger>
          <TabsTrigger value="cancelled" className="gap-2" data-testid="tab-cancelled">
            <XCircle className="h-4 w-4" />
            ยกเลิก
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : bills.length > 0 ? (
                <div>
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                      <TableRow>
                        <TableHead>สมาชิก</TableHead>
                        <TableHead>หวย</TableHead>
                        <TableHead>สายที่รับผิดชอบ</TableHead>
                        <TableHead>คีย์</TableHead>
                        <TableHead>เวลา</TableHead>
                        <TableHead>หมายเหตุ</TableHead>
                        <TableHead className="text-right">ยอดแทง</TableHead>
                        <TableHead className="text-right">ค่าคอม</TableHead>
                        <TableHead className="text-right">ถูกรางวัล</TableHead>
                        <TableHead className="text-right">สรุป</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-[100px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bills.map((bill) => (
                        <TableRow key={bill.id} data-testid={`row-bill-${bill.id}`}>
                          <TableCell className="font-medium">
                            {bill.user?.name || bill.user?.username || "-"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium">{bill.lottery?.name || "-"}</span>
                              <span className="text-xs text-muted-foreground">
                                {bill.round?.roundDate ? format(new Date(bill.round.roundDate), "dd/MM/yyyy") : "-"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {bill.responsibleLine?.name || bill.responsibleLine?.username || "-"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{bill.items?.length || 0} รายการ</Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm">
                            {bill.createdAt ? format(new Date(bill.createdAt), "dd/MM/yyyy, HH:mm") : "-"}
                          </TableCell>
                          <TableCell className="max-w-[150px] truncate text-xs">
                            {bill.note || "-"}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatNumber(bill.totalAmount || 0)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground text-xs">
                            {formatNumber(bill.totalCommission || 0)}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatNumber(bill.totalWin || 0)}
                          </TableCell>
                          <TableCell className={cn("text-right font-bold", (Number(bill.totalWin || 0) - (Number(bill.totalAmount || 0) - Number(bill.totalCommission || 0))) >= 0 ? "text-emerald-600" : "text-red-500")}>
                            {formatNumber(Number(bill.totalWin || 0) - (Number(bill.totalAmount || 0) - Number(bill.totalCommission || 0)))}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(bill.status || "pending", bill.round?.resultAnnounced)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleViewDetails(bill)}
                                data-testid={`button-view-${bill.id}`}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => setDeleteBillId(bill.id)}
                                data-testid={`button-delete-${bill.id}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <FileText className="h-12 w-12 mb-4 opacity-50" />
                  <p>ไม่พบบิลในหมวดนี้</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              รายละเอียดบิล
            </DialogTitle>
          </DialogHeader>
          {selectedBill && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">สมาชิก:</span>
                  <p className="font-medium">{selectedBill.user?.name || selectedBill.user?.username || "-"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">สายที่รับผิดชอบ:</span>
                  <p className="font-medium">{selectedBill.responsibleLine?.name || selectedBill.responsibleLine?.username || "-"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">หวย:</span>
                  <p className="font-medium">{selectedBill.lottery?.name || "-"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">งวด:</span>
                  <p className="font-medium">{selectedBill.round?.roundDate ? format(new Date(selectedBill.round.roundDate), "dd/MM/yyyy") : "-"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">เวลาแทง:</span>
                  <p className="font-medium">{selectedBill.createdAt ? format(new Date(selectedBill.createdAt), "dd/MM/yyyy, HH:mm:ss") : "-"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">สถานะ:</span>
                  <div className="mt-1">{getStatusBadge(selectedBill.status || "pending", selectedBill.round?.resultAnnounced)}</div>
                </div>
                {selectedBill.note && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">หมายเหตุ:</span>
                    <p className="font-medium">{selectedBill.note}</p>
                  </div>
                )}
              </div>

              <div className="border-t pt-4">
                <h4 className="font-semibold mb-2">รายการแทง</h4>
                <ScrollArea className="h-[200px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ประเภท</TableHead>
                        <TableHead>เลข</TableHead>
                        <TableHead className="text-right">ยอด</TableHead>
                        <TableHead className="text-right">ค่าคอม</TableHead>
                        <TableHead className="text-right">สุทธิ</TableHead>
                        <TableHead className="text-right">ถูกรางวัล</TableHead>
                        <TableHead className="text-right">สรุป</TableHead>
                        <TableHead className="text-center">สถานะ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...(selectedBill.items || [])].sort((a, b) => {
                        if (a.status === 'won' && b.status !== 'won') return -1;
                        if (a.status !== 'won' && b.status === 'won') return 1;
                        return 0;
                      }).map((item) => {
                        const winAmount = Number(item.winAmount || 0);
                        const amount = Number(item.amount || 0);
                        const commission = Number(item.commission || 0);
                        const net = amount - commission;
                        const isWon = item.status === "won";
                        const rowSummary = isWon ? winAmount - net : -net;

                        return (
                          <TableRow key={item.id} className={cn(isWon && "bg-emerald-500/20")}>
                            <TableCell>{BET_TYPE_NAMES[item.betType as keyof typeof BET_TYPE_NAMES] || item.betType}</TableCell>
                            <TableCell className="font-mono font-bold">{item.number}</TableCell>
                            <TableCell className="text-right">{formatNumber(amount)}</TableCell>
                            <TableCell className="text-right text-muted-foreground text-xs">{formatNumber(commission)}</TableCell>
                            <TableCell className="text-right font-medium">{formatNumber(net)}</TableCell>
                            <TableCell className="text-right">
                              {isWon ? (
                                <span className="text-emerald-600 font-bold">
                                  {formatNumber(winAmount)}
                                </span>
                              ) : (
                                "-"
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <span className={cn("font-bold", rowSummary >= 0 ? "text-emerald-600" : "text-destructive")}>
                                {rowSummary >= 0 ? "+" : ""}{formatNumber(rowSummary)}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              {item.status === "won" ? (
                                <Badge className="bg-green-500">ถูก</Badge>
                              ) : item.status === "lost" ? (
                                <Badge variant="secondary">ไม่ถูก</Badge>
                              ) : item.status === "cancelled" ? (
                                <Badge variant="outline" className="text-muted-foreground">ยกเลิก</Badge>
                              ) : (
                                <Badge className="bg-blue-500">รอผล</Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>

              <div className="border-t pt-4 grid grid-cols-3 gap-4">
                <div className="flex flex-col">
                  <span className="text-muted-foreground text-xs">ยอดรวม:</span>
                  <span className="font-bold text-lg">{formatNumber(selectedBill.totalAmount || 0)}</span>
                </div>
                <div className="flex flex-col text-right">
                  <span className="text-muted-foreground text-xs">ถูกรางวัล:</span>
                  <span className="font-bold text-lg text-green-600">{formatNumber(selectedBill.totalWin || 0)}</span>
                </div>
                <div className="flex flex-col text-right">
                  <span className="text-muted-foreground text-xs">สรุป:</span>
                  <span className={cn("font-bold text-lg", (Number(selectedBill.totalWin || 0) - (Number(selectedBill.totalAmount || 0) - Number(selectedBill.totalCommission || 0))) >= 0 ? "text-green-600" : "text-red-500")}>
                    {formatNumber(Number(selectedBill.totalWin || 0) - (Number(selectedBill.totalAmount || 0) - Number(selectedBill.totalCommission || 0)))}
                  </span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteBillId} onOpenChange={() => setDeleteBillId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบบิล</AlertDialogTitle>
            <AlertDialogDescription>
              คุณแน่ใจหรือไม่ที่จะลบบิลนี้? การกระทำนี้ไม่สามารถย้อนกลับได้
              เครดิตจะถูกคืนให้สมาชิกที่แทงบิลนี้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => deleteBillId && deleteBillMutation.mutate(deleteBillId)}
              disabled={deleteBillMutation.isPending}
              data-testid="button-confirm-delete"
            >
              {deleteBillMutation.isPending ? "กำลังลบ..." : "ลบบิล"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div >
  );
}
