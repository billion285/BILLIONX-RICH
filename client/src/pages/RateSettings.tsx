
import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Check, ChevronsUpDown, RefreshCw, Save, User as UserIcon, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { TemplateSelector, getEffectiveTemplateOverrides } from "@/components/TemplateSelector";
import { TemplateManagerDialog } from "@/components/TemplateManagerDialog";
import { type RateTemplate, type User, USER_LEVEL_NAMES } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";

interface MemberWithRates {
    user: User;
    rates: any;
    templateName?: string;
}

export default function RateSettings() {
    const { user: currentUser } = useAuth();
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [, setLocation] = useLocation();

    // State
    const [open, setOpen] = useState(false); // For Combobox
    const [selectedMemberId, setSelectedMemberId] = useState<string>(() => {
        const params = new URLSearchParams(window.location.search);
        return params.get("memberId") || "";
    });

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const qId = params.get("memberId");
        if (qId && qId !== selectedMemberId) {
            setSelectedMemberId(qId);
        }
    }, []);

    // Rate Config State (synced with TemplateSelector)
    const [allowedTemplates, setAllowedTemplates] = useState<Record<string, boolean>>({});
    const [templateOverrides, setTemplateOverrides] = useState<Record<string, any>>({});
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // Queries
    const { data: members, isLoading: membersLoading } = useQuery<MemberWithRates[]>({
        queryKey: ["/api/members/rates"]
    });

    const { data: templates } = useQuery<RateTemplate[]>({
        queryKey: ["/api/rate-templates"]
    });

    const { data: myRates } = useQuery<any>({
        queryKey: ["/api/me/rates"]
    });

    // Current User's Accessible Templates (Upline Rates Source)
    const { data: uplineAccessibleTemplates } = useQuery<any[]>({
        queryKey: [`/api/members/${currentUser?.id}/accessible-templates`],
        enabled: !!currentUser?.id
    });

    const { data: accessibleTemplates, isLoading: accessibleLoading } = useQuery<any[]>({
        queryKey: [`/api/members/${selectedMemberId}/accessible-templates`],
        enabled: !!selectedMemberId
    });

    // FIX: For non-admin/partner, only show templates granted by upline (not self-created ones)
    const templatesToShow = useMemo(() => {
        if (currentUser?.level === 'admin' || currentUser?.level === 'partner') {
            return templates || [];
        }
        // For everyone else: only show templates granted to them by upline
        return uplineAccessibleTemplates || [];
    }, [currentUser?.level, templates, uplineAccessibleTemplates]);

    // Helper: Find selected member object
    const selectedMember = members?.find(m => m.user.id === selectedMemberId);

    // Effect: Sync state when accessibleTemplates loads
    useEffect(() => {
        if (accessibleTemplates && selectedMemberId) {
            const allowed: Record<string, boolean> = {};
            const overrides: Record<string, any> = {};

            accessibleTemplates.forEach(t => {
                allowed[t.templateId] = true; // Fix: use templateId from accessible object
                if (t.overrides && typeof t.overrides === "object") {
                    const normalized: Record<string, string> = {};
                    Object.entries(t.overrides).forEach(([k, v]) => {
                        if (v !== null && v !== undefined) {
                            normalized[k] = String(v);
                        }
                    });
                    overrides[t.templateId] = normalized;
                }
            });

            setAllowedTemplates(allowed);
            setTemplateOverrides(overrides);
            setHasUnsavedChanges(false);
        } else if (selectedMemberId && !accessibleLoading && (!accessibleTemplates || accessibleTemplates.length === 0)) {
            // New user or no settings yet? Reset.
            setAllowedTemplates({});
            setTemplateOverrides({});
            setHasUnsavedChanges(false);
        }
    }, [accessibleTemplates, selectedMemberId, accessibleLoading]);

    // Mutation: Save
    const saveMutation = useMutation({
        mutationFn: async () => {
            if (!selectedMemberId) return;

            // Construct payload
            const accessibleTemplatesPayload = Object.keys(allowedTemplates)
                .filter(id => allowedTemplates[id])
                .map(id => {
                    const templateData = templatesToShow.find(t => t.id === id);
                    const effectiveOverrides = templateData
                        ? getEffectiveTemplateOverrides(id, templateData, currentUser?.level, uplineAccessibleTemplates, myRates, templateOverrides[id] || {})
                        : (templateOverrides[id] || {});
                    return {
                        templateId: id,
                        overrides: effectiveOverrides
                    };
                });

            const allowedTemplateIds = Object.keys(allowedTemplates).filter(id => allowedTemplates[id]);

            console.log("[RateSettings] Saving for user", selectedMemberId, {
                totalTemplates: Object.keys(allowedTemplates).length,
                enabledCount: allowedTemplateIds.length,
                enabledIds: allowedTemplateIds,
                payload: accessibleTemplatesPayload
            });

            return apiRequest("POST", `/api/members/${selectedMemberId}/lottery-settings`, {
                allowedTemplateIds,
                accessibleTemplates: accessibleTemplatesPayload
            });
        },
        onSuccess: () => {
            toast({ title: "บันทึกการตั้งค่าเรียบร้อย", className: "bg-green-600 text-white" });
            setHasUnsavedChanges(false);
            queryClient.invalidateQueries({ queryKey: [`/api/members/${selectedMemberId}/accessible-templates`] });
            queryClient.invalidateQueries({ queryKey: ["/api/members/rates"] }); // Refresh list potentially
        },
        onError: (e: any) => {
            toast({ title: "เกิดข้อผิดพลาด", description: e.message, variant: "destructive" });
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

    return (
        <div className="space-y-6 container mx-auto max-w-6xl pb-10 pt-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Button variant="outline" size="sm" onClick={() => setLocation("/members")} className="gap-2 shrink-0">
                        <ArrowLeft className="h-4 w-4" /> กลับหน้ารายชื่อ
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">จัดการเรทจ่าย (Rate Settings)</h1>
                        <p className="text-muted-foreground text-sm">
                            {selectedMember
                                ? `กำลังตั้งค่าเรทให้: ${selectedMember.user.name || selectedMember.user.username} (@${selectedMember.user.username})`
                                : "ปรับแต่งเรทจ่ายและคอมมิชชั่นให้กับสมาชิกในสายงาน"}
                        </p>
                    </div>
                </div>

                {/* Admin Only: Manage Templates */}
                {currentUser?.level === 'admin' && (
                    <TemplateManagerDialog />
                )}
            </div>

            {/* Selection Bar */}
            <Card className="border-dashed shadow-sm bg-muted/20">
                <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
                    <div className="flex flex-col gap-1.5 w-full md:max-w-md">
                        <label className="text-sm font-medium text-foreground">เลือกสมาชิกที่ต้องการตั้งค่า</label>
                        <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
                            <SelectTrigger className="w-full bg-background">
                                <SelectValue placeholder="เลือกสมาชิก..." />
                            </SelectTrigger>
                            <SelectContent>
                                {members?.length === 0 ? (
                                    <div className="p-2 text-sm text-center text-muted-foreground">ไม่พบสมาชิก</div>
                                ) : (
                                    members?.map((m) => (
                                        <SelectItem key={m.user.id} value={m.user.id}>
                                            <span className="font-medium mr-2">{m.user.username}</span>
                                            <span className="text-muted-foreground text-xs">
                                                ({m.user.name || "ไม่มีชื่อ"} - {USER_LEVEL_NAMES[m.user.level as keyof typeof USER_LEVEL_NAMES] || m.user.level})
                                            </span>
                                        </SelectItem>
                                    ))
                                )}
                            </SelectContent>
                        </Select>
                    </div>

                    {selectedMemberId && (
                        <div className="flex gap-2 w-full md:w-auto mt-4 md:mt-0">
                            <Button
                                onClick={() => saveMutation.mutate()}
                                disabled={saveMutation.isPending || !hasUnsavedChanges}
                                className={cn("w-full md:w-auto", hasUnsavedChanges ? "bg-green-600 hover:bg-green-700" : "")}
                            >
                                {saveMutation.isPending ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                บันทึกการเปลี่ยนแปลง
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Main Content */}
            {selectedMemberId ? (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <UserIcon className="h-5 w-5 text-blue-600" />
                                    ตั้งค่าเรทให้: <span className="text-blue-600">{selectedMember?.user.username}</span>
                                    <Badge variant="outline" className="ml-2">{USER_LEVEL_NAMES[selectedMember?.user.level as keyof typeof USER_LEVEL_NAMES] || selectedMember?.user.level}</Badge>
                                </div>
                                <span className="text-sm text-red-600 font-bold animate-pulse hidden md:inline-block">
                                    * การตั้งเรทมากกว่าที่หัวสายให้มา จำเป็นต้องรับผิดชอบเอง
                                </span>
                            </CardTitle>
                            <CardDescription>
                                เลือก Template ที่ต้องการเปิดใช้งาน และปรับแต่งเรทแยกตามประเภทหวยได้ด้านล่าง
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {accessibleLoading ? (
                                <div className="p-12 text-center text-muted-foreground"><RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" /> กำลังโหลดข้อมูล...</div>
                            ) : (
                                <TemplateSelector
                                    templates={templatesToShow}
                                    allowedTemplates={allowedTemplates}
                                    onAllowedChange={handleAllowedChange}
                                    templateOverrides={templateOverrides}
                                    onOverrideChange={handleOverrideChange}
                                    uplineRates={myRates}
                                    uplineAccessibleTemplates={uplineAccessibleTemplates} // Pass available templates for limit checking
                                    userLevel={currentUser?.level} // Use current logged-in user level for permission check
                                />
                            )}
                        </CardContent>
                    </Card>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-lg bg-muted/30 text-muted-foreground">
                    <UserIcon className="h-12 w-12 mb-4 opacity-20" />
                    <p className="text-lg font-medium">กรุณาเลือกสมาชิกด้านบน</p>
                    <p className="text-sm">เพื่อทำการตั้งค่าเรทจ่ายและเทมเพลต</p>
                </div>
            )}
        </div>
    );
}
