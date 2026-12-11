import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";

import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TemplateSelector } from "@/components/TemplateSelector";
import { RateInputList } from "@/components/RateInputList";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import {
  MoreVertical,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  Users,
  CheckCircle,
  XCircle,
  Percent,
  Shield,
  Search,
  Edit,
  CircleDollarSign,
  Trash2,
  Settings,
  AlertTriangle,
  Wallet,
  Coins,
  Ticket,
  SlidersHorizontal,
  ArrowUpCircle,
  ArrowDownCircle,
} from "lucide-react";
import {
  USER_LEVELS,
  USER_LEVEL_NAMES,
  type User,
  type UserLevel,
  type Lottery,
  type UserLotterySettings,
  canCreateLevel,
  type RateTemplate
} from "@shared/schema";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";



const creditSchema = z.object({
  amount: z.string().refine((val) => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, "กรุณากรอกจำนวนที่ถูกต้อง"),
  note: z.string().optional(),
});

const passwordSchema = z.object({
  password: z.string().min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "รหัสผ่านไม่ตรงกัน",
  path: ["confirmPassword"],
});

const editMemberSchema = z.object({
  name: z.string().min(1, "กรุณากรอกชื่อ"),
  username: z.string().min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร"),
  credit: z.string().refine((val) => {
    const num = parseFloat(val);
    return !isNaN(num) && num >= 0;
  }, "เครดิตต้องไม่ต่ำกว่า 0"),
  sharePercent: z.string().refine((val) => {
    const num = parseFloat(val);
    return !isNaN(num) && num >= 0 && num <= 100;
  }, "เปอร์เซ็นต์หุ้นต้องอยู่ระหว่าง 0-100"),
});

interface LotteryRateSettings {
  lotteryId: string;
  payTop2: string;
  payBottom2: string;
  payTop3: string;
  payToad3: string;
  payRunTop: string;
  payRunBottom: string;
  commTop2: string;
  commBottom2: string;
  commTop3: string;
  commToad3: string;
  commRunTop: string;
  commRunBottom: string;
}

interface DefaultRates {
  payTop2: string;
  payBottom2: string;
  payTop3: string;
  payToad3: string;
  payRunTop: string;
  payRunBottom: string;
  commTop2: string;
  commBottom2: string;
  commTop3: string;
  commToad3: string;
  commRunTop: string;
  commRunBottom: string;
}

function getLevelColor(level: UserLevel): string {
  const colors: Record<UserLevel, string> = {
    admin: "bg-red-500",
    partner: "bg-blue-500",
    super: "bg-cyan-500",
    senior: "bg-teal-500",
    master: "bg-green-500",
    superagent: "bg-purple-500", // Legacy - kept for old data
    agent: "bg-yellow-500 text-black",
    member: "bg-gray-500",
  };
  return colors[level] || "bg-gray-500";
}

