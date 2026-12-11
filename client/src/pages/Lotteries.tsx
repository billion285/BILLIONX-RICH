import { useState, useMemo, Fragment } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { LotteryNavHeader } from "@/components/navigation/LotteryNavHeader";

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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  FolderPlus,
  Ticket,
  Clock,
  Calendar,
  AlertTriangle,
  Search,
  CheckCircle,
  XCircle,
  Layers,
  Settings,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Lottery, LotteryGroup } from "@shared/schema";
import { cn } from "@/lib/utils";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { getLotteryFlagCode } from "@/lib/lottery-utils";

const DAYS = [
  { value: 0, label: "อาทิตย์", short: "อา" },
  { value: 1, label: "จันทร์", short: "จ" },
  { value: 2, label: "อังคาร", short: "อ" },
  { value: 3, label: "พุธ", short: "พ" },
  { value: 4, label: "พฤหัสบดี", short: "พฤ" },
  { value: 5, label: "ศุกร์", short: "ศ" },
  { value: 6, label: "เสาร์", short: "ส" },
];

const groupSchema = z.object({
  name: z.string().min(1, "กรุณากรอกชื่อกลุ่ม"),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
});

const MONTH_DATES = Array.from({ length: 31 }, (_, i) => i + 1);

// Helper function to extract slug from URL or return as-is if already a slug
function extractSlugFromUrl(input: string): string {
  if (!input) return "";
  // If it's a full URL, extract the slug
  const urlMatch = input.match(/exphuay\.com\/result\/([a-z0-9-]+)/i);
  if (urlMatch) return urlMatch[1];
  // If it's already a slug, return as-is (trim whitespace)
  return input.trim().toLowerCase();
}

const lotterySchema = z.object({
  name: z.string().min(1, "กรุณากรอกชื่อหวย"),
  groupId: z.string().optional(),
  closeTime: z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, "รูปแบบเวลาไม่ถูกต้อง (HH:MM)"),
  resultTime: z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, "รูปแบบเวลาไม่ถูกต้อง (HH:MM)"),
  scheduleType: z.enum(["weekly", "monthly"]).default("weekly"),
  openDays: z.array(z.number()).default([]),
  openDates: z.array(z.number()).default([]),
  advanceDays: z.number().min(0).max(30),
  postponedDate: z.string().optional(),
  externalSlug: z.string().optional(),
}).refine((data) => {
  if (data.scheduleType === "weekly") {
    return data.openDays.length > 0;
  } else {
    return data.openDates.length > 0;
  }
}, {
  message: "กรุณาเลือกวันที่เปิดรับอย่างน้อย 1 วัน",
  path: ["openDays"],
});

