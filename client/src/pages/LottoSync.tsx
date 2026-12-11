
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
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Save, Plug, RefreshCw, Globe, Key, Search, CheckCircle2, XCircle, ArrowDownUp } from "lucide-react";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";

// Schema for API Configuration
const apiConfigSchema = z.object({
    lottoApiBaseUrl: z.string().optional(),
    lottoApiKey: z.string().optional(),
    lottoSyncEnabled: z.boolean().default(true),
});

type ApiConfigFormValues = z.infer<typeof apiConfigSchema>;

export default function LottoSync() {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [testResult, setTestResult] = useState<{ success: boolean; message: string; quota?: number } | null>(null);
    const [isTesting, setIsTesting] = useState(false);
    const [slugFilter, setSlugFilter] = useState("");
    const [editingSlugs, setEditingSlugs] = useState<Record<string, string>>({});

    // Fetch current settings
    const { data: settings, isLoading } = useQuery({
        queryKey: ["/api/site-settings"],
        queryFn: async () => {
            const res = await apiRequest("GET", "/api/site-settings");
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

    const form = useForm<ApiConfigFormValues>({
        resolver: zodResolver(apiConfigSchema),
        defaultValues: {
            lottoApiBaseUrl: "",
            lottoApiKey: "",
            lottoSyncEnabled: true,
        },
    });

    // Update form values when settings are loaded
    useEffect(() => {
        if (settings) {
            form.reset({
                lottoApiBaseUrl: settings.lottoApiBaseUrl || "",
                lottoApiKey: settings.lottoApiKey || "",
                lottoSyncEnabled: settings.lottoSyncEnabled ?? true,
            });
        }
    }, [settings, form]);

    // Initialize editing slugs from lotteries
    useEffect(() => {
        if (allLotteries && Array.isArray(allLotteries)) {
            const slugMap: Record<string, string> = {};
            for (const lottery of allLotteries) {
                slugMap[lottery.id] = lottery.externalSlug || "";
            }
            setEditingSlugs(slugMap);
        }
    }, [allLotteries]);

    // Save API config mutation
    const configMutation = useMutation({
        mutationFn: async (values: ApiConfigFormValues) => {
            const res = await apiRequest("PATCH", "/api/site-settings", values);
            return res.json();
        },
        onSuccess: () => {
            toast({
                title: "บันทึกสำเร็จ",
                description: "ตั้งค่า API ผลหวยเรียบร้อยแล้ว",
            });
            queryClient.invalidateQueries({ queryKey: ["/api/site-settings"] });
        },
        onError: (error: Error) => {
            toast({
                title: "เกิดข้อผิดพลาด",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    // Save slug mutation
    const slugMutation = useMutation({
        mutationFn: async ({ lotteryId, slug }: { lotteryId: string; slug: string }) => {
            const res = await apiRequest("PATCH", `/api/lotteries/${lotteryId}/slug`, { externalSlug: slug });
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
        },
        onError: (error: Error) => {
            toast({
                title: "เกิดข้อผิดพลาด",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    // Test API connection
    const handleTestConnection = async () => {
        setIsTesting(true);
        setTestResult(null);
        try {
            const res = await apiRequest("POST", "/api/lotto-api/test");
            const data = await res.json();
            setTestResult(data);
        } catch (error: any) {
            setTestResult({ success: false, message: error.message || "ไม่สามารถเชื่อมต่อได้" });
        } finally {
            setIsTesting(false);
        }
    };

    // Sync results manually
    const syncMutation = useMutation({
        mutationFn: async () => {
            const res = await apiRequest("POST", "/api/lotto-api/sync");
            return res.json();
        },
        onSuccess: (data) => {
            toast({
                title: "✅ ดึงผลหวยสำเร็จ",
                description: `ผลหวย ${data.synced || 0} รายการ ถูกอัปเดตแล้ว`,
                className: "bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800",
            });
            queryClient.invalidateQueries({ queryKey: ["/api/lotteries"] });
        },
        onError: (error: Error) => {
            toast({
                title: "ดึงผลหวยไม่สำเร็จ",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    function onSubmit(data: ApiConfigFormValues) {
        configMutation.mutate(data);
    }

    // Save all slugs at once
    const handleSaveAllSlugs = async () => {
        if (!allLotteries) return;
        let saved = 0;
        for (const lottery of allLotteries) {
            const newSlug = editingSlugs[lottery.id] || "";
            const oldSlug = lottery.externalSlug || "";
            if (newSlug !== oldSlug) {
                await slugMutation.mutateAsync({ lotteryId: lottery.id, slug: newSlug });
                saved++;
            }
        }
        if (saved > 0) {
            toast({ title: "บันทึกสำเร็จ", description: `อัปเดต mapping ${saved} รายการ` });
        } else {
            toast({ title: "ไม่มีการเปลี่ยนแปลง", description: "ไม่มี mapping ที่ถูกแก้ไข" });
        }
    };

    // Filter lotteries
    const filteredLotteries = (allLotteries || []).filter((l: any) => {
        if (!slugFilter) return true;
        const q = slugFilter.toLowerCase();
        return l.name?.toLowerCase().includes(q) ||
            l.externalSlug?.toLowerCase().includes(q) ||
            editingSlugs[l.id]?.toLowerCase().includes(q);
    });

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
            <div>
                <h1 className="text-3xl font-bold tracking-tight">API ผลหวย</h1>
                <p className="text-muted-foreground mt-2">
                    ตั้งค่าการดึงผลหวยอัตโนมัติจาก API ภายนอก
                </p>
            </div>

            {/* API Configuration Card */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Globe className="h-5 w-5" /> ตั้งค่า API Connection
                    </CardTitle>
                    <CardDescription>
                        กรอก API URL และ API Key สำหรับเชื่อมต่อระบบผลหวย
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

                            <FormField
                                control={form.control}
                                name="lottoSyncEnabled"
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 shadow-sm">
                                        <div className="space-y-0.5">
                                            <FormLabel className="text-base">เปิดใช้งานระบบดึงผลอัตโนมัติ</FormLabel>
                                            <FormDescription>
                                                เปิด/ปิด ระบบดึงผลหวยจาก API
                                            </FormDescription>
                                        </div>
                                        <FormControl>
                                            <Switch
                                                checked={field.value}
                                                onCheckedChange={field.onChange}
                                            />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />

                            <div className="grid gap-4">
                                <FormField
                                    control={form.control}
                                    name="lottoApiBaseUrl"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="flex items-center gap-2">
                                                <Globe className="h-4 w-4" /> API Base URL
                                            </FormLabel>
                                            <FormControl>
                                                <Input placeholder="https://api.example.com/api/v1" {...field} />
                                            </FormControl>
                                            <FormDescription>
                                                URL หลักของ API เช่น https://lotto-api.example.com/api/v1
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={form.control}
                                    name="lottoApiKey"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="flex items-center gap-2">
                                                <Key className="h-4 w-4" /> API Key
                                            </FormLabel>
                                            <FormControl>
                                                <Input placeholder="lk_xxxxxxxxxxxx" {...field} type="password" />
                                            </FormControl>
                                            <FormDescription>
                                                API Key สำหรับ authentication (ส่งผ่าน header <code className="text-xs bg-muted px-1 rounded">x-api-key</code>)
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <div className="flex justify-end gap-4">
                                <Button
                                    type="submit"
                                    disabled={configMutation.isPending}
                                    className="w-full md:w-auto"
                                >
                                    {configMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    <Save className="mr-2 h-4 w-4" />
                                    บันทึกการตั้งค่า
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            {/* Test Connection & Manual Sync */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card className="border-blue-200 dark:border-blue-800">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-blue-700 dark:text-blue-300 text-base">
                            <Plug className="h-5 w-5" /> ทดสอบเชื่อมต่อ
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <Button
                            variant="outline"
                            className="w-full border-blue-300 hover:bg-blue-50 dark:border-blue-700 dark:hover:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                            onClick={handleTestConnection}
                            disabled={isTesting}
                        >
                            {isTesting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plug className="mr-2 h-4 w-4" />}
                            ทดสอบ API Connection
                        </Button>
                        {testResult && (
                            <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${testResult.success
                                ? "bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-300"
                                : "bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-300"
                                }`}>
                                {testResult.success ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                                <div>
                                    <div className="font-medium">{testResult.success ? "เชื่อมต่อสำเร็จ" : "เชื่อมต่อล้มเหลว"}</div>
                                    <div className="text-xs opacity-80">{testResult.message}</div>
                                    {testResult.quota !== undefined && (
                                        <div className="text-xs mt-1">Quota คงเหลือ: <strong>{testResult.quota}</strong></div>
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-orange-200 dark:border-orange-800">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-orange-700 dark:text-orange-300 text-base">
                            <RefreshCw className="h-5 w-5" /> ดึงผลหวยตอนนี้
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Button
                            variant="outline"
                            className="w-full border-orange-300 hover:bg-orange-50 dark:border-orange-700 dark:hover:bg-orange-950/50 text-orange-700 dark:text-orange-300"
                            onClick={() => syncMutation.mutate()}
                            disabled={syncMutation.isPending}
                        >
                            {syncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                            Sync ผลหวยล่าสุด
                        </Button>
                        <p className="text-xs text-muted-foreground mt-2">
                            ดึงผลหวยล่าสุดจาก API ทันที (เฉพาะหวยที่มี mapping)
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Lottery Slug Mapping */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ArrowDownUp className="h-5 w-5" /> Lottery Mapping
                    </CardTitle>
                    <CardDescription>
                        แมปชื่อหวยภายในกับ <code className="text-xs bg-muted px-1 rounded">lottery_type</code> ของ API ภายนอก
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="ค้นหาชื่อหวย..."
                            value={slugFilter}
                            onChange={(e) => setSlugFilter(e.target.value)}
                            className="pl-9"
                        />
                    </div>

                    {/* Table */}
                    {lotteriesLoading ? (
                        <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
                    ) : (
                        <div className="rounded-lg border overflow-hidden">
                            <div className="max-h-[400px] overflow-y-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-muted/50 sticky top-0">
                                        <tr>
                                            <th className="text-left p-3 font-medium">ชื่อหวย (ภายใน)</th>
                                            <th className="text-left p-3 font-medium">API Slug (lottery_type)</th>
                                            <th className="text-center p-3 font-medium w-20">สถานะ</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {filteredLotteries.map((lottery: any) => (
                                            <tr key={lottery.id} className="hover:bg-muted/30 transition-colors">
                                                <td className="p-3">
                                                    <div className="font-medium">{lottery.name}</div>
                                                    <div className="text-xs text-muted-foreground">{lottery.groupName || ""}</div>
                                                </td>
                                                <td className="p-3">
                                                    <Input
                                                        value={editingSlugs[lottery.id] || ""}
                                                        onChange={(e) => setEditingSlugs(prev => ({ ...prev, [lottery.id]: e.target.value }))}
                                                        placeholder="เช่น hanoi_special"
                                                        className="h-8 text-sm font-mono"
                                                    />
                                                </td>
                                                <td className="p-3 text-center">
                                                    {editingSlugs[lottery.id] ? (
                                                        <Badge variant="default" className="bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 text-xs">
                                                            แมปแล้ว
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="secondary" className="text-xs">
                                                            ยังไม่แมป
                                                        </Badge>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {filteredLotteries.length === 0 && (
                                            <tr>
                                                <td colSpan={3} className="p-8 text-center text-muted-foreground">
                                                    ไม่พบหวยที่ตรงกับการค้นหา
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-between items-center">
                        <p className="text-xs text-muted-foreground">
                            แมปแล้ว {Object.values(editingSlugs).filter(Boolean).length} / {(allLotteries || []).length} หวย
                        </p>
                        <Button onClick={handleSaveAllSlugs} disabled={slugMutation.isPending}>
                            {slugMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            <Save className="mr-2 h-4 w-4" />
                            บันทึก Mapping ทั้งหมด
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Instructions */}
            <Card>
                <CardHeader>
                    <CardTitle>วิธีใช้งาน</CardTitle>
                    <CardDescription>ขั้นตอนการตั้งค่า API ผลหวย</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
                        <li>กรอก <strong>API Base URL</strong> ของเซิร์ฟเวอร์ผลหวย</li>
                        <li>กรอก <strong>API Key</strong> ที่ได้รับ (ขึ้นต้นด้วย <code className="text-xs bg-muted px-1 rounded">lk_</code>)</li>
                        <li>กด <strong>บันทึกการตั้งค่า</strong></li>
                        <li>กด <strong>ทดสอบ API Connection</strong> เพื่อยืนยันว่าเชื่อมต่อได้</li>
                        <li>ไปที่ <strong>Lottery Mapping</strong> — แมป <code className="text-xs bg-muted px-1 rounded">lottery_type</code> ของ API กับชื่อหวยในระบบ</li>
                        <li>กดปุ่ม <strong>Sync ผลหวยล่าสุด</strong> หรือรอระบบดึงอัตโนมัติ</li>
                    </ol>
                </CardContent>
            </Card>
        </div>
    );
}
