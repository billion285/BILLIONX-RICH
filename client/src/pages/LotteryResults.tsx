import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LotteryNavHeader } from "@/components/navigation/LotteryNavHeader";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Trophy,
  Clock,
  Ticket,
  Loader2,
  CalendarDays,
  LayoutGrid,
  LayoutList,
  Search,
  Filter,
  X,
} from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import type { Lottery, LotteryGroup, LotteryRound } from "@shared/schema";
import { LotteryFlag } from "@/components/lottery/LotteryIdentity";

interface TodayLottery extends Lottery {
  round?: LotteryRound;
  group?: LotteryGroup;
}

type ViewMode = "table" | "card";
type ResultFilter = "all" | "announced" | "pending";

export default function LotteryResults() {
  const { data: lotteryGroups } = useQuery<(LotteryGroup & { lotteries: Lottery[] })[]>({
    queryKey: ["/api/lottery-groups"],
  });

  const [selectedDate, setSelectedDate] = useState<string>("today");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<string>("all");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [tick, setTick] = useState(0);

  // Update time every 30 seconds for live filtering
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  // Generate past date options (last 14 days)
  const pastDateOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [
      { value: "today", label: "วันนี้" }
    ];
    const today = new Date();
    for (let i = 1; i <= 14; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = format(d, "yyyy-MM-dd");
      const label = format(d, "d MMM yyyy (EEEE)", { locale: th });
      options.push({ value: dateStr, label });
    }
    return options;
  }, []);

  const { data: todayLotteries, isLoading } = useQuery<TodayLottery[]>({
    queryKey: ["/api/lotteries/results", selectedDate],
    queryFn: async () => {
      const apiUrl = `/api/lotteries/results/${selectedDate}`;
      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error("Failed to fetch lotteries");
      return res.json();
    },
    refetchInterval: selectedDate === "today" ? 60000 : false,
  });

  const getGroupName = (groupId: string | null) => {
    if (!groupId) return "อื่นๆ";
    const group = lotteryGroups?.find((g) => g.id === groupId);
    return group?.name || "อื่นๆ";
  };

  // Get unique groups for filter
  const uniqueGroups = useMemo(() => {
    if (!todayLotteries) return [];
    const groups = new Set<string>();
    todayLotteries.forEach(lottery => {
      groups.add(lottery.groupId || "other");
    });
    return Array.from(groups).map(id => ({
      id,
      name: getGroupName(id === "other" ? null : id)
    }));
  }, [todayLotteries, lotteryGroups]);

  const displayDate = selectedDate === "today"
    ? new Date()
    : new Date(selectedDate);

  // Filter lotteries
  const filteredLotteries = useMemo(() => {
    if (!todayLotteries) return [];

    const now = new Date();

    return todayLotteries.filter(lottery => {
      // Hide lotteries that have no round created
      if (!lottery.round) {
        return false;
      }

      // Time filter: Only show if it has already closed
      const [closeHours, closeMinutes] = (lottery.closeTime || "23:59").split(':').map(Number);
      const closeDateObj = new Date(displayDate);
      closeDateObj.setHours(closeHours, closeMinutes, 0, 0);
      
      if (now.getTime() < closeDateObj.getTime()) {
        return false;
      }

      // Search filter
      if (searchQuery && !lottery.name.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }

      // Group filter
      if (selectedGroup !== "all") {
        const lotteryGroupId = lottery.groupId || "other";
        if (lotteryGroupId !== selectedGroup) return false;
      }

      // Result filter
      if (resultFilter === "announced" && !lottery.round?.resultAnnounced) {
        return false;
      }
      if (resultFilter === "pending" && lottery.round?.resultAnnounced) {
        return false;
      }

      return true;
    });
  }, [todayLotteries, searchQuery, selectedGroup, resultFilter, displayDate, tick]);

  // Group filtered lotteries
  const groupedLotteries = filteredLotteries.reduce((acc, lottery) => {
    const groupId = lottery.groupId || "other";
    if (!acc[groupId]) {
      acc[groupId] = [];
    }
    acc[groupId].push(lottery);
    return acc;
  }, {} as Record<string, TodayLottery[]>);

  const hasActiveFilters = searchQuery || selectedGroup !== "all" || resultFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedGroup("all");
    setResultFilter("all");
  };

  // Stats
  const totalCount = todayLotteries?.length || 0;
  const announcedCount = todayLotteries?.filter(l => l.round?.resultAnnounced).length || 0;
  const pendingCount = totalCount - announcedCount;

  return (
    <div className="space-y-6">
      <LotteryNavHeader />
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-6 w-6 text-primary" />
            {selectedDate === "today" ? "ผลหวยวันนี้" : "ผลหวยย้อนหลัง"}
          </h1>
          <p className="text-muted-foreground flex items-center gap-2 mt-1">
            <CalendarDays className="h-4 w-4" />
            {format(displayDate, "EEEE d MMMM yyyy", { locale: th })}
          </p>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === "table" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("table")}
          >
            <LayoutList className="h-4 w-4 mr-1" />
            ตาราง
          </Button>
          <Button
            variant={viewMode === "card" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("card")}
          >
            <LayoutGrid className="h-4 w-4 mr-1" />
            การ์ด
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-primary">{totalCount}</div>
            <p className="text-xs text-muted-foreground">หวยทั้งหมด</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">{announcedCount}</div>
            <p className="text-xs text-muted-foreground">ออกผลแล้ว</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{pendingCount}</div>
            <p className="text-xs text-muted-foreground">รอผล</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* Date Filter */}
            <div className="w-full sm:w-[200px]">
              <Select value={selectedDate} onValueChange={setSelectedDate}>
                <SelectTrigger>
                  <CalendarDays className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="เลือกวันที่" />
                </SelectTrigger>
                <SelectContent>
                  {pastDateOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหาหวย..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Group Filter */}
            <div className="w-full sm:w-[160px]">
              <Select value={selectedGroup} onValueChange={setSelectedGroup}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="กลุ่มหวย" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">ทุกกลุ่ม</SelectItem>
                  {uniqueGroups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Result Filter */}
            <div className="w-full sm:w-[140px]">
              <Select value={resultFilter} onValueChange={(v) => setResultFilter(v as ResultFilter)}>
                <SelectTrigger>
                  <SelectValue placeholder="สถานะ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">ทั้งหมด</SelectItem>
                  <SelectItem value="announced">ออกผลแล้ว</SelectItem>
                  <SelectItem value="pending">รอผล</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-4 w-4 mr-1" />
                ล้าง
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : filteredLotteries.length > 0 ? (
        viewMode === "table" ? (
          /* TABLE VIEW */
          <div className="space-y-6">
            {Object.entries(groupedLotteries).map(([groupId, lotteries]) => (
              <Card key={groupId}>
                <CardHeader className="py-3 bg-muted/50">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Ticket className="h-5 w-5 text-primary" />
                    {getGroupName(groupId === "other" ? null : groupId)}
                    <Badge variant="secondary" className="ml-2">
                      {lotteries.length} รายการ
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                        <TableRow>
                          <TableHead className="min-w-[200px]">ประเภทหวย</TableHead>
                          <TableHead className="text-center whitespace-nowrap">งวดหวย</TableHead>
                          <TableHead className="text-center whitespace-nowrap">วันที่</TableHead>
                          <TableHead className="text-center whitespace-nowrap">3 ตัวบน</TableHead>
                          <TableHead className="text-center whitespace-nowrap">2 ตัวบน</TableHead>
                          <TableHead className="text-center whitespace-nowrap">2 ตัวล่าง</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lotteries.sort((a, b) => {
                          const timeA = a.resultTime || "23:59";
                          const timeB = b.resultTime || "23:59";
                          return timeA.localeCompare(timeB);
                        }).map((lottery) => {
                          const hasResult = lottery.round?.resultAnnounced === true;
                          const isRefunded = lottery.round?.isRefunded === true;
                          const top3 = lottery.round?.top3Result;
                          const top2 = lottery.round?.top2Result || (top3 ? top3.slice(-2) : null);
                          const bottom2 = lottery.round?.bottom2Result;

                          return (
                            <TableRow key={lottery.id} data-testid={`row-lottery-${lottery.id}`}>
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <LotteryFlag name={lottery.name} size="md" />
                                  <div>
                                    <span className="font-medium">{lottery.name}</span>
                                    {isRefunded ? (
                                      <Badge variant="destructive" className="ml-2 text-[10px]">
                                        คืนโพย
                                      </Badge>
                                    ) : hasResult && (
                                      <Badge variant="default" className="ml-2 text-[10px] bg-green-600">
                                        ✓
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-center">
                                <span className="text-sm">
                                  {lottery.round?.roundDate ? format(new Date(lottery.round.roundDate), "dd-MM-yyyy") : "-"}
                                </span>
                              </TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <span>{format(displayDate, "dd/MM/yyyy")}</span>
                                </div>
                              </TableCell>
                              <TableCell className="text-center">
                                {isRefunded ? (
                                  <Badge variant="outline" className="text-sm font-medium border-red-200 text-red-500 bg-red-50 dark:bg-red-900/10">
                                    คืนโพย
                                  </Badge>
                                ) : hasResult && top3 ? (
                                  <Badge className="bg-primary text-lg font-bold px-3 py-1 font-mono">
                                    {top3}
                                  </Badge>
                                ) : (
                                  <div className="flex items-center justify-center gap-1 text-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span className="text-sm">รอผล</span>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-center">
                                {isRefunded ? (
                                  <span className="text-red-400 text-sm">-</span>
                                ) : hasResult && top2 ? (
                                  <Badge variant="secondary" className="text-lg font-bold px-3 py-1 font-mono">
                                    {top2}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground text-sm">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-center">
                                {isRefunded ? (
                                  <span className="text-red-400 text-sm">-</span>
                                ) : hasResult && bottom2 ? (
                                  <Badge variant="outline" className="text-lg font-bold px-3 py-1 font-mono">
                                    {bottom2}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground text-sm">-</span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          /* CARD VIEW */
          <div className="space-y-6">
            {Object.entries(groupedLotteries).map(([groupId, lotteries]) => (
              <div key={groupId} className="space-y-4">
                {/* Group Header */}
                <div className="flex items-center gap-3">
                  <Ticket className="h-5 w-5 text-primary" />
                  <h2 className="text-lg font-bold">
                    {getGroupName(groupId === "other" ? null : groupId)}
                  </h2>
                  <Badge variant="secondary">
                    {lotteries.length} รายการ
                  </Badge>
                </div>

                {/* Lottery Cards Grid */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {lotteries.sort((a, b) => {
                    const timeA = a.resultTime || "23:59";
                    const timeB = b.resultTime || "23:59";
                    return timeA.localeCompare(timeB);
                  }).map((lottery) => {
                    const hasResult = lottery.round?.resultAnnounced === true;
                    const isRefunded = lottery.round?.isRefunded === true;
                    const top3 = lottery.round?.top3Result;
                    const top2 = lottery.round?.top2Result || (top3 ? top3.slice(-2) : null);
                    const bottom2 = lottery.round?.bottom2Result;

                    return (
                      <Card
                        key={lottery.id}
                        data-testid={`card-lottery-${lottery.id}`}
                        className="overflow-hidden hover:shadow-lg transition-shadow"
                      >
                        {/* Card Header */}
                        <CardHeader className="p-4 pb-3 bg-muted/30">
                          <div className="flex items-center gap-3">
                            <LotteryFlag name={lottery.name} size="lg" />
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold truncate">{lottery.name}</h3>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                  งวด {lottery.round?.roundDate ? format(new Date(lottery.round.roundDate), "dd-MM-yyyy") : "-"}
                                </span>
                                <span className="text-xs text-muted-foreground flex items-center gap-1">
                                  <CalendarDays className="h-3 w-3" />
                                  {format(displayDate, "dd/MM/yyyy")}
                                </span>
                                {isRefunded ? (
                                  <Badge variant="destructive" className="text-[10px]">
                                    คืนโพย
                                  </Badge>
                                ) : hasResult && (
                                  <Badge variant="default" className="text-[10px] bg-green-600">
                                    ออกผลแล้ว
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </CardHeader>

                        <CardContent className="p-4 pt-0">
                          {isRefunded ? (
                            <div className="flex flex-col items-center justify-center py-6 text-center mt-3 bg-red-50 dark:bg-red-900/10 rounded-lg">
                              <span className="text-lg font-bold text-red-500">คืนโพย</span>
                              <span className="text-xs text-muted-foreground mt-1">งดออกรางวัล</span>
                            </div>
                          ) : hasResult ? (
                            <div className="space-y-3 mt-3">
                              {/* 3 ตัวบน */}
                              {top3 && (
                                <div className="bg-primary/10 rounded-lg p-3 text-center">
                                  <span className="text-xs text-muted-foreground">3 ตัวบน</span>
                                  <div className="text-3xl font-black font-mono tracking-widest text-primary mt-1">
                                    {top3}
                                  </div>
                                </div>
                              )}

                              {/* 2 ตัว */}
                              <div className="grid grid-cols-2 gap-2">
                                <div className="bg-muted rounded-lg p-2 text-center">
                                  <span className="text-[10px] text-muted-foreground">2 ตัวบน</span>
                                  <div className="text-xl font-bold font-mono">
                                    {top2 || "--"}
                                  </div>
                                </div>
                                <div className="bg-muted rounded-lg p-2 text-center">
                                  <span className="text-[10px] text-muted-foreground">2 ตัวล่าง</span>
                                  <div className="text-xl font-bold font-mono">
                                    {bottom2 || "--"}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center justify-center py-6 text-center mt-3">
                              <Loader2 className="h-8 w-8 text-muted-foreground animate-spin" />
                              <span className="mt-2 text-sm text-muted-foreground">รอผลออก</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* No Results */
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Trophy className="mx-auto h-12 w-12 opacity-50 mb-4" />
            {hasActiveFilters ? (
              <>
                <p className="font-medium">ไม่พบผลหวยตามเงื่อนไขที่เลือก</p>
                <Button variant="link" onClick={clearFilters} className="mt-2">
                  ล้างตัวกรองทั้งหมด
                </Button>
              </>
            ) : (
              <p>ไม่มีหวยวันนี้</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
