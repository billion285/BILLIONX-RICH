import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserLotterySettings } from "@shared/schema";
import { UserLevel } from "@shared/schema";

interface RateInputListProps {
    rates: UserLotterySettings | null;
    uplineRates: any; // The Max limit (myRates)
    userLevel: string;
    onChange: (field: keyof UserLotterySettings, value: string) => void;
}

export function RateInputList({ rates, uplineRates, userLevel, onChange }: RateInputListProps) {
    const fields = [
        { label: "3 ตัวบน", payKey: "payTop3", commKey: "commTop3" },
        { label: "3 ตัวโต๊ด", payKey: "payToad3", commKey: "commToad3" },
        { label: "2 ตัวบน", payKey: "payTop2", commKey: "commTop2" },
        { label: "2 ตัวล่าง", payKey: "payBottom2", commKey: "commBottom2" },
        { label: "วิ่งบน", payKey: "payRunTop", commKey: "commRunTop" },
        { label: "วิ่งล่าง", payKey: "payRunBottom", commKey: "commRunBottom" },
    ] as const;

    return (
        <div className="space-y-4 border rounded-lg p-4 bg-white shadow-sm h-fit">
            <div className="grid grid-cols-4 gap-2 text-xs font-semibold text-muted-foreground border-b pb-2 mb-2">
                <div className="col-span-2">ชนิด</div>
                <div className="col-span-2 text-center">จ่าย (ได้สูงสุด)</div>
            </div>

            {fields.map((f) => {
                const payMax = uplineRates?.[f.payKey] || "-";

                return (
                    <div key={f.label} className="grid grid-cols-4 gap-2 items-center">
                        <div className="col-span-2 text-sm font-medium">{f.label}</div>

                        <div className="col-span-2 relative">
                            <Input
                                className="h-8 text-center"
                                value={(rates?.[f.payKey as keyof UserLotterySettings] as string) || ""}
                                onChange={e => onChange(f.payKey as keyof UserLotterySettings, e.target.value)}
                                placeholder="0"
                            />
                            {userLevel !== 'admin' && (
                                <div className="text-[10px] text-muted-foreground text-center mt-0.5">ได้รับมา {payMax}</div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
