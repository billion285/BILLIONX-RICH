
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LucideIcon, Trophy, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { format, subDays } from "date-fns";
import { th } from "date-fns/locale";
import { DashboardLotteryCard } from "./DashboardLotteryCard";

interface DashboardLotteryTableProps {
    title: string;
    status: 'settled' | 'pending';
    icon?: LucideIcon;
    className?: string;
    reportData?: any;
    showDatePicker?: boolean;
}

export function DashboardLotteryTable({ title, status, icon: Icon, className, reportData, showDatePicker = true }: DashboardLotteryTableProps) {
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());

    // Generate date options (Last 30 days)
    const dateOptions = useMemo(() => {
        const options = [];
        const today = new Date();
        for (let i = 0; i < 30; i++) {
            const date = subDays(today, i);
            const value = format(date, "yyyy-MM-dd");
            let label = format(date, "d MMM yyyy (EEEE)", { locale: th });
            if (i === 0) label = "วันนี้ (" + label + ")";
            else if (i === 1) label = "เมื่อวาน (" + label + ")";
            options.push({ value, label, date });
        }
        return options;
    }, []);

    const handleDateChange = (value: string) => {
        const selected = dateOptions.find(opt => opt.value === value);
        if (selected) {
            setSelectedDate(selected.date);
        }
    };

    // Format for API
    const dateQueryParam = format(selectedDate, "yyyy-MM-dd");
    const isToday = format(selectedDate, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd");
    const displayDate = format(selectedDate, "d MMM yyyy", { locale: th });

    // Fetch summary report for selected date with specific status
    const { data: fetchedReport, isLoading } = useQuery({
        queryKey: [`/api/summary-report`, { range: 'custom', date: dateQueryParam, status }],
        queryFn: async () => {
            const res = await fetch(`/api/summary-report?range=custom&date=${dateQueryParam}&status=${status}`);
            if (!res.ok) throw new Error("Failed to fetch report");
            return res.json();
        },
        enabled: !reportData
    });

    const report = reportData || fetchedReport;
    const lotteries = report?.byLottery || [];
    const isSettled = status === 'settled';

    return (
        <Card className={cn("border-muted-foreground/20 shadow-sm flex flex-col", className)}>
            <CardHeader className="p-3 border-b bg-muted/20 flex-none">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <CardTitle className="flex items-center gap-2 text-base font-bold text-muted-foreground">
                        {Icon ? <Icon className="h-5 w-5 text-primary" /> : (isSettled ? <Trophy className="h-5 w-5 text-yellow-500" /> : <Clock className="h-5 w-5 text-blue-500" />)}
                        {title}
                    </CardTitle>

                    <div className="flex items-center gap-2">
                        {showDatePicker && (
                            <Select
                                value={dateQueryParam}
                                onValueChange={handleDateChange}
                            >
                                <SelectTrigger className="w-[160px] h-8 text-xs bg-background border-muted-foreground/20">
                                    <SelectValue placeholder="เลือกวันที่" />
                                </SelectTrigger>
                                <SelectContent align="end">
                                    {dateOptions.map((option) => (
                                        <SelectItem key={option.value} value={option.value} className="text-xs">
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-3 bg-muted/5">
                {isLoading && !reportData ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="flex flex-col gap-2 p-3 border rounded-lg bg-card text-card-foreground shadow-sm">
                                <div className="flex justify-between">
                                    <Skeleton className="h-4 w-24" />
                                    <Skeleton className="h-4 w-12" />
                                </div>
                                <div className="grid grid-cols-2 gap-2 mt-2">
                                    <Skeleton className="h-3 w-full" />
                                    <Skeleton className="h-3 w-full" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : lotteries.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-4">
                        {lotteries.map((item: any) => (
                            <DashboardLotteryCard
                                key={item.lotteryId}
                                lottery={item}
                                date={selectedDate}
                                status={status}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground border-dashed border-2 rounded-lg bg-muted/10 p-8">
                        <div className="opacity-20 mb-4">
                            {isSettled ? <Trophy className="h-16 w-16" /> : <Clock className="h-16 w-16" />}
                        </div>
                        <p className="text-lg font-medium">ไม่มีรายการ{isSettled ? 'ที่จบแล้ว' : 'รอผล'}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                            {isToday ? 'วันนี้ยังไม่มีรายการ' : 'เลือกวันที่อื่นเพื่อดูข้อมูล'}
                        </p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
