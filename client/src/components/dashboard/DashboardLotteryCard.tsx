
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlignJustify, Users, Hash, FileText } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { LotteryFlag } from "@/components/lottery/LotteryIdentity";

interface DashboardLotteryCardProps {
    lottery: any;
    date: Date;
    status: 'settled' | 'pending';
}

export function DashboardLotteryCard({ lottery, date, status }: DashboardLotteryCardProps) {
    // Calculate values
    // For Pending: netTotal is essentially Net Exposure (often negative if winning > betting, or positive if profit)
    // For Settled: netTotal is Profit/Loss
    const profit = lottery.netTotal ?? lottery.agentTotal ?? 0;
    const isProfitPositive = profit >= 0;
    const totalBet = lottery.totalBet ?? (lottery.agentHold + lottery.companySend) ?? 0;

    return (
        <>
            <Card className="overflow-hidden border shadow-sm flex flex-col h-full hover:shadow-md transition-shadow group">
                <div className="p-3 border-b bg-muted/10 flex items-start justify-between min-h-[64px]">
                    <div className="flex items-center gap-2 overflow-hidden flex-1">
                        <div className="flex-none">
                            <LotteryFlag name={lottery.lotteryName} />
                        </div>
                        <div className="min-w-0 flex flex-col justify-center">
                            <h3 className="font-bold text-sm truncate" title={lottery.lotteryName}>{lottery.lotteryName}</h3>
                            <p className="text-[10px] text-muted-foreground">{status === 'pending' ? 'รอผล' : 'จบแล้ว'}</p>
                        </div>
                    </div>

                    <div className="text-right flex-none pl-2 flex flex-col justify-center">
                        <div className="text-[10px] text-muted-foreground mb-0.5">สุทธิ</div>
                        <div className={cn("text-sm font-black tabular-nums tracking-tight", isProfitPositive ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400")}>
                            {formatCurrency(profit)}
                        </div>
                    </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-3 bg-card">
                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                        <div className="text-muted-foreground flex items-center justify-between">ยอดแทง:</div>
                        <div className="text-right font-medium tabular-nums">{formatCurrency(totalBet)}</div>

                        <div className="text-muted-foreground flex items-center justify-between">ส่วนลด:</div>
                        <div className="text-right font-medium text-red-500 tabular-nums">{formatCurrency(lottery.agentDiscount)}</div>

                        <div className="text-muted-foreground flex items-center justify-between">รางวัล:</div>
                        <div className="text-right font-medium text-red-500 tabular-nums">{formatCurrency(lottery.agentWin)}</div>
                    </div>
                </div>
            </Card>
        </>
    );
}
