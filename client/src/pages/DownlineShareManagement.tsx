import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, Search, ShieldCheck, ChevronRight, ArrowLeft, Settings2, Percent, User as UserIcon, Save, Loader2, AlertTriangle, Copy } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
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
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "wouter";
import { Badge } from "@/components/ui/badge";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { getLotteryFlagCode, groupAndSortLotteries } from "@/lib/lottery-utils";
import type { RiskSettingsOverride, RiskSettings, User, Lottery, LotteryGroup } from "@shared/schema";

// Extended User type to include share info from API
interface ExtendedUser extends User {
    maxDistributedShare?: number;  // Max % this child gave to their grandchildren (across lotteries)
    maxReceivedShare?: number;     // Max % the viewer gave to this child (across lotteries)
}

export default function DownlineShareManagement() {
    const { user } = useAuth();
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [, setLocation] = useLocation();
    const [searchQuery, setSearchQuery] = useState("");

    // Selected downline for per-lottery editing
    const [selectedDownline, setSelectedDownline] = useState<ExtendedUser | null>(null);

    // Drill-down State (for viewing sub-agents' downlines)
    const [currentViewUserId, setCurrentViewUserId] = useState<string>(user?.id || "");
    const [viewStack, setViewStack] = useState<{ id: string; name: string }[]>([]);

    // Per-lottery edit state: lotteryId -> new share percent (ให้ลูกสาย)
    const [modifiedShares, setModifiedShares] = useState<Record<string, number>>({});
    // Per-lottery ผลักขึ้นสายบน: lotteryId -> % ที่ผลักให้หัวสาย
    const [modifiedPushToUpline, setModifiedPushToUpline] = useState<Record<string, number>>({});
    const [showImpactDialog, setShowImpactDialog] = useState(false);

    // Global share edit state for selected downline
    const [globalShareEdit, setGlobalShareEdit] = useState<number | null>(null); // null = no change
    // คัดลอกผลักขึ้นสายบนไปหลายหวยพร้อมกัน (Member)
    const [bulkPushPercent, setBulkPushPercent] = useState<number>(0);
    // คัดลอก % ให้สายงานไปทุกหวยพร้อมกัน (Agent)
    const [bulkSharePercent, setBulkSharePercent] = useState<number>(0);

    // Fetch Current View User Info (for Breadcrumbs)
    const { data: currentViewUserInfo } = useQuery<User>({
        queryKey: [`/api/members/${currentViewUserId}/info`],
        queryFn: async () => {
            if (currentViewUserId === user?.id) return user;
            const res = await fetch(`/api/members/${currentViewUserId}/info`);
            if (!res.ok) throw new Error("Failed to fetch user info");
            return res.json();
        },
        enabled: !!currentViewUserId && currentViewUserId !== user?.id,
    });

    // Fetch direct downlines of current view
    const { data: downlines = [], isLoading: isLoadingDownlines } = useQuery<ExtendedUser[]>({
        queryKey: ["/api/members", "direct", currentViewUserId],
        queryFn: async () => {
            const res = await fetch(`/api/members?scope=direct&targetUserId=${currentViewUserId}`);
            if (!res.ok) throw new Error("Failed to fetch downlines");
            return res.json();
        },
        enabled: !!currentViewUserId,
    });

    // Fetch lotteries (for per-lottery view)
    const { data: lotteries = [] } = useQuery<Lottery[]>({
        queryKey: ["/api/lotteries"],
        staleTime: 60000,
    });

    // Fetch lottery groups (for grouping table by group + sort by closeTime)
    const { data: lotteryGroups = [] } = useQuery<LotteryGroup[]>({
        queryKey: ["/api/lottery-groups"],
        staleTime: 60000,
    });

    // Fetch MY risk settings (to know my share per lottery)
    const { data: myRiskSettings = [] } = useQuery<RiskSettings[]>({
        queryKey: ["/api/risk-settings"],
        staleTime: 30000,
    });

    // Fetch overrides that MY UPLINE has set FOR ME (to show received share per lottery)
    const { data: receivedOverrides = [] } = useQuery<RiskSettingsOverride[]>({
        queryKey: ["/api/risk-settings/overrides", "received"],
        queryFn: async () => {
            const res = await fetch(`/api/risk-settings/overrides?mode=received`);
            if (!res.ok) throw new Error("Failed to fetch received overrides");
            return res.json();
        },
        staleTime: 30000,
    });

    // Fetch overrides I've set for the selected downline
    const { data: downlineOverrides = [], isLoading: isLoadingOverrides } = useQuery<RiskSettingsOverride[]>({
        queryKey: ["/api/risk-settings/overrides", "target", selectedDownline?.id],
        queryFn: async () => {
            const res = await fetch(`/api/risk-settings/overrides?targetUserId=${selectedDownline!.id}`);
            if (!res.ok) throw new Error("Failed to fetch overrides");
            return res.json();
        },
        enabled: !!selectedDownline,
    });

    // Fetch per-lottery max distributed shares (how much the selected agent already gave to THEIR children per lottery)
    const { data: perLotteryDistributed = {} } = useQuery<Record<string, number>>({
        queryKey: ["/api/members", selectedDownline?.id, "max-distributed-per-lottery"],
        queryFn: async () => {
            const res = await fetch(`/api/members/${selectedDownline!.id}/max-distributed-per-lottery`);
            if (!res.ok) throw new Error("Failed to fetch per-lottery distributed");
            return res.json();
        },
        enabled: !!selectedDownline && selectedDownline.level !== "member",
        staleTime: 15000,
    });

    const myGlobalSharePercent = parseFloat(user?.sharePercent || "0");

    // Build risk settings map for my per-lottery shares (own settings)
    const myRiskSettingsMap = useMemo(() => {
        const map = new Map<string, RiskSettings>();
        for (const rs of myRiskSettings) {
            map.set(rs.lotteryId, rs);
        }
        return map;
    }, [myRiskSettings]);

    // Build received overrides map (what my upline set for me, per lottery)
    const receivedOverridesMap = useMemo(() => {
        const map = new Map<string, RiskSettingsOverride>();
        for (const o of receivedOverrides) {
            map.set(o.lotteryId, o);
        }
        return map;
    }, [receivedOverrides]);

    // Build overrides map for selected downline
    const overridesMap = useMemo(() => {
        const map = new Map<string, RiskSettingsOverride>();
        for (const o of downlineOverrides) {
            map.set(o.lotteryId, o);
        }
        return map;
    }, [downlineOverrides]);

    // Get my effective share for a lottery
    const getMyShareForLottery = (lotteryId: string): number => {
        const rs = myRiskSettingsMap.get(lotteryId);
        if (rs?.sharePercent != null) {
            return parseFloat(String(rs.sharePercent));
        }
        return myGlobalSharePercent;
    };

    // Get what I've currently given to the downline for a lottery (ให้ลูกสาย)
    const getCurrentGivenForLottery = (lotteryId: string): number => {
        const override = overridesMap.get(lotteryId);
        if (override) {
            return parseFloat(override.sharePercent);
        }
        return parseFloat(selectedDownline?.sharePercent || "0");
    };

    // Get current "ผลักขึ้นสายบน" for a lottery (% ที่ผลักให้หัวสาย)
    const getCurrentPushForLottery = (lotteryId: string): number => {
        const override = overridesMap.get(lotteryId);
        if (override && override.pushToUplinePercent != null && override.pushToUplinePercent !== "") {
            return parseFloat(String(override.pushToUplinePercent));
        }
        return 0;
    };

    // Clear modified state when switching downlines
    useEffect(() => {
        setModifiedShares({});
        setModifiedPushToUpline({});
        setGlobalShareEdit(null);
    }, [selectedDownline?.id]);

    // Save per-lottery overrides mutation (ให้ลูกสาย + ผลักขึ้นสายบน)
    const updateOverrideMutation = useMutation({
        mutationFn: async (data: { targetUserId: string; lotteryId: string; sharePercent: number; pushToUplinePercent?: number }) => {
            const res = await fetch("/api/risk-settings/overrides", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    lotteryId: data.lotteryId,
                    targetUserId: data.targetUserId,
                    sharePercent: data.sharePercent,
                    pushToUplinePercent: data.pushToUplinePercent ?? 0,
                }),
            });
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.error || "Failed to update override");
            }
            return res.json();
        },
    });

    // Save global share mutation (PATCH /api/members/:id/info — supports admin drill-down)
    const updateGlobalShareMutation = useMutation({
        mutationFn: async (data: { memberId: string; sharePercent: number }) => {
            const res = await fetch(`/api/members/${data.memberId}/info`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sharePercent: data.sharePercent }),
            });
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.error || "Failed to update global share");
            }
            return res.json();
        },
    });

    const handleSaveAll = async () => {
        if (!selectedDownline) return;
        try {
            const promises = [];

            // Save global share change if modified
            if (globalShareEdit !== null) {
                promises.push(
                    updateGlobalShareMutation.mutateAsync({
                        memberId: selectedDownline.id,
                        sharePercent: globalShareEdit,
                    })
                );
            }

            // Save per-lottery overrides (Member = เฉพาะผลักขึ้นสายบน, sharePercent ไม่ใช้; Agent = ให้ลูกสาย + ผลักถ้ามี)
            const isMember = selectedDownline.level === "member";
            const allLotteryIds = Array.from(isMember
                ? new Set([...Object.keys(modifiedPushToUpline)])
                : new Set([...Object.keys(modifiedShares), ...Object.keys(modifiedPushToUpline)]));
            for (const lotteryId of allLotteryIds) {
                const share = isMember ? 0 : (modifiedShares[lotteryId] ?? getCurrentGivenForLottery(lotteryId));
                const push = modifiedPushToUpline[lotteryId] ?? getCurrentPushForLottery(lotteryId);
                promises.push(
                    updateOverrideMutation.mutateAsync({
                        targetUserId: selectedDownline.id,
                        lotteryId,
                        sharePercent: share,
                        pushToUplinePercent: push,
                    })
                );
            }
            await Promise.all(promises);

            // รอ refetch ให้ข้อมูล override ใหม่โหลดก่อน แล้วค่อยล้าง state — ป้องกัน % ไม่ปรับลดหลังบันทึก
            await queryClient.refetchQueries({ queryKey: ["/api/risk-settings/overrides", "target", selectedDownline.id] });
            queryClient.invalidateQueries({ queryKey: ["/api/risk-settings/overrides"] });
            queryClient.invalidateQueries({ queryKey: ["/api/members", selectedDownline.id, "max-distributed-per-lottery"] });
            queryClient.invalidateQueries({ queryKey: ["/api/members", "direct", currentViewUserId] });
            setModifiedShares({});
            setModifiedPushToUpline({});
            toast({ title: "บันทึกข้อมูลสำเร็จ", description: `อัปเดตเปอร์เซ็นต์ถือสู้สำหรับ ${selectedDownline.username} เรียบร้อยแล้ว` });
            // Update selectedDownline in-place to reflect the new global share
            if (globalShareEdit !== null) {
                setSelectedDownline((prev) => prev ? { ...prev, sharePercent: globalShareEdit.toString() } : null);
            }
            setGlobalShareEdit(null);
        } catch (error: any) {
            console.error("Save Error:", error);
            toast({
                title: "เกิดข้อผิดพลาดในการบันทึก",
                description: error.message || "ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
                variant: "destructive",
            });
        }
    };

    // Navigation helpers
    const handleDrillDown = (targetUser: ExtendedUser) => {
        if (targetUser.level === "member") return;
        if (targetUser.id === currentViewUserId) return;
        setViewStack([...viewStack, { id: currentViewUserId, name: currentViewUserInfo?.username || user?.username || "Me" }]);
        setCurrentViewUserId(targetUser.id);
        setSearchQuery("");
        setSelectedDownline(null);
    };

    const handleJumpTo = (index: number) => {
        if (index === -1) {
            setViewStack([]);
            setCurrentViewUserId(user?.id || "");
        } else {
            const itemToView = viewStack[index];
            const stackForThatItem = viewStack.slice(0, index);
            setViewStack(stackForThatItem);
            setCurrentViewUserId(itemToView.id);
        }
        setSearchQuery("");
        setSelectedDownline(null);
    };

    const handleSelectDownline = (u: ExtendedUser) => {
        setSelectedDownline(u);
        setModifiedShares({});
        setGlobalShareEdit(null);
    };

    // Auto-select downline from ?memberId= query param
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const memberId = params.get("memberId");
        if (!memberId || selectedDownline) return;

        const found = downlines.find((d) => d.id === memberId);
        if (found) {
            handleSelectDownline(found);
        } else if (!isLoadingDownlines) {
            fetch(`/api/members/${memberId}/info`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (data) {
                        handleSelectDownline(data);
                    }
                })
                .catch(() => {});
        }
    }, [downlines, isLoadingDownlines]);

    const handleBackToList = () => {
        const params = new URLSearchParams(window.location.search);
        if (params.get("memberId")) {
            setLocation("/members");
            return;
        }
        setSelectedDownline(null);
        setModifiedShares({});
        setGlobalShareEdit(null);
    };

    // Filtering
    const filteredDownlines = useMemo(() => {
        return downlines.filter(
            (u) =>
                u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (u.name && u.name.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }, [downlines, searchQuery]);

    const agentDownlines = filteredDownlines.filter((u) => u.level !== "member");
    const memberDownlines = filteredDownlines.filter((u) => u.level === "member");

    const hasChanges = Object.keys(modifiedShares).length > 0 || Object.keys(modifiedPushToUpline).length > 0 || globalShareEdit !== null;
    const activeLotteries = lotteries.filter((l) => l.isActive);
    const activeLotteriesGrouped = useMemo(
        () => groupAndSortLotteries(activeLotteries, lotteryGroups),
        [activeLotteries, lotteryGroups]
    );
    const isAgent = selectedDownline && selectedDownline.level !== "member";
    // Can edit global share only if: direct child OR admin
    const canEditGlobalShare = selectedDownline && (selectedDownline.parentId === user?.id || user?.level === "admin");

    // ──────────────────────────────────────────────────
    // VIEW: Per-Lottery Share Table for selected downline
    // ──────────────────────────────────────────────────
    if (selectedDownline) {
        return (
            <div className="space-y-6 container mx-auto pb-20 pt-6">
                {/* Back Button + Selected User Header */}
                <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-gradient-to-br from-indigo-900 via-blue-900 to-slate-900 border border-white/10">
                    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 mix-blend-overlay"></div>
                    <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/20 rounded-full blur-[100px] -mr-32 -mt-32 pointer-events-none" />
                    <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/20 rounded-full blur-[80px] -ml-20 -mb-20 pointer-events-none" />

                    <div className="relative z-10 p-6 md:p-8">
                        <Button
                            variant="ghost"
                            onClick={handleBackToList}
                            className="text-blue-200 hover:text-white hover:bg-white/10 mb-4 -ml-2"
                        >
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            {new URLSearchParams(window.location.search).get("memberId") ? "กลับหน้ารายชื่อสมาชิก" : "กลับไปเลือกลูกสาย"}
                        </Button>

                        <div className="flex items-center gap-5">
                            <div className="p-3.5 bg-gradient-to-br from-blue-400 to-indigo-600 rounded-xl shadow-lg ring-1 ring-white/20">
                                <Settings2 className="h-8 w-8 text-white" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/30 text-blue-200 border border-blue-400/30 tracking-wider uppercase">
                                        ตั้งค่ารายหวย
                                    </span>
                                    <Badge className="bg-indigo-500/30 text-indigo-200 border-indigo-400/30 text-xs">
                                        {selectedDownline.level}
                                    </Badge>
                                </div>
                                <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight drop-shadow-md">
                                    {selectedDownline.username}
                                    {selectedDownline.name && (
                                        <span className="opacity-60 font-light text-xl ml-3">({selectedDownline.name})</span>
                                    )}
                                </h1>
                                <p className="text-blue-200/80 mt-1 max-w-lg text-sm font-light">
                                    กำหนดเปอร์เซ็นต์ถือสู้แยกตามหวยแต่ละตัว
                                </p>
                            </div>
                        </div>

                        {/* Summary Badges + Global Share Edit */}
                        <div className="flex flex-wrap gap-3 mt-5 items-center">
                            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-lg px-3 py-2 border border-white/10">
                                <UserIcon className="h-4 w-4 text-blue-300" />
                                <span className="text-sm text-blue-100">หุ้นของคุณ: <strong className="text-white">{myGlobalSharePercent}%</strong></span>
                            </div>

                            {/* Global Share — สำหรับ Agent แก้ได้; สำหรับ Member ไม่มีหุ้น จึงไม่แสดงการแก้ */}
                            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-lg px-3 py-2 border border-white/10">
                                <Percent className="h-4 w-4 text-amber-300" />
                                <span className="text-sm text-blue-100 whitespace-nowrap">หุ้นรวม (Global):</span>
                                {isAgent && canEditGlobalShare ? (
                                    <>
                                        <Select
                                            value={String(globalShareEdit !== null ? globalShareEdit : parseFloat(selectedDownline.sharePercent || "0"))}
                                            onValueChange={(val) => {
                                                const newVal = parseFloat(val);
                                                const currentVal = parseFloat(selectedDownline.sharePercent || "0");
                                                if (newVal === currentVal) {
                                                    setGlobalShareEdit(null); // no change
                                                } else {
                                                    setGlobalShareEdit(newVal);
                                                }
                                            }}
                                        >
                                            <SelectTrigger className={`w-[90px] h-9 text-center font-bold text-lg border-2 bg-transparent text-white ${globalShareEdit !== null
                                                ? "border-amber-400 ring-2 ring-amber-400/30 bg-amber-500/20"
                                                : "border-white/20 hover:border-white/40"
                                                }`}>
                                                <SelectValue>
                                                    {globalShareEdit !== null ? globalShareEdit : parseFloat(selectedDownline.sharePercent || "0")}
                                                </SelectValue>
                                            </SelectTrigger>
                                            <SelectContent className="max-h-[300px]">
                                                {(() => {
                                                    const maxDistribute = selectedDownline.maxDistributedShare || 0;
                                                    const min = isAgent ? maxDistribute : 0;
                                                    const max = Math.floor(myGlobalSharePercent);
                                                    const rangeLen = Math.max(0, max - min + 1);
                                                    return Array.from({ length: rangeLen }, (_, i) => min + i).map((opt) => (
                                                        <SelectItem key={opt} value={String(opt)} className="font-mono justify-center font-bold">
                                                            {opt}%
                                                        </SelectItem>
                                                    ));
                                                })()}
                                            </SelectContent>
                                        </Select>
                                        {globalShareEdit !== null && (
                                            <span className="text-xs text-amber-300 animate-pulse font-semibold whitespace-nowrap">แก้ไขแล้ว</span>
                                        )}
                                    </>
                                ) : isAgent ? (
                                    <strong className="text-white text-lg">{parseFloat(selectedDownline.sharePercent || "0")}%</strong>
                                ) : (
                                    <span className="text-slate-400 text-sm">Member ไม่มีหุ้น — ตั้งเฉพาะผลักขึ้นสายบนด้านล่าง</span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Save Controls */}
                <Card className="border-0 shadow-lg bg-card/80 backdrop-blur-xl ring-1 ring-border dark:ring-border/50">
                    <CardContent className="p-6">
                        <div className="flex flex-wrap gap-3 items-center justify-between">
                            <div className="text-sm text-slate-500 dark:text-slate-400">
                                {hasChanges ? (
                                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                        {globalShareEdit !== null && `หุ้นรวม Global: ${parseFloat(selectedDownline.sharePercent || "0")}% → ${globalShareEdit}%`}
                                        {(globalShareEdit !== null && (Object.keys(modifiedShares).length > 0 || Object.keys(modifiedPushToUpline).length > 0)) && " | "}
                                        {(Object.keys(modifiedShares).length > 0 || Object.keys(modifiedPushToUpline).length > 0) && `รายหวย ${new Set([...Object.keys(modifiedShares), ...Object.keys(modifiedPushToUpline)]).size} รายการ`}
                                        {" - กดบันทึกเพื่อยืนยัน"}
                                    </span>
                                ) : (
                                    <span>เลือกค่าถือสู้สำหรับแต่ละหวย (ค่าเดิม = ใช้ค่ารวม Global)</span>
                                )}
                            </div>
                            <Button
                                size="lg"
                                onClick={() => setShowImpactDialog(true)}
                                disabled={!hasChanges || updateOverrideMutation.isPending || updateGlobalShareMutation.isPending}
                                className={`min-w-[160px] h-12 transition-all shadow-lg hover:shadow-blue-500/25 ${hasChanges
                                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold"
                                    : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                                    }`}
                            >
                                {(updateOverrideMutation.isPending || updateGlobalShareMutation.isPending) ? (
                                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                ) : (
                                    <Save className="mr-2 h-5 w-5" />
                                )}
                                บันทึกการแก้ไข
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Impact Analysis Warning Dialog */}
                <AlertDialog open={showImpactDialog} onOpenChange={setShowImpactDialog}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle className="flex items-center gap-2 text-amber-600">
                                <AlertTriangle className="h-6 w-6" />
                                ยืนยันการบันทึกข้อมูล ?
                            </AlertDialogTitle>
                            <AlertDialogDescription className="space-y-4">
                                <span>คุณกำลังจะบันทึกการเปลี่ยนแปลงส่วนแบ่งรายหวยสำหรับ <strong>{selectedDownline.username}</strong>:</span>
                                <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300 font-medium">
                                    {globalShareEdit !== null && (
                                        <li>เปลี่ยนหุ้นรวม (Global): {parseFloat(selectedDownline.sharePercent || "0")}% → <strong>{globalShareEdit}%</strong></li>
                                    )}
                                    {(Object.keys(modifiedShares).length > 0 || Object.keys(modifiedPushToUpline).length > 0) && (
                                        <li>หวยรายตัวที่แก้ไข: {new Set([...Object.keys(modifiedShares), ...Object.keys(modifiedPushToUpline)]).size} รายการ</li>
                                    )}
                                </ul>
                                <div className="p-3 bg-amber-50 text-amber-800 text-sm rounded-md border border-amber-200">
                                    <strong>Warning:</strong> การเปลี่ยนแปลงส่วนแบ่งจะมีผลกับการแทงในรอบถัดไป
                                </div>
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={() => {
                                    handleSaveAll();
                                    setShowImpactDialog(false);
                                }}
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700"
                            >
                                ยืนยันบันทึก (Confirm Save)
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

                {/* Per-Lottery Table */}
                {isLoadingOverrides ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="flex flex-col items-center gap-3 text-slate-400">
                            <div className="h-8 w-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                            <span className="text-sm">กำลังโหลดข้อมูล...</span>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-2xl border border-border/50 shadow-xl overflow-hidden bg-card">
                        <div className="px-6 py-4 bg-muted/30 border-b border-border/30 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 rounded-lg">
                                    <Settings2 className="h-5 w-5" />
                                </div>
                                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">
                                    ตารางถือสู้รายหวย
                                </h2>
                                <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold">
                                    {activeLotteries.length} หวย
                                </span>
                            </div>

                            {isAgent && (
                                <>
                                    <div className="flex items-center gap-2 p-3 bg-red-50/80 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 rounded-lg animate-pulse">
                                        <ShieldCheck className="h-4 w-4 text-red-600 dark:text-red-400" />
                                        <span className="text-sm font-bold text-red-600 dark:text-red-400">
                                            !!! ไม่สามารถปรับ % ถือสู้ต่ำกว่าที่เอเย่นต์ให้ลูกสายไปแล้ว
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 p-3 bg-blue-50/80 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-lg">
                                        <Copy className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">คัดลอก % ให้สายงานไปทุกหวย:</span>
                                        <Select
                                            value={String(bulkSharePercent)}
                                            onValueChange={(v) => setBulkSharePercent(parseInt(v, 10))}
                                        >
                                            <SelectTrigger className="w-[88px] h-9 font-mono font-bold border-2 border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="max-h-[300px]">
                                                {Array.from({ length: Math.floor(myGlobalSharePercent) + 1 }, (_, i) => i).map((p) => (
                                                    <SelectItem key={p} value={String(p)} className="font-mono">{p}%</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="border-blue-400 text-blue-700 dark:border-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                                            onClick={() => {
                                                const next: Record<string, number> = {};
                                                let clampedCount = 0;
                                                const globalMaxDistribute = selectedDownline.maxDistributedShare || 0;
                                                activeLotteries.forEach((l) => {
                                                    const myShare = getMyShareForLottery(l.id);
                                                    const maxAllowed = Math.floor(myShare);
                                                    const perLotDist = perLotteryDistributed[l.id];
                                                    const effectiveDist = perLotDist !== undefined ? perLotDist : globalMaxDistribute;
                                                    const minAllowed = effectiveDist;
                                                    // Clamp: ไม่ต่ำกว่าที่แจกหลานไปแล้ว, ไม่เกินหุ้นที่ได้มา
                                                    const clamped = Math.min(Math.max(bulkSharePercent, minAllowed), maxAllowed);
                                                    if (clamped !== bulkSharePercent) clampedCount++;
                                                    next[l.id] = clamped;
                                                });
                                                setModifiedShares((prev) => ({ ...prev, ...next }));
                                                const desc = clampedCount > 0
                                                    ? `คัดลอก ${bulkSharePercent}% ไปทุกหวย (${activeLotteries.length} รายการ) — ปรับค่า ${clampedCount} หวยที่ลูกสายแจกหลานไปแล้วเกินค่านี้`
                                                    : `คัดลอก ${bulkSharePercent}% ไปทุกหวย (${activeLotteries.length} รายการ)`;
                                                toast({ title: "คัดลอกแล้ว", description: desc });
                                            }}
                                        >
                                            นำไปใช้กับทุกหวย ({activeLotteries.length} รายการ)
                                        </Button>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">หวยที่ลูกสายแจกหลานไปแล้วเกิน จะถูกปรับเป็นค่าสูงสุดอัตโนมัติ</span>
                                    </div>
                                </>
                            )}

                            {/* Member: ตั้งผลักขึ้นสายบนพร้อมกัน — คัดลอกไปหลายหวยได้ */}
                            {!isAgent && (
                                <div className="flex flex-wrap items-center gap-3 p-3 bg-blue-50/80 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-lg">
                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">ตั้งผลักขึ้นสายบนพร้อมกัน:</span>
                                    <Select
                                        value={String(bulkPushPercent)}
                                        onValueChange={(v) => setBulkPushPercent(parseInt(v, 10))}
                                    >
                                        <SelectTrigger className="w-[88px] h-9 font-mono font-bold border-2 border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Array.from({ length: Math.floor(myGlobalSharePercent) + 1 }, (_, i) => i).map((p) => (
                                                <SelectItem key={p} value={String(p)} className="font-mono">{p}%</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="border-blue-400 text-blue-700 dark:border-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                                        onClick={() => {
                                            const next: Record<string, number> = {};
                                            activeLotteries.forEach((l) => { next[l.id] = bulkPushPercent; });
                                            setModifiedPushToUpline((prev) => ({ ...prev, ...next }));
                                        }}
                                    >
                                        นำไปใช้กับทุกหวย ({activeLotteries.length} รายการ)
                                    </Button>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">เลือก % แล้วกดปุ่มเพื่อคัดลอกไปทุกหวย</span>
                                </div>
                            )}
                        </div>

                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    {isAgent ? (
                                        // Agent columns: หวย | หุ้นที่ได้มา | สู้ตัวเรา | ให้สายงาน | แจกลูกสายแล้ว
                                        <TableRow className="bg-muted/50 border-b border-border/50">
                                            <TableHead className="text-slate-500 dark:text-slate-400 font-semibold text-center w-[5%] py-4">#</TableHead>
                                            <TableHead className="text-slate-700 dark:text-slate-200 font-bold w-[25%]">หวย</TableHead>
                                            <TableHead className="text-slate-500 dark:text-slate-400 font-semibold text-center w-[12%] text-xs uppercase tracking-wide">หุ้นที่ได้มา</TableHead>
                                            <TableHead className="text-amber-600 dark:text-amber-400 font-bold text-center w-[15%] bg-amber-50/50 dark:bg-amber-900/10 border-l border-amber-100 dark:border-amber-900/20">สู้ตัวเรา</TableHead>
                                            <TableHead className="text-blue-600 dark:text-blue-400 font-bold text-center w-[18%] bg-blue-50/50 dark:bg-blue-900/10">ให้สายงาน</TableHead>
                                            <TableHead className="text-red-600 dark:text-red-400 font-bold text-center w-[15%] bg-red-50/50 dark:bg-red-900/10 border-l border-red-100 dark:border-red-900/20 text-xs">แจกลูกสายแล้ว</TableHead>
                                        </TableRow>
                                    ) : (
                                        // Member ไม่ถือหุ้น — หุ้นคือของเรา. ตั้งได้เฉพาะ "ผลักขึ้นสายบน" = เราผลัก % ขึ้นไป → เราถือน้อยลง
                                        <TableRow className="bg-muted/50 border-b border-border/50">
                                            <TableHead className="text-slate-500 dark:text-slate-400 font-semibold text-center w-[5%] py-4">#</TableHead>
                                            <TableHead className="text-slate-700 dark:text-slate-200 font-bold w-[30%]">หวย</TableHead>
                                            <TableHead className="text-slate-500 dark:text-slate-400 font-semibold text-center w-[20%] text-xs uppercase tracking-wide" title="หุ้นของเรา (ที่ได้จากสายบน)">หุ้นของเรา</TableHead>
                                            <TableHead className="text-blue-600 dark:text-blue-400 font-bold text-center w-[20%] bg-blue-50/50 dark:bg-blue-900/10" title="เราผลัก % นี้ขึ้นสายบน → เราถือน้อยลง">ผลักขึ้นสายบน</TableHead>
                                            <TableHead className="text-amber-600 dark:text-amber-400 font-bold text-center w-[25%] bg-amber-50/50 dark:bg-amber-900/10 border-l border-amber-100 dark:border-amber-900/20" title="เราถือ = หุ้นของเรา − ผลักขึ้นสายบน">เราถือ</TableHead>
                                        </TableRow>
                                    )}
                                </TableHeader>
                                <TableBody>
                                    {activeLotteriesGrouped.flatMap(({ groupId, groupName, lotteries: groupLotteries }, groupIndex) => {
                                        const startIdx = activeLotteriesGrouped.slice(0, groupIndex).reduce((s, gr) => s + gr.lotteries.length, 0);
                                        return [
                                            <TableRow key={`group-${groupId ?? "none"}`} className="bg-secondary/80 border-y-2 border-border/30">
                                                <TableCell colSpan={isAgent ? 6 : 5} className="py-2 px-4 font-bold text-slate-700 dark:text-slate-200 text-sm">
                                                    {groupName} ({groupLotteries.length} รายการ)
                                                </TableCell>
                                            </TableRow>,
                                            ...groupLotteries.map((lottery, i) => {
                                                const idx = startIdx + i + 1;
                                                const myShareForLottery = getMyShareForLottery(lottery.id);
                                                const currentGiven = getCurrentGivenForLottery(lottery.id);
                                                const hasOverride = overridesMap.has(lottery.id);

                                                if (isAgent) {
                                                    // Agent logic: editable "ให้สายงาน"
                                                    // Per-lottery distributed: how much this agent already gave to THEIR children for this lottery
                                                    const globalMaxDistribute = selectedDownline.maxDistributedShare || 0;
                                                    const perLotteryDist = perLotteryDistributed[lottery.id];
                                                    // Use per-lottery distributed if available, otherwise fall back to global
                                                    const effectiveDistributed = perLotteryDist !== undefined ? perLotteryDist : globalMaxDistribute;
                                                    const minGivenAllowed = effectiveDistributed;
                                                    const maxGivenAllowed = Math.floor(myShareForLottery);

                                                    const editedGiven = modifiedShares[lottery.id] ?? currentGiven;
                                                    const displayHold = Math.max(0, myShareForLottery - editedGiven);
                                                    const isModified = modifiedShares[lottery.id] !== undefined;

                                                    const rangeLength = Math.max(0, maxGivenAllowed - minGivenAllowed + 1);
                                                    const options = rangeLength > 0 ? Array.from({ length: rangeLength }, (_, i) => minGivenAllowed + i) : [];

                                                    return (
                                                        <TableRow key={lottery.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors border-b border-slate-100 dark:border-slate-800/50">
                                                            <TableCell className="text-center font-mono text-slate-400 text-sm py-4">{idx}</TableCell>
                                                            <TableCell>
                                                                <div className="flex items-center gap-3">
                                                                    <FlagIcon code={getLotteryFlagCode(lottery.name)} size={24} className="rounded shadow-sm" />
                                                                    <div>
                                                                        <span className="font-medium text-slate-800 dark:text-slate-200">{lottery.name}</span>
                                                                        {hasOverride && <Badge variant="secondary" className="text-[10px] h-5 px-1 ml-2 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">ค่าเฉพาะ</Badge>}
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-center font-mono text-slate-400 font-medium text-lg">{myShareForLottery}%</TableCell>

                                                            {/* สู้ตัวเรา (Calculated) */}
                                                            <TableCell className="text-center font-mono text-lg font-bold text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-900/10 border-l border-amber-100 dark:border-amber-900/20">
                                                                {displayHold}%
                                                            </TableCell>

                                                            {/* ให้สายงาน (Editable Select) */}
                                                            <TableCell className="p-3 bg-blue-50/30 dark:bg-blue-900/5">
                                                                <div className="relative flex items-center justify-center">
                                                                    {rangeLength <= 0 ? (
                                                                        <Badge variant="destructive">ตั้งค่าไม่ถูกต้อง</Badge>
                                                                    ) : (
                                                                        <Select
                                                                            value={String(editedGiven)}
                                                                            onValueChange={(val) => {
                                                                                const newGiven = parseFloat(val);
                                                                                setModifiedShares((prev) => ({ ...prev, [lottery.id]: newGiven }));
                                                                            }}
                                                                        >
                                                                            <SelectTrigger className={`w-full max-w-[120px] h-11 text-center font-bold text-lg border-2 ${isModified
                                                                                ? "bg-blue-100 border-blue-400 text-blue-900 dark:bg-blue-900/40 dark:border-blue-500 dark:text-blue-100 ring-2 ring-blue-500/20"
                                                                                : hasOverride ? "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-900/20 dark:border-amber-700 dark:text-amber-300" : "bg-card border-blue-200 text-blue-900 dark:border-blue-900/50 dark:text-blue-400 hover:border-blue-300"
                                                                                }`}>
                                                                                <SelectValue>{editedGiven}</SelectValue>
                                                                            </SelectTrigger>
                                                                            <SelectContent className="max-h-[300px]">
                                                                                {options.map((opt) => (
                                                                                    <SelectItem key={opt} value={String(opt)} className="font-mono justify-center font-bold">
                                                                                        {opt}%
                                                                                    </SelectItem>
                                                                                ))}
                                                                            </SelectContent>
                                                                        </Select>
                                                                    )}
                                                                </div>
                                                            </TableCell>

                                                            {/* แจกลูกสายแล้ว (Read-only — per-lottery distributed to grandchildren) */}
                                                            <TableCell className="text-center bg-red-50/30 dark:bg-red-900/5 border-l border-red-100 dark:border-red-900/20">
                                                                {effectiveDistributed > 0 ? (
                                                                    <span className="font-mono text-lg font-bold text-red-600 dark:text-red-400">{effectiveDistributed}%</span>
                                                                ) : (
                                                                    <span className="font-mono text-sm text-slate-400">0%</span>
                                                                )}
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                } else {
                                                    // Member ไม่ถือหุ้น — ตั้งได้เฉพาะ ผลักขึ้นสายบน → เราถือน้อยลง
                                                    const currentPush = getCurrentPushForLottery(lottery.id);
                                                    const editedPush = modifiedPushToUpline[lottery.id] ?? currentPush;
                                                    const displayHold = Math.max(0, Math.floor(myShareForLottery - editedPush));

                                                    return (
                                                        <TableRow key={lottery.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors border-b border-slate-100 dark:border-slate-800/50">
                                                            <TableCell className="text-center font-mono text-slate-400 text-sm py-4">{idx}</TableCell>
                                                            <TableCell>
                                                                <div className="flex items-center gap-3">
                                                                    <FlagIcon code={getLotteryFlagCode(lottery.name)} size={24} className="rounded shadow-sm" />
                                                                    <div>
                                                                        <span className="font-medium text-slate-800 dark:text-slate-200">{lottery.name}</span>
                                                                        {hasOverride && <Badge variant="secondary" className="text-[10px] h-5 px-1 ml-2 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">ค่าเฉพาะ</Badge>}
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="text-center font-mono text-slate-400 font-medium text-lg">{myShareForLottery}%</TableCell>

                                                            {/* ผลักขึ้นสายบน (Editable) — เราผลัก % นี้ขึ้นไป → เราถือน้อยลง */}
                                                            <TableCell className="p-3 bg-blue-50/30 dark:bg-blue-900/5 text-center">
                                                                <Select
                                                                    value={String(editedPush)}
                                                                    onValueChange={(val) => {
                                                                        setModifiedPushToUpline((prev) => ({ ...prev, [lottery.id]: parseFloat(val) }));
                                                                    }}
                                                                >
                                                                    <SelectTrigger className={`w-full max-w-[100px] h-11 text-center font-mono font-bold text-blue-700 dark:text-blue-300 border-2 border-blue-200 dark:border-blue-800 ${modifiedPushToUpline[lottery.id] !== undefined ? "ring-2 ring-blue-500/30" : ""}`}>
                                                                        <SelectValue>{editedPush}%</SelectValue>
                                                                    </SelectTrigger>
                                                                    <SelectContent>
                                                                        {Array.from({ length: Math.max(0, Math.floor(myShareForLottery)) + 1 }, (_, i) => i).map((opt) => (
                                                                            <SelectItem key={opt} value={String(opt)} className="font-mono justify-center">{opt}%</SelectItem>
                                                                        ))}
                                                                    </SelectContent>
                                                                </Select>
                                                            </TableCell>

                                                            {/* เราถือ (Calculated) = หุ้นของเรา − ผลักขึ้นสายบน */}
                                                            <TableCell className="p-3 bg-amber-50/50 dark:bg-amber-900/10 border-l border-amber-100 dark:border-amber-900/20 text-center font-mono text-lg font-bold text-amber-700 dark:text-amber-300">
                                                                {displayHold}%
                                                            </TableCell>
                                                        </TableRow>
                                                    );
                                                }
                                            }),
                                        ];
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // ──────────────────────────────────────────────────
    // VIEW: Downline Selection List
    // ──────────────────────────────────────────────────
    return (
        <div className="space-y-6 container mx-auto pb-20 pt-6">
            <div className="flex items-center">
                <Button variant="outline" size="sm" onClick={() => setLocation("/members")} className="gap-2">
                    <ArrowLeft className="h-4 w-4" /> กลับหน้ารายชื่อสมาชิก
                </Button>
            </div>

            {/* Header Section */}
            <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-gradient-to-br from-indigo-900 via-blue-900 to-slate-900 border border-white/10">
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 mix-blend-overlay"></div>
                <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/20 rounded-full blur-[100px] -mr-32 -mt-32 pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/20 rounded-full blur-[80px] -ml-20 -mb-20 pointer-events-none" />

                <div className="relative z-10 p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex items-center gap-5">
                        <div className="p-3.5 bg-gradient-to-br from-blue-400 to-indigo-600 rounded-xl shadow-lg ring-1 ring-white/20">
                            <ShieldCheck className="h-8 w-8 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/30 text-blue-200 border border-blue-400/30 tracking-wider uppercase">
                                    จัดการความเสี่ยง
                                </span>
                            </div>
                            <h1 className="text-3xl font-bold text-white tracking-tight drop-shadow-md">
                                ตั้งถือสู้รายหวย <span className="opacity-60 font-light text-2xl ml-2">Per-Lottery Share</span>
                            </h1>
                            <p className="text-blue-200/80 mt-1 max-w-lg text-sm font-light">
                                เลือกลูกสายที่ต้องการตั้งค่า แล้วกำหนดเปอร์เซ็นต์ถือสู้แยกตามหวยแต่ละตัวได้
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Breadcrumb Navigation */}
            <div className="flex items-center flex-wrap gap-2 mb-4 text-sm bg-card/50 p-3 rounded-xl border border-border/50 backdrop-blur-sm">
                <div
                    className={`flex items-center gap-1 ${viewStack.length > 0 ? "cursor-pointer hover:text-indigo-500 hover:underline transition-colors text-slate-600 dark:text-slate-400" : "font-bold text-indigo-600 dark:text-indigo-400"}`}
                    onClick={() => viewStack.length > 0 && handleJumpTo(-1)}
                >
                    <div className="p-1 rounded-md bg-indigo-100 dark:bg-indigo-900/50">
                        <Users className="h-4 w-4" />
                    </div>
                    <span>{user?.username} (คุณ)</span>
                </div>

                {viewStack.map((item, index) => {
                    if (item.id === user?.id) return null;
                    return (
                        <div key={item.id} className="flex items-center gap-2 animate-in fade-in slide-in-from-left-2 duration-300">
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                            <span
                                className="cursor-pointer hover:text-indigo-500 hover:underline transition-colors text-slate-600 dark:text-slate-400"
                                onClick={() => handleJumpTo(index)}
                            >
                                {item.name}
                            </span>
                        </div>
                    );
                })}

                {viewStack.length > 0 && (
                    <div className="flex items-center gap-2 animate-in fade-in slide-in-from-left-2 duration-300">
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                        <span className="font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-800/50">
                            {currentViewUserInfo?.username || "..."}
                        </span>
                    </div>
                )}
            </div>

            {/* Search Controls */}
            <Card className="border-0 shadow-lg bg-card/80 backdrop-blur-xl ring-1 ring-border/50">
                <CardContent className="p-6">
                    <div className="w-full xl:w-1/3">
                        <Label className="text-slate-600 dark:text-slate-400 font-semibold px-1 mb-2 block">ค้นหาลูกสาย (Search)</Label>
                        <div className="relative">
                            <Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
                            <Input
                                placeholder="พิมพ์ชื่อเพื่อค้นหา..."
                                className="pl-11 h-12 bg-muted/20 border-border/50 focus:ring-blue-500/30 font-medium"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Loading State */}
            {isLoadingDownlines && (
                <div className="flex items-center justify-center py-16">
                    <div className="flex flex-col items-center gap-3 text-slate-400">
                        <div className="h-8 w-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm">กำลังโหลดข้อมูลสายงาน...</span>
                    </div>
                </div>
            )}

            {/* Agent Cards */}
            {agentDownlines.length > 0 && (
                <div>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 rounded-lg">
                            <Users className="h-5 w-5" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">สายงาน (Agents)</h2>
                        <Badge variant="secondary" className="text-xs">{agentDownlines.length} ราย</Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {agentDownlines.map((u) => (
                            <div
                                key={u.id}
                                className="group relative bg-card rounded-xl border border-border shadow-md hover:shadow-xl hover:border-indigo-300 dark:hover:border-indigo-700 transition-all duration-200 overflow-hidden cursor-pointer"
                                onClick={() => handleSelectDownline(u)}
                            >
                                <div className="h-1 bg-gradient-to-r from-indigo-500 to-blue-500 group-hover:h-1.5 transition-all" />
                                <div className="p-5">
                                    <div className="flex items-start justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-100 to-blue-100 dark:from-indigo-900/50 dark:to-blue-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-sm border border-indigo-200 dark:border-indigo-800">
                                                {u.username.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                                    {u.username}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{u.name || "-"}</p>
                                            </div>
                                        </div>
                                        <Badge className="bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border-indigo-100 dark:border-indigo-800/50 text-[10px] uppercase font-bold">
                                            {u.level}
                                        </Badge>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        {/* เราถือ - แสดงอย่างเดียว */}
                                        {(() => {
                                            const parentShare = currentViewUserId === user?.id
                                                ? myGlobalSharePercent
                                                : parseFloat(currentViewUserInfo?.sharePercent || "0");
                                            const childReceived = u.maxReceivedShare ?? parseFloat(u.sharePercent || "0");
                                            const myHold = Math.max(0, parentShare - childReceived);
                                            return (
                                                <div className="text-center">
                                                    <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">เราถือ</p>
                                                    <p className="text-lg font-bold font-mono text-violet-500 dark:text-violet-400">{myHold}%</p>
                                                </div>
                                            );
                                        })()}
                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-slate-400 hover:text-indigo-600 p-1 h-8 w-8"
                                                onClick={(e) => { e.stopPropagation(); handleDrillDown(u); }}
                                                title="ดูลูกสายของเอเย่นต์นี้"
                                            >
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="default"
                                                size="sm"
                                                className="bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white shadow-md text-xs h-8 px-3"
                                                onClick={(e) => { e.stopPropagation(); handleSelectDownline(u); }}
                                            >
                                                <Settings2 className="h-3.5 w-3.5 mr-1" />
                                                ตั้งค่ารายหวย
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Member Cards */}
            {memberDownlines.length > 0 && (
                <div className="mt-8">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="p-2 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-lg">
                            <Users className="h-5 w-5" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">สมาชิก (Members)</h2>
                        <Badge variant="secondary" className="text-xs">{memberDownlines.length} ราย</Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {memberDownlines.map((u) => (
                            <div
                                key={u.id}
                                className="group relative bg-card rounded-xl border border-border shadow-md hover:shadow-xl hover:border-emerald-300 dark:hover:border-emerald-700 transition-all duration-200 overflow-hidden cursor-pointer"
                                onClick={() => handleSelectDownline(u)}
                            >
                                <div className="h-1 bg-gradient-to-r from-emerald-500 to-teal-500 group-hover:h-1.5 transition-all" />
                                <div className="p-5">
                                    <div className="flex items-start justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-900/50 dark:to-teal-900/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-sm border border-emerald-200 dark:border-emerald-800">
                                                {u.username.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                                                    {u.username}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{u.name || "-"}</p>
                                            </div>
                                        </div>
                                        <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 text-[10px] uppercase font-bold">
                                            member
                                        </Badge>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <div className="text-center">
                                            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">ได้มา</p>
                                            <p className="text-lg font-bold font-mono text-blue-600 dark:text-blue-400">{u.maxReceivedShare ?? parseFloat(u.sharePercent || "0")}%</p>
                                        </div>
                                        <Button
                                            variant="default"
                                            size="sm"
                                            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md text-xs h-8 px-3"
                                            onClick={(e) => { e.stopPropagation(); handleSelectDownline(u); }}
                                        >
                                            <Settings2 className="h-3.5 w-3.5 mr-1" />
                                            ตั้งค่ารายหวย
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Empty State */}
            {!isLoadingDownlines && downlines.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                    <Users className="h-16 w-16 mb-4 opacity-30" />
                    <p className="text-lg font-medium">ไม่พบสายงาน</p>
                    <p className="text-sm">ยังไม่มีลูกสายในระดับนี้</p>
                </div>
            )}

            {!isLoadingDownlines && downlines.length > 0 && filteredDownlines.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <Search className="h-12 w-12 mb-3 opacity-30" />
                    <p className="text-lg font-medium">ไม่พบผลลัพธ์</p>
                    <p className="text-sm">ลองค้นหาด้วยคำอื่น</p>
                </div>
            )}

            {/* My Own Per-Lottery Share (Read-only reference) */}
            {activeLotteries.length > 0 && (
                <div className="rounded-2xl border border-border shadow-xl overflow-hidden bg-card mt-8">
                    <div className="px-6 py-4 bg-muted/30 border-b border-border/30 flex items-center gap-3">
                        <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-lg">
                            <Percent className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">% ถือสู้ของฉันรายหวย</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">หุ้นที่คุณได้รับจากหัวสาย (อ่านอย่างเดียว)</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold ml-auto">
                            หุ้นรวม: {myGlobalSharePercent}%
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-muted/50 border-b border-border/50">
                                    <TableHead className="text-slate-500 dark:text-slate-400 font-semibold text-center w-[5%] py-4">#</TableHead>
                                    <TableHead className="text-foreground text-foreground/90 font-bold w-[40%]">หวย</TableHead>
                                    <TableHead className="text-blue-600 dark:text-blue-400 font-bold text-center w-[25%]">% ที่หัวสายให้ (เฉพาะหวย)</TableHead>
                                    <TableHead className="text-muted-foreground dark:text-muted-foreground/80 font-semibold text-center w-[25%] text-xs uppercase tracking-wide">ค่าที่ใช้งานจริง</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {activeLotteriesGrouped.flatMap(({ groupId, groupName, lotteries: groupLotteries }, groupIndex) => {
                                    const startIdx = activeLotteriesGrouped.slice(0, groupIndex).reduce((s, gr) => s + gr.lotteries.length, 0);
                                    return [
                                        <TableRow key={`my-group-${groupId ?? "none"}`} className="bg-secondary/80 border-y-2 border-border/30">
                                            <TableCell colSpan={4} className="py-2 px-4 font-bold text-foreground text-foreground/90 text-sm">
                                                {groupName} ({groupLotteries.length} รายการ)
                                            </TableCell>
                                        </TableRow>,
                                        ...groupLotteries.map((lottery, i) => {
                                            const idx = startIdx + i + 1;
                                            const receivedOverride = receivedOverridesMap.get(lottery.id);
                                            const receivedShare = receivedOverride ? parseFloat(receivedOverride.sharePercent) : null;
                                            const rs = myRiskSettingsMap.get(lottery.id);
                                            const ownPerLotteryShare = rs?.sharePercent != null ? parseFloat(String(rs.sharePercent)) : null;
                                            const effectiveShare = receivedShare !== null
                                                ? receivedShare
                                                : ownPerLotteryShare !== null
                                                    ? ownPerLotteryShare
                                                    : myGlobalSharePercent;
                                            return (
                                                <TableRow key={lottery.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors border-b border-slate-100 dark:border-slate-800/50">
                                                    <TableCell className="text-center font-mono text-slate-400 text-sm py-3">{idx}</TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-3">
                                                            <FlagIcon code={getLotteryFlagCode(lottery.name)} size={22} className="rounded shadow-sm" />
                                                            <span className="font-medium text-slate-800 dark:text-slate-200 text-sm">{lottery.name}</span>
                                                            {receivedShare !== null && (
                                                                <Badge variant="secondary" className="text-[10px] h-5 px-1 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">หัวสายตั้งให้</Badge>
                                                            )}
                                                            {receivedShare === null && ownPerLotteryShare !== null && (
                                                                <Badge variant="secondary" className="text-[10px] h-5 px-1 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">ตั้งเอง</Badge>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-center font-mono text-sm">
                                                        {receivedShare !== null ? (
                                                            <span className="font-bold text-amber-600 dark:text-amber-400">{receivedShare}%</span>
                                                        ) : ownPerLotteryShare !== null ? (
                                                            <span className="font-bold text-blue-600 dark:text-blue-400">{ownPerLotteryShare}%</span>
                                                        ) : (
                                                            <span className="text-slate-400">-</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-center font-mono font-bold text-lg text-slate-700 dark:text-slate-300">
                                                        {effectiveShare}%
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        }),
                                    ];
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            )}
        </div>
    );
}
