
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

import {
    ArrowLeft,
    Save,
    RefreshCw,
    User as UserIcon,
    Wallet,
    Shield,
    Check
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { TemplateSelector } from "@/components/TemplateSelector";
import { type User, type RateTemplate, USER_LEVEL_NAMES } from "@shared/schema";


export default function MemberManagement() {
    const [, params] = useRoute("/members/:id/manage");
    const memberId = params?.id;
    const { user: currentUser } = useAuth();
    const [, setLocation] = useLocation();
    const { toast } = useToast();
    const queryClient = useQueryClient();

    // State for Unified Rate Configuration
    const [allowedTemplates, setAllowedTemplates] = useState<Record<string, boolean>>({});
    const [templateOverrides, setTemplateOverrides] = useState<Record<string, any>>({});
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // Queries
    const { data: member, isLoading: memberLoading } = useQuery<User>({
        queryKey: [`/api/members/${memberId}`],
        enabled: !!memberId
    });

    const { data: myRates } = useQuery<any>({ queryKey: ["/api/me/rates"] });

    const { data: templates } = useQuery<RateTemplate[]>({ queryKey: ["/api/rate-templates"] });

    const { data: accessibleTemplates } = useQuery<any[]>({
        queryKey: [`/api/members/${memberId}/accessible-templates`],
        enabled: !!memberId
    });

    const { data: uplineTemplates } = useQuery<any[]>({
        queryKey: [`/api/members/accessible-templates`], // Current user's templates (Upline for this member)
    });

    // Sync state with fetched accessible templates
    useEffect(() => {
        if (accessibleTemplates) {
            const allowed: Record<string, boolean> = {};
            const overrides: Record<string, any> = {};

            accessibleTemplates.forEach(t => {
                allowed[t.templateId] = true;
                if (t.overrides) {
                    overrides[t.templateId] = t.overrides;
                }
            });

            setAllowedTemplates(allowed);
            setTemplateOverrides(overrides);
            setHasUnsavedChanges(false);
        }
    }, [accessibleTemplates]);

    // Mutations
    const updateInfoMutation = useMutation({
        mutationFn: async (data: any) => {
            return apiRequest("PATCH", `/api/members/${memberId}/info`, data);
        },
        onSuccess: () => {
            toast({ title: "บันทึกข้อมูลเรียบร้อย", className: "bg-green-600 text-white" });
            queryClient.invalidateQueries({ queryKey: [`/api/members/${memberId}`] });
        }
    });

    const updatePasswordMutation = useMutation({
        mutationFn: async (password: string) => {
            return apiRequest("PATCH", `/api/members/${memberId}/password`, { password });
        },
        onSuccess: () => {
            toast({ title: "เปลี่ยนรหัสผ่านเรียบร้อย", className: "bg-green-600 text-white" });
            (document.getElementById("new-password") as HTMLInputElement).value = "";
        }
    });

    const updateCreditMutation = useMutation({
        mutationFn: async (data: { type: "add" | "subtract", amount: string, note: string }) => {
            return apiRequest("POST", `/api/members/${memberId}/credit`, data);
        },
        onSuccess: () => {
            toast({ title: "ปรับปรุงเครดิตเรียบร้อย", className: "bg-green-600 text-white" });
            queryClient.invalidateQueries({ queryKey: [`/api/members/${memberId}`] });
        }
    });

    const saveRateConfigMutation = useMutation({
        mutationFn: async () => {
            // Construct payload: list of checked templates with their overrides
            const accessibleTemplatesPayload = Object.keys(allowedTemplates)
                .filter(id => allowedTemplates[id])
                .map(id => ({
                    templateId: id,
                    overrides: templateOverrides[id] || {}
                }));

            // Also send allowedTemplateIds for legacy compatibility if needed, 
            // but the backend logic we added focuses on accessibleTemplates.
            const allowedTemplateIds = Object.keys(allowedTemplates).filter(id => allowedTemplates[id]);

            return apiRequest("POST", `/api/members/${memberId}/lottery-settings`, {
                allowedTemplateIds,
                accessibleTemplates: accessibleTemplatesPayload
            });
        },
        onSuccess: () => {
            toast({ title: "บันทึกการตั้งค่าเรทเรียบร้อย", className: "bg-green-600 text-white" });
            setHasUnsavedChanges(false);
            queryClient.invalidateQueries({ queryKey: [`/api/members/${memberId}/accessible-templates`] });
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        }
    });

    // Handlers
    const handleAllowedChange = (id: string, allowed: boolean) => {
        setAllowedTemplates(prev => ({ ...prev, [id]: allowed }));
        setHasUnsavedChanges(true);
    };

    const handleOverrideChange = (id: string, field: string, value: string) => {
        setTemplateOverrides(prev => ({
            ...prev,
            [id]: {
                ...(prev[id] || {}),
                [field]: value
            }
        }));
        setHasUnsavedChanges(true);
    };

    if (memberLoading) return <div className="flex justify-center p-12"><RefreshCw className="animate-spin" /></div>;
    if (!member) return <div className="p-12 text-center">ไม่พบข้อมูลสมาชิก</div>;

    return (
        <div className="space-y-6 container mx-auto max-w-6xl pb-10 pt-6">
            {/* Header / Back */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="sm" onClick={() => setLocation("/members")}>
                    <ArrowLeft className="mr-2 h-4 w-4" /> กลับหน้ารายชื่อ
                </Button>
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        จัดการสมาชิก: <span className="text-blue-600">{member.username}</span>
                        <Badge variant="outline" className="ml-2">{USER_LEVEL_NAMES[member.level as keyof typeof USER_LEVEL_NAMES] || member.level}</Badge>
                    </h1>


                    <p className="text-muted-foreground">{member.name || "ไม่มีชื่อ"} | เครดิตคงเหลือ: {new Intl.NumberFormat().format(Number(member.credit || 0))} บาท</p>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <UserIcon className="h-5 w-5 text-blue-500" /> ข้อมูลพื้นฐาน
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label>ชื่อ - นามสกุล / ฉายา</Label>
                            <Input defaultValue={member.name || ""} id="info-name" />
                        </div>
                        <div className="space-y-2">
                            <Label>เบอร์โทรศัพท์</Label>
                            <Input defaultValue={member.tel || ""} id="info-tel" />
                        </div>
                        <div className="space-y-2">
                            <Label>Line ID</Label>
                            <Input defaultValue={member.lineId || ""} id="info-line" />
                        </div>
                        <Button onClick={() => {
                            const name = (document.getElementById("info-name") as HTMLInputElement).value;
                            const tel = (document.getElementById("info-tel") as HTMLInputElement).value;
                            const lineId = (document.getElementById("info-line") as HTMLInputElement).value;
                            
                            // To avoid 403 for non-admin users, we only send fields they are allowed to edit
                            // In this simple view, we only expose basic info
                            updateInfoMutation.mutate({
                                name,
                                tel,
                                lineId
                            });
                        }} disabled={updateInfoMutation.isPending}>
                            <Save className="mr-2 h-4 w-4" /> บันทึกข้อมูล
                        </Button>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Shield className="h-5 w-5 text-red-500" /> ความปลอดภัย & สถานะ
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-2">
                            <Label>เปลี่ยนรหัสผ่าน</Label>
                            <div className="flex gap-2">
                                <Input type="password" placeholder="รหัสผ่านใหม่" id="new-password" />
                                <Button variant="outline" onClick={() => {
                                    const pass = (document.getElementById("new-password") as HTMLInputElement).value;
                                    if (!pass) return toast({ title: "กรุณากรอกรหัสผ่าน", variant: "destructive" });
                                    updatePasswordMutation.mutate(pass);
                                }}>เปลี่ยน</Button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between border p-3 rounded-lg bg-slate-50">
                            <div className="space-y-0.5">
                                <Label className="text-base">สถานะการใช้งาน</Label>
                                <p className="text-sm text-muted-foreground">
                                    {member.isActive ? "ปกติ (Active)" : "ถูกระงับ (Suspended)"}
                                </p>
                            </div>
                            <Switch
                                checked={member.isActive ?? true}
                                onCheckedChange={(checked) => {
                                    apiRequest("PATCH", `/api/members/${memberId}/status`, { isActive: checked })
                                        .then(() => {
                                            toast({ title: checked ? "เปิดใช้งานแล้ว" : "ระงับการใช้งานแล้ว" });
                                            queryClient.invalidateQueries({ queryKey: [`/api/members/${memberId}`] });
                                        });
                                }}
                            />
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