export default function Members() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const userLevel = (user?.level || "member") as UserLevel;

  const [searchQuery, setSearchQuery] = useState("");
  const [filterLevel, setFilterLevel] = useState<string>("all");
  // viewScope is removed, replaced by viewTeamRoot for drilling down entire teams
  const [viewTeamRoot, setViewTeamRoot] = useState<User | null>(null);

  // Reset page when filters or view context changes
  useEffect(() => {
    setPage(1);
  }, [searchQuery, filterLevel, viewTeamRoot]);

  const [page, setPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState<User | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [lotterySettings, setLotterySettings] = useState<LotteryRateSettings[]>([]);

  // Extended Member type with risk settings summary
  interface MemberWithRisk extends User {
    holdLimitSummary?: string;
    riskSettingsCount?: number;
  }

  const { data: members, isLoading } = useQuery<MemberWithRisk[]>({
    queryKey: ["/api/members-with-risk", viewTeamRoot?.id || "direct"],
    queryFn: async () => {
      // If viewTeamRoot is set, fetch ALL descendants of that root
      // Otherwise, fetch direct children of current user (default)
      const baseUrl = import.meta.env.VITE_API_URL || "";
      const path = viewTeamRoot
        ? `/api/members?rootId=${viewTeamRoot.id}`
        : `/api/members?scope=direct`;
      const url = `${baseUrl}${path}`;

      const res = await fetch(url, {
        credentials: "include"
      });
      if (!res.ok) throw new Error("Failed to fetch members");
      return res.json();
    }
  });

  const { data: lotteries } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
  });

  const { data: myLotterySettings } = useQuery<UserLotterySettings[]>({
    queryKey: ["/api/my-lottery-settings"],
  });

  const { data: defaultRates } = useQuery<DefaultRates>({
    queryKey: ["/api/lottery-default-rates"],
  });

  const { data: rateTemplates } = useQuery<RateTemplate[]>({
    queryKey: ["/api/rate-templates"],
  });





  // Quick Credit Dialog State
  const [selectedCreditMember, setSelectedCreditMember] = useState<User | null>(null);
  const [isCreditDialogOpen, setIsCreditDialogOpen] = useState(false);
  const [creditType, setCreditType] = useState<"add" | "withdraw">("add");
  const [creditAmount, setCreditAmount] = useState("");
  const [creditNote, setCreditNote] = useState("");

  const creditMutation = useMutation({
    mutationFn: async (data: { type: "add" | "withdraw"; amount: string; note?: string }) => {
      if (!selectedCreditMember) throw new Error("ไม่พบข้อมูลสมาชิก");
      return apiRequest("POST", `/api/members/${selectedCreditMember.id}/credit`, data);
    },
    onSuccess: async () => {
      const typeText = creditType === "add" ? "เติม" : "ตัด";
      const amtNum = parseFloat(creditAmount || "0");
      toast({
        title: "ทำรายการสำเร็จ",
        description: `${typeText}เครดิต ${amtNum.toLocaleString()} บาท ให้กับ @${selectedCreditMember?.username} เรียบร้อยแล้ว`,
        className: "bg-green-600 text-white",
      });
      setIsCreditDialogOpen(false);
      setSelectedCreditMember(null);
      setCreditAmount("");
      setCreditNote("");
      await queryClient.refetchQueries({ queryKey: ["/api/members"] });
      await queryClient.refetchQueries({ queryKey: ["/api/auth/user"] });
    },
    onError: (error: Error) => {
      toast({
        title: "เกิดข้อผิดพลาด",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleOpenCreditDialog = (member: User, type: "add" | "withdraw" = "add") => {
    setSelectedCreditMember(member);
    setCreditType(type);
    setCreditAmount("");
    setCreditNote("");
    setIsCreditDialogOpen(true);
  };

  const creditForm = useForm<z.infer<typeof creditSchema>>({
    resolver: zodResolver(creditSchema),
    defaultValues: {
      amount: "",
      note: "",
    },
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const editForm = useForm<z.infer<typeof editMemberSchema>>({
    resolver: zodResolver(editMemberSchema),
    defaultValues: {
      name: "",
      username: "",
      credit: "0",
      sharePercent: "0",
    },
  });



  const getMyRatesForLottery = (lotteryId: string): DefaultRates => {
    if (userLevel === "admin") {
      return defaultRates || {
        payTop2: "95",
        payBottom2: "95",
        payTop3: "800",
        payToad3: "140",
        payRunTop: "3.5",
        payRunBottom: "4.5",
        commTop2: "0",
        commBottom2: "0",
        commTop3: "0",
        commToad3: "0",
        commRunTop: "0",
        commRunBottom: "0",
      };
    }

    const mySetting = myLotterySettings?.find(s => s.lotteryId === lotteryId);
    if (mySetting) {
      return {
        payTop2: mySetting.payTop2,
        payBottom2: mySetting.payBottom2,
        payTop3: mySetting.payTop3,
        payToad3: mySetting.payToad3,
        payRunTop: mySetting.payRunTop,
        payRunBottom: mySetting.payRunBottom,
        commTop2: mySetting.commTop2,
        commBottom2: mySetting.commBottom2,
        commTop3: mySetting.commTop3,
        commToad3: mySetting.commToad3,
        commRunTop: mySetting.commRunTop,
        commRunBottom: mySetting.commRunBottom,
      };
    }

    return defaultRates || {
      payTop2: "95",
      payBottom2: "95",
      payTop3: "800",
      payToad3: "140",
      payRunTop: "3.5",
      payRunBottom: "4.5",
      commTop2: "0",
      commBottom2: "0",
      commTop3: "0",
      commToad3: "0",
      commRunTop: "0",
      commRunBottom: "0",
    };
  };





  /* Mutations for Modals Removed - functionality moved to MemberManagement.tsx */

  const deleteMutation = useMutation({
    mutationFn: async (memberId: string) => {
      return apiRequest("DELETE", `/api/members/${memberId}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ลบสมาชิกเรียบร้อยแล้ว" });
      queryClient.invalidateQueries({ queryKey: ["/api/members-with-risk"] });
      queryClient.invalidateQueries({ queryKey: ["/api/members"] });
      setIsDeleteOpen(false);
      setSelectedMember(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ memberId, isActive }: { memberId: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/members/${memberId}/status`, { isActive });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "สำเร็จ",
        description: variables.isActive ? "เปิดใช้งานบัญชีแล้ว" : "ระงับการใช้งานบัญชีแล้ว (รวมถึงสายงานใต้บังคับบัญชาทั้งหมด)"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/members-with-risk"] });
      queryClient.invalidateQueries({ queryKey: ["/api/members"] });
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });


  const toggleCollectOverflowMutation = useMutation({
    mutationFn: async ({ memberId, collectOverflow }: { memberId: string; collectOverflow: boolean }) => {
      return apiRequest("PATCH", `/api/members/${memberId}/collect-overflow`, { collectOverflow });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "สำเร็จ",
        description: variables.collectOverflow
          ? "เบิดระบบรับของเกิน (จะรับยอดส่วนเกินจากลูกทีมมาไว้ที่ตัวเอง)"
          : "ปิดระบบรับของเกิน (ยอดส่วนเกินจากลูกทีมจะข้ามไปหาแม่ข่ายของคุณ)"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/members-with-risk"] });
      queryClient.invalidateQueries({ queryKey: ["/api/members"] });
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });


  const [editAllowedTemplates, setEditAllowedTemplates] = useState<Record<string, boolean>>({});
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, any>>({});

  // Derived myRates for display limits in generic settings table
  const myRates = useMemo(() => {
    if (userLevel === 'admin') return defaultRates;
    // For agent, use first available lottery setting as reference or fallback to default
    if (myLotterySettings && myLotterySettings.length > 0) {
      const first = myLotterySettings[0];
      return {
        payTop2: first.payTop2,
        payBottom2: first.payBottom2,
        payTop3: first.payTop3,
        payToad3: first.payToad3,
        payRunTop: first.payRunTop,
        payRunBottom: first.payRunBottom,
        commTop2: first.commTop2,
        commBottom2: first.commBottom2,
        commTop3: first.commTop3,
        commToad3: first.commToad3,
        commRunTop: first.commRunTop,
        commRunBottom: first.commRunBottom,
      };
    }
    return defaultRates;
  }, [userLevel, defaultRates, myLotterySettings]);

  const formatNumber = (num: number | string) => {
    return new Intl.NumberFormat("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(num));
  };

  const availableLevels = USER_LEVELS.filter((level) =>
    canCreateLevel(userLevel, level as UserLevel) && level !== "superagent"
  );





  const openEditForMember = (member: User) => {
    setLocation(`/members/${member.id}/manage`);
  };

  const openRateSettingsForMember = (member: User) => {
    setLocation(`/members/${member.id}/manage`);
  };

  const handleViewTeam = (member: User) => {
    if (member.level === 'member') return; // Should not happen if button hidden logic correct
    setViewTeamRoot(member);
    setSearchQuery(""); // Clear search to see all children
  };

  const handleBackToMyMembers = () => {
    setViewTeamRoot(null);
    setSearchQuery("");
  };

  // --- Filtering Logic ---
  const filteredMembers = members?.filter((member) => {
    const matchesSearch =
      member.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (member.name || "").toLowerCase().includes(searchQuery.toLowerCase());

    // Level filter logic
    const matchesLevel = filterLevel === "all" || member.level === filterLevel;

    return matchesSearch && matchesLevel;
  }) || [];

  // Counts for Tabs
  // Counts for Tabs
  const counts = members?.reduce((acc, member) => {
    const level = member.level as UserLevel;
    acc[level] = (acc[level] || 0) + 1;
    return acc;
  }, {} as Record<string, number>) || {};

  const countAll = members?.length || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6 shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 bg-primary-foreground/10 rounded-lg">
            <Users className="h-8 w-8" />
          </div>
          <div>
            <p className="text-sm opacity-80 uppercase tracking-wider font-semibold">การจัดการสมาชิก</p>
            <h1 className="text-2xl font-bold">
              {viewTeamRoot ? `สายงานของ ${viewTeamRoot.username}` : "จัดการสมาชิก"}
            </h1>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="opacity-90 max-w-xl">
            {viewTeamRoot
              ? `กำลังแสดงรายชื่อลูกทีม (Downline) ทั้งหมดของ @${viewTeamRoot.username} (ระดับ: ${viewTeamRoot.level.toUpperCase()})`
              : "เพิ่ม แก้ไข และดูภาพรวมของสมาชิกในสายงานของคุณ รวมถึงการจัดการเครดิตและการตั้งค่าต่างๆ"
            }
          </p>

          {viewTeamRoot ? (
            <Button
              variant="secondary"
              onClick={handleBackToMyMembers}
              className="gap-2 bg-primary/10 hover:bg-primary/20 text-primary border-none"
            >
              <ChevronLeft className="h-4 w-4" />
              ย้อนกลับไปสมาชิกติดตัว
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              {/* Standard controls if any */}
            </div>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      {!isLoading && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/10 shadow-sm">
                  <Users className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground font-medium">สมาชิก{viewTeamRoot ? "ในสาย" : "ทั้งหมด"}</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{members?.length || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-green-500/10 shadow-sm">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground font-medium">ใช้งานปกติ</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{members?.filter(m => m.isActive !== false).length || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-red-500/10 to-red-600/5 border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-red-500/10 shadow-sm">
                  <XCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground font-medium">ระงับใช้งาน</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{members?.filter(m => m.isActive === false).length || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-0 shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-500/10 shadow-sm">
                  <CircleDollarSign className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground font-medium">เครดิตรวมสมาชิก</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {formatNumber(members?.reduce((sum, m) => sum + Number(m.credit || 0), 0) || 0)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex justify-start gap-2">
        <Button onClick={() => setLocation("/members/new")}>
          <UserPlus className="mr-2 h-4 w-4" />
          เพิ่มสมาชิก
        </Button>
      </div>

      <Card>
        <CardHeader className="py-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาด้วยชื่อผู้ใช้หรือชื่อ..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <Tabs value={filterLevel} onValueChange={setFilterLevel} className="w-full">
              <ScrollArea className="w-full whitespace-nowrap">
                <TabsList className="flex w-max justify-start px-2 h-auto py-2">
                  <TabsTrigger value="all" className="px-4">ทั้งหมด ({countAll})</TabsTrigger>
                  {USER_LEVELS
                    .filter(level => level !== 'admin' && (level !== 'superagent' || (counts['superagent'] || 0) > 0))
                    .map(level => (
                      <TabsTrigger key={level} value={level} className="px-4">
                        {USER_LEVEL_NAMES[level]} ({counts[level] || 0})
                      </TabsTrigger>
                    ))}
                </TabsList>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-6 w-16" />
                </div>
              ))}
            </div>
          ) : members && members.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow>
                    <TableHead>ผู้ใช้</TableHead>
                    <TableHead>ระดับ</TableHead>
                    {!viewTeamRoot && <TableHead className="text-right">เครดิต</TableHead>}
                    {!viewTeamRoot && <TableHead className="text-center">สายงาน</TableHead>}
                    {!viewTeamRoot && <TableHead className="text-right">หุ้น %</TableHead>}
                    {!viewTeamRoot && <TableHead>สถานะ</TableHead>}
                    {!viewTeamRoot && <TableHead className="text-center w-[110px]">จัดการ</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMembers.map((member) => (
                    <TableRow key={member.id} data-testid={`row-member-${member.id}`}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{member.name || member.username}</p>
                          <p className="text-sm text-muted-foreground">@{member.username}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={`${getLevelColor(member.level as UserLevel)} text-primary-foreground`}>
                          {USER_LEVEL_NAMES[member.level as UserLevel]}
                        </Badge>
                      </TableCell>
                      {!viewTeamRoot && (
                        <TableCell className="text-right font-medium">
                          <button
                            type="button"
                            onClick={() => handleOpenCreditDialog(member)}
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer group"
                            title="คลิกเพื่อเติม/ตัดเครดิต"
                          >
                            <span>{formatNumber(member.credit || 0)}</span>
                            <Wallet className="h-3.5 w-3.5 text-muted-foreground opacity-40 group-hover:opacity-100 group-hover:text-emerald-600 transition-all" />
                          </button>
                        </TableCell>
                      )}
                      {!viewTeamRoot && (
                        <TableCell className="text-center">
                          {member.level !== 'member' ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleViewTeam(member)}
                              className="text-primary hover:text-primary/80"
                            >
                              <Users className="h-4 w-4 mr-1" />
                              ดูลูกทีม
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">-</span>
                          )}
                        </TableCell>
                      )}
                      {!viewTeamRoot && (
                        <TableCell className="text-right">
                          {userLevel === "admin" ? (
                            <div className="flex items-center justify-end gap-1">
                              <span className="font-medium tabular-nums">{member.sharePercent}%</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => setLocation(`/downline-share?memberId=${member.id}`)}
                                data-testid={`button-edit-share-${member.id}`}
                              >
                                <Edit className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <span className="tabular-nums">{member.sharePercent}%</span>
                          )}
                        </TableCell>
                      )}
                      {!viewTeamRoot && (
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={member.isActive !== false}
                              onCheckedChange={(checked) =>
                                toggleStatusMutation.mutate({ memberId: member.id, isActive: checked })
                              }
                              disabled={toggleStatusMutation.isPending || (!!viewTeamRoot && userLevel !== 'admin')}
                              data-testid={`switch-status-${member.id}`}
                            />
                            <span className="text-sm text-muted-foreground">
                              {member.isActive !== false ? "ใช้งาน" : "ระงับ"}
                            </span>
                          </div>
                        </TableCell>
                      )}

                      {!viewTeamRoot && (
                        <TableCell className="text-center">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 px-2.5 gap-1.5 font-medium border-slate-200 dark:border-slate-700 hover:border-primary/60 text-xs shadow-sm bg-background hover:bg-slate-50 dark:hover:bg-slate-800"
                                data-testid={`button-member-manage-${member.id}`}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                                <span>จัดการ</span>
                                <ChevronDown className="h-3 w-3 text-muted-foreground" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 p-1.5 shadow-xl border-border">
                              <DropdownMenuLabel className="px-2 py-1.5 text-xs text-muted-foreground font-normal">
                                จัดการ: <span className="font-semibold text-foreground">@{member.username}</span>
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator className="my-1" />

                              <DropdownMenuItem
                                onClick={() => handleOpenCreditDialog(member)}
                                className="cursor-pointer gap-2 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-400 focus:text-emerald-800 focus:bg-emerald-50 dark:focus:bg-emerald-950/40"
                              >
                                <Wallet className="h-4 w-4" />
                                <span>เติม / ตัด เครดิต</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => setLocation(`/rate-settings?memberId=${member.id}`)}
                                className="cursor-pointer gap-2 py-2 text-sm font-medium text-amber-700 dark:text-amber-400 focus:text-amber-800 focus:bg-amber-50 dark:focus:bg-amber-950/40"
                              >
                                <Coins className="h-4 w-4" />
                                <span>ตั้งค่าเรทจ่าย</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => setLocation(`/downline-share?memberId=${member.id}`)}
                                className="cursor-pointer gap-2 py-2 text-sm font-medium text-indigo-700 dark:text-indigo-400 focus:text-indigo-800 focus:bg-indigo-50 dark:focus:bg-indigo-950/40"
                              >
                                <Percent className="h-4 w-4" />
                                <span>ตั้งค่าถือสู้</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => setLocation(`/members/${member.id}/lottery-access`)}
                                className="cursor-pointer gap-2 py-2 text-sm font-medium text-blue-700 dark:text-blue-400 focus:text-blue-800 focus:bg-blue-50 dark:focus:bg-blue-950/40"
                              >
                                <Ticket className="h-4 w-4" />
                                <span>เปิด / ปิด หวย</span>
                              </DropdownMenuItem>

                              <DropdownMenuSeparator className="my-1" />

                              <DropdownMenuItem
                                onClick={() => setLocation(`/members/${member.id}/manage`)}
                                className="cursor-pointer gap-2 py-2 text-sm text-slate-700 dark:text-slate-300"
                              >
                                <Settings className="h-4 w-4 text-slate-500" />
                                <span>ข้อมูลสมาชิก & รหัสผ่าน</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-12 text-center text-muted-foreground">
              <UserPlus className="mx-auto h-12 w-12 opacity-50 mb-4" />
              <p>ยังไม่มีสมาชิกในสายงาน{viewTeamRoot ? "นี้" : ""}</p>
              {!viewTeamRoot && <p className="text-sm">คลิก "เพิ่มสมาชิก" เพื่อเริ่มต้น</p>}
            </div>
          )}

          {filteredMembers && filteredMembers.length > 0 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">
                แสดง {filteredMembers.length} รายการ
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm">หน้า {page}</span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> ยืนยันการลบสมาชิกถาวร
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                คุณต้องการลบ <strong className="text-foreground">{selectedMember?.name || selectedMember?.username}</strong> ใช่หรือไม่?
              </p>
              <div className="bg-red-50 dark:bg-red-950/50 p-3 rounded-md border border-red-200 dark:border-red-900/50">
                <p className="text-red-600 dark:text-red-400 font-semibold mb-1">⚠️ คำเตือน: ข้อมูลต่อไปนี้จะถูกลบถาวร!</p>
                <ul className="list-disc pl-5 text-sm text-red-600/80 dark:text-red-400/80 space-y-1">
                  <li>บัญชีผู้ใช้นี้ และ <strong>ลูกสายทั้งหมด</strong> ที่อยู่ภายใต้</li>
                  <li>รายการบิลและยอดแทงทั้งหมดที่เกี่ยวข้อง</li>
                  <li>ประวัติยอดเงินและรายการสรุปผลต่างๆ จะสูญหายทั้งหมด</li>
                </ul>
              </div>
              
              <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-md border border-blue-200 dark:border-blue-800/30">
                <p className="text-blue-700 dark:text-blue-400 text-sm flex gap-2">
                  <span className="text-lg leading-none">💡</span>
                  <span><strong>คำแนะนำ:</strong> หากต้องการเพียงแค่ระงับบัญชีโดยที่ข้อมูลบิลและยอดเงินยังอยู่ครบ แนะนำให้ปิดสวิตช์ <strong>"สถานะ"</strong> (Inactive) ที่หน้าตารางแทนการลบครับ</span>
                </p>
              </div>

              <p className="text-muted-foreground font-semibold">การกระทำนี้ไม่สามารถย้อนกลับหรือกู้คืนได้</p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedMember && deleteMutation.mutate(selectedMember.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? "กำลังลบ..." : "ลบ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Quick Credit Dialog */}
      <Dialog open={isCreditDialogOpen} onOpenChange={setIsCreditDialogOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Wallet className="h-5 w-5 text-emerald-600" />
              จัดการเครดิต
            </DialogTitle>
            <DialogDescription>
              {selectedCreditMember && (
                <span>
                  สมาชิก: <strong className="text-foreground">@{selectedCreditMember.username}</strong>
                  {selectedCreditMember.name ? ` (${selectedCreditMember.name})` : ""}
                  {" • "}
                  <Badge className={`${getLevelColor(selectedCreditMember.level as UserLevel)} text-primary-foreground text-xs ml-1`}>
                    {USER_LEVEL_NAMES[selectedCreditMember.level as UserLevel]}
                  </Badge>
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          {selectedCreditMember && (
            <div className="space-y-4 py-2">
              {/* Credit Status Card */}
              <div className="bg-slate-50 dark:bg-slate-900 border rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">เครดิตปัจจุบันของสมาชิก:</span>
                  <span className="font-bold text-base text-foreground font-mono">
                    {formatNumber(selectedCreditMember.credit || 0)} บาท
                  </span>
                </div>
                {userLevel !== "admin" && (
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border/60">
                    <span className="text-muted-foreground">เครดิตคงเหลือของคุณ:</span>
                    <span className="font-semibold text-primary font-mono">
                      {formatNumber(user?.credit || 0)} บาท
                    </span>
                  </div>
                )}
              </div>

              {/* Action Type Selector: Add / Withdraw */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={creditType === "add" ? "default" : "outline"}
                  onClick={() => setCreditType("add")}
                  className={`h-11 font-medium transition-all ${
                    creditType === "add"
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
                      : "hover:bg-emerald-50 text-emerald-700 border-emerald-200"
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4 mr-2" />
                  เพิ่มเครดิต (เติม)
                </Button>
                <Button
                  type="button"
                  variant={creditType === "withdraw" ? "default" : "outline"}
                  onClick={() => setCreditType("withdraw")}
                  className={`h-11 font-medium transition-all ${
                    creditType === "withdraw"
                      ? "bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20"
                      : "hover:bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  <ArrowDownCircle className="h-4 w-4 mr-2" />
                  ถอนเครดิต (ตัด)
                </Button>
              </div>

              {/* Amount Input */}
              <div className="space-y-2">
                <Label htmlFor="quick-credit-amount" className="text-sm font-medium">
                  จำนวนเงิน (บาท) <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="quick-credit-amount"
                  type="number"
                  step="any"
                  placeholder="0.00"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  className="text-lg font-semibold tracking-wide"
                  autoFocus
                />

                {/* Preset Amount Pills */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[100, 500, 1000, 5000, 10000].map((amt) => (
                    <Button
                      key={amt}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCreditAmount(String(amt))}
                      className="h-7 text-xs px-2.5 rounded-full hover:border-primary hover:text-primary font-mono"
                    >
                      +{amt.toLocaleString()}
                    </Button>
                  ))}
                  {creditAmount && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCreditAmount("")}
                      className="h-7 text-xs px-2 text-muted-foreground hover:text-rose-600"
                    >
                      ล้าง
                    </Button>
                  )}
                </div>
              </div>

              {/* Calculation Preview */}
              {(() => {
                const amt = parseFloat(creditAmount || "0");
                if (isNaN(amt) || amt <= 0) return null;

                const curCredit = parseFloat(selectedCreditMember.credit || "0");
                const newCredit = creditType === "add" ? curCredit + amt : curCredit - amt;
                const myCredit = parseFloat(user?.credit || "0");
                const isInsufficientUser = userLevel !== "admin" && creditType === "add" && amt > myCredit;
                const isInsufficientMember = creditType === "withdraw" && newCredit < 0;

                return (
                  <div className={`p-3 rounded-lg text-xs space-y-1 ${
                    isInsufficientUser || isInsufficientMember
                      ? "bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300"
                      : "bg-muted/50 border text-muted-foreground"
                  }`}>
                    <div className="flex items-center justify-between font-medium">
                      <span>ยอดเครดิตหลังทำรายการ:</span>
                      <span className={`text-sm font-bold font-mono ${
                        isInsufficientMember ? "text-rose-600" : "text-foreground"
                      }`}>
                        {formatNumber(newCredit)} บาท
                      </span>
                    </div>
                    {isInsufficientUser && (
                      <p className="text-rose-600 font-semibold flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        เครดิตของคุณไม่เพียงพอสำหรับการเติมยอดนี้
                      </p>
                    )}
                    {isInsufficientMember && (
                      <p className="text-rose-600 font-semibold flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        เครดิตของสมาชิกไม่เพียงพอสำหรับการตัดยอดนี้
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Note Input */}
              <div className="space-y-1.5">
                <Label htmlFor="quick-credit-note" className="text-sm font-medium">หมายเหตุ (ถ้ามี)</Label>
                <Input
                  id="quick-credit-note"
                  placeholder={creditType === "add" ? "เช่น เติมเครดิต, ฝากเงิน" : "เช่น ถอนกำไร, ปรับปรุงยอด"}
                  value={creditNote}
                  onChange={(e) => setCreditNote(e.target.value)}
                />
              </div>

              {/* Bottom link to view full credit logs */}
              <div className="pt-1 flex items-center justify-between text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreditDialogOpen(false);
                    setLocation(`/credits?memberId=${selectedCreditMember.id}`);
                  }}
                  className="hover:underline hover:text-primary flex items-center gap-1"
                >
                  ดูประวัติและรายงานเครดิตทั้งหมด →
                </button>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCreditDialogOpen(false)}
              disabled={creditMutation.isPending}
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              onClick={() => {
                const amt = parseFloat(creditAmount || "0");
                if (isNaN(amt) || amt <= 0) {
                  toast({ title: "กรุณากรอกจำนวนเงินให้ถูกต้อง", variant: "destructive" });
                  return;
                }
                creditMutation.mutate({
                  type: creditType,
                  amount: creditAmount,
                  note: creditNote || undefined,
                });
              }}
              disabled={
                creditMutation.isPending ||
                !creditAmount ||
                parseFloat(creditAmount || "0") <= 0 ||
                (userLevel !== "admin" && creditType === "add" && parseFloat(creditAmount || "0") > parseFloat(user?.credit || "0")) ||
                (creditType === "withdraw" && (parseFloat(selectedCreditMember?.credit || "0") - parseFloat(creditAmount || "0")) < 0)
              }
              className={creditType === "add" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-rose-600 hover:bg-rose-700 text-white"}
            >
              {creditMutation.isPending ? "กำลังบันทึก..." : `ยืนยัน${creditType === "add" ? "เติม" : "ตัด"}เครดิต`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
