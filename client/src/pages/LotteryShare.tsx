import { Percent } from "lucide-react";
import { LotteryShareTable } from "@/components/lottery/LotteryShareTable";

export default function LotteryShare() {
    // Basic query param parsing
    const searchParams = new URLSearchParams(window.location.search);
    const targetUserId = searchParams.get("userId");

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className={`text-white rounded-xl p-6 shadow-lg ${targetUserId ? "bg-gradient-to-r from-amber-600 to-orange-600" : "bg-gradient-to-r from-blue-600 to-indigo-700"}`}>
                <div className="flex items-center gap-3 mb-2">
                    <Percent className="h-8 w-8 text-white/90" />
                    <div>
                        <p className="text-xs font-medium opacity-80 uppercase tracking-wider">
                            {targetUserId ? "Override Management" : "Share Management"}
                        </p>
                        <h1 className="text-2xl font-bold">
                            {targetUserId ? "จัดการถือสู้รายหวย (รายบุคคล)" : "จัดการถือสู้รายหวย"}
                        </h1>
                    </div>
                </div>
                <p className="opacity-90 max-w-2xl text-sm">
                    {targetUserId
                        ? `กำหนดค่าการถือสู้รายหวยสำหรับสมาชิก (ID: ${targetUserId})`
                        : "ตั้งค่าเปอร์เซ็นต์การถือสู้แยกตามประเภทหวย"}
                </p>
            </div>

            <LotteryShareTable targetUserId={targetUserId || undefined} />
        </div>
    );
}
