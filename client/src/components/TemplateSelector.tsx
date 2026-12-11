import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { RateTemplate } from "@shared/schema";
import { AlertTriangle } from "lucide-react";

export interface RateSettingsOverrides {
    payTop3?: string; commTop3?: string;
    payToad3?: string; commToad3?: string;
    payTop2?: string; commTop2?: string;
    payBottom2?: string; commBottom2?: string;
    payRunTop?: string; commRunTop?: string;
    payRunBottom?: string; commRunBottom?: string;
}

export function getEffectiveTemplateOverrides(
    tId: string,
    t: RateTemplate,
    userLevel: string | undefined,
    uplineAccessibleTemplates: any[] | undefined,
    uplineRates: any,
    currentOverrides: RateSettingsOverrides = {}
): RateSettingsOverrides {
    const getField = (fieldPay: keyof RateSettingsOverrides, fieldComm: keyof RateSettingsOverrides, defaultPay: number, defaultComm: number) => {
        const uplineTemplate = uplineAccessibleTemplates?.find(ut => ut.id === tId || ut.templateId === tId);

        let maxPayLimit: number | undefined;
        let maxCommLimit: number | undefined;

        if (userLevel === 'admin' || userLevel === 'partner') {
            maxPayLimit = defaultPay;
            maxCommLimit = defaultComm;
        } else if (uplineTemplate) {
            const payFieldValue = uplineTemplate[fieldPay as string];
            const commFieldValue = uplineTemplate[fieldComm as string];
            maxPayLimit = payFieldValue !== undefined && payFieldValue !== null ? Number(payFieldValue) : defaultPay;
            maxCommLimit = commFieldValue !== undefined && commFieldValue !== null ? Number(commFieldValue) : defaultComm;
        } else {
            maxPayLimit = uplineRates?.[fieldPay] ? Number(uplineRates[fieldPay]) : defaultPay;
            maxCommLimit = uplineRates?.[fieldComm] ? Number(uplineRates[fieldComm]) : defaultComm;
        }

        const defaultPayStr = maxPayLimit !== undefined ? maxPayLimit.toString() : defaultPay.toString();
        const defaultCommStr = maxCommLimit !== undefined ? maxCommLimit.toString() : defaultComm.toString();

        const sanitizeRate = (rawVal: string | undefined, fallback: string): string => {
            if (rawVal === undefined || rawVal === null) return fallback;
            const trimmed = String(rawVal).replace(/,/g, "").trim();
            if (trimmed === "") return "0";
            const parsed = Number(trimmed);
            if (isNaN(parsed) || !isFinite(parsed) || parsed < 0) return "0";
            return String(parsed);
        };

        const currentPay = sanitizeRate(currentOverrides[fieldPay], defaultPayStr);
        const currentComm = sanitizeRate(currentOverrides[fieldComm], defaultCommStr);

        return { pay: currentPay, comm: currentComm };
    };

    const top3 = getField("payTop3", "commTop3", Number(t.payTop3), Number(t.commTop3));
    const toad3 = getField("payToad3", "commToad3", Number(t.payToad3), Number(t.commToad3));
    const top2 = getField("payTop2", "commTop2", Number(t.payTop2), Number(t.commTop2));
    const bottom2 = getField("payBottom2", "commBottom2", Number(t.payBottom2), Number(t.commBottom2));
    const runTop = getField("payRunTop", "commRunTop", Number(t.payRunTop), Number(t.commRunTop));
    const runBottom = getField("payRunBottom", "commRunBottom", Number(t.payRunBottom), Number(t.commRunBottom));

    return {
        payTop3: top3.pay, commTop3: top3.comm,
        payToad3: toad3.pay, commToad3: toad3.comm,
        payTop2: top2.pay, commTop2: top2.comm,
        payBottom2: bottom2.pay, commBottom2: bottom2.comm,
        payRunTop: runTop.pay, commRunTop: runTop.comm,
        payRunBottom: runBottom.pay, commRunBottom: runBottom.comm,
    };
}

