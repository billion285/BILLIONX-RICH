import { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    CardFooter,
} from "@/components/ui/card";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { TemplateSelector, getEffectiveTemplateOverrides } from "@/components/TemplateSelector";
import {
    USER_LEVELS,
    type UserLevel,
    type Lottery,
    type UserLotterySettings,
    canCreateLevel,
    type RateTemplate,
    USER_LEVEL_NAMES
} from "@shared/schema";

// --- Schemas & Types ---

const createMemberSchema = z.object({
    username: z.string()
        .trim()
        .min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร")
        .max(50, "ชื่อผู้ใช้ต้องไม่เกิน 50 ตัวอักษร")
        .regex(/^[a-zA-Z0-9]+$/, "ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลขเท่านั้น"),
    password: z.string()
        .min(6, "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
        .max(100, "รหัสผ่านต้องไม่เกิน 100 ตัวอักษร"),
    name: z.string()
        .trim()
        .min(1, "กรุณากรอกชื่อ")
        .max(100, "ชื่อต้องไม่เกิน 100 ตัวอักษร"),
    level: z.enum(USER_LEVELS as unknown as [string, ...string[]]),
    sharePercent: z.string().refine((val) => {
        const cleaned = String(val ?? "0").replace(/,/g, "").trim();
        if (cleaned === "") return true;
        const num = parseFloat(cleaned);
        return !isNaN(num) && num >= 0 && num <= 100;
    }, "เปอร์เซ็นต์หุ้นต้องอยู่ระหว่าง 0-100"),
    credit: z.string().optional().refine((val) => {
        if (val === undefined || val === null || String(val).trim() === "") return true;
        const cleaned = String(val).replace(/,/g, "").trim();
        const num = Number(cleaned);
        return !isNaN(num) && isFinite(num) && num >= 0 && num <= 999999999999.99;
    }, "กรุณากรอกเครดิตเป็นตัวเลขที่ถูกต้อง (ไม่ติดลบ)"),
    isIndependent: z.boolean().optional(),
    allowedTemplateIds: z.array(z.string()).optional(),
    tel: z.string().max(20, "เบอร์โทรศัพท์ต้องไม่เกิน 20 ตัวอักษร").optional(),
    lineId: z.string().max(50, "ID Line ต้องไม่เกิน 50 ตัวอักษร").optional(),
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

export default function MemberCreate() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [, setLocation] = useLocation();
    const userLevel = (user?.level || "member") as UserLevel;

    // --- State ---
    const [step, setStep] = useState(1);
    const [memberFormData, setMemberFormData] = useState<z.infer<typeof createMemberSchema> | null>(null);

    // Rate Settings State
    const [allowedTemplates, setAllowedTemplates] = useState<Record<string, boolean>>({});
    const [templateOverrides, setTemplateOverrides] = useState<Record<string, any>>({});
    const [globalRateSetting, setGlobalRateSetting] = useState<LotteryRateSettings | null>(null);
    const [lotteryAccess, setLotteryAccess] = useState<Record<string, boolean>>({});

    // --- Queries ---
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

    const { data: uplineTemplates } = useQuery<any[]>({
        queryKey: [`/api/rate-templates/accessible`],
    });

    // --- Derived Data ---

    const availableLevels = USER_LEVELS.filter((level) =>
        canCreateLevel(userLevel, level as UserLevel) && level !== "superagent"
    );

    // FIX: For non-admin/partner, only show templates that were GRANTED by upline.
    // This prevents users from seeing templates they created themselves but were never granted.
    // Admin/Partner can see all templates (they own them).
    const templatesToShow = useMemo(() => {
        if (userLevel === 'admin' || userLevel === 'partner') {
            return rateTemplates || [];
        }
        // For everyone else: only show templates granted to them by upline
        return uplineTemplates || [];
    }, [userLevel, rateTemplates, uplineTemplates]);

    const myRates = useMemo<DefaultRates>(() => {
        if (userLevel === 'admin') return defaultRates || {
            payTop2: "90", payBottom2: "90", payTop3: "800", payToad3: "120", payRunTop: "3.2", payRunBottom: "4.2",
            commTop2: "0", commBottom2: "0", commTop3: "0", commToad3: "0", commRunTop: "0", commRunBottom: "0"
        };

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
        return defaultRates || {
            payTop2: "90", payBottom2: "90", payTop3: "800", payToad3: "120", payRunTop: "3.2", payRunBottom: "4.2",
            commTop2: "0", commBottom2: "0", commTop3: "0", commToad3: "0", commRunTop: "0", commRunBottom: "0"
        };
    }, [userLevel, defaultRates, myLotterySettings]);

    // --- Effects ---

    // FIX: Initialize allowedTemplates from templatesToShow (filtered by access level)
    // instead of rateTemplates (which may include non-granted templates)
    useEffect(() => {
        if (templatesToShow && templatesToShow.length > 0) {
            setAllowedTemplates(prev => {
                const next = { ...prev };
                let changed = false;
                templatesToShow.forEach((t: any) => {
                    if (next[t.id] === undefined) {
                        next[t.id] = true;
                        changed = true;
                    }
                });
                return changed ? next : prev;
            });
        }
    }, [templatesToShow]);

    // Initialize lottery access (default all true)
    useEffect(() => {
        if (lotteries && Object.keys(lotteryAccess).length === 0) {
            const initialAccess: Record<string, boolean> = {};
            lotteries.forEach(l => {
                initialAccess[l.id] = true;
            });
            setLotteryAccess(initialAccess);
        }
    }, [lotteries]);

    // --- Form Setup ---
    const createForm = useForm<z.infer<typeof createMemberSchema>>({
        resolver: zodResolver(createMemberSchema),
        defaultValues: {
            username: "",
            password: "",
            name: "",
            level: "member",
            sharePercent: "0",
            credit: "0",
            isIndependent: false,
            tel: "",
            lineId: "",
        },
    });

    // Watchers
    const username = createForm.watch("username");
    // Username Availability Check
    useEffect(() => {
        const checkUsername = async () => {
            if (username && username.length >= 3) {
                try {
                    const response = await fetch(`/api/check-username?username=${encodeURIComponent(username)}`, {
                        credentials: "include",
                    });
                    const data = await response.json();
                    if (!data.available) {
                        createForm.setError("username", {
                            type: "manual",
                            message: data.message || "ชื่อผู้ใช้นี้ซ้ำกับในระบบ",
                        });
                    } else {
                        createForm.clearErrors("username");
                    }
                } catch (error) {
                    console.error("Failed to check username availability", error);
                }
            }
        };

        const timeoutId = setTimeout(() => {
            checkUsername();
        }, 500);

        return () => clearTimeout(timeoutId);
    }, [username, createForm]);

    // --- Logic ---
    const [isCheckingStep1, setIsCheckingStep1] = useState(false);

    const handleStep1Submit = async (data: z.infer<typeof createMemberSchema>) => {
        if (isCheckingStep1) return;

        const cleanedUsername = data.username.trim();
        const cleanedCreditStr = String(data.credit ?? "0").replace(/,/g, "").trim();
        const normalizedCredit = cleanedCreditStr === "" || isNaN(Number(cleanedCreditStr)) || Number(cleanedCreditStr) < 0
            ? "0"
            : String(Number(cleanedCreditStr));
        const cleanedShareStr = String(data.sharePercent ?? "0").replace(/,/g, "").trim();
        const normalizedShare = data.level === "member" || cleanedShareStr === "" || isNaN(Number(cleanedShareStr)) || Number(cleanedShareStr) < 0
            ? "0"
            : String(Number(cleanedShareStr));

        const myShare = parseFloat(user?.sharePercent || "100");
        const givenShare = data.level === "member" ? 0 : parseFloat(normalizedShare);
        const myCredit = parseFloat(user?.credit || "0");
        const givenCredit = parseFloat(normalizedCredit);
        const isAdmin = userLevel === "admin";

        if (data.level !== "member" && !isAdmin && givenShare > myShare) {
            createForm.setError("sharePercent", {
                type: "manual",
                message: `ไม่สามารถให้หุ้นเกินที่คุณมี (${myShare.toFixed(2)}%)`,
            });
            return;
        }

        if (!isAdmin && givenCredit > myCredit) {
            createForm.setError("credit", {
                type: "manual",
                message: `ไม่สามารถให้เครดิตเกินที่คุณมี (${myCredit.toLocaleString('th-TH', { minimumFractionDigits: 2 })})`,
            });
            return;
        }

        setIsCheckingStep1(true);
        try {
            const response = await fetch(`/api/check-username?username=${encodeURIComponent(cleanedUsername)}`, {
                credentials: "include",
            });
            if (response.ok) {
                const checkData = await response.json();
                if (!checkData.available) {
                    createForm.setError("username", {
                        type: "manual",
                        message: checkData.message || "ชื่อผู้ใช้นี้ซ้ำกับในระบบ",
                    });
                    return;
                }
            }
        } catch (error) {
            console.error("Failed to check username availability on step 1 submit", error);
        } finally {
            setIsCheckingStep1(false);
        }

        const formData = {
            ...data,
            username: cleanedUsername,
            name: data.name.trim(),
            credit: normalizedCredit,
            sharePercent: normalizedShare,
            tel: data.tel?.trim() || "",
            lineId: data.lineId?.trim() || "",
        };

        setMemberFormData(formData);

        // Initialize global rates logic
        setGlobalRateSetting({
            lotteryId: "GLOBAL",
            payTop2: "0", payBottom2: "0", payTop3: "0", payToad3: "0",
            payRunTop: "0", payRunBottom: "0",
            commTop2: "0", commBottom2: "0", commTop3: "0", commToad3: "0",
            commRunTop: "0", commRunBottom: "0"
        });

        // Initialize defaults for Step 2
        setStep(2);
    };

    const createCompleteMutation = useMutation({
        mutationFn: async (data: any) => {
            return apiRequest("POST", "/api/members/complete", data);
        },
        onSuccess: () => {
            toast({ title: "สำเร็จ", description: "เพิ่มสมาชิกเรียบร้อยแล้ว" });
            queryClient.invalidateQueries({ queryKey: ["/api/members-with-risk"] });
            queryClient.invalidateQueries({ queryKey: ["/api/members"] });
            queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
            setLocation("/members"); // Redirect back to members list
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    const handleStep2Submit = () => {
        // Enforce Template Usage check only when templates are available to choose from
        if (templatesToShow && templatesToShow.length > 0) {
            const selectedTemplateCount = Object.values(allowedTemplates).filter(allowed => allowed).length;
            if (selectedTemplateCount === 0) {
                toast({
                    title: "กรุณาเลือก Template",
                    description: "ต้องเลือก Template อย่างน้อย 1 รายการสำหรับสมาชิก",
                    variant: "destructive"
                });
                return;
            }
        }

        // Normalize any empty/invalid overrides in Step 2 to "0"
        setTemplateOverrides(prev => {
            const next: Record<string, any> = {};
            for (const [tId, overrides] of Object.entries(prev)) {
                if (!overrides) continue;
                const cleanedObj: Record<string, string> = {};
                for (const [k, v] of Object.entries(overrides)) {
                    const str = String(v ?? "").replace(/,/g, "").trim();
                    const num = Number(str);
                    cleanedObj[k] = str === "" || isNaN(num) || !isFinite(num) || num < 0 ? "0" : String(num);
                }
                next[tId] = cleanedObj;
            }
            return next;
        });

        setStep(3); // Go to Access Control Step
    };

    const handleStep3Submit = () => {
        if (!memberFormData || !globalRateSetting || createCompleteMutation.isPending) return;

        // Construct accessibleTemplates payload
        const accessibleTemplates = Object.keys(allowedTemplates)
            .filter(id => allowedTemplates[id])
            .map(id => {
                const templateData = templatesToShow?.find((t: any) => t.id === id);
                const effectiveOverrides = templateData
                    ? getEffectiveTemplateOverrides(id, templateData, user?.level, uplineTemplates, myRates, templateOverrides[id] || {})
                    : (templateOverrides[id] || {});
                return {
                    templateId: id,
                    overrides: effectiveOverrides
                };
            });

        // Convert lotteryAccess record to array
        const accessList = Object.keys(lotteryAccess).map(id => ({
            lotteryId: id,
            isEnabled: lotteryAccess[id]
        }));

        createCompleteMutation.mutate({
            memberData: {
                ...memberFormData,
            },
            accessibleTemplates: accessibleTemplates,
            lotteryAccess: accessList // New field
        });
    };

    return (
        <div className="container mx-auto py-6 max-w-5xl space-y-6">
            <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" onClick={() => setLocation("/members")}>
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">เพิ่มสมาชิกใหม่</h1>
                    <p className="text-muted-foreground">
                        {step === 1 ? "ขั้นตอนที่ 1/3: ข้อมูลพื้นฐาน" :
                            step === 2 ? "ขั้นตอนที่ 2/3: ตั้งค่าเรทและค่าคอมมิชชั่น" :
                                "ขั้นตอนที่ 3/3: กำหนดสิทธิ์การเข้าถึงหวย"}
                    </p>
                </div>
            </div>

            <Card>
                <CardContent className="p-6">
                    {step === 1 ? (
                        <Form {...createForm}>
                            <form onSubmit={createForm.handleSubmit(handleStep1Submit)} className="space-y-6">
                                <div className="flex justify-end pb-6 border-b mb-6">
                                    <Button type="submit" size="lg" disabled={isCheckingStep1}>
                                        {isCheckingStep1 ? "กำลังตรวจสอบ..." : "ถัดไป"}
                                        <ArrowRight className="ml-2 h-4 w-4" />
                                    </Button>
                                </div>

                                {/* Row 1: Credentials */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField
                                        control={createForm.control}
                                        name="username"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>ชื่อผู้ใช้</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="ระบุชื่อผู้ใช้ (ภาษาอังกฤษ/ตัวเลข)" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={createForm.control}
                                        name="password"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>รหัสผ่าน</FormLabel>
                                                <FormControl>
                                                    <Input type="password" placeholder="ระบุรหัสผ่าน (อย่างน้อย 6 ตัวอักษร)" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                {/* Row 2: Name & Level */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField
                                        control={createForm.control}
                                        name="name"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>ชื่อ-นามสกุล</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="ระบุชื่อจริง" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={createForm.control}
                                        name="level"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>ระดับสมาชิก</FormLabel>
                                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="เลือกระดับสมาชิก" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {availableLevels.map((level) => (
                                                            <SelectItem key={level} value={level}>
                                                                {USER_LEVEL_NAMES[level] || level.toUpperCase()}
                                                            </SelectItem>

                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField
                                        control={createForm.control}
                                        name="tel"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>เบอร์โทรศัพท์ (ถ้ามี)</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="ระบุเบอร์โทรศัพท์" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={createForm.control}
                                        name="lineId"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>ID Line (ถ้ามี)</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="ระบุ ID Line" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                <Separator />

                                {/* Row 3: Credit & Share (If applicable) */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <FormField
                                        control={createForm.control}
                                        name="credit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>เครดิต</FormLabel>
                                                <FormControl>
                                                    <Input
                                                        type="number"
                                                        placeholder="0.00"
                                                        {...field}
                                                        onBlur={(e) => {
                                                            field.onBlur();
                                                            const trimmed = e.target.value.replace(/,/g, "").trim();
                                                            if (trimmed === "" || isNaN(Number(trimmed)) || Number(trimmed) < 0) {
                                                                field.onChange("0");
                                                            }
                                                        }}
                                                    />
                                                </FormControl>
                                                <div className="text-xs text-muted-foreground mt-1">
                                                    {userLevel === 'admin'
                                                        ? "ไม่จำกัด (Admin)"
                                                        : `คุณมีเครดิตคงเหลือ: ${(parseFloat(user?.credit || "0") - parseFloat(createForm.watch("credit") || "0")).toLocaleString()} (จาก ${parseFloat(user?.credit || "0").toLocaleString()})`
                                                    }
                                                </div>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    {createForm.watch("level") !== "member" && (
                                        <FormField
                                            control={createForm.control}
                                            name="sharePercent"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>ส่วนแบ่งหุ้น</FormLabel>
                                                    <Select
                                                        onValueChange={field.onChange}
                                                        defaultValue={field.value}
                                                        disabled={false}
                                                    >
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="เลือกส่วนแบ่งหุ้น" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent className="max-h-[300px]">
                                                            {Array.from({ length: Math.floor(userLevel === 'admin' ? 100 : parseFloat(user?.sharePercent || "0")) + 1 }, (_, i) => i).map((percent) => (
                                                                <SelectItem key={percent} value={percent.toString()}>
                                                                    {percent}%
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <div className="text-xs text-muted-foreground mt-1">
                                                        {userLevel === 'admin'
                                                            ? "สูงสุด 100%"
                                                            : `สูงสุดที่คุณให้ได้: ${user?.sharePercent || 0}%`
                                                        }
                                                    </div>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    )}
                                </div>

                            </form>
                        </Form>
                    ) : step === 2 ? (
                        <div className="space-y-6">
                            {/* Step 2 Content */}
                            <div className="flex justify-between items-center pb-6 border-b mb-6">
                                <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    ย้อนกลับ
                                </Button>
                                <Button
                                    type="button"
                                    size="lg"
                                    onClick={handleStep2Submit}
                                >
                                    ถัดไป
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Button>
                            </div>

                            <div className="flex flex-col gap-4">
                                {userLevel === 'admin' || (templatesToShow && templatesToShow.length > 0) ? (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-lg font-semibold">เลือก Template และกำหนดเรท</Label>
                                            <span className="text-sm text-amber-600 font-medium">การตั้งเรทให้ลูกสายมากกว่าที่ได้รับมา จำเป็นต้องรับผิดชอบเอง</span>
                                        </div>

                                        <TemplateSelector
                                            templates={templatesToShow}
                                            allowedTemplates={allowedTemplates}
                                            onAllowedChange={(id, allowed) => setAllowedTemplates(prev => ({ ...prev, [id]: allowed }))}
                                            templateOverrides={templateOverrides}
                                            onOverrideChange={(id, field, value) => {
                                                setTemplateOverrides(prev => ({
                                                    ...prev,
                                                    [id]: {
                                                        ...(prev[id] || {}),
                                                        [field]: value
                                                    }
                                                }));
                                            }}
                                            uplineRates={myRates}
                                            uplineAccessibleTemplates={uplineTemplates}
                                            userLevel={user?.level}
                                        />

                                    </div>
                                ) : (
                                    <div className="flex items-center justify-center h-48 text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
                                        <p>เลือกกำหนดเองจากด้านซ้าย หรือติดต่อ Admin หากต้องการ Template</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* Step 3 Content: Lottery Access Control */}
                            <div className="flex justify-between items-center pb-6 border-b mb-6">
                                <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    ย้อนกลับ
                                </Button>
                                <Button
                                    type="button"
                                    size="lg"
                                    onClick={handleStep3Submit}
                                    disabled={createCompleteMutation.isPending}
                                    className="bg-green-600 hover:bg-green-700 text-white"
                                >
                                    {createCompleteMutation.isPending ? (
                                        <>กำลังบันทึก...</>
                                    ) : (
                                        <>
                                            <Check className="mr-2 h-4 w-4" />
                                            ยืนยันการสร้างสมาชิก
                                        </>
                                    )}
                                </Button>
                            </div>

                            <div className="flex items-center justify-between">
                                <Label className="text-lg font-semibold">กำหนดสิทธิ์การเข้าถึงหวย</Label>
                                <span className="text-sm text-muted-foreground">ปิดการใช้งานหวยที่ไม่อยากให้สมาชิกเห็น</span>
                            </div>

                            <div className="rounded-md border">
                                <div className="relative w-full overflow-auto">
                                    <table className="w-full caption-bottom text-sm">
                                        <thead className="[&_tr]:border-b">
                                            <tr className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted">
                                                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">ชื่อหวย</th>
                                                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">หมวดหมู่</th>
                                                <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">สถานะ</th>
                                                <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">เปิด/ปิด</th>
                                            </tr>
                                        </thead>
                                        <tbody className="[&_tr:last-child]:border-0">
                                            {lotteries?.map((lottery) => {
                                                const enabled = lotteryAccess[lottery.id] ?? true;
                                                return (
                                                    <tr key={lottery.id} className={`border-b transition-colors hover:bg-muted/50 ${!enabled ? 'bg-muted/50 opacity-75' : ''}`}>
                                                        <td className="p-4 align-middle font-medium">{lottery.name}</td>
                                                        <td className="p-4 align-middle">{(lottery as any).type || "ทั่วไป"}</td>
                                                        <td className="p-4 align-middle text-right">
                                                            {enabled ? (
                                                                <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-green-50 text-green-700 hover:bg-green-50/80">
                                                                    ใช้งานได้
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-red-50 text-red-700 hover:bg-red-50/80">
                                                                    ปิดใช้งาน
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="p-4 align-middle text-right">
                                                            <div className="flex justify-end">
                                                                <Switch
                                                                    checked={enabled}
                                                                    onCheckedChange={(checked) =>
                                                                        setLotteryAccess(prev => ({ ...prev, [lottery.id]: checked }))
                                                                    }
                                                                />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
