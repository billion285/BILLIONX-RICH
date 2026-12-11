import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Wallet,
  ArrowUpCircle,
  ArrowDownCircle,
  ArrowLeft,
  History,
  Search,
  CreditCard,
  Users,
  Coins,
  Activity,
} from "lucide-react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import type { User, CreditTransaction } from "@shared/schema";

const creditSchema = z.object({
  type: z.enum(["add", "withdraw"]),
  amount: z.string().min(1, "กรุณากรอกจำนวน").refine((val) => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, "จำนวนต้องมากกว่า 0"),
  note: z.string().optional(),
});

const LEVEL_LABELS: Record<string, string> = {
  admin: "Admin",
  partner: "Partner",
  super: "Super",
  senior: "Senior",
  master: "Master",
  superagent: "Superagent", // Legacy
  agent: "Agent",
  member: "Member",
};

export default function Credits() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [selectedMember, setSelectedMember] = useState<User | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyMember, setHistoryMember] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const { data: currentUser } = useQuery<User>({
    queryKey: ["/api/auth/user"],
  });

  const { data: members, isLoading } = useQuery<User[]>({
    queryKey: ["/api/members"],
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const memberId = params.get("memberId");
    if (memberId && members && members.length > 0) {
      const found = members.find((m) => m.id === memberId);
      if (found) {
        setSearchTerm(found.username);
        handleOpenDialog(found, "add");
      }
    }
  }, [members]);

  const { data: transactions } = useQuery<CreditTransaction[]>({
    queryKey: ["/api/credit-transactions", historyMember?.id],
    enabled: !!historyMember,
  });

  const form = useForm<z.infer<typeof creditSchema>>({
    resolver: zodResolver(creditSchema),
    defaultValues: {
      type: "add",
      amount: "",
      note: "",
    },
  });

  const creditMutation = useMutation({
    mutationFn: async (data: z.infer<typeof creditSchema>) => {
      if (!selectedMember) throw new Error("No member selected");
      return apiRequest("POST", `/api/members/${selectedMember.id}/credit`, data);
    },
    onSuccess: async (result: any) => {
      const actionText = form.getValues("type") === "add" ? "เพิ่ม" : "ถอน";
      toast({
        title: "สำเร็จ",
        description: `${actionText}เครดิตเรียบร้อยแล้ว`,
      });
      await queryClient.refetchQueries({ queryKey: ["/api/members"] });
      await queryClient.refetchQueries({ queryKey: ["/api/auth/user"] });
      setIsDialogOpen(false);
      setSelectedMember(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "เกิดข้อผิดพลาด",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleOpenDialog = (member: User, type: "add" | "withdraw") => {
    setSelectedMember(member);
    form.reset({ type, amount: "", note: "" });
    setIsDialogOpen(true);
  };

  const handleViewHistory = (member: User) => {
    setHistoryMember(member);
    setIsHistoryOpen(true);
  };

  const filteredMembers = members?.filter(
    (m) =>
      m.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatCredit = (credit: string | number | null | undefined) => {
    const num = typeof credit === "number" ? credit : parseFloat(credit || "0");
    return num.toLocaleString("th-TH", { minimumFractionDigits: 2 });
  };

  const isAdmin = currentUser?.level === "admin";

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Button variant="outline" size="sm" onClick={() => setLocation("/members")} className="gap-2">
          <ArrowLeft className="h-4 w-4" /> กลับหน้ารายชื่อสมาชิก
        </Button>
      </div>

      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6 shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 bg-primary-foreground/10 rounded-lg">
            <CreditCard className="h-8 w-8" />
          </div>
          <div>
            <p className="text-sm opacity-80 uppercase tracking-wider font-semibold">FINANCIAL CENTER</p>
            <h1 className="text-2xl font-bold">จัดการเครดิต</h1>
          </div>
        </div>
        <p className="opacity-90 max-w-xl">
          จัดการยอดเครดิต เพิ่ม/ถอน และตรวจสอบประวัติการเงินของสมาชิกในสายงาน
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10 shadow-sm">
                <Wallet className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">เครดิตของคุณ</p>
                <div className="text-2xl font-bold text-blue-700 dark:text-blue-300">
                  {isAdmin ? (
                    <span className="text-lg">ไม่จำกัด</span>
                  ) : (
                    formatCredit(currentUser?.credit)
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-500/10 shadow-sm">
                <Coins className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">เครดิตสมาชิกรวม</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  {formatCredit(members?.reduce((sum, m) => sum + Number(m.credit || 0), 0) || 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-green-500/10 shadow-sm">
                <Activity className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">มีเครดิตเคลื่อนไหว</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  {members?.filter((m) => Number(m.credit) > 0).length || 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500/10 to-amber-600/5 border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 shadow-sm">
                <Users className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground font-medium">สมาชิกทั้งหมด</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  {members?.length || 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0 pb-4">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            สมาชิกในสายงาน
          </CardTitle>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="ค้นหาสมาชิก..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
              data-testid="input-search-member"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : filteredMembers && filteredMembers.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ชื่อผู้ใช้</TableHead>
                  <TableHead>ชื่อ</TableHead>
                  <TableHead>ระดับ</TableHead>
                  {isAdmin ? (
                    <>
                      <TableHead className="text-right">เครดิตที่ได้</TableHead>
                      <TableHead className="text-right">ใช้เครดิตไปแล้ว</TableHead>
                      <TableHead className="text-right">เครดิตคงเหลือ</TableHead>
                    </>
                  ) : (
                    <TableHead className="text-right">เครดิต</TableHead>
                  )}
                  <TableHead className="text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.map((member) => (
                  <TableRow key={member.id} data-testid={`row-member-${member.id}`}>
                    <TableCell className="font-medium">{member.username}</TableCell>
                    <TableCell>{member.name || "-"}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{LEVEL_LABELS[member.level] || member.level}</Badge>
                    </TableCell>
                    {isAdmin ? (
                      <>
                        <TableCell className="text-right font-mono text-green-600 dark:text-green-400">
                          {formatCredit((member as any).creditReceived)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-red-600 dark:text-red-400">
                          {formatCredit((member as any).creditUsed)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-primary">
                          {formatCredit(member.credit)}
                        </TableCell>
                      </>
                    ) : (
                      <TableCell className="text-right font-mono">
                        {formatCredit(member.credit)}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex justify-center gap-1 flex-wrap">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleOpenDialog(member, "add")}
                          data-testid={`button-add-credit-${member.id}`}
                        >
                          <ArrowUpCircle className="mr-1 h-4 w-4" />
                          เพิ่ม
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenDialog(member, "withdraw")}
                          data-testid={`button-withdraw-credit-${member.id}`}
                        >
                          <ArrowDownCircle className="mr-1 h-4 w-4" />
                          ถอน
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewHistory(member)}
                          data-testid={`button-history-${member.id}`}
                        >
                          <History className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="py-12 text-center text-muted-foreground">
              <CreditCard className="mx-auto h-12 w-12 opacity-50 mb-4" />
              <p>ไม่พบสมาชิก</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {form.watch("type") === "add" ? (
                <>
                  <ArrowUpCircle className="h-5 w-5 text-green-500" />
                  เพิ่มเครดิต
                </>
              ) : (
                <>
                  <ArrowDownCircle className="h-5 w-5 text-red-500" />
                  ถอนเครดิต
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {selectedMember && (
                <span>
                  สมาชิก: <strong>{selectedMember.username}</strong> ({selectedMember.name || "-"})
                  <br />
                  เครดิตปัจจุบัน: <strong>{formatCredit(selectedMember.credit)}</strong>
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit((data) => creditMutation.mutate(data))}
              className="space-y-4"
            >
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>ประเภท</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-type">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="add">
                          <div className="flex items-center gap-2">
                            <ArrowUpCircle className="h-4 w-4 text-green-500" />
                            เพิ่มเครดิต
                          </div>
                        </SelectItem>
                        <SelectItem value="withdraw">
                          <div className="flex items-center gap-2">
                            <ArrowDownCircle className="h-4 w-4 text-red-500" />
                            ถอนเครดิต
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>จำนวน</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="0.00"
                        {...field}
                        data-testid="input-amount"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>หมายเหตุ (ไม่บังคับ)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="หมายเหตุ..."
                        rows={2}
                        {...field}
                        data-testid="input-note"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  disabled={creditMutation.isPending}
                  variant={form.watch("type") === "add" ? "default" : "destructive"}
                  data-testid="button-submit-credit"
                >
                  {creditMutation.isPending
                    ? "กำลังดำเนินการ..."
                    : form.watch("type") === "add"
                      ? "เพิ่มเครดิต"
                      : "ถอนเครดิต"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              ประวัติเครดิต
            </DialogTitle>
            <DialogDescription>
              {historyMember && (
                <span>
                  สมาชิก: <strong>{historyMember.username}</strong> ({historyMember.name || "-"})
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {transactions && transactions.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>วันที่</TableHead>
                    <TableHead>ประเภท</TableHead>
                    <TableHead className="text-right">จำนวน</TableHead>
                    <TableHead className="text-right">ยอดก่อน</TableHead>
                    <TableHead className="text-right">ยอดหลัง</TableHead>
                    <TableHead>หมายเหตุ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="text-sm">
                        {tx.createdAt
                          ? format(new Date(tx.createdAt), "d MMM yy HH:mm", { locale: th })
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {tx.type === "add" ? (
                          <Badge variant="default" className="bg-green-500">
                            <ArrowUpCircle className="mr-1 h-3 w-3" />
                            เพิ่ม
                          </Badge>
                        ) : (
                          <Badge variant="destructive">
                            <ArrowDownCircle className="mr-1 h-3 w-3" />
                            ถอน
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono ${tx.type === "add" ? "text-green-600" : "text-red-600"
                          }`}
                      >
                        {tx.type === "add" ? "+" : "-"}
                        {formatCredit(tx.amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {formatCredit(tx.balanceBefore)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCredit(tx.balanceAfter)}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm max-w-[150px] truncate">
                        {tx.note || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="py-8 text-center text-muted-foreground">
                <History className="mx-auto h-8 w-8 opacity-50 mb-2" />
                <p>ไม่มีประวัติ</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
