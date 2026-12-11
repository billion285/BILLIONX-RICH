import { memo } from "react";
import { getLotteryFlagCode, getLotteryCategory } from "@/lib/lottery-utils";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface LotteryFlagProps {
    name: string;
    className?: string;
    showName?: boolean;
    size?: "sm" | "md" | "lg" | "xl";
}

/**
 * LotteryFlag component displays the country flag icon based on lottery name.
 */
export const LotteryFlag = memo(function LotteryFlag({
    name,
    className = "",
    showName = false,
    size = "md"
}: LotteryFlagProps) {
    const code = getLotteryFlagCode(name);

    if (!code) {
        return showName ? <span className={className}>{name}</span> : null;
    }

    const sizeMap = {
        sm: { w: "w20", width: "16px", height: "12px" },
        md: { w: "w40", width: "28px", height: "21px" },
        lg: { w: "w80", width: "40px", height: "30px" },
        xl: { w: "w160", width: "48px", height: "36px" }
    };

    const { w, width, height } = sizeMap[size];

    return (
        <div className={cn("flex items-center gap-2", className)}>
            <img
                src={`https://flagcdn.com/${w}/${code}.png`}
                srcSet={`https://flagcdn.com/${w}/${code}.png 1x, https://flagcdn.com/w${parseInt(w.slice(1)) * 2}/${code}.png 2x`}
                alt={name}
                className="rounded shadow-md object-cover"
                style={{ width, height }}
                loading="lazy"
            />
            {showName && <span>{name}</span>}
        </div>
    );
});


interface LotteryCategoryBadgeProps {
    name: string;
    className?: string;
    variant?: "default" | "secondary" | "destructive" | "outline";
}

/**
 * LotteryCategoryBadge displays a badge with the lottery's category name and theme color.
 */
export const LotteryCategoryBadge = memo(function LotteryCategoryBadge({
    name,
    className = "",
    variant = "default"
}: LotteryCategoryBadgeProps) {
    const category = getLotteryCategory(name);

    return (
        <Badge
            variant={variant}
            className={cn(
                "font-medium transition-colors",
                !className.includes("bg-") && category.color,
                "text-slate-900 dark:text-slate-950 border-transparent",
                className
            )}
        >
            {category.name}
        </Badge>
    );
});

interface LotteryIdentityProps {
    name: string;
    className?: string;
    hideFlag?: boolean;
    hideCategory?: boolean;
}

/**
 * LotteryIdentity combines both flag and category badge for a complete representation.
 */
export const LotteryIdentity = memo(function LotteryIdentity({
    name,
    className = "",
    hideFlag = false,
    hideCategory = false
}: LotteryIdentityProps) {
    return (
        <div className={cn("flex items-center gap-2", className)}>
            {!hideFlag && <LotteryFlag name={name} />}
            <span className="font-semibold text-sm">{name}</span>
            {!hideCategory && (
                <LotteryCategoryBadge
                    name={name}
                    className="ml-1 px-2 py-0.5 text-[10px] uppercase"
                />
            )}
        </div>
    );
});