export default function Lotteries() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("lotteries");
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [isLotteryOpen, setIsLotteryOpen] = useState(false);
  const [editingLottery, setEditingLottery] = useState<Lottery | null>(null);
  const [editingGroup, setEditingGroup] = useState<LotteryGroup | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<{ type: "lottery" | "group"; item: any } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: groups, isLoading: groupsLoading } = useQuery<LotteryGroup[]>({
    queryKey: ["/api/lottery-groups"],
    staleTime: 60000,
  });

  const { data: lotteries, isLoading: lotteriesLoading } = useQuery<Lottery[]>({
    queryKey: ["/api/lotteries"],
    staleTime: 30000,
  });

  const groupForm = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: "",
      description: "",
      isActive: true,
    },
  });

  const lotteryForm = useForm<z.infer<typeof lotterySchema>>({
    resolver: zodResolver(lotterySchema),
    defaultValues: {
      name: "",
      groupId: "",
      closeTime: "15:00",
      resultTime: "16:00",
      scheduleType: "weekly",
      openDays: [],
      openDates: [],
      advanceDays: 0,
      postponedDate: "",
      externalSlug: "",
    },
  });

  const watchScheduleType = lotteryForm.watch("scheduleType");

  const createGroupMutation = useMutation({
    mutationFn: async (data: z.infer<typeof groupSchema>) => {
      if (editingGroup) {
        return apiRequest("PATCH", `/api/lottery-groups/${editingGroup.id}`, data);
      }
      return apiRequest("POST", "/api/lottery-groups", data);
    },
    onSuccess: () => {
      toast({
        title: "สำเร็จ",
        description: editingGroup ? "แก้ไขกลุ่มหวยเรียบร้อยแล้ว" : "เพิ่มกลุ่มหวยเรียบร้อยแล้ว"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-groups"] });
      setIsGroupOpen(false);
      setEditingGroup(null);
      groupForm.reset();
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const createLotteryMutation = useMutation({
    mutationFn: async (data: z.infer<typeof lotterySchema>) => {
      const payload = {
        ...data,
        groupId: data.groupId || null,
        openDays: data.scheduleType === "weekly" ? data.openDays : [],
        openDates: data.scheduleType === "monthly" ? data.openDates : [],
        postponedDate: data.postponedDate ? new Date(data.postponedDate).toISOString() : null,
        // Extract slug from URL if user pasted full URL
        externalSlug: extractSlugFromUrl(data.externalSlug || ""),
      };
      if (editingLottery) {
        return apiRequest("PATCH", `/api/lotteries/${editingLottery.id}`, payload);
      }
      return apiRequest("POST", "/api/lotteries", payload);
    },
    onSuccess: () => {
      toast({
        title: "สำเร็จ",
        description: editingLottery ? "แก้ไขหวยเรียบร้อยแล้ว" : "เพิ่มหวยเรียบร้อยแล้ว"
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today/member"] });
      setIsLotteryOpen(false);
      setEditingLottery(null);
      lotteryForm.reset();
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const toggleLotteryMutation = useMutation({
    mutationFn: async ({ id, isOpen }: { id: string; isOpen: boolean }) => {
      return apiRequest("PATCH", `/api/lotteries/${id}`, { isOpen });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today/member"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteItem) return;
      const endpoint = deleteItem.type === "lottery"
        ? `/api/lotteries/${deleteItem.item.id}`
        : `/api/lottery-groups/${deleteItem.item.id}`;
      return apiRequest("DELETE", endpoint);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ลบเรียบร้อยแล้ว" });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-groups"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today"] });
      queryClient.invalidateQueries({ queryKey: ["/api/lotteries/today/member"] });
      setIsDeleteOpen(false);
      setDeleteItem(null);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const handleEditLottery = (lottery: Lottery) => {
    setEditingLottery(lottery);
    const scheduleType = (lottery as any).scheduleType || "weekly";
    lotteryForm.reset({
      name: lottery.name,
      groupId: lottery.groupId || "",
      closeTime: lottery.closeTime,
      resultTime: lottery.resultTime,
      scheduleType: scheduleType,
      openDays: (lottery.openDays as number[]) || [],
      openDates: ((lottery as any).openDates as number[]) || [],
      advanceDays: lottery.advanceDays,
      postponedDate: lottery.postponedDate ? new Date(lottery.postponedDate).toISOString().split('T')[0] : "",
      externalSlug: (lottery as any).externalSlug || "",
    });
    setIsLotteryOpen(true);
  };

  const handleEditGroup = (group: LotteryGroup) => {
    setEditingGroup(group);
    groupForm.reset({
      name: group.name,
      description: group.description || "",
      isActive: group.isActive,
    });
    setIsGroupOpen(true);
  };

  const handleCloseGroupDialog = () => {
    setIsGroupOpen(false);
    setEditingGroup(null);
    groupForm.reset();
  };

  const handleCloseLotteryDialog = () => {
    setIsLotteryOpen(false);
    setEditingLottery(null);
    lotteryForm.reset();
  };

  const getLotteryCountByGroup = (groupId: string) => {
    return lotteries?.filter((l) => l.groupId === groupId).length || 0;
  };

  const parseTimeToMinutes = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // Stats
  const stats = useMemo(() => {
    const totalLotteries = lotteries?.length || 0;
    const activeLotteries = lotteries?.filter(l => l.isActive).length || 0;
    const totalGroups = groups?.length || 0;
    const activeGroups = groups?.filter(g => g.isActive).length || 0;
    return { totalLotteries, activeLotteries, totalGroups, activeGroups };
  }, [lotteries, groups]);

  // Filter lotteries
  const filteredLotteries = useMemo(() => {
    if (!searchQuery.trim()) return lotteries || [];
    return (lotteries || []).filter(l =>
      l.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [lotteries, searchQuery]);

  const groupedAndSortedLotteries = useMemo(() => {
    if (!filteredLotteries || !groups) return [];

    const groupMap = new Map<string, { group: LotteryGroup | null; lotteries: Lottery[] }>();
    groupMap.set("__ungrouped__", { group: null, lotteries: [] });
    groups.forEach(group => {
      groupMap.set(group.id, { group, lotteries: [] });
    });

    filteredLotteries.forEach(lottery => {
      const groupId = lottery.groupId || "__ungrouped__";
      const existing = groupMap.get(groupId);
      if (existing) {
        existing.lotteries.push(lottery);
      } else {
        const ungrouped = groupMap.get("__ungrouped__")!;
        ungrouped.lotteries.push(lottery);
      }
    });

    const result: { group: LotteryGroup | null; lotteries: Lottery[] }[] = [];
    groupMap.forEach((value) => {
      if (value.lotteries.length > 0) {
        value.lotteries.sort((a, b) => {
          const timeA = parseTimeToMinutes(a.closeTime);
          const timeB = parseTimeToMinutes(b.closeTime);
          const adjustedA = timeA < 240 ? timeA + 1440 : timeA;
          const adjustedB = timeB < 240 ? timeB + 1440 : timeB;
          return adjustedA - adjustedB;
        });
        result.push(value);
      }
    });

    result.sort((a, b) => {
      if (!a.group) return 1;
      if (!b.group) return -1;
      return a.group.name.localeCompare(b.group.name, 'th');
    });

    return result;
  }, [filteredLotteries, groups]);

  return (
    <div className="space-y-6">
      <LotteryNavHeader />
      {/* Header */}
      <div className="bg-primary text-primary-foreground rounded-xl p-6">
        <div className="flex items-center gap-3 mb-2">
          <Settings className="h-8 w-8" />
          <div>
            <p className="text-sm opacity-80 uppercase tracking-wider">จัดการระบบหวย</p>
            <h1 className="text-2xl font-bold">จัดการหวย</h1>
          </div>
        </div>
        <p className="opacity-80">เพิ่ม แก้ไข และจัดการหวยในระบบ</p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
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
                <p className="text-sm text-muted-foreground">เปิดใช้งาน</p>
                <p className="text-2xl font-bold">{stats.activeLotteries}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-0">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-purple-500/20">
                <Layers className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">กลุ่มหวย</p>
                <p className="text-2xl font-bold">{stats.totalGroups}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-amber-500/10 to-amber-600/5 border-0">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20">
                <XCircle className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">ปิดใช้งาน</p>
                <p className="text-2xl font-bold">{stats.totalLotteries - stats.activeLotteries}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2">
        <Dialog open={isGroupOpen} onOpenChange={(open) => {
          if (!open) handleCloseGroupDialog();
          else setIsGroupOpen(true);
        }}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <FolderPlus className="mr-2 h-4 w-4" />
              เพิ่มกลุ่ม
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingGroup ? "แก้ไขกลุ่มหวย" : "เพิ่มกลุ่มหวย"}</DialogTitle>
              <DialogDescription>
                {editingGroup ? "แก้ไขรายละเอียดกลุ่มหวย" : "สร้างกลุ่มใหม่สำหรับจัดหมวดหมู่หวย"}
              </DialogDescription>
            </DialogHeader>
            <Form {...groupForm}>
              <form onSubmit={groupForm.handleSubmit((data) => createGroupMutation.mutate(data))} className="space-y-4">
                <FormField
                  control={groupForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ชื่อกลุ่ม</FormLabel>
                      <FormControl>
                        <Input placeholder="เช่น หวยไทย, หวยลาว" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={groupForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>รายละเอียด (ถ้ามี)</FormLabel>
                      <FormControl>
                        <Input placeholder="รายละเอียดเพิ่มเติม" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {editingGroup && (
                  <FormField
                    control={groupForm.control}
                    name="isActive"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-3">
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="!mt-0">เปิดใช้งาน</FormLabel>
                      </FormItem>
                    )}
                  />
                )}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={handleCloseGroupDialog}>ยกเลิก</Button>
                  <Button type="submit" disabled={createGroupMutation.isPending}>
                    {createGroupMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        <Dialog open={isLotteryOpen} onOpenChange={(open) => {
          if (!open) handleCloseLotteryDialog();
          else setIsLotteryOpen(true);
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              เพิ่มหวย
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingLottery ? "แก้ไขหวย" : "เพิ่มหวยใหม่"}</DialogTitle>
              <DialogDescription>กำหนดรายละเอียดหวยและเวลาเปิด-ปิด</DialogDescription>
            </DialogHeader>
            <Form {...lotteryForm}>
              <form onSubmit={lotteryForm.handleSubmit((data) => createLotteryMutation.mutate(data))} className="space-y-4">
                <FormField
                  control={lotteryForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ชื่อหวย</FormLabel>
                      <FormControl>
                        <Input placeholder="เช่น หวยรัฐบาล" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={lotteryForm.control}
                  name="groupId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>กลุ่มหวย</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(val === "__none__" ? "" : val)}
                        value={field.value || "__none__"}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="เลือกกลุ่ม (ไม่บังคับ)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="__none__">ไม่มีกลุ่ม</SelectItem>
                          {groups?.filter(g => g.isActive).map((group) => (
                            <SelectItem key={group.id} value={group.id}>{group.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={lotteryForm.control}
                    name="closeTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>เวลาปิดรับ</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={lotteryForm.control}
                    name="resultTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>เวลาผลออก</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={lotteryForm.control}
                  name="scheduleType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ประเภทการออกผล</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="เลือกประเภท" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="weekly">รายสัปดาห์</SelectItem>
                          <SelectItem value="monthly">รายเดือน</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {watchScheduleType === "weekly" ? (
                  <FormField
                    control={lotteryForm.control}
                    name="openDays"
                    render={() => (
                      <FormItem>
                        <FormLabel>วันที่เปิดรับ</FormLabel>
                        <div className="flex flex-wrap gap-2">
                          {DAYS.map((day) => (
                            <FormField
                              key={day.value}
                              control={lotteryForm.control}
                              name="openDays"
                              render={({ field }) => (
                                <FormItem className="flex items-center gap-1">
                                  <FormControl>
                                    <Checkbox
                                      checked={field.value?.includes(day.value)}
                                      onCheckedChange={(checked) => {
                                        const current = field.value || [];
                                        if (checked) {
                                          field.onChange([...current, day.value]);
                                        } else {
                                          field.onChange(current.filter((d) => d !== day.value));
                                        }
                                      }}
                                    />
                                  </FormControl>
                                  <FormLabel className="text-sm font-normal cursor-pointer">{day.label}</FormLabel>
                                </FormItem>
                              )}
                            />
                          ))}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <FormField
                    control={lotteryForm.control}
                    name="openDates"
                    render={() => (
                      <FormItem>
                        <FormLabel>วันที่ออกผล (รายเดือน)</FormLabel>
                        <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto p-2 border rounded-md">
                          {MONTH_DATES.map((date) => (
                            <FormField
                              key={date}
                              control={lotteryForm.control}
                              name="openDates"
                              render={({ field }) => (
                                <FormItem>
                                  <FormControl>
                                    <Button
                                      type="button"
                                      variant={field.value?.includes(date) ? "default" : "outline"}
                                      size="sm"
                                      className="w-10 h-8"
                                      onClick={() => {
                                        const current = field.value || [];
                                        if (current.includes(date)) {
                                          field.onChange(current.filter((d) => d !== date));
                                        } else {
                                          field.onChange([...current, date].sort((a, b) => a - b));
                                        }
                                      }}
                                    >
                                      {date}
                                    </Button>
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          ))}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <FormField
                  control={lotteryForm.control}
                  name="advanceDays"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>เปิดรับล่วงหน้า (วัน)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          max="30"
                          {...field}
                          onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                        />
                      </FormControl>
                      <FormDescription>
                        หวยจะเปิดรับแทงล่วงหน้าตามจำนวนวันที่กำหนด
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {editingLottery && (
                  <FormField
                    control={lotteryForm.control}
                    name="postponedDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          <Calendar className="h-4 w-4" />
                          เลื่อนวันออกผล (ถ้ามี)
                        </FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormDescription>กำหนดวันที่ใหม่กรณีหวยนั้นเลื่อนวันออกผลรางวัล</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={handleCloseLotteryDialog}>ยกเลิก</Button>
                  <Button type="submit" disabled={createLotteryMutation.isPending}>
                    {createLotteryMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="lotteries" className="gap-2">
            <Ticket className="h-4 w-4" />
            หวยทั้งหมด ({lotteries?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="groups" className="gap-2">
            <Layers className="h-4 w-4" />
            กลุ่มหวย ({groups?.length || 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="lotteries" className="mt-4">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg">รายการหวย</CardTitle>
                  <CardDescription>จัดการหวยทั้งหมดในระบบ</CardDescription>
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="ค้นหาหวย..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-[200px]"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {lotteriesLoading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : groupedAndSortedLotteries.length > 0 ? (
                <div className="relative">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead className="min-w-[200px]">ชื่อหวย</TableHead>
                        <TableHead>ปิดรับ</TableHead>
                        <TableHead>ผลออก</TableHead>
                        <TableHead>วันเปิดรับ</TableHead>
                        <TableHead>ล่วงหน้า</TableHead>
                        <TableHead>สถานะ</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupedAndSortedLotteries.map((groupData) => (
                        <Fragment key={`group-${groupData.group?.id || 'ungrouped'}`}>
                          <TableRow className="bg-muted/50 hover:bg-muted/50">
                            <TableCell colSpan={7} className="py-2">
                              <div className="flex items-center gap-2 font-semibold">
                                <Layers className="h-4 w-4 text-primary" />
                                <span>{groupData.group?.name || "ไม่มีกลุ่ม"}</span>
                                <Badge variant="secondary" className="text-xs">
                                  {groupData.lotteries.length} หวย
                                </Badge>
                              </div>
                            </TableCell>
                          </TableRow>
                          {groupData.lotteries.map((lottery) => (
                            <TableRow key={lottery.id} className="hover:bg-muted/30">
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <FlagIcon
                                    code={getLotteryFlagCode(lottery.name)}
                                    size={24}
                                    className="rounded shadow-sm"
                                  />
                                  <div className="flex flex-col">
                                    <span className="font-medium">{lottery.name}</span>
                                    {lottery.postponedDate && (
                                      <Badge variant="outline" className="w-fit text-xs mt-1">
                                        <AlertTriangle className="h-3 w-3 mr-1" />
                                        เลื่อน: {new Date(lottery.postponedDate).toLocaleDateString('th-TH')}
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-muted-foreground" />
                                  {lottery.closeTime}
                                </div>
                              </TableCell>
                              <TableCell>{lottery.resultTime}</TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1">
                                  {(lottery as any).scheduleType === "monthly" ? (
                                    ((lottery as any).openDates as number[] || []).sort((a, b) => a - b).slice(0, 5).map((date) => (
                                      <Badge key={date} variant="secondary" className="text-xs">
                                        {date}
                                      </Badge>
                                    ))
                                  ) : (
                                    (lottery.openDays as number[] || []).sort((a, b) => a - b).map((day) => (
                                      <Badge key={day} variant="secondary" className="text-xs">
                                        {DAYS.find((d) => d.value === day)?.short}
                                      </Badge>
                                    ))
                                  )}
                                  {(lottery as any).scheduleType === "monthly" &&
                                    ((lottery as any).openDates as number[] || []).length > 5 && (
                                      <Badge variant="outline" className="text-xs">
                                        +{((lottery as any).openDates as number[]).length - 5}
                                      </Badge>
                                    )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{lottery.advanceDays} วัน</Badge>
                              </TableCell>
                              <TableCell>
                                <Switch
                                  checked={lottery.isOpen}
                                  onCheckedChange={(checked) =>
                                    toggleLotteryMutation.mutate({ id: lottery.id, isOpen: checked })
                                  }
                                />
                              </TableCell>
                              <TableCell>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon">
                                      <MoreVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => handleEditLottery(lottery)}>
                                      <Pencil className="mr-2 h-4 w-4" />
                                      แก้ไข
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-destructive"
                                      onClick={() => {
                                        setDeleteItem({ type: "lottery", item: lottery });
                                        setIsDeleteOpen(true);
                                      }}
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      ลบ
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </TableCell>
                            </TableRow>
                          ))}
                        </Fragment>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground">
                  <Ticket className="mx-auto h-12 w-12 opacity-50 mb-4" />
                  <p className="font-medium">ยังไม่มีหวยในระบบ</p>
                  <p className="text-sm">คลิก "เพิ่มหวย" เพื่อเริ่มต้น</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="groups" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">กลุ่มหวย</CardTitle>
              <CardDescription>จัดหมวดหมู่หวยเป็นกลุ่มต่างๆ</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {groupsLoading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : groups && groups.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead>ชื่อกลุ่ม</TableHead>
                      <TableHead>รายละเอียด</TableHead>
                      <TableHead>จำนวนหวย</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groups.map((group) => {
                      const lotteryCount = getLotteryCountByGroup(group.id);
                      return (
                        <TableRow key={group.id}>
                          <TableCell className="font-medium">{group.name}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {group.description || "-"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{lotteryCount} หวย</Badge>
                          </TableCell>
                          <TableCell>
                            {group.isActive ? (
                              <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                                <CheckCircle className="w-3 h-3 mr-1" />
                                ใช้งาน
                              </Badge>
                            ) : (
                              <Badge variant="secondary">ระงับ</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEditGroup(group)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  แก้ไข
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => {
                                    setDeleteItem({ type: "group", item: group });
                                    setIsDeleteOpen(true);
                                  }}
                                  disabled={lotteryCount > 0}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  {lotteryCount > 0 ? "มีหวยอยู่ ลบไม่ได้" : "ลบ"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="py-12 text-center text-muted-foreground">
                  <Layers className="mx-auto h-12 w-12 opacity-50 mb-4" />
                  <p className="font-medium">ยังไม่มีกลุ่มหวย</p>
                  <p className="text-sm">คลิก "เพิ่มกลุ่ม" เพื่อเริ่มต้น</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              ยืนยันการลบ
            </DialogTitle>
            <DialogDescription>
              คุณต้องการลบ <span className="font-semibold">{deleteItem?.item?.name}</span> ใช่หรือไม่?
              <br />
              <span className="text-destructive">การดำเนินการนี้ไม่สามารถย้อนกลับได้</span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>ยกเลิก</Button>
            <Button
              variant="destructive"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "กำลังลบ..." : "ยืนยันลบ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
