import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

import { Switch } from "@/components/ui/switch";
import { RiskNavHeader } from "@/components/navigation/RiskNavHeader";
import {
  ShieldAlert,
  Settings,
  Ticket,
  Save,
  Plus,
  Trash2,
  TrendingUp,
  Calendar,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Copy,
  Shield,
  Ban,
  ArrowLeft,
  Search,
  Clock,
  Target,
  ChevronDown,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { Lottery, LotteryRound, RiskSettings, NumberLimit, LotteryGroup, User } from "@shared/schema";
import { BET_TYPE_NAMES, USER_LEVEL_NAMES } from "@shared/schema";
import { cn } from "@/lib/utils";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { getLotteryFlagCode, groupAndSortLotteries } from "@/lib/lottery-utils";
import { format } from "date-fns";
import { th } from "date-fns/locale";

type LotteryWithRound = Lottery & { round?: LotteryRound };

type LotteryRiskSettings = {
  lotteryId: string;
  lotteryName: string;
  maxTop2: string;
  maxBottom2: string;
  maxTop3: string;
  maxToad3: string;
  maxRunTop: string;
  maxRunBottom: string;
};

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

export default function Risk() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [allSettings, setAllSettings] = useState<LotteryRiskSettings[]>([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const sharePercent = parseFloat(user?.sharePercent || "0");
  const isZeroShare = sharePercent === 0;

  const [templateSettings, setTemplateSettings] = useState({
    maxTop2: "",
    maxBottom2: "",
    maxTop3: "",
    maxToad3: "",
    maxRunTop: "",
    maxRunBottom: "",
  });

  const { data: lotteries, isLoading: lotteriesLoading } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
    staleTime: 60000,
  });

  const { data: lotteryGroups = [] } = useQuery<LotteryGroup[]>({
    queryKey: ["/api/lottery-groups"],
    staleTime: 60000,
  });

  const { data: allRiskSettings, isLoading: settingsLoading } = useQuery<RiskSettings[]>({
    queryKey: ["/api/risk-settings"],
    staleTime: 30000,
  });

  useEffect(() => {
    if (lotteries && allRiskSettings) {
      const activeLotteries = lotteries.filter(l => l.isActive);
      const settingsMap = new Map(allRiskSettings.map(s => [s.lotteryId, s]));

      const formatInt = (v: any) => {
        if (v === null || v === undefined || v === "") return "0";
        const num = parseFloat(v.toString());
        if (isNaN(num)) return "0";
        return Math.round(num).toString();
      };

      const initialSettings: LotteryRiskSettings[] = activeLotteries.map(lottery => {
        const existing = settingsMap.get(lottery.id);
        return {
          lotteryId: lottery.id,
          lotteryName: lottery.name,
          maxTop2: formatInt(existing?.maxTop2),
          maxBottom2: formatInt(existing?.maxBottom2),
          maxTop3: formatInt(existing?.maxTop3),
          maxToad3: formatInt(existing?.maxToad3),
          maxRunTop: formatInt(existing?.maxRunTop),
          maxRunBottom: formatInt(existing?.maxRunBottom),
        };
      });

      setAllSettings(initialSettings);
      setHasChanges(false);
    }
  }, [lotteries, allRiskSettings]);

  const saveAllSettingsMutation = useMutation({
    mutationFn: async (settings: LotteryRiskSettings[]) => {
      const toValue = (val: string) => (!val || val.trim() === "") ? "0" : val;
      const promises = settings.map(s =>
        apiRequest("POST", `/api/risk-settings/${s.lotteryId}`, {
          maxTop2: toValue(s.maxTop2),
          maxBottom2: toValue(s.maxBottom2),
          maxTop3: toValue(s.maxTop3),
          maxToad3: toValue(s.maxToad3),
          maxRunTop: toValue(s.maxRunTop),
          maxRunBottom: toValue(s.maxRunBottom),
        })
      );
      return Promise.all(promises);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "บันทึกการตั้งค่าทั้งหมดเรียบร้อยแล้ว" });
      queryClient.invalidateQueries({ queryKey: ["/api/risk-settings"] });
      setHasChanges(false);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const sanitizeInteger = (val: string) => {
    if (!val) return "";
    const beforeDot = val.split(".")[0];
    const digitsOnly = beforeDot.replace(/[^0-9]/g, "");
    return digitsOnly.replace(/^0+(?=\d)/, "");
  };

  const handleSettingChange = (lotteryId: string, field: keyof LotteryRiskSettings, value: string) => {
    if (isZeroShare) return;
    const cleanValue = sanitizeInteger(value);
    setAllSettings(prev =>
      prev.map(s =>
        s.lotteryId === lotteryId ? { ...s, [field]: cleanValue } : s
      )
    );
    setHasChanges(true);
  };

  const handleTemplateChange = (field: keyof typeof templateSettings, value: string) => {
    if (isZeroShare) return;
    const cleanValue = sanitizeInteger(value);
    setTemplateSettings(prev => ({ ...prev, [field]: cleanValue }));
  };

  const copyTemplateToAll = () => {
    if (isZeroShare) return;
    setAllSettings(prev =>
      prev.map(s => ({
        ...s,
        maxTop2: templateSettings.maxTop2 || s.maxTop2,
        maxBottom2: templateSettings.maxBottom2 || s.maxBottom2,
        maxTop3: templateSettings.maxTop3 || s.maxTop3,
        maxToad3: templateSettings.maxToad3 || s.maxToad3,
        maxRunTop: templateSettings.maxRunTop || s.maxRunTop,
        maxRunBottom: templateSettings.maxRunBottom || s.maxRunBottom,
      }))
    );
    setHasChanges(true);
    toast({ title: "สำเร็จ", description: "คัดลอกค่าไปยังทุกหวยเรียบร้อยแล้ว" });
  };

  const hasTemplateValues = Object.values(templateSettings).some(v => v !== "");

  // Filter settings by search
  const filteredSettings = useMemo(() => {
    if (!searchQuery.trim()) return allSettings;
    return allSettings.filter(s =>
      s.lotteryName.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [allSettings, searchQuery]);

  // จัดกลุ่มตามกลุ่มหวย + เรียงตามเวลาปิดรับ (สำหรับแสดงในตาราง)
  const groupedFilteredSettings = useMemo(() => {
    const settingById = new Map(filteredSettings.map(s => [s.lotteryId, s]));
    const activeLotteries = (lotteries ?? []).filter(l => l.isActive);
    const grouped = groupAndSortLotteries(activeLotteries, lotteryGroups);
    return grouped
      .map(({ groupId, groupName, lotteries: list }) => ({
        groupId,
        groupName,
        settings: list.map(l => settingById.get(l.id)).filter(Boolean) as LotteryRiskSettings[],
      }))
      .filter(g => g.settings.length > 0);
  }, [filteredSettings, lotteries, lotteryGroups]);

  // Stats
  const stats = useMemo(() => {
    const totalLotteries = allSettings.length;
    const configuredLotteries = allSettings.filter(s =>
      s.maxTop2 || s.maxBottom2 || s.maxTop3 || s.maxToad3 || s.maxRunTop || s.maxRunBottom
    ).length;
    return { totalLotteries, configuredLotteries };
  }, [allSettings]);

  return (
    <div className="space-y-6">
      <RiskNavHeader />
      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h2 className="text-3xl font-bold tracking-tight">จัดการความเสี่ยง</h2>
            <p className="text-muted-foreground">
              กำหนดเพดานเลขอั้นและการจัดการความเสี่ยงของสายงาน
            </p>
          </div>
        </div>
      </div>

      {/* Global Risk Settings Card */}
      <Card className="border-orange-500/20 bg-orange-50/10">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">ตั้งค่าการรับความเสี่ยง (Risk Acceptance)</CardTitle>
              <CardDescription>จัดการการรับยอดส่วนเกินจากลูกทีม</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 border rounded-xl bg-background/50">
            <div className="space-y-1">
              <Label className="text-base font-medium">รับของเกินจากลูกทีม (Receive Overflow)</Label>
              <p className="text-sm text-muted-foreground">
                {user?.collectOverflow !== false
                  ? "สถานะ: เปิด (คุณยินดีรับยอดที่เกินจากลูกทีมไว้เอง)"
                  : "สถานะ: ปิด (ยอดเกินจากลูกทีมจะข้ามไปหาแม่ข่ายของคุณ)"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className={`text-sm font-bold ${user?.collectOverflow !== false ? "text-green-600" : "text-gray-400"}`}>
                {user?.collectOverflow !== false ? "เปิดรับ" : "ปิดรับ"}
              </div>
              <Switch
                checked={user?.collectOverflow !== false}
                onCheckedChange={(checked) => {
                  apiRequest("PATCH", "/api/auth/collect-overflow", { collectOverflow: checked })
                    .then(() => {
                      toast({
                        title: "บันทึกเรียบร้อย",
                        description: checked
                          ? "เปิดรับยอดส่วนเกินจากลูกทีมแล้ว"
                          : "ปิดรับยอดส่วนเกินจากลูกทีมแล้ว (ส่งต่อให้แม่ข่าย)"
                      });
                      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
                      // Also invalidate overrides to refresh UI if needed
                      queryClient.invalidateQueries({ queryKey: ["/api/risk-settings/overflow-overrides"] });
                    })
                    .catch(err => {
                      toast({
                        title: "เกิดข้อผิดพลาด",
                        description: err.message,
                        variant: "destructive"
                      });
                    });
                }}
              />
            </div>
          </div>

          {/* Per-Downline Settings */}
          <div className="mt-4 pt-4 border-t">
            <DownlineCollapsible globalEnabled={user?.collectOverflow !== false} userId={user?.id} />
          </div>

        </CardContent>
      </Card>


      {
        isZeroShare && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>ไม่สามารถตั้งเพดานได้</AlertTitle>
            <AlertDescription>
              คุณมีหุ้น 0% จึงไม่สามารถตั้งเพดานได้ ยอดเดิมพันทั้งหมดจะใช้เพดานของหัวสาย
            </AlertDescription>
          </Alert>
        )
      }

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2">
        <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-0">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/20">
                <Ticket className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">หวยทั้งหมด</p>
                <p className="text-2xl font-bold">{stats.totalLotteries}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-0">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-500/20">
                <CheckCircle className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">ตั้งเพดานแล้ว</p>
                <p className="text-2xl font-bold">{stats.configuredLotteries}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                เพดานมาตรฐาน
              </CardTitle>
              <CardDescription>
                กำหนดยอดสูงสุดที่ยินดีรับสู้ (0 = ไม่รับสู้, หากต้องการรับไม่อั้นให้ตั้งเพดานสูงๆ เช่น 1,000,000)
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาหวย..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 w-[180px]"
                />
              </div>
              <Button
                onClick={() => saveAllSettingsMutation.mutate(allSettings)}
                disabled={saveAllSettingsMutation.isPending || !hasChanges || isZeroShare}
              >
                <Save className="mr-2 h-4 w-4" />
                {saveAllSettingsMutation.isPending ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {lotteriesLoading || settingsLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : allSettings.length === 0 ? (
            <div className="text-muted-foreground py-8 text-center">
              <ShieldAlert className="mx-auto h-12 w-12 opacity-50 mb-3" />
              <p>ไม่พบหวยที่เปิดใช้งาน</p>
            </div>
          ) : (
            <>
              {/* Template Row */}
              <div className="mb-4 p-4 rounded-lg border border-dashed border-primary/50 bg-primary/5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Copy className="h-4 w-4 text-primary" />
                    <span className="font-medium text-sm">ตั้งค่าแล้วคัดลอกไปทุกหวย</span>
                  </div>
                  <Button size="sm" onClick={copyTemplateToAll} disabled={!hasTemplateValues || isZeroShare}>
                    <Copy className="mr-2 h-4 w-4" />
                    คัดลอกข้อมูล
                  </Button>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {[
                    { key: "maxTop2", label: "2ตัวบน" },
                    { key: "maxBottom2", label: "2ตัวล่าง" },
                    { key: "maxTop3", label: "3ตัวตรง" },
                    { key: "maxToad3", label: "3ตัวโต๊ด" },
                    { key: "maxRunTop", label: "วิ่งบน" },
                    { key: "maxRunBottom", label: "วิ่งล่าง" },
                  ].map(({ key, label }) => (
                    <div key={key}>
                      <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={templateSettings[key as keyof typeof templateSettings]}
                        onChange={(e) => handleTemplateChange(key as keyof typeof templateSettings, e.target.value)}
                        onBlur={() => {
                          if (!templateSettings[key as keyof typeof templateSettings]) {
                            handleTemplateChange(key as keyof typeof templateSettings, "0");
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "." || e.key === "," || e.key === "e" || e.key === "E" || e.key === "+" || e.key === "-") {
                            e.preventDefault();
                          }
                        }}
                        placeholder="0"
                        className="text-center text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        disabled={isZeroShare}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                    <TableRow className="bg-muted/30">
                      <TableHead className="min-w-[200px]">หวย</TableHead>
                      <TableHead className="text-center">2ตัวบน</TableHead>
                      <TableHead className="text-center">2ตัวล่าง</TableHead>
                      <TableHead className="text-center">3ตัวตรง</TableHead>
                      <TableHead className="text-center">3ตัวโต๊ด</TableHead>
                      <TableHead className="text-center">วิ่งบน</TableHead>
                      <TableHead className="text-center">วิ่งล่าง</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupedFilteredSettings.flatMap(({ groupId, groupName, settings: groupSettings }) => [
                      <TableRow key={`group-${groupId ?? "none"}`} className="bg-muted/50 border-y-2">
                        <TableCell colSpan={7} className="py-2 px-4 font-bold text-sm">
                          {groupName} ({groupSettings.length} รายการ)
                        </TableCell>
                      </TableRow>,
                      ...groupSettings.map((setting) => (
                        <TableRow key={setting.lotteryId} className="hover:bg-muted/50">
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <FlagIcon
                                code={getLotteryFlagCode(setting.lotteryName)}
                                size={24}
                                className="rounded shadow-sm"
                              />
                              <span className="font-medium">{setting.lotteryName}</span>
                            </div>
                          </TableCell>
                          {["maxTop2", "maxBottom2", "maxTop3", "maxToad3", "maxRunTop", "maxRunBottom"].map((field) => (
                            <TableCell key={field}>
                              <Input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={setting[field as keyof LotteryRiskSettings]}
                                onChange={(e) => handleSettingChange(setting.lotteryId, field as keyof LotteryRiskSettings, e.target.value)}
                                onBlur={() => {
                                  if (!setting[field as keyof LotteryRiskSettings]) {
                                    handleSettingChange(setting.lotteryId, field as keyof LotteryRiskSettings, "0");
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "." || e.key === "," || e.key === "e" || e.key === "E" || e.key === "+" || e.key === "-") {
                                    e.preventDefault();
                                  }
                                }}
                                className="text-center w-24 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                disabled={isZeroShare}
                                placeholder="0"
                              />
                            </TableCell>
                          ))}
                        </TableRow>
                      )),
                    ])}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div >
  );
}

function DownlineCollapsible({ globalEnabled, userId }: { globalEnabled: boolean, userId?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: members = [] } = useQuery<User[]>({
    queryKey: ["/api/members"],
  });

  const directChildren = members.filter(m => m.parentId === userId);
  const hasChildren = directChildren.length > 0;

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="space-y-2"
    >
      <div className="flex items-center justify-between">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="p-0 hover:bg-transparent w-full justify-between h-auto" disabled={!hasChildren}>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              ตั้งค่ารายบุคคล (Individual Configuration)
              <span className="text-xs font-normal text-muted-foreground ml-2">
                ({directChildren.length} รายการ)
              </span>
            </h3>
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isOpen ? "transform rotate-180" : ""}`} />
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent className="space-y-2">
        <DownlineOverflowList globalEnabled={globalEnabled} userId={userId} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function DownlineOverflowList({ globalEnabled, userId }: { globalEnabled: boolean, userId?: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: members = [] } = useQuery<User[]>({
    queryKey: ["/api/members"],
  });

  const { data: overrides = [] } = useQuery<any[]>({
    queryKey: ["/api/risk-settings/overflow-overrides"],
  });

  // Filter direct children
  const directChildren = members.filter(m => m.parentId === userId);

  if (directChildren.length === 0) {
    return <p className="text-sm text-muted-foreground p-2">ไม่มีลูกทีม (No direct downlines)</p>;
  }

  return (
    <div className="grid gap-2 pt-2">
      {directChildren.map(child => {
        // Determine current state
        // Find override
        const override = overrides.find(o => o.targetUserId === child.id);
        const isReceiving = override ? override.receiveOverflow : globalEnabled;

        return (
          <div key={child.id} className="flex items-center justify-between p-3 rounded-lg bg-background/50 border">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold">
                {child.username.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="font-medium text-sm">{child.username}</div>
                <div className="text-xs text-muted-foreground">{USER_LEVEL_NAMES[child.level as keyof typeof USER_LEVEL_NAMES]}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs ${isReceiving ? "text-green-600" : "text-muted-foreground"}`}>
                {isReceiving ? "รับของ" : "ไม่รับ"}
              </span>
              <Switch
                checked={isReceiving}
                onCheckedChange={(checked) => {
                  apiRequest("POST", "/api/risk-settings/override-overflow", {
                    targetUserId: child.id,
                    receiveOverflow: checked,
                    lotteryId: "GLOBAL"
                  }).then(() => {
                    queryClient.invalidateQueries({ queryKey: ["/api/risk-settings/overflow-overrides"] });
                    toast({ title: "บันทึกการตั้งค่าแล้ว" });
                  });
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
