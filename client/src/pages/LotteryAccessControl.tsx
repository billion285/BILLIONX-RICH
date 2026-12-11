import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, ShieldAlert, Check, X, Lock, Unlock, ArrowLeft, ChevronDown, ChevronRight, Layers } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { User, LotteryGroup, Lottery } from "@shared/schema";
import { useParams, useLocation } from "wouter";

interface GroupedLotteries {
    group: LotteryGroup | null; // null = ไม่มีกลุ่ม
    lotteries: Lottery[];
}

export default function LotteryAccessControl() {
    const { user } = useAuth();
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const { id } = useParams();
    const [, setLocation] = useLocation();
    const [searchQuery, setSearchQuery] = useState("");
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

    // Fetch Target User
    const { data: targetUser, isLoading: isLoadingUser } = useQuery<User>({
        queryKey: [`/api/members/${id}`],
        enabled: !!id
    });

    // Fetch Settings
    const { data: userSettings, isLoading: isLoadingSettings } = useQuery<any[]>({
        queryKey: ["/api/user-lottery-settings", id],
        enabled: !!id,
    });

    // Fetch Upline Restrictions
    const { data: restrictions, isLoading: isLoadingRestrictions } = useQuery<Record<string, boolean>>({
        queryKey: ["/api/user-lottery-restrictions", id],
        enabled: !!id,
    });

    // Fetch All Lotteries
    const { data: lotteries } = useQuery<Lottery[]>({
        queryKey: ["/api/lotteries"],
    });

    // Fetch All Lottery Groups
    const { data: lotteryGroups } = useQuery<LotteryGroup[]>({
        queryKey: ["/api/lottery-groups"],
    });

    // Helper to check if enabled (default is true if no setting)
    const isLotteryEnabled = (lotteryId: string) => {
        if (!userSettings) return true;
        const setting = userSettings.find((s) => s.lotteryId === lotteryId);
        // If setting exists, use isEnabled. If not, default is TRUE.
        return setting ? setting.isEnabled : true;
    };

    // Helper to check if upline has restricted this lottery
    const isUplineRestricted = (lotteryId: string) => {
        if (!restrictions) return false;
        return restrictions[lotteryId] === true;
    };

    const toggleMutation = useMutation({
        mutationFn: async ({ lotteryId, isEnabled }: { lotteryId: string; isEnabled: boolean }) => {
            if (!id) return;
            return apiRequest("POST", `/api/user-lottery-settings/${id}/${lotteryId}`, {
                isEnabled,
            });
        },
        onSuccess: (data, variables) => {
            queryClient.invalidateQueries({ queryKey: ["/api/user-lottery-settings", id] });
            toast({
                title: variables.isEnabled ? "เปิดการใช้งานสำเร็จ" : "ปิดการใช้งานสำเร็จ",
                description: `อัปเดตสิทธิ์การเข้าถึงหวยสำเร็จ`,
            });
        },
        onError: (error: Error) => {
            toast({
                title: "เกิดข้อผิดพลาด",
                description: error.message,
                variant: "destructive",
            });
        },
    });

    // Group and sort lotteries by group
    const groupedLotteries = useMemo<GroupedLotteries[]>(() => {
        if (!lotteries) return [];

        // Filter by search
        const filtered = searchQuery
            ? lotteries.filter(l => l.name.toLowerCase().includes(searchQuery.toLowerCase()))
            : lotteries;

        // Build group map
        const groupMap = new Map<string | null, Lottery[]>();

        for (const lottery of filtered) {
            const gid = lottery.groupId || null;
            if (!groupMap.has(gid)) groupMap.set(gid, []);
            groupMap.get(gid)!.push(lottery);
        }

        // Build result: groups first (sorted by group name), ungrouped last
        const result: GroupedLotteries[] = [];

        if (lotteryGroups) {
            // Sort groups by name
            const sortedGroups = [...lotteryGroups].sort((a, b) => a.name.localeCompare(b.name, "th"));

            for (const group of sortedGroups) {
                const groupLotteries = groupMap.get(group.id);
                if (groupLotteries && groupLotteries.length > 0) {
                    // Sort lotteries within group by closeTime
                    groupLotteries.sort((a, b) => (a.closeTime || "").localeCompare(b.closeTime || ""));
                    result.push({ group, lotteries: groupLotteries });
                }
            }
        }

        // Ungrouped lotteries
        const ungrouped = groupMap.get(null);
        if (ungrouped && ungrouped.length > 0) {
            ungrouped.sort((a, b) => (a.closeTime || "").localeCompare(b.closeTime || ""));
            result.push({ group: null, lotteries: ungrouped });
        }

        return result;
    }, [lotteries, lotteryGroups, searchQuery]);

    const toggleGroup = (groupKey: string) => {
        setCollapsedGroups(prev => {
            const next = new Set(prev);
            if (next.has(groupKey)) {
                next.delete(groupKey);
            } else {
                next.add(groupKey);
            }
            return next;
        });
    };

    if (isLoadingUser || !targetUser) {
        return <div className="p-8 text-center">กำลังโหลดข้อมูลสมาชิก...</div>;
    }

    const renderLotteryRow = (lottery: Lottery) => {
        const enabled = isLotteryEnabled(lottery.id);
        const restricted = isUplineRestricted(lottery.id);
        return (
            <TableRow
                key={lottery.id}
                className={restricted ? "bg-muted/50 opacity-60" : ""}
            >
                <TableCell className="font-medium pl-8">
                    <div className="flex items-center gap-2">
                        {lottery.name}
                        {restricted && (
                            <Badge variant="outline" className="border-orange-500 text-orange-500 text-xs">
                                <Lock className="h-3 w-3 mr-1" />
                                ล็อค
                            </Badge>
                        )}
                    </div>
                </TableCell>
                <TableCell className="text-center">
                    {restricted ? (
                        <Badge variant="destructive">
                            <Lock className="h-3 w-3 mr-1" />
                            ระงับใช้งาน (หัวสายปิด)
                        </Badge>
                    ) : enabled ? (
                        <Badge className="bg-green-500 hover:bg-green-600">เปิดใช้งาน</Badge>
                    ) : (
                        <Badge variant="destructive">ระงับใช้งาน</Badge>
                    )}
                </TableCell>
                <TableCell className="text-right">
                    <Switch
                        checked={restricted ? false : enabled}
                        onCheckedChange={(c) => !restricted && toggleMutation.mutate({ lotteryId: lottery.id, isEnabled: c })}
                        disabled={restricted || toggleMutation.isPending}
                        className={restricted ? "opacity-50 cursor-not-allowed data-[state=unchecked]:bg-slate-600" : ""}
                    />
                </TableCell>
            </TableRow>
        );
    };

    return (
        <div className="space-y-6 container mx-auto p-4 max-w-4xl animate-in fade-in duration-500">
            <div className="flex items-center gap-4">
                <Button variant="ghost" onClick={() => setLocation("/members")}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    กลับ
                </Button>
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-bold tracking-tight text-primary flex items-center gap-2">
                        <ShieldAlert className="h-6 w-6" />
                        จัดการการเข้าถึงหวย: {targetUser.username}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        กำหนดสิทธิ์การมองเห็นและแทงหวยสำหรับ {targetUser.username} ({targetUser.name || "-"})
                    </p>
                </div>
            </div>

            <Card className="border-t-4 border-t-primary/20 shadow-lg">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>รายการหวยในระบบ</CardTitle>
                        <div className="relative w-64">
                            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="ค้นหาชื่อหวย..."
                                className="pl-8"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>ชื่อหวย</TableHead>
                                <TableHead className="w-[150px] text-center">สถานะ</TableHead>
                                <TableHead className="w-[100px] text-right">จัดการ</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {groupedLotteries.map((groupItem) => {
                                const groupKey = groupItem.group?.id || "__ungrouped__";
                                const isCollapsed = collapsedGroups.has(groupKey);
                                const groupName = groupItem.group?.name || "ไม่มีกลุ่ม";
                                const lotteryCount = groupItem.lotteries.length;

                                // Count enabled/disabled in group
                                const enabledCount = groupItem.lotteries.filter(l => isLotteryEnabled(l.id) && !isUplineRestricted(l.id)).length;

                                return (
                                    <React.Fragment key={groupKey}>
                                        {/* Group Header Row */}
                                        <TableRow
                                            className="bg-muted/30 hover:bg-muted/50 cursor-pointer select-none border-t-2 border-muted"
                                            onClick={() => toggleGroup(groupKey)}
                                        >
                                            <TableCell colSpan={3}>
                                                <div className="flex items-center gap-2 font-semibold text-sm">
                                                    {isCollapsed ? (
                                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                                    ) : (
                                                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                                    )}
                                                    <Layers className="h-4 w-4 text-primary" />
                                                    <span className="text-primary">{groupName}</span>
                                                    <Badge variant="secondary" className="ml-2 text-xs">
                                                        {lotteryCount} รายการ
                                                    </Badge>
                                                    <Badge variant="outline" className="ml-1 text-xs border-green-500 text-green-500">
                                                        เปิด {enabledCount}/{lotteryCount}
                                                    </Badge>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                        {/* Lottery Rows (collapsible) */}
                                        {!isCollapsed && groupItem.lotteries.map(renderLotteryRow)}
                                    </React.Fragment>
                                );
                            })}
                            {groupedLotteries.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                                        {searchQuery ? "ไม่พบหวยที่ค้นหา" : "ไม่มีรายการหวย"}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

// End of file
