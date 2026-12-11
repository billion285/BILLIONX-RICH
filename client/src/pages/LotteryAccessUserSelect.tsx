import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Users,
    Search,
    ChevronRight,
    ChevronLeft,
    Shield,
    ArrowRight
} from "lucide-react";
import {
    USER_LEVELS,
    USER_LEVEL_NAMES,
    type User,
    type UserLevel
} from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";

function getLevelColor(level: UserLevel): string {
    const colors: Record<UserLevel, string> = {
        admin: "bg-red-500",
        partner: "bg-blue-500",
        super: "bg-cyan-500",
        senior: "bg-teal-500",
        master: "bg-green-500",
        superagent: "bg-purple-500",
        agent: "bg-yellow-500 text-black",
        member: "bg-gray-500",
    };
    return colors[level] || "bg-gray-500";
}

export default function LotteryAccessUserSelect() {
    const { user } = useAuth();
    const [, setLocation] = useLocation();

    // Always fetch direct children for lottery access control
    const [searchQuery, setSearchQuery] = useState("");

    const { data: members, isLoading } = useQuery<User[]>({
        queryKey: ["/api/members-with-risk", "direct"],
        queryFn: async () => {
            const res = await fetch(`/api/members-with-risk?scope=direct`);
            if (!res.ok) throw new Error("Failed to fetch members");
            return res.json();
        }
    });

    const filteredMembers = members?.filter((member) => {
        return (
            member.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (member.name || "").toLowerCase().includes(searchQuery.toLowerCase())
        );
    }) || [];

    const handleSelectUser = (memberId: string) => {
        setLocation(`/members/${memberId}/lottery-access`);
    };

    return (
        <div className="space-y-6 container mx-auto p-4 max-w-6xl animate-in fade-in duration-500">
            {/* Header */}
            <div className="bg-primary text-primary-foreground rounded-xl p-6 shadow-lg">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-primary-foreground/10 rounded-lg">
                        <Shield className="h-8 w-8" />
                    </div>
                    <div>
                        <p className="text-sm opacity-80 uppercase tracking-wider font-semibold">จัดการการเข้าถึง</p>
                        <h1 className="text-2xl font-bold">เลือกสมาชิกที่ต้องการตั้งค่า</h1>
                    </div>
                </div>
                <p className="opacity-90 max-w-xl">
                    เลือกสมาชิกเพื่อกำหนดสิทธิ์การเปิด/ปิดหวยแต่ละชนิด
                </p>
            </div>

            <Card className="border-t-4 border-t-primary/20 shadow-lg">
                <CardHeader className="py-4">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-4">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="ค้นหาชื่อผู้ใช้..."
                                    className="pl-9"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="flex items-center gap-4">
                                    <Skeleton className="h-10 w-10 rounded-full" />
                                    <div className="flex-1 space-y-2">
                                        <Skeleton className="h-4 w-32" />
                                        <Skeleton className="h-3 w-24" />
                                    </div>
                                    <Skeleton className="h-8 w-20" />
                                </div>
                            ))}
                        </div>
                    ) : filteredMembers.length > 0 ? (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>ผู้ใช้</TableHead>
                                        <TableHead>ระดับ</TableHead>
                                        <TableHead className="text-right">จัดการ</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredMembers.map((member) => (
                                        <TableRow key={member.id} className="hover:bg-muted/50">
                                            <TableCell>
                                                <div>
                                                    <p className="font-medium">{member.name || member.username}</p>
                                                    <p className="text-sm text-muted-foreground">@{member.username}</p>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge className={`${getLevelColor(member.level as UserLevel)} text-white`}>
                                                    {USER_LEVEL_NAMES[member.level as UserLevel]}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleSelectUser(member.id)}
                                                >
                                                    ตั้งค่าสิทธิ์
                                                    <ArrowRight className="ml-2 h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ) : (
                        <div className="py-12 text-center text-muted-foreground">
                            <Users className="mx-auto h-12 w-12 opacity-50 mb-4" />
                            <p>ไม่พบสมาชิก</p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
