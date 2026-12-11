
import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Save, Plug, Globe, Key, Search, CheckCircle2, XCircle, ArrowDownUp, Ban, Download, Power, PowerOff, Wand2 } from "lucide-react";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";

// Schema for Blocked API Configuration
const blockedApiConfigSchema = z.object({
    blockedApiBaseUrl: z.string().optional(),
    blockedApiKey: z.string().optional(),
    blockedApiEnabled: z.boolean().default(false),
});

type BlockedApiConfigFormValues = z.infer<typeof blockedApiConfigSchema>;

export default function BlockedApiSync() {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    // States
    const [blockedTestResult, setBlockedTestResult] = useState<{ success: boolean; message: string; count?: number } | null>(null);
    const [isBlockedTesting, setIsBlockedTesting] = useState(false);
    const [blockedSlugFilter, setBlockedSlugFilter] = useState("");
    const [editingBlockedSlugs, setEditingBlockedSlugs] = useState<Record<string, string>>({});
    const [isFetchingAllBlocked, setIsFetchingAllBlocked] = useState(false);
    const [isAutoMapping, setIsAutoMapping] = useState(false);
    const [autoMapResult, setAutoMapResult] = useState<{ mapped: number; alreadyDone: number; skipped: number; total: number } | null>(null);

    // Fetch blocked API settings
    const { data: blockedApiSettings, isLoading } = useQuery({
        queryKey: ["/api/blocked-api/settings"],
        queryFn: async () => {
            const res = await apiRequest("GET", "/api/blocked-api/settings");
            return res.json();
        },
    });

    // Fetch all lotteries for slug mapping
    const { data: allLotteries, isLoading: lotteriesLoading } = useQuery({
        queryKey: ["/api/lotteries"],
        queryFn: async () => {
            const res = await apiRequest("GET", "/api/lotteries");
            return res.json();
        },
    });

    const blockedForm = useForm<BlockedApiConfigFormValues>({
        resolver: zodResolver(blockedApiConfigSchema),
        defaultValues: {
            blockedApiBaseUrl: "",
            blockedApiKey: "",
            blockedApiEnabled: false,
        },
    });

    // Update form when settings loaded
    useEffect(() => {
        if (blockedApiSettings) {
            blockedForm.reset({
                blockedApiBaseUrl: blockedApiSettings.blockedApiBaseUrl || "",
                blockedApiKey: blockedApiSettings.blockedApiKey || "",
                blockedApiEnabled: blockedApiSettings.blockedApiEnabled ?? false,
            });
        }
    }, [blockedApiSettings, blockedForm]);

    // Mapping table — ค่าเริ่มต้นจาก API ต้นทาง (lottery-mapping.ts)
    // เรียงจากชื่อยาว → สั้น เพื่อ match ถูกตัว
    const SLUG_MAPPING: [string, string][] = [
        // ── ฮั่งเส็ง ──
        ['ฮั่งเส็ง VIP เช้า', 'hangseng_vip_morning'], ['ฮั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
        ['ฮั่งเส็ง VISA เช้า', 'hangseng_visa_morning'], ['ฮั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
        ['ฮั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'], ['ฮั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
        ['ชั่งเส็ง VIP เช้า', 'hangseng_vip_morning'], ['ชั่งเส็ง VIP บ่าย', 'hangseng_vip_afternoon'],
        ['ชั่งเส็ง VISA เช้า', 'hangseng_visa_morning'], ['ชั่งเส็ง VISA บ่าย', 'hangseng_visa_afternoon'],
        ['ชั่งเส็งพิเศษ เช้า', 'hangseng_special_morning'], ['ชั่งเส็งพิเศษ บ่าย', 'hangseng_special_afternoon'],
        ['ฮั่งเส็งเช้า', 'hangseng_morning'], ['ฮั่งเส็ง เช้า', 'hangseng_morning'],
        ['ฮั่งเส็งบ่าย', 'hangseng_afternoon'], ['ฮั่งเส็ง บ่าย', 'hangseng_afternoon'],
        ['ชั่งเส็งเช้า', 'hangseng_morning'], ['ชั่งเส็ง เช้า', 'hangseng_morning'],
        ['ชั่งเส็งบ่าย', 'hangseng_afternoon'], ['ชั่งเส็ง บ่าย', 'hangseng_afternoon'],
        // ── นิคเคอิ ──
        ['นิคเคอิ VIP เช้า', 'nikkei_vip_morning'], ['นิคเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
        ['นิคเคอิ VISA เช้า', 'nikkei_visa_morning'], ['นิคเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
        ['นิคเคอิพิเศษ เช้า', 'nikkei_special_morning'], ['นิคเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
        ['นิเคอิ VIP เช้า', 'nikkei_vip_morning'], ['นิเคอิ VIP บ่าย', 'nikkei_vip_afternoon'],
        ['นิเคอิ VISA เช้า', 'nikkei_visa_morning'], ['นิเคอิ VISA บ่าย', 'nikkei_visa_afternoon'],
        ['นิเคอิพิเศษ เช้า', 'nikkei_special_morning'], ['นิเคอิพิเศษ บ่าย', 'nikkei_special_afternoon'],
        ['นิคเคอิเช้า', 'nikkei_morning'], ['นิคเคอิ เช้า', 'nikkei_morning'],
        ['นิคเคอิบ่าย', 'nikkei_afternoon'], ['นิคเคอิ บ่าย', 'nikkei_afternoon'],
        ['นิเคอิเช้า', 'nikkei_morning'], ['นิเคอิ เช้า', 'nikkei_morning'],
        ['นิเคอิบ่าย', 'nikkei_afternoon'], ['นิเคอิ บ่าย', 'nikkei_afternoon'],
        // ── จีน ──
        ['จีน VIP เช้า', 'china_vip_morning'], ['จีน VIP บ่าย', 'china_vip_afternoon'],
        ['จีน VISA เช้า', 'china_visa_morning'], ['จีน VISA บ่าย', 'china_visa_afternoon'],
        ['จีนพิเศษ เช้า', 'china_special_morning'], ['จีนพิเศษ บ่าย', 'china_special_afternoon'],
        ['จีนเช้า', 'china_morning'], ['จีน เช้า', 'china_morning'],
        ['จีนบ่าย', 'china_afternoon'], ['จีน บ่าย', 'china_afternoon'],
        // ── ดาวโจนส์ ──
        ['ดาวโจนส์พิเศษ', 'dowjones_special'], ['ดาวโจนส์ VISA', 'dowjones_visa'],
        ['ดาวโจนส์ VIP', 'dowjones_vip'], ['ดาวโจนส์สตาร์', 'dowjones_star'],
        ['ดาวโจนส์', 'dowjones'],
        // ── อื่นๆ (หุ้น) ──
        ['สิงคโปร์ VIP', 'singapore_vip'], ['สิงคโปร์พิเศษ', 'singapore_special'], ['สิงคโปร์', 'singapore'],
        ['ไต้หวัน VIP', 'taiwan_vip'], ['ไต้หวันพิเศษ', 'taiwan_special'], ['ไต้หวัน', 'taiwan'],
        ['เกาหลี VIP', 'korea_vip'], ['เกาหลีพิเศษ', 'korea_special'], ['เกาหลี', 'korea'],
        ['อังกฤษพิเศษ', 'english_special'], ['อังกฤษ VISA', 'english_visa'], ['อังกฤษ VIP', 'english_vip'], ['อังกฤษ', 'english'],
        ['เยอรมันพิเศษ', 'german_special'], ['เยอรมัน VISA', 'german_visa'], ['เยอรมัน VIP', 'german_vip'], ['เยอรมัน', 'german'],
        ['รัสเซียพิเศษ', 'russia_special'], ['รัสเซีย VISA', 'russia_visa'], ['รัสเซีย VIP', 'russia_vip'], ['รัสเซีย', 'russia'],
        ['อินเดีย', 'india'], ['เวียดนามพิเศษ เช้า', 'vietnam_special_morning'], ['เวียดนามพิเศษ บ่าย', 'vietnam_special_afternoon'],
        ['หุ้นไทยเย็น', 'stock_thai_evening'], ['หวยหุ้นไทย', 'stock_thai'],
        // ── ฮานอย ──
        ['ฮานอยเฉพาะกิจ', 'hanoi_specific'], ['ฮานอยสามัคคี', 'hanoi_samakkhi'], ['ฮานอยกาชาด', 'hanoi_redcross'],
        ['ฮานอยอาเซียน', 'hanoi_asean'], ['ฮานอยพิเศษ', 'hanoi_special'],
        ['สามอ่อยพัฒนา', 'hanoi_pattana'], ['ฮานอยพัฒนา', 'hanoi_pattana'],
        ['ฮานอยสตาร์', 'hanoi_star'], ['ฮานอย Extra', 'hanoi_extra'], ['ฮานอย VISA', 'hanoi_visa'],
        ['ฮานอยเช้า', 'hanoi_morning'], ['ฮานอย VIP', 'hanoi_vip'], ['ฮานอยปกติ', 'hanoi_normal'],
        ['ฮานอยดึก', 'hanoi_late'], ['ฮานอยทีวี', 'hanoi_tv'], ['ฮานอย HD', 'hanoi_hd'], ['ฮานอย 4D', 'hanoi_4d'],
        ['เวียดนาม VIP', 'vietnam_vip'], ['เวียดนามปกติ', 'vietnam_normal'],
        // ── ลาว ──
        ['ลาวพัฒนาเช้า VIP', 'lao_pattana_morning_vip'], ['หลวงพระบาง VISA', 'lao_luangprabang_visa'],
        ['เวียงจันทน์ VISA', 'lao_vientiane_visa'], ['ลาวพิเศษรอบเที่ยง', 'lao_special_noon'],
        ['สาละวัน VISA', 'lao_salavan_visa'], ['ลาวสามัคคี VIP', 'lao_union_vip'], ['ลาวสตาร์ VIP', 'lao_star_vip'],
        ['ลาวนครหลวง', 'lao_nakhonluang'], ['ลาวพัฒนาเช้า', 'lao_pattana_morning'], ['ลาวพัฒนาเที่ยง', 'lao_pattana_noon'],
        ['ลาวรุ่งเรือง', 'lao_rungruang'], ['ลาวสันติภาพ', 'lao_santipap'], ['ลาวก้าวหน้า', 'lao_kaona'],
        ['ลาวพรีเมี่ยม', 'lao_premium'], ['ลาวมั่งคั่ง', 'lao_mungkang'], ['ลาวประตูชัย', 'lao_patuxay'],
        ['ลาวกาชาด', 'lao_redcross'], ['ลาวมั่นคง', 'lao_munkong'], ['ลาวร่ำรวย', 'lao_rumruay'],
        ['ลาวสบายดี', 'lao_sabaidee'], ['ประชาชนลาว', 'lao_citizen'], ['ลาวอาเซียน', 'lao_asean'],
        ['ลาวสามัคคี', 'lao_union'], ['ลาวไอยรา', 'lao_iyara'], ['ลาวซูเปอร์', 'lao_super'],
        ['ลาวพิเศษ', 'lao_special'], ['ลาวพัฒนา', 'lao_pattana'], ['ลาวเจริญ', 'lao_charoen'],
        ['ลาวมงคล', 'lao_mongkol'], ['ลาว Extra', 'lao_extra'], ['ลาวนิยม', 'lao_niyom'],
        ['ลาวสตาร์', 'lao_star'], ['ลาวเช้า', 'lao_morning'], ['ลาว VISA', 'lao_visa'],
        ['ลาวพลัส', 'lao_plus'], ['ลาว VIP', 'lao_vip'], ['ลาวทีวี', 'lao_tv'], ['ลาว HD', 'lao_hd'],
        // ── แม่โขง ──
        ['แม่โขงพิเศษ', 'mekong_special'], ['แม่โขงพัฒนา', 'mekong_pattana'], ['แม่โขงทูเดย์', 'mekong_today'],
        ['แม่โขงปกติ', 'mekong_normal'], ['แม่โขงเมก้า', 'mekong_mega'], ['แม่โขงสตาร์', 'mekong_star'],
        ['แม่โขงโกลด์', 'mekong_gold'], ['แม่โขงไนท์', 'mekong_night'], ['แม่โขงพลัส', 'mekong_plus'],
        ['แม่โขง VIP', 'mekong_vip'], ['แม่โขง HD', 'mekong_hd'],
        // ── อื่นๆ ──
        ['ฮ่องกง VISA', 'hongkong_visa'], ['สลากกินแบ่งรัฐบาล', 'thai_glo'], ['หวยรัฐบาล', 'thai_glo'],
        ['มาเลย์', 'malay'], ['ยูโร', 'euro'],
    ];

    function suggestSlug(name: string): string {
        for (const [pattern, slug] of SLUG_MAPPING) {
            if (name.includes(pattern)) return slug;
        }
        return "";
    }

    // Initialize editing slugs from lotteries — ใช้เฉพาะค่าจาก DB เท่านั้น
    // ❗ ไม่ auto-suggest จาก suggestSlug() อีก เพราะถ้าผู้ใช้ลบ mapping ออก
    //    แล้วรีเฟรชหน้า จะถูก auto-fill กลับมาเหมือนเดิม
    //    ให้ใช้ปุ่ม "Auto-Map ทั้งหมด" แทนถ้าต้องการ auto-suggest
    useEffect(() => {
        if (allLotteries && Array.isArray(allLotteries)) {
            const blockedSlugMap: Record<string, string> = {};
            for (const lottery of allLotteries) {
                // ใช้เฉพาะค่าจาก DB — ถ้า null/undefined ให้เป็น "" (ยังไม่แมป)
                blockedSlugMap[lottery.id] = lottery.blockedApiSlug || "";
            }
            setEditingBlockedSlugs(blockedSlugMap);
        }
    }, [allLotteries]);

    // Save blocked API config mutation
    const blockedConfigMutation = useMutation({
        mutationFn: async (values: BlockedApiConfigFormValues) => {
            const res = await apiRequest("POST", "/api/blocked-api/settings", values);
            return res.json();
        },
        onSuccess: () => {
            toast({ title: "บันทึกสำเร็จ", description: "ตั้งค่า API เลขปิดรับเรียบร้อยแล้ว" });
            queryClient.invalidateQueries({ queryKey: ["/api/blocked-api/settings"] });
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    // Save blocked slug mutation
    const blockedSlugMutation = useMutation({
        mutationFn: async ({ lotteryId, slug }: { lotteryId: string; slug: string }) => {
            const res = await apiRequest("PATCH", `/api/lotteries/${lotteryId}/blocked-api-slug`, { blockedApiSlug: slug });
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    // Quick toggle enable/disable
    const toggleMutation = useMutation({
        mutationFn: async (enabled: boolean) => {
            const res = await apiRequest("POST", "/api/blocked-api/settings", {
                blockedApiBaseUrl: blockedApiSettings?.blockedApiBaseUrl || "",
                blockedApiKey: blockedApiSettings?.blockedApiKey || "",
                blockedApiEnabled: enabled,
            });
            return res.json();
        },
        onSuccess: (_, enabled) => {
            toast({
                title: enabled ? "✅ เปิดระบบดึงเลขปิดรับ" : "⏹ ปิดระบบดึงเลขปิดรับ",
                description: enabled
                    ? "ระบบจะเริ่มดึงเลขปิดรับอัตโนมัติ (ตั้งแต่ 05:40)"
                    : "ระบบหยุดดึงเลขปิดรับอัตโนมัติแล้ว",
            });
            queryClient.invalidateQueries({ queryKey: ["/api/blocked-api/settings"] });
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    // Test Blocked API connection
    const handleTestBlockedConnection = async () => {
        setIsBlockedTesting(true);
        setBlockedTestResult(null);
        try {
            const res = await apiRequest("GET", "/api/blocked-api/types");
            const data = await res.json();
            setBlockedTestResult({
                success: true,
                message: `เชื่อมต่อสำเร็จ — พบ ${data.apiTypes?.length || 0} หวยจาก API`,
                count: data.apiTypes?.length || 0,
            });
        } catch (error: any) {
            setBlockedTestResult({ success: false, message: error.message || "ไม่สามารถเชื่อมต่อได้" });
        } finally {
            setIsBlockedTesting(false);
        }
    };

    // Manual fetch all blocked numbers
    const handleFetchAllBlocked = async () => {
        setIsFetchingAllBlocked(true);
        try {
            const res = await apiRequest("POST", "/api/blocked-api/fetch-all");
            const data = await res.json();
            const added = data.results?.reduce((sum: number, r: any) => sum + (r.added || 0), 0) || 0;
            const deleted = data.results?.reduce((sum: number, r: any) => sum + (r.deleted || 0), 0) || 0;
            const errors = data.results?.filter((r: any) => r.error).length || 0;
            toast({
                title: "ดึงเลขปิดรับสำเร็จ",
                description: `ดึง ${data.total} หวย — เพิ่ม ${added} เลข, ลบ ${deleted} เลข${errors > 0 ? ` (${errors} หวยมีข้อผิดพลาด)` : ""}`,
            });
        } catch (error: any) {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        } finally {
            setIsFetchingAllBlocked(false);
        }
    };

    // Auto-map all blocked API slugs
    const handleAutoMap = async () => {
        setIsAutoMapping(true);
        setAutoMapResult(null);
        try {
            const res = await apiRequest("POST", "/api/blocked-api/auto-map");
            const data = await res.json();
            setAutoMapResult({ mapped: data.mapped, alreadyDone: data.alreadyDone, skipped: data.skipped, total: data.total });
            
            // Refresh lotteries to update slug inputs
            queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
            
            toast({
                title: `✅ Auto-Map เสร็จสิ้น`,
                description: `แมปใหม่ ${data.mapped} · แมปแล้ว ${data.alreadyDone} · ไม่พบ ${data.skipped}`,
            });
        } catch (error: any) {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        } finally {
            setIsAutoMapping(false);
        }
    };

    function onBlockedSubmit(data: BlockedApiConfigFormValues) {
        blockedConfigMutation.mutate(data);
    }

    // Save all blocked slugs at once
    const handleSaveAllBlockedSlugs = async () => {
        if (!allLotteries) return;
        let saved = 0;
        for (const lottery of allLotteries) {
            const newSlug = editingBlockedSlugs[lottery.id] || "";
            const oldSlug = lottery.blockedApiSlug || "";
            if (newSlug !== oldSlug) {
                await blockedSlugMutation.mutateAsync({ lotteryId: lottery.id, slug: newSlug });
                saved++;
            }
        }
        if (saved > 0) {
            toast({ title: "บันทึกสำเร็จ", description: `อัปเดต mapping เลขปิดรับ ${saved} รายการ` });
        } else {
            toast({ title: "ไม่มีการเปลี่ยนแปลง", description: "ไม่มี mapping ที่ถูกแก้ไข" });
        }
    };

    // Filter lotteries for blocked mapping
    const filteredBlockedLotteries = (allLotteries || []).filter((l: any) => {
        if (!blockedSlugFilter) return true;
        const q = blockedSlugFilter.toLowerCase();
        return l.name?.toLowerCase().includes(q) ||
            l.blockedApiSlug?.toLowerCase().includes(q) ||
            editingBlockedSlugs[l.id]?.toLowerCase().includes(q);
    });

    const isEnabled = blockedApiSettings?.blockedApiEnabled || false;

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="container mx-auto p-6 max-w-5xl space-y-8">
            <SettingsNavHeader />
            {/* Header with Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
                        <Ban className="h-8 w-8 text-red-500" />
                        API เลขปิดรับ
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        ดึงเลขปิดรับอัตโนมัติจาก API ภายนอก — ระบบจะดึงถี่ขึ้นเมื่อหวยใกล้เวลาปิด
                    </p>
                </div>

                {/* Big Toggle Button */}
                <Button
                    size="lg"
                    variant={isEnabled ? "destructive" : "default"}
                    className={`min-w-[180px] h-14 text-base font-bold gap-3 shadow-lg transition-all ${
                        isEnabled
                            ? "bg-red-600 hover:bg-red-700 text-white shadow-red-500/30"
                            : "bg-green-600 hover:bg-green-700 text-white shadow-green-500/30"
                    }`}
                    disabled={toggleMutation.isPending}
                    onClick={() => toggleMutation.mutate(!isEnabled)}
                >
                    {toggleMutation.isPending ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                    ) : isEnabled ? (
                        <PowerOff className="h-5 w-5" />
                    ) : (
                        <Power className="h-5 w-5" />
                    )}
                    {isEnabled ? "ปิดระบบ" : "เปิดระบบ"}
                </Button>
            </div>

            {/* Status Banner */}
            <div className={`flex items-center gap-3 p-4 rounded-xl border-2 ${
                isEnabled
                    ? "bg-green-50 border-green-300 dark:bg-green-950/30 dark:border-green-700"
                    : "bg-gray-50 border-gray-300 dark:bg-gray-900/30 dark:border-gray-700"
            }`}>
                <div className={`w-3 h-3 rounded-full ${isEnabled ? "bg-green-500 animate-pulse" : "bg-gray-400"}`} />
                <div>
                    <p className={`font-semibold ${isEnabled ? "text-green-800 dark:text-green-300" : "text-gray-600 dark:text-gray-400"}`}>
                        {isEnabled ? "🟢 ระบบกำลังทำงาน" : "⏹ ระบบปิดอยู่"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {isEnabled
                            ? "ดึงเลขปิดรับทุก 15 นาที · หวยใกล้ปิด ≤30 นาที → ทุก 2 นาที · เริ่ม 05:40 ทุกวัน"
                            : "กดปุ่ม \"เปิดระบบ\" เพื่อเริ่มดึงเลขปิดรับอัตโนมัติ"}
                    </p>
                </div>
            </div>

            {/* Blocked API Configuration Card */}
            <Card className="border-red-200 dark:border-red-800">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300">
                        <Globe className="h-5 w-5" /> ตั้งค่า API Connection
                    </CardTitle>
                    <CardDescription>กรอก API URL และ API Key สำหรับเชื่อมต่อระบบเลขปิดรับ</CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...blockedForm}>
                        <form onSubmit={blockedForm.handleSubmit(onBlockedSubmit)} className="space-y-6">
                            <div className="grid gap-4">
                                <FormField control={blockedForm.control} name="blockedApiBaseUrl" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="flex items-center gap-2"><Globe className="h-4 w-4" /> API Base URL</FormLabel>
                                        <FormControl><Input placeholder="https://blocked-api.example.com" {...field} /></FormControl>
                                        <FormDescription>URL หลักของ API เลขปิดรับ</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={blockedForm.control} name="blockedApiKey" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="flex items-center gap-2"><Key className="h-4 w-4" /> API Key</FormLabel>
                                        <FormControl><Input placeholder="sk_xxxxxxxxxxxx" {...field} type="password" /></FormControl>
                                        <FormDescription>API Key สำหรับเลขปิดรับ — ต้องเป็น Key ที่ขึ้นต้นด้วย <code className="text-xs bg-muted px-1 rounded">sk_</code> (ส่งผ่าน header <code className="text-xs bg-muted px-1 rounded">x-api-key</code>)</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                            <div className="flex justify-end">
                                <Button type="submit" disabled={blockedConfigMutation.isPending} className="w-full md:w-auto">
                                    {blockedConfigMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    <Save className="mr-2 h-4 w-4" /> บันทึกการตั้งค่า
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            {/* Test Connection & Manual Fetch */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card className="border-blue-200 dark:border-blue-800">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-blue-700 dark:text-blue-300 text-base">
                            <Plug className="h-5 w-5" /> ทดสอบเชื่อมต่อ
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <Button variant="outline" className="w-full border-blue-300 hover:bg-blue-50 dark:border-blue-700 dark:hover:bg-blue-950/50 text-blue-700 dark:text-blue-300" onClick={handleTestBlockedConnection} disabled={isBlockedTesting}>
                            {isBlockedTesting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plug className="mr-2 h-4 w-4" />}
                            ทดสอบ API Connection
                        </Button>
                        {blockedTestResult && (
                            <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${blockedTestResult.success ? "bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-300" : "bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-300"}`}>
                                {blockedTestResult.success ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                                <div>
                                    <div className="font-medium">{blockedTestResult.success ? "เชื่อมต่อสำเร็จ" : "เชื่อมต่อล้มเหลว"}</div>
                                    <div className="text-xs opacity-80">{blockedTestResult.message}</div>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
                <Card className="border-red-200 dark:border-red-800">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300 text-base">
                            <Download className="h-5 w-5" /> ดึงเลขปิดรับตอนนี้
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Button variant="outline" className="w-full border-red-300 hover:bg-red-50 dark:border-red-700 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300" onClick={handleFetchAllBlocked} disabled={isFetchingAllBlocked}>
                            {isFetchingAllBlocked ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                            ดึงเลขปิดรับทุกหวย
                        </Button>
                        <p className="text-xs text-muted-foreground mt-2">ดึงเลขปิดรับล่าสุดจาก API ทุกหวยที่มี mapping ทันที</p>
                    </CardContent>
                </Card>
            </div>

            {/* Blocked Lottery Slug Mapping */}
            <Card className="border-red-200 dark:border-red-800">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300">
                        <ArrowDownUp className="h-5 w-5" /> Mapping เลขปิดรับ
                    </CardTitle>
                    <CardDescription>
                        แมปชื่อหวยภายในกับ <code className="text-xs bg-muted px-1 rounded">lottery_type</code> ของ API เลขปิดรับ
                        (เช่น <code className="text-xs bg-muted px-1 rounded">hangseng_vip_morning</code>, <code className="text-xs bg-muted px-1 rounded">lao_star_vip</code>)
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="ค้นหาชื่อหวย..." value={blockedSlugFilter} onChange={(e) => setBlockedSlugFilter(e.target.value)} className="pl-9" />
                    </div>
                    {lotteriesLoading ? (
                        <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
                    ) : (
                        <div className="rounded-lg border overflow-hidden">
                            <div className="max-h-[500px] overflow-y-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-muted/50 sticky top-0">
                                        <tr>
                                            <th className="text-left p-3 font-medium">ชื่อหวย (ภายใน)</th>
                                            <th className="text-left p-3 font-medium">API Slug เลขปิดรับ</th>
                                            <th className="text-center p-3 font-medium w-20">สถานะ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {filteredBlockedLotteries.map((lottery: any) => (
                                            <tr key={lottery.id} className="hover:bg-muted/30 transition-colors">
                                                <td className="p-3">
                                                    <div className="font-medium">{lottery.name}</div>
                                                    <div className="text-xs text-muted-foreground">ปิดรับ: {lottery.closeTime}</div>
                                                </td>
                                                <td className="p-3">
                                                    <Input value={editingBlockedSlugs[lottery.id] || ""} onChange={(e) => setEditingBlockedSlugs(prev => ({ ...prev, [lottery.id]: e.target.value }))} placeholder="เช่น hangseng_vip_morning" className="h-8 text-sm font-mono" />
                                                </td>
                                                <td className="p-3 text-center">
                                                    {editingBlockedSlugs[lottery.id] ? (
                                                        <Badge variant="default" className="bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 text-xs">แมปแล้ว</Badge>
                                                    ) : (
                                                        <Badge variant="secondary" className="text-xs">ยังไม่แมป</Badge>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {filteredBlockedLotteries.length === 0 && (
                                            <tr><td colSpan={3} className="p-8 text-center text-muted-foreground">ไม่พบหวยที่ตรงกับการค้นหา</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    {/* Auto-Map Result */}
                    {autoMapResult && (
                        <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-300 text-sm">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>แมปใหม่ <strong>{autoMapResult.mapped}</strong> · แมปแล้ว <strong>{autoMapResult.alreadyDone}</strong> · ไม่พบ <strong>{autoMapResult.skipped}</strong> / ทั้งหมด {autoMapResult.total}</span>
                        </div>
                    )}
                    <div className="flex justify-between items-center gap-3">
                        <div className="flex items-center gap-3">
                            <p className="text-xs text-muted-foreground">แมปแล้ว {Object.values(editingBlockedSlugs).filter(Boolean).length} / {(allLotteries || []).length} หวย</p>
                            <Button size="sm" variant="outline" onClick={handleAutoMap} disabled={isAutoMapping} className="border-purple-300 text-purple-700 hover:bg-purple-50 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-950/50">
                                {isAutoMapping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                                Auto-Map ทั้งหมด
                            </Button>
                        </div>
                        <Button onClick={handleSaveAllBlockedSlugs} disabled={blockedSlugMutation.isPending} className="bg-red-600 hover:bg-red-700 text-white">
                            {blockedSlugMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            <Save className="mr-2 h-4 w-4" /> บันทึก Mapping
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Instructions */}
            <Card>
                <CardHeader>
                    <CardTitle>วิธีใช้งาน</CardTitle>
                    <CardDescription>ขั้นตอนการตั้งค่า API เลขปิดรับ</CardDescription>
                </CardHeader>
                <CardContent>
                    <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                        <li>กรอก <strong>URL</strong> และ <strong>Key</strong> ของ API เลขปิดรับ → กด <strong>บันทึก</strong></li>
                        <li>กด <strong>ทดสอบ API Connection</strong> เพื่อยืนยัน</li>
                        <li>แมปหวยในส่วน <strong>Mapping เลขปิดรับ</strong> (ใช้ slug จาก API เช่น <code className="text-xs bg-muted px-1 rounded">hangseng_vip_morning</code>)</li>
                        <li>กดปุ่ม <strong className="text-green-600">เปิดระบบ</strong> ด้านบน</li>
                        <li>ระบบจะดึงเลขปิดรับอัตโนมัติตั้งแต่ <strong>05:40</strong> ทุกวัน — หวยใกล้ปิดจะดึงถี่ทุก 2 นาที</li>
                        <li>Admin สามารถกดปุ่ม <strong>🌐 ดึงเลขปิดรับ (API)</strong> ในหน้า "หวยวันนี้" เพื่อดึงทันที</li>
                    </ol>
                </CardContent>
            </Card>
        </div>
    );
}