interface TemplateSelectorProps {
    templates: RateTemplate[];
    userLevel?: string;
    // Modified: allowedTemplates now stores boolean status
    // We add a new prop for values if needed, or handle it inside?
    // User wants per-template overrides.
    // Let's change the structure of allowedTemplates to include data, OR add a separate prop.
    // To minimize breaking changes in Members.tsx immediately, let's keep allowedTemplates as boolean for "Enable/Disable" logic 
    // AND add a new prop for "overrides".
    allowedTemplates: Record<string, boolean>;
    onAllowedChange: (templateId: string, allowed: boolean) => void;

    // New Props for Customization
    templateOverrides: Record<string, RateSettingsOverrides>;
    onOverrideChange: (templateId: string, field: keyof RateSettingsOverrides, value: string) => void;

    uplineRates?: any; // To check for Loss Warning
    uplineAccessibleTemplates?: any[]; // For checking specific template limits
}

export function TemplateSelector({
    templates,
    userLevel,
    allowedTemplates,
    onAllowedChange,
    templateOverrides,
    onOverrideChange,
    uplineRates,
    uplineAccessibleTemplates
}: TemplateSelectorProps) {

    if (!templates || templates.length === 0) {
        return <span className="text-muted-foreground text-sm italic col-span-full">ไม่มีเทมเพลต</span>;
    }

    // Helper to render input with warning check
    const renderRateInput = (
        tId: string,
        label: string,
        fieldPay: keyof RateSettingsOverrides,
        fieldComm: keyof RateSettingsOverrides,
        defaultPay: number,
        defaultComm: number,
        _unusedMaxPay?: number, // Ignored
        _unusedMaxComm?: number // Ignored
    ) => {
        // DETERMINE MAX LIMITS
        // 1. Try to find this specific template in Upline's accessible templates
        const uplineTemplate = uplineAccessibleTemplates?.find(ut => ut.id === tId || ut.templateId === tId);

        let maxPayLimit: number | undefined;
        let maxCommLimit: number | undefined;

        if (userLevel === 'admin' || userLevel === 'partner') {
            // Admin/Partner (Owner): Limit is the Template Default itself
            maxPayLimit = defaultPay;
            maxCommLimit = defaultComm;
        } else if (uplineTemplate) {
            // Found specific template for Upline -> Use that template's rate as limit
            // The API returns flat fields like payTop3, commTop3, etc. after COALESCE
            // fieldPay/fieldComm are strings like "payTop3", so we can use them as keys
            const payFieldValue = uplineTemplate[fieldPay as string];
            const commFieldValue = uplineTemplate[fieldComm as string];
            maxPayLimit = payFieldValue !== undefined && payFieldValue !== null ? Number(payFieldValue) : defaultPay;
            maxCommLimit = commFieldValue !== undefined && commFieldValue !== null ? Number(commFieldValue) : defaultComm;
        } else {
            // Fallback to global uplineRates if specific template not found
            maxPayLimit = uplineRates?.[fieldPay] ? Number(uplineRates[fieldPay]) : defaultPay;
            maxCommLimit = uplineRates?.[fieldComm] ? Number(uplineRates[fieldComm]) : defaultComm;
        }

        const rawOverrides = templateOverrides[tId] || {};
        const defaultPayStr = maxPayLimit !== undefined ? maxPayLimit.toString() : defaultPay.toString();
        const defaultCommStr = maxCommLimit !== undefined ? maxCommLimit.toString() : defaultComm.toString();

        const currentPay = rawOverrides[fieldPay] !== undefined && rawOverrides[fieldPay] !== null
            ? String(rawOverrides[fieldPay])
            : defaultPayStr;
        const currentComm = rawOverrides[fieldComm] !== undefined && rawOverrides[fieldComm] !== null
            ? String(rawOverrides[fieldComm])
            : defaultCommStr;

        const payNum = String(currentPay).trim() === "" ? 0 : parseFloat(String(currentPay));
        const commNum = String(currentComm).trim() === "" ? 0 : parseFloat(String(currentComm));

        // Check for Loss (Warning)
        const isPayLoss = maxPayLimit !== undefined && !isNaN(payNum) && payNum > maxPayLimit;
        const isCommLoss = maxCommLimit !== undefined && !isNaN(commNum) && commNum > maxCommLimit;

        // Check for Safe/Profit (Green if current < max)
        const isPaySafe = maxPayLimit !== undefined && !isNaN(payNum) && payNum < maxPayLimit;
        const isCommSafe = maxCommLimit !== undefined && !isNaN(commNum) && commNum < maxCommLimit;

        return (
            <div className="flex flex-col items-center justify-between border rounded-lg bg-white h-full shadow-sm relative overflow-hidden transition-all hover:border-blue-400 hover:shadow-md group/card">
                <div className="w-full bg-slate-800 py-1 border-b border-slate-700 text-center font-bold">
                    <span className="text-white text-[10px] uppercase tracking-widest">{label}</span>
                </div>

                <div className="w-full flex flex-col gap-2 p-2 pb-3">
                    {/* Pay Rate Input */}
                    <div className="relative group/input">
                        <div className="flex items-center justify-between mb-1 px-1">
                            <span className="text-[9px] text-blue-700 font-black uppercase tracking-tighter">จ่าย</span>
                            {maxPayLimit !== undefined && (
                                <span className={cn(
                                    "text-[9px] font-black px-1 py-0.5 rounded",
                                    isPayLoss ? "bg-amber-100 text-amber-700 ring-1 ring-amber-200" : "bg-slate-100 text-slate-500"
                                )}>
                                    รับ {maxPayLimit}
                                </span>
                            )}
                        </div>
                        <Input
                            className={cn(
                                "h-8 text-sm pl-1 pr-1 text-center font-bold transition-all border rounded-md shadow-sm",
                                isPayLoss ? "border-amber-500 text-amber-800 bg-amber-50 focus:ring-amber-200" :
                                    isPaySafe ? "text-blue-800 border-blue-400 bg-blue-50/50 focus:ring-blue-100 ring-1 ring-blue-500/10" : "border-slate-300 focus:border-blue-500 bg-slate-50 text-slate-900"
                            )}
                            value={currentPay}
                            onChange={(e) => onOverrideChange(tId, fieldPay, e.target.value)}
                            onBlur={(e) => {
                                const trimmed = e.target.value.replace(/,/g, "").trim();
                                if (trimmed === "" || isNaN(Number(trimmed)) || Number(trimmed) < 0) {
                                    onOverrideChange(tId, fieldPay, "0");
                                }
                            }}
                        />
                    </div>

                    {/* Comm Rate Input */}
                    <div className="relative group/input">
                        <div className="flex items-center justify-between mb-1 px-1">
                            <span className="text-[9px] text-emerald-700 font-black uppercase tracking-tighter">คอม</span>
                            {maxCommLimit !== undefined && (
                                <span className={cn(
                                    "text-[9px] font-black px-1 py-0.5 rounded",
                                    isCommLoss ? "bg-amber-100 text-amber-700 ring-1 ring-amber-200" : "bg-slate-100 text-slate-500"
                                )}>
                                    ได้ {maxCommLimit}%
                                </span>
                            )}
                        </div>
                        <Input
                            className={cn(
                                "h-8 text-sm pl-1 pr-1 text-center font-bold transition-all border rounded-md shadow-sm",
                                isCommLoss ? "border-amber-500 text-amber-800 bg-amber-50 focus:ring-amber-200" :
                                    isCommSafe ? "text-emerald-800 border-emerald-400 bg-emerald-50/50 focus:ring-emerald-100 ring-1 ring-emerald-500/10" : "border-slate-300 focus:border-blue-500 bg-slate-50 text-slate-900"
                            )}
                            value={currentComm}
                            onChange={(e) => onOverrideChange(tId, fieldComm, e.target.value)}
                            onBlur={(e) => {
                                const trimmed = e.target.value.replace(/,/g, "").trim();
                                if (trimmed === "" || isNaN(Number(trimmed)) || Number(trimmed) < 0) {
                                    onOverrideChange(tId, fieldComm, "0");
                                }
                            }}
                        />
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-2">
            {templates.map(t => {
                const isAllowed = !!allowedTemplates[t.id];
                return (
                    <div key={t.id}
                        className={cn(
                            "flex flex-col sm:flex-row items-stretch border rounded-xl bg-white shadow-sm transition-all overflow-hidden mb-2", // Reduced mb-4 to mb-2, rounded-2xl to rounded-xl
                            isAllowed ? "border-blue-500 shadow-md ring-4 ring-blue-500/5 -translate-y-0.5" : "hover:border-slate-300 opacity-60 bg-slate-50 border-slate-200 grayscale-[0.3]"
                        )}
                    >

                        {/* 1. Name Box & Control */}
                        <div
                            className={cn(
                                "border-b sm:border-b-0 sm:border-r border-slate-200 w-full sm:w-[130px] shrink-0 p-3 flex flex-row sm:flex-col justify-between sm:justify-center items-center gap-2 transition-all duration-500", // Reduced padding p-5 to p-3, width 150 to 130
                                isAllowed ? "bg-gradient-to-br from-blue-600 to-blue-800 text-white" : "bg-slate-100/80 text-slate-500"
                            )}
                        >
                            <div className="flex flex-col items-center text-center">
                                <span className={cn("font-bold text-lg tracking-tight drop-shadow-sm leading-tight", isAllowed ? "text-white" : "text-slate-600")}>{t.name}</span> {/* Reduced text-2xl to text-lg */}
                                <span className={cn("text-[9px] uppercase font-bold tracking-widest mt-0.5", isAllowed ? "text-blue-100/80" : "text-slate-400")}>กำหนดเอง</span>
                            </div>

                            <div className="flex items-center gap-2 scale-90 origin-center"> {/* Scaled down switch */}
                                <Switch
                                    checked={isAllowed}
                                    onCheckedChange={(c) => onAllowedChange(t.id, c)}
                                    className={cn(
                                        "shadow-sm ring-1 ring-white/10",
                                        isAllowed 
                                            ? "data-[state=checked]:bg-white [&_span]:bg-blue-600" 
                                            : "data-[state=unchecked]:bg-slate-300"
                                    )}
                                />
                                <span className="sm:hidden text-[10px] font-bold uppercase tracking-tight">{isAllowed ? "เปิด" : "ปิด"}</span>
                            </div>
                        </div>

                        {/* 2. Rates Inputs */}
                        <div
                            className={cn(
                                "flex-1 p-3 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 w-full transition-all duration-300", // Reduced padding p-4 to p-3, gap-4 to gap-2
                                !isAllowed && "opacity-30 pointer-events-none blur-[0.5px]"
                            )}
                        >
                            {renderRateInput(t.id, "3บน", "payTop3", "commTop3", Number(t.payTop3), Number(t.commTop3), userLevel === 'admin' ? Number(t.payTop3) : uplineRates?.payTop3, userLevel === 'admin' ? Number(t.commTop3) : uplineRates?.commTop3)}
                            {renderRateInput(t.id, "3โต๊ด", "payToad3", "commToad3", Number(t.payToad3), Number(t.commToad3), userLevel === 'admin' ? Number(t.payToad3) : uplineRates?.payToad3, userLevel === 'admin' ? Number(t.commToad3) : uplineRates?.commToad3)}
                            {renderRateInput(t.id, "2บน", "payTop2", "commTop2", Number(t.payTop2), Number(t.commTop2), userLevel === 'admin' ? Number(t.payTop2) : uplineRates?.payTop2, userLevel === 'admin' ? Number(t.commTop2) : uplineRates?.commTop2)}
                            {renderRateInput(t.id, "2ล่าง", "payBottom2", "commBottom2", Number(t.payBottom2), Number(t.commBottom2), userLevel === 'admin' ? Number(t.payBottom2) : uplineRates?.payBottom2, userLevel === 'admin' ? Number(t.commBottom2) : uplineRates?.commBottom2)}
                            {renderRateInput(t.id, "วิ่งบน", "payRunTop", "commRunTop", Number(t.payRunTop), Number(t.commRunTop), userLevel === 'admin' ? Number(t.payRunTop) : uplineRates?.payRunTop, userLevel === 'admin' ? Number(t.commRunTop) : uplineRates?.commRunTop)}
                            {renderRateInput(t.id, "วิ่งล่าง", "payRunBottom", "commRunBottom", Number(t.payRunBottom), Number(t.commRunBottom), userLevel === 'admin' ? Number(t.payRunBottom) : uplineRates?.payRunBottom, userLevel === 'admin' ? Number(t.commRunBottom) : uplineRates?.commRunBottom)}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
