import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
    Percent,
    Save,
    Copy,
    Search,
    Target,
} from "lucide-react";
import type { Lottery, RiskSettings, LotteryGroup } from "@shared/schema";
import { FlagIcon } from "@/components/lottery/LotteryComponents";
import { getLotteryFlagCode, groupAndSortLotteries } from "@/lib/lottery-utils";
import { cn } from "@/lib/utils";

type LotteryShareSettings = {
    lotteryId: string;
    lotteryName: string;
    sharePercent: string;
};

interface LotteryShareTableProps {
    compact?: boolean;
    targetUserId?: string;
}

export function LotteryShareTable({ compact = false, targetUserId }: LotteryShareTableProps) {
    const { toast } = useToast();
    const { user } = useAuth();
    const [allSettings, setAllSettings] = useState<LotteryShareSettings[]>([]);
    const [hasChanges, setHasChanges] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [templateShare, setTemplateShare] = useState("");

    const globalSharePercent = parseFloat(user?.sharePercent || "0");

    const { data: lotteries, isLoading: lotteriesLoading } = useQuery<Lottery[]>({
        queryKey: ["/api/lotteries"],
        staleTime: 60000,
    });

    const { data: lotteryGroups = [] } = useQuery<LotteryGroup[]>({
        queryKey: ["/api/lottery-groups"],
        staleTime: 60000,
    });

    const { data: riskSettings, isLoading: settingsLoading } = useQuery<RiskSettings[] | any[]>({
        queryKey: targetUserId
            ? ["/api/risk-settings/overrides", targetUserId]
            : ["/api/risk-settings"],
        queryFn: async () => {
            const baseUrl = import.meta.env.VITE_API_URL || "";
            if (targetUserId) {
                const res = await fetch(`${baseUrl}/api/risk-settings/overrides?targetUserId=${targetUserId}`, {
                    credentials: "include"
                });
                if (!res.ok) throw new Error("Failed to fetch overrides");
                return res.json();
            } else {
                const res = await fetch(`${baseUrl}/api/risk-settings`, {
                    credentials: "include"
                });
                if (!res.ok) throw new Error("Failed to fetch settings");
                return res.json();
            }
        },
        staleTime: 30000,
    });

    useEffect(() => {
        if (lotteries && riskSettings) {
            const activeLotteries = lotteries.filter(l => l.isActive);
            // overrides have: targetUserId, lotteryId, sharePercent
            // riskSettings have: userId, lotteryId, sharePercent
            // We can map by lotteryId
            const settingsMap = new Map(riskSettings.map((s: any) => [s.lotteryId, s]));

            const initialSettings: LotteryShareSettings[] = activeLotteries.map(lottery => {
                const existing = settingsMap.get(lottery.id);
                return {
                    lotteryId: lottery.id,
                    lotteryName: lottery.name,
                    sharePercent: existing?.sharePercent !== null && existing?.sharePercent !== undefined ? existing.sharePercent.toString() : "",
                };
            });

            setAllSettings(initialSettings);
            setHasChanges(false);
        }
    }, [lotteries, riskSettings]);

    const saveAllSettingsMutation = useMutation({
        mutationFn: async (settings: LotteryShareSettings[]) => {
            const toValueOrNull = (val: string) => val === "" ? null : val;

            if (targetUserId) {
                // Save Overrides
                const promises = settings.map(s =>
                    apiRequest("POST", "/api/risk-settings/overrides", {
                        lotteryId: s.lotteryId,
                        targetUserId: targetUserId,
                        sharePercent: toValueOrNull(s.sharePercent)
                    })
                );
                return Promise.all(promises);
            } else {
                // Save Own Settings
                const promises = settings.map(s =>
                    apiRequest("POST", `/api/risk-settings/${s.lotteryId}`, {
                        sharePercent: toValueOrNull(s.sharePercent),
                    })
                );
                return Promise.all(promises);
            }
        },
        onSuccess: () => {
            toast({ title: "สำเร็จ", description: "บันทึกการตั้งค่าทั้งหมดเรียบร้อยแล้ว" });
            queryClient.invalidateQueries({ queryKey: targetUserId ? ["/api/risk-settings/overrides", targetUserId] : ["/api/risk-settings"] });
            setHasChanges(false);
        },
        onError: (error: Error) => {
            toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
        },
    });

    const handleSettingChange = (lotteryId: string, value: string) => {
        setAllSettings(prev =>
            prev.map(s =>
                s.lotteryId === lotteryId ? { ...s, sharePercent: value } : s
            )
        );
        setHasChanges(true);
    };

    const copyTemplateToAll = () => {
        if (templateShare === "") return;
        setAllSettings(prev =>
            prev.map(s => ({
                ...s,
                sharePercent: templateShare,
            }))
        );
        setHasChanges(true);
        toast({ title: "สำเร็จ", description: "คัดลอกค่าไปยังทุกหวยเรียบร้อยแล้ว" });
    };

    const filteredSettings = useMemo(() => {
        if (!searchQuery.trim()) return allSettings;
        return allSettings.filter(s =>
            s.lotteryName.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [allSettings, searchQuery]);

    const groupedFilteredSettings = useMemo(() => {
        const settingById = new Map(filteredSettings.map(s => [s.lotteryId, s]));
        const activeLotteries = (lotteries ?? []).filter(l => l.isActive);
        const grouped = groupAndSortLotteries(activeLotteries, lotteryGroups);
        return grouped
            .map(({ groupId, groupName, lotteries: list }) => ({
                groupId,
                groupName,
                settings: list.map(l => settingById.get(l.id)).filter(Boolean) as LotteryShareSettings[],
            }))
            .filter(g => g.settings.length > 0);
    }, [filteredSettings, lotteries, lotteryGroups]);

    if (lotteriesLoading || settingsLoading) {
        return (
            <Card>
                <CardContent className="p-6 space-y-4">
                    <Skeleton className="h-8 w-1/4" />
                    <div className="space-y-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-10 w-full" />
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={compact ? "border-0 shadow-none bg-transparent" : ""}>
            {!compact && (
                <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Target className="h-5 w-5 text-primary" />
                                {targetUserId ? "จัดการถือสู้รายหวย (รายบุคคล)" : "เปอร์เซ็นต์ถือสู้รายหวย"}
                            </CardTitle>
                            <CardDescription>
                                {targetUserId
                                    ? `กำหนดค่าการถือสู้รายหวยสำหรับไอดี: ${targetUserId}`
                                    : `กำหนดเงินถือสู้ที่คุณต้องการรับเอง (ค่าเริ่มต้นใช้ % รวม: ${globalSharePercent}%)`}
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
                                disabled={saveAllSettingsMutation.isPending || !hasChanges}
                            >
                                <Save className="mr-2 h-4 w-4" />
                                {saveAllSettingsMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
                            </Button>
                        </div>
                    </div>
                </CardHeader>
            )}

            {compact && (
                <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <Target className="h-5 w-5 text-primary" />
                        <h2 className="font-bold text-lg">{targetUserId ? "ตั้งค่ารายบุคคล" : "ตั้งค่าถือสู้รายหวย"}</h2>
                    </div>
                    <div className="flex gap-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="ค้นหา..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 w-[150px] h-9 text-xs"
                            />
                        </div>
                        <Button
                            size="sm"
                            onClick={() => saveAllSettingsMutation.mutate(allSettings)}
                            disabled={saveAllSettingsMutation.isPending || !hasChanges}
                        >
                            <Save className="mr-1 h-3 w-3" />
                            {saveAllSettingsMutation.isPending ? "บันทึก..." : "บันทึก"}
                        </Button>
                    </div>
                </div>
            )}

            <CardContent className={compact ? "p-0" : ""}>
                {/* Template Row */}
                <div className={cn(
                    "mb-6 p-4 rounded-xl bg-muted/30 border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                    compact && "p-3 mb-3"
                )}>
                    <div className="flex items-center gap-4">
                        <div className="p-2 bg-primary/10 rounded-full">
                            <Copy className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-foreground">คัดลอกไปทุกหวย</p>
                            <p className="text-xs text-muted-foreground">กำหนดเปอร์เซ็นต์เดียวสำหรับทุกหวย</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-card p-1 pr-2 rounded-lg border shadow-sm">
                            <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={templateShare}
                                onChange={(e) => setTemplateShare(e.target.value)}
                                placeholder="0"
                                className="text-center text-sm font-bold w-20 h-8 border-0 focus-visible:ring-0 px-1 bg-transparent"
                            />
                            <span className="text-xs font-bold text-muted-foreground">%</span>
                        </div>
                        <Button
                            size="sm"
                            onClick={copyTemplateToAll}
                            disabled={templateShare === ""}
                            className="h-10 px-4 shadow-sm"
                        >
                            <Copy className="mr-2 h-3 w-3" />
                            ใช้กับทั้งหมด
                        </Button>
                    </div>
                </div>

                <ScrollArea className={compact ? "h-[450px]" : "h-[500px]"}>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-muted/30">
                                <TableHead className={compact ? "py-2 h-9 text-xs" : ""}>หวย</TableHead>
                                <TableHead className={cn("text-center", compact ? "py-2 h-9 text-xs" : "")}>ถือสู้ %</TableHead>
                                {!compact && (
                                    <TableHead className="text-center italic text-muted-foreground font-normal">
                                        ค่าปัจจุบัน
                                    </TableHead>
                                )}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {groupedFilteredSettings.flatMap(({ groupId, groupName, settings: groupSettings }) => [
                                <TableRow key={`group-${groupId ?? "none"}`} className="bg-muted/50 border-y-2">
                                    <TableCell colSpan={compact ? 2 : 3} className="py-2 px-4 font-bold text-sm">
                                        {groupName} ({groupSettings.length} รายการ)
                                    </TableCell>
                                </TableRow>,
                                ...groupSettings.map((setting) => (
                                    <TableRow key={setting.lotteryId} className="hover:bg-muted/50">
                                        <TableCell className={compact ? "py-2" : ""}>
                                            <div className="flex items-center gap-2">
                                                <FlagIcon
                                                    code={getLotteryFlagCode(setting.lotteryName)}
                                                    size={compact ? 20 : 24}
                                                    className="rounded shadow-sm"
                                                />
                                                <span className={cn("font-medium", compact ? "text-xs" : "")}>{setting.lotteryName}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className={cn("flex justify-center", compact ? "py-2" : "")}>
                                            <Input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="0.01"
                                                value={setting.sharePercent}
                                                onChange={(e) => handleSettingChange(setting.lotteryId, e.target.value)}
                                                className={cn("text-center", compact ? "w-24 h-8 text-xs" : "w-32")}
                                                placeholder={`${globalSharePercent}%`}
                                            />
                                        </TableCell>
                                        {!compact && (
                                            <TableCell className="text-center font-mono text-sm">
                                                {setting.sharePercent !== "" ? `${setting.sharePercent}%` : `${globalSharePercent}%`}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                )),
                            ])}
                        </TableBody>
                    </Table>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}
