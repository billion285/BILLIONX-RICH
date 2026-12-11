import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Clock, AlertCircle, Search, Timer, Flame, Trophy, Lock } from "lucide-react";
import { format, isValid } from "date-fns";
import { th } from "date-fns/locale";
import type { Lottery, LotteryGroup, LotteryRound } from "@shared/schema";
import { cn } from "@/lib/utils";
import { getLotteryDay, getTimeRemaining } from "@/lib/lottery-utils";
import { LotteryFlag } from "@/components/lottery/LotteryIdentity";

// Types
export interface TodayLottery extends Lottery {
    round?: LotteryRound;
    group?: LotteryGroup;
}

// Check if a lottery opens tomorrow
function opensNextLotteryDay(lottery: TodayLottery): boolean {
    const now = new Date();
    const currentHour = now.getHours();

    const [closeHours] = lottery.closeTime.split(":").map(Number);

    if (lottery.round?.roundDate) {
        const roundDate = new Date(lottery.round.roundDate);
        const todayLotteryDay = getLotteryDay();
        return roundDate.getTime() === todayLotteryDay.getTime();
    }

    if (currentHour < 4 && closeHours >= 4) {
        return true;
    }

    return false;
}

// Premium Lottery Card Component
function LotteryCard({
    lottery,
    onClick,
    isUrgent = false
}: {
    lottery: TodayLottery;
    onClick: () => void;
    isUrgent?: boolean;
}) {
    const roundDate = lottery.round?.roundDate
        ? new Date(lottery.round.roundDate)
        : getLotteryDay();

    const [timeInfo, setTimeInfo] = useState(() => getTimeRemaining(lottery.closeTime, roundDate));

    useEffect(() => {
        const interval = setInterval(() => {
            const rd = lottery.round?.roundDate
                ? new Date(lottery.round.roundDate)
                : getLotteryDay();
            setTimeInfo(getTimeRemaining(lottery.closeTime, rd));
        }, 1000);
        return () => clearInterval(interval);
    }, [lottery.closeTime, lottery.round?.roundDate]);

    const isTimeExpired = timeInfo.isExpired;
    const isRoundOpen = lottery.round?.isOpen === true;
    const isActuallyOpen = isRoundOpen && !isTimeExpired;
    const isClosed = !isActuallyOpen;
    const hasResult = lottery.round?.resultAnnounced;

    const totalSeconds = timeInfo.hours * 3600 + timeInfo.minutes * 60 + timeInfo.seconds;
    const isClosingSoon = !isClosed && totalSeconds < 7200; // ใช้เฉพาะกับ section ด้านบน (กำลังจะปิด) การ์ดหลักจะใช้แค่ 2 สี เปิด/ปิด

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={isActuallyOpen ? { scale: 1.03, y: -4 } : { scale: 1.01 }}
            whileTap={isActuallyOpen ? { scale: 0.98 } : {}}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className={cn(
                "relative rounded-2xl overflow-hidden cursor-pointer group shadow-sm hover:shadow-md transition-all duration-300 transform-gpu",
                isClosed
                    ? hasResult
                        ? "opacity-100"
                        : "opacity-85 hover:opacity-100"
                    : "lottery-card-glow"
            )}
            onClick={isActuallyOpen ? onClick : undefined}
            data-testid={`lottery-card-${lottery.id}`}
        >
            <div className={cn(
                "absolute inset-0 transition-all duration-500 border",
                isClosed
                    ? hasResult
                        ? "bg-gradient-to-br from-card via-card to-amber-500/[0.04] border-amber-500/30 dark:border-amber-500/35"
                        : "bg-card border-border/80"
                    : "border-primary/40 lottery-card-open-bg"
            )} />

            {/* Top accent line for result cards */}
            {isClosed && hasResult && (
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500" />
            )}

            {/* Top accent line for closed cards without results */}
            {isClosed && !hasResult && (
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-slate-300 via-slate-400 to-slate-300 dark:from-slate-700 dark:via-slate-600 dark:to-slate-700" />
            )}

            {/* Shine overlay for open cards */}
            {!isClosed && (
                <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/10 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
            )}

            {/* Top shine line */}
            {!isClosed && (
                <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            )}

            <div className="relative z-10 p-2.5 sm:p-3 flex flex-col gap-2">
                {/* Top Row: Flag + Name + Subtitle (งวด ... • ปิดรับ ...) & Status Badge */}
                <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                        <div className={cn(
                            "w-7 h-5 sm:w-8.5 sm:h-6 rounded-md overflow-hidden flex items-center justify-center shrink-0 shadow-sm",
                            isClosed
                                ? hasResult
                                    ? "bg-white ring-1 ring-amber-500/30"
                                    : "bg-muted/70 ring-1 ring-border grayscale opacity-80"
                                : "bg-white/25 ring-1 ring-white/40"
                        )}>
                            <LotteryFlag name={lottery.name} size="md" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className={cn(
                                "font-extrabold text-[12.5px] sm:text-sm truncate leading-tight tracking-tight",
                                isClosed
                                    ? hasResult
                                        ? "text-foreground"
                                        : "text-foreground/80"
                                    : "text-white drop-shadow-sm"
                            )}>
                                {lottery.name}
                            </h3>
                            <p className={cn(
                                "text-[9px] sm:text-[10px] leading-tight mt-0.5 font-medium truncate tracking-tight",
                                isClosed
                                    ? hasResult
                                        ? "text-muted-foreground"
                                        : "text-muted-foreground/80"
                                    : "text-white/80"
                            )}>
                                งวด {isValid(roundDate) ? format(roundDate, "d MMM", { locale: th }) : ""}  •  ปิดรับ {lottery.closeTime}
                            </p>
                        </div>
                    </div>

                    {/* Status Badge on Right */}
                    {isActuallyOpen ? (
                        <span className="inline-flex items-center gap-1 text-[8.5px] sm:text-[10px] font-bold bg-black/25 text-emerald-300 px-1.5 sm:px-2 py-0.5 rounded-full border border-white/15 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            เปิดรับ
                        </span>
                    ) : hasResult ? (
                        <span className="inline-flex items-center gap-1 text-[8.5px] sm:text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 px-1.5 sm:px-2 py-0.5 rounded-full border border-amber-500/30 shrink-0">
                            <Trophy className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                            ผลรางวัล
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-[8.5px] sm:text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1.5 sm:px-2 py-0.5 rounded-full border border-amber-500/25 shrink-0">
                            ⏳ รอออกผล
                        </span>
                    )}
                </div>

                {/* Bottom Row: Adaptive per state */}
                {isActuallyOpen ? (
                    <div className="flex items-center justify-between gap-2 bg-black/25 dark:bg-black/35 p-2 rounded-xl border border-white/10">
                        <div className="flex flex-col min-w-0">
                            <span className="text-[9px] text-white/70 font-medium leading-none mb-0.5">เหลือเวลาอีก</span>
                            <span className="font-mono font-black text-xs sm:text-[13px] text-amber-200 tracking-wider leading-tight">
                                {String(timeInfo.hours).padStart(2, '0')}:{String(timeInfo.minutes).padStart(2, '0')}:{String(timeInfo.seconds).padStart(2, '0')}
                            </span>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            className="h-7 px-3 rounded-lg bg-white text-primary hover:bg-white/95 font-extrabold text-xs shadow-md transition-all active:scale-95 flex items-center gap-1 shrink-0"
                            data-testid={`button-bet-${lottery.id}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onClick();
                            }}
                        >
                            <span>แทงหวย</span>
                            <span className="text-[11px] leading-none">➔</span>
                        </Button>
                    </div>
                ) : hasResult ? (
                    <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-amber-50/70 to-yellow-50/50 dark:from-amber-950/30 dark:to-yellow-950/20 p-2 rounded-xl border border-amber-500/25">
                        <div className="text-center flex-1">
                            <div className="text-[9px] font-semibold text-amber-800 dark:text-amber-300 leading-none mb-1">
                                {lottery.round?.top3Result ? "3 ตัวบน" : "2 ตัวบน"}
                            </div>
                            <div className="font-mono font-black text-sm sm:text-base text-amber-600 dark:text-amber-400 tracking-wider leading-none">
                                {lottery.round?.top3Result || lottery.round?.top2Result || "-"}
                            </div>
                        </div>
                        <div className="h-6 w-px bg-amber-500/25" />
                        <div className="text-center flex-1">
                            <div className="text-[9px] font-semibold text-amber-800 dark:text-amber-300 leading-none mb-1">2 ตัวล่าง</div>
                            <div className="font-mono font-black text-sm sm:text-base text-amber-600 dark:text-amber-400 tracking-wider leading-none">
                                {lottery.round?.bottom2Result || "-"}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-between gap-2 bg-muted/50 dark:bg-muted/30 p-2 rounded-xl border border-border/50">
                        <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
                            <Lock className="w-3.5 h-3.5 shrink-0 text-muted-foreground/70" />
                            <span className="text-[11px] font-medium truncate">ปิดรับงวดนี้แล้ว</span>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-muted text-muted-foreground font-bold text-[10px] sm:text-[11px] shrink-0">
                            ปิดรับ
                        </span>
                    </div>
                )}
            </div>
        </motion.div>
    );
}


// Main Lottery Selection Component
export function LotterySelection({
    lotteries,
    groups,
    onSelect,
    showClosingSoon = true,
    showClosed = false,
    showResults = false,
}: {
    lotteries: TodayLottery[];
    groups: LotteryGroup[];
    onSelect: (lottery: TodayLottery) => void;
    showClosingSoon?: boolean;
    showClosed?: boolean;
    showResults?: boolean;
}) {
    const [tick, setTick] = useState(0);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedGroup, setSelectedGroup] = useState<string>("all");

    useEffect(() => {
        const interval = setInterval(() => setTick(n => n + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    const isLotteryActuallyOpen = (lottery: TodayLottery): boolean => {
        const isRoundOpen = lottery.round?.isOpen === true;
        const rd = lottery.round?.roundDate
            ? new Date(lottery.round.roundDate)
            : getLotteryDay();
        const timeRemaining = getTimeRemaining(lottery.closeTime, rd);
        return isRoundOpen && !timeRemaining.isExpired;
    };

    const getTimeRemainingSeconds = (lottery: TodayLottery): number => {
        const rd = lottery.round?.roundDate
            ? new Date(lottery.round.roundDate)
            : getLotteryDay();
        const timeInfo = getTimeRemaining(lottery.closeTime, rd);
        return timeInfo.hours * 3600 + timeInfo.minutes * 60 + timeInfo.seconds;
    };

    const getCloseDateForSorting = (lottery: TodayLottery): Date => {
        const roundDate = lottery.round?.roundDate
            ? new Date(String(lottery.round.roundDate))
            : getLotteryDay();
        const [closeHours, closeMinutes] = lottery.closeTime.split(":").map(Number);
        const closeDate = new Date(roundDate);
        closeDate.setHours(closeHours, closeMinutes, 0, 0);

        if (closeHours < 4) {
            closeDate.setDate(closeDate.getDate() + 1);
        }
        return closeDate;
    };

    const sortLotteries = (lotteriesList: TodayLottery[]): TodayLottery[] => {
        return [...lotteriesList].sort((a, b) => {
            const aIsOpen = isLotteryActuallyOpen(a);
            const bIsOpen = isLotteryActuallyOpen(b);
            const aHasResult = a.round?.resultAnnounced ?? false;
            const bHasResult = b.round?.resultAnnounced ?? false;

            if (aIsOpen !== bIsOpen) return aIsOpen ? -1 : 1;
            if (aHasResult !== bHasResult) return aHasResult ? 1 : -1;

            const aCloseDate = getCloseDateForSorting(a);
            const bCloseDate = getCloseDateForSorting(b);
            return aCloseDate.getTime() - bCloseDate.getTime();
        });
    };

    // Closing soon lotteries (less than 3 hours remaining)
    const closingSoonLotteries = useMemo(() => {
        return lotteries
            .filter(lottery => {
                const isOpen = isLotteryActuallyOpen(lottery);
                if (!isOpen) return false;
                const remainingSeconds = getTimeRemainingSeconds(lottery);
                return remainingSeconds > 0 && remainingSeconds < 10800;
            })
            .sort((a, b) => getTimeRemainingSeconds(a) - getTimeRemainingSeconds(b))
            .slice(0, 4);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lotteries, tick]);

    // Filter and group lotteries
    const { groupedLotteries, openCount } = useMemo(() => {
        const grouped: Record<string, TodayLottery[]> = {};
        let count = 0;

        lotteries.forEach((lottery) => {
            const isOpen = isLotteryActuallyOpen(lottery);

            if (searchQuery && !lottery.name.toLowerCase().includes(searchQuery.toLowerCase())) {
                return;
            }

            if (selectedGroup !== "all" && lottery.groupId !== selectedGroup) {
                return;
            }

            if (!isOpen && !opensNextLotteryDay(lottery) && !showClosed) {
                return;
            }

            if (isOpen) count++;

            const groupId = lottery.groupId || "other";
            if (!grouped[groupId]) {
                grouped[groupId] = [];
            }
            grouped[groupId].push(lottery);
        });

        Object.keys(grouped).forEach((groupId) => {
            grouped[groupId] = sortLotteries(grouped[groupId]);
        });

        return { groupedLotteries: grouped, openCount: count };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lotteries, tick, searchQuery, selectedGroup]);

    const getGroupName = (groupId: string) => {
        const group = groups.find((g) => g.id === groupId);
        return group?.name || "อื่นๆ";
    };

    const getGroupOpenCount = (groupLotteries: TodayLottery[]): number => {
        return groupLotteries.filter(l => isLotteryActuallyOpen(l)).length;
    };

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            {/* Closing Soon Section */}
            {showClosingSoon && closingSoonLotteries.length > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative overflow-hidden rounded-2xl border border-red-500/20"
                >
                    {/* Background */}
                    <div className="absolute inset-0 bg-gradient-to-r from-red-950/80 via-orange-950/60 to-red-950/80" />
                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(239,68,68,0.1),transparent_70%)]" />

                    <div className="relative p-4">
                        <div className="flex items-center gap-2.5 mb-4">
                            <motion.div
                                animate={{ scale: [1, 1.2, 1] }}
                                transition={{ duration: 1, repeat: Infinity }}
                            >
                                <Flame className="w-5 h-5 text-orange-400" />
                            </motion.div>
                            <h2 className="font-bold text-orange-300 text-sm">กำลังจะปิดรับเร็วๆ นี้</h2>
                            <Badge className="text-[10px] bg-red-500/20 text-red-300 border-red-500/30 hover:bg-red-500/20">
                                {closingSoonLotteries.length} รายการ
                            </Badge>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {closingSoonLotteries.map((lottery) => (
                                <LotteryCard
                                    key={`urgent-${lottery.id}`}
                                    lottery={lottery}
                                    onClick={() => onSelect(lottery)}
                                    isUrgent
                                />
                            ))}
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Lottery Groups */}
            <AnimatePresence mode="wait">
                {Object.entries(groupedLotteries)
                    .filter(([, groupLotteries]) => groupLotteries.length > 0)
                    .map(([groupId, groupLotteries], groupIndex) => {
                        const groupOpenCount = getGroupOpenCount(groupLotteries);
                        return (
                            <motion.div
                                key={groupId}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: groupIndex * 0.1 }}
                                className="space-y-3"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center gap-2">
                                        <div className="w-1 h-6 rounded-full bg-primary" />
                                        <h2 className="font-bold text-foreground text-base">{getGroupName(groupId)}</h2>
                                    </div>
                                    <Badge variant="secondary" className="text-[10px] bg-muted text-muted-foreground border-border">
                                        {groupLotteries.length} รายการ
                                    </Badge>
                                    {groupOpenCount > 0 && (
                                        <Badge className="text-[10px] bg-primary/15 text-primary border-primary/25 hover:bg-primary/15">
                                            เปิด {groupOpenCount}
                                        </Badge>
                                    )}
                                </div>

                                {/* Lottery Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                    {groupLotteries.map((lottery, i) => (
                                        <motion.div
                                            key={lottery.id}
                                            initial={{ opacity: 0, y: 15 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.03 }}
                                        >
                                            <LotteryCard
                                                lottery={lottery}
                                                onClick={() => onSelect(lottery)}
                                            />
                                        </motion.div>
                                    ))}
                                </div>
                            </motion.div>
                        );
                    })}
            </AnimatePresence>

            {/* Empty State */}
            {Object.values(groupedLotteries).every(g => g.length === 0) && (
                <div className="relative overflow-hidden rounded-2xl bg-muted/50 border border-border py-16 text-center">
                    <AlertCircle className="mx-auto h-14 w-14 text-muted-foreground mb-4" />
                    <p className="font-medium text-muted-foreground text-lg">ไม่พบหวยที่ตรงกับการค้นหา</p>
                    {searchQuery && (
                        <Button
                            variant="outline"
                            onClick={() => setSearchQuery("")}
                            className="mt-4 border-border text-foreground hover:bg-muted"
                        >
                            ล้างการค้นหา
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

export default LotterySelection;
