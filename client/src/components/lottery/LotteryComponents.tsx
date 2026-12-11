import { memo, useState, useEffect, useRef } from "react";
import { getTimeRemaining, formatTimeRemaining, TimeRemaining, getLotteryFlagCode } from "@/lib/lottery-utils";
import { cn } from "@/lib/utils";

export const FlagIcon = memo(function FlagIcon({
  code,
  size = 24,
  className = ""
}: {
  code: string | null | undefined;
  size?: number;
  className?: string
}) {
  const normalizedCode = code?.trim().toLowerCase();

  // Return placeholder if no code
  if (!normalizedCode) {
    return (
      <div
        className={`inline-block rounded-sm bg-muted ${className}`}
        style={{ width: size, height: size * 0.75, objectFit: 'cover' }}
      />
    );
  }

  return (
    <img
      src={`https://flagcdn.com/w40/${normalizedCode}.png`}
      srcSet={`https://flagcdn.com/w80/${normalizedCode}.png 2x`}
      alt={normalizedCode.toUpperCase()}
      className={`inline-block rounded-sm ${className}`}
      style={{ width: size, height: size * 0.75, objectFit: 'cover' }}
      crossOrigin="anonymous"
    />
  );
});

const flagWatermarkCache = new Map<string, string>();

/**
 * FadedFlagWatermark generates a high-resolution flag watermark with pixel-baked alpha gradient.
 * Because the alpha transparency is baked directly into the PNG data URL:
 * 1. Both web browser and html2canvas capture render 100% identically.
 * 2. Does not rely on CSS mask-image (which html2canvas ignores).
 * 3. Does not need fragile color-overlay gradients that cause sharp edges or color mismatches.
 */
export const FadedFlagWatermark = memo(function FadedFlagWatermark({
  code,
  direction,
  className = ""
}: {
  code: string | null | undefined;
  direction: "left" | "right";
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(() => {
    if (!code) return null;
    return flagWatermarkCache.get(`${code.toLowerCase()}-${direction}`) || null;
  });

  useEffect(() => {
    if (!code) {
      setDataUrl(null);
      return;
    }

    const key = `${code.toLowerCase()}-${direction}`;
    const cached = flagWatermarkCache.get(key);
    if (cached) {
      setDataUrl(cached);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 120;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // 1. Draw flag image
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // 2. Apply true pixel-level alpha gradient mask
        ctx.globalCompositeOperation = "destination-in";
        const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);

        if (direction === "left") {
          // Left to right: starts subtle, feathers to true zero alpha before inside edge
          grad.addColorStop(0, "rgba(0, 0, 0, 0.42)");
          grad.addColorStop(0.35, "rgba(0, 0, 0, 0.22)");
          grad.addColorStop(0.70, "rgba(0, 0, 0, 0.05)");
          grad.addColorStop(0.92, "rgba(0, 0, 0, 0)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          // Right to left: feathers from true zero alpha to subtle at outside edge
          grad.addColorStop(0, "rgba(0, 0, 0, 0)");
          grad.addColorStop(0.08, "rgba(0, 0, 0, 0)");
          grad.addColorStop(0.30, "rgba(0, 0, 0, 0.05)");
          grad.addColorStop(0.65, "rgba(0, 0, 0, 0.22)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0.42)");
        }

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const url = canvas.toDataURL("image/png");
        flagWatermarkCache.set(key, url);
        setDataUrl(url);
      } catch (err) {
        console.warn("Failed to generate flag watermark canvas", err);
      }
    };
    img.src = `https://flagcdn.com/w320/${code.toLowerCase()}.png`;
  }, [code, direction]);

  if (!code || !dataUrl) return null;

  return (
    <img
      src={dataUrl}
      alt=""
      className={cn("w-full h-full object-cover pointer-events-none select-none", className)}
      crossOrigin="anonymous"
    />
  );
});


interface CountdownTimerProps {
  closeTime: string;
  roundDate?: Date | string;
  onExpire?: () => void;
  expiredText?: string;
  className?: string;
}

export const CountdownTimer = memo(function CountdownTimer({
  closeTime,
  roundDate,
  onExpire,
  expiredText = "ปิดรับแล้ว",
  className = ""
}: CountdownTimerProps) {
  const parseRoundDate = (rd: Date | string | undefined): Date | undefined => {
    if (!rd) return undefined;
    return typeof rd === 'string' ? new Date(rd) : rd;
  };

  const [time, setTime] = useState<TimeRemaining>(() => getTimeRemaining(closeTime, parseRoundDate(roundDate)));
  const hasExpired = useRef(false);

  useEffect(() => {
    const updateTime = () => {
      const parsed = parseRoundDate(roundDate);
      const newTime = getTimeRemaining(closeTime, parsed);
      setTime(newTime);

      if (newTime.isExpired && !hasExpired.current) {
        hasExpired.current = true;
        onExpire?.();
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);

    return () => clearInterval(interval);
  }, [closeTime, roundDate, onExpire]);

  if (time.isExpired) {
    return <span className={cn("text-destructive font-medium", className)}>{expiredText}</span>;
  }

  return (
    <span className={cn("font-mono text-amber-600 dark:text-amber-400", className)}>
      {formatTimeRemaining(time)}
    </span>
  );
});

export const GROUP_COLORS: Record<string, { bg: string; text: string }> = {
  "หวยลาว": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยเวียดนาม": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยไทย": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยฮานอย": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยหุ้น": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยหุ้นVIP": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยมาเลย์": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "หวยหลัก": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
  "default": { bg: "bg-emerald-100 dark:bg-emerald-100", text: "text-emerald-950" },
};

export const CLOSED_COLORS = {
  bg: "bg-slate-700 dark:bg-slate-800",
  text: "text-slate-300"
};

export const SLIP_COLORS: Record<string, { bg: string; border: string; text: string; accent: string; fieldBg: string }> = {
  "หวยหุ้น": { bg: "bg-rose-100 dark:bg-rose-100", border: "border-rose-200", text: "text-rose-950", accent: "text-rose-800", fieldBg: "bg-white" },
  "หวยไทย": { bg: "bg-slate-100 dark:bg-slate-100", border: "border-slate-300 dark:border-slate-300", text: "text-slate-950", accent: "text-slate-700", fieldBg: "bg-white" },
  "หวยลาว": { bg: "bg-violet-100 dark:bg-violet-100", border: "border-violet-200", text: "text-violet-950", accent: "text-violet-800", fieldBg: "bg-white" },
  "หวยเวียดนาม": { bg: "bg-emerald-100 dark:bg-emerald-100", border: "border-emerald-200", text: "text-emerald-950", accent: "text-emerald-800", fieldBg: "bg-white" },
  "หวยฮานอย": { bg: "bg-teal-100 dark:bg-teal-100", border: "border-teal-200", text: "text-teal-950", accent: "text-teal-800", fieldBg: "bg-white" },
  "หวยมาเลย์": { bg: "bg-orange-100 dark:bg-orange-100", border: "border-orange-200", text: "text-orange-950", accent: "text-orange-800", fieldBg: "bg-white" },
};

export const DEFAULT_SLIP_COLORS = {
  bg: "bg-slate-100 dark:bg-slate-900",
  border: "border-slate-300 dark:border-slate-600",
  text: "text-slate-800 dark:text-slate-200",
  accent: "text-slate-600 dark:text-slate-300",
  fieldBg: "bg-white"
};

const LOTTERY_COLOR_PALETTE = [
  { bg: "bg-rose-100 dark:bg-rose-100", border: "border-rose-300 dark:border-rose-300", text: "text-rose-950 dark:text-rose-950", accent: "text-rose-700 dark:text-rose-800", fieldBg: "bg-white" },
  { bg: "bg-amber-100 dark:bg-amber-100", border: "border-amber-300 dark:border-amber-300", text: "text-amber-950 dark:text-amber-950", accent: "text-amber-700 dark:text-amber-800", fieldBg: "bg-white" },
  { bg: "bg-violet-100 dark:bg-violet-100", border: "border-violet-300 dark:border-violet-300", text: "text-violet-950 dark:text-violet-950", accent: "text-violet-700 dark:text-violet-800", fieldBg: "bg-white" },
  { bg: "bg-emerald-100 dark:bg-emerald-100", border: "border-emerald-300 dark:border-emerald-300", text: "text-emerald-950 dark:text-emerald-950", accent: "text-emerald-700 dark:text-emerald-800", fieldBg: "bg-white" },
  { bg: "bg-teal-100 dark:bg-teal-100", border: "border-teal-300 dark:border-teal-300", text: "text-teal-950 dark:text-teal-950", accent: "text-teal-700 dark:text-teal-800", fieldBg: "bg-white" },
  { bg: "bg-orange-100 dark:bg-orange-100", border: "border-orange-300 dark:border-orange-300", text: "text-orange-950 dark:text-orange-950", accent: "text-orange-700 dark:text-orange-800", fieldBg: "bg-white" },
  { bg: "bg-sky-100 dark:bg-sky-100", border: "border-sky-300 dark:border-sky-300", text: "text-sky-950 dark:text-sky-950", accent: "text-sky-700 dark:text-sky-800", fieldBg: "bg-white" },
  { bg: "bg-pink-100 dark:bg-pink-100", border: "border-pink-300 dark:border-pink-300", text: "text-pink-950 dark:text-pink-950", accent: "text-pink-700 dark:text-pink-800", fieldBg: "bg-white" },
  { bg: "bg-indigo-100 dark:bg-indigo-100", border: "border-indigo-300 dark:border-indigo-300", text: "text-indigo-950 dark:text-indigo-950", accent: "text-indigo-700 dark:text-indigo-800", fieldBg: "bg-white" },
  { bg: "bg-cyan-100 dark:bg-cyan-100", border: "border-cyan-300 dark:border-cyan-300", text: "text-cyan-950 dark:text-cyan-950", accent: "text-cyan-700 dark:text-cyan-800", fieldBg: "bg-white" },
  { bg: "bg-lime-100 dark:bg-lime-100", border: "border-lime-300 dark:border-lime-300", text: "text-lime-950 dark:text-lime-950", accent: "text-lime-700 dark:text-lime-800", fieldBg: "bg-white" },
  { bg: "bg-fuchsia-100 dark:bg-fuchsia-100", border: "border-fuchsia-300 dark:border-fuchsia-300", text: "text-fuchsia-950 dark:text-fuchsia-950", accent: "text-fuchsia-700 dark:text-fuchsia-800", fieldBg: "bg-white" },
  { bg: "bg-red-100 dark:bg-red-100", border: "border-red-300 dark:border-red-300", text: "text-red-950 dark:text-red-950", accent: "text-red-700 dark:text-red-800", fieldBg: "bg-white" },
  { bg: "bg-blue-100 dark:bg-blue-100", border: "border-blue-300 dark:border-blue-300", text: "text-blue-950 dark:text-blue-950", accent: "text-blue-700 dark:text-blue-800", fieldBg: "bg-white" },
  { bg: "bg-green-100 dark:bg-green-100", border: "border-green-300 dark:border-green-300", text: "text-green-950 dark:text-green-950", accent: "text-green-700 dark:text-green-800", fieldBg: "bg-white" },
  { bg: "bg-yellow-100 dark:bg-yellow-100", border: "border-yellow-300 dark:border-yellow-300", text: "text-yellow-950 dark:text-yellow-950", accent: "text-yellow-700 dark:text-yellow-800", fieldBg: "bg-white" },
  { bg: "bg-purple-100 dark:bg-purple-100", border: "border-purple-300 dark:border-purple-300", text: "text-purple-950 dark:text-purple-950", accent: "text-purple-700 dark:text-purple-800", fieldBg: "bg-white" },
  { bg: "bg-slate-100 dark:bg-slate-100", border: "border-slate-300 dark:border-slate-300", text: "text-slate-950 dark:text-slate-950", accent: "text-slate-700 dark:text-slate-800", fieldBg: "bg-white" },
];

function hashStringToNumber(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

export function getLotterySlipColors(lotteryId: string, lotteryName?: string): { 
  bg: string; 
  border: string; 
  text: string; 
  accent: string; 
  fieldBg: string;
  style?: any;
} {
  if (lotteryName) {
    // 1. Thai Government & Lao Pattana lottery -> Modern sleek Slate Gray (สีเดียวกับหวยรัฐบาลไทย / ฮานอย Extra)
    if (
      lotteryName.includes("รัฐบาล") ||
      lotteryName === "ไทย" ||
      lotteryName === "หวยไทย" ||
      lotteryName.includes("สลากกินแบ่ง") ||
      lotteryName.includes("ลาวพัฒนา")
    ) {
      return {
        bg: "bg-slate-100 dark:bg-slate-100",
        border: "border-slate-300 dark:border-slate-300",
        text: "text-slate-950 dark:text-slate-950",
        accent: "text-slate-700 dark:text-slate-800",
        fieldBg: "bg-white"
      };
    }

    // 2. Check special domestic institutional lottery brands
    if (lotteryName.includes("ธ.ก.ส.") || lotteryName.includes("ธกส")) {
      return { bg: "bg-emerald-100 dark:bg-emerald-100", border: "border-emerald-300 dark:border-emerald-300", text: "text-emerald-950 dark:text-emerald-950", accent: "text-emerald-700 dark:text-emerald-800", fieldBg: "bg-white" };
    }
    if (lotteryName.includes("ออมสิน")) {
      return { bg: "bg-pink-100 dark:bg-pink-100", border: "border-pink-300 dark:border-pink-300", text: "text-pink-950 dark:text-pink-950", accent: "text-pink-700 dark:text-pink-800", fieldBg: "bg-white" };
    }
  }

  // 2. Assign distinct vibrant color per lottery based on unique ID or Name
  // This ensures variants in the same family (e.g. ฮานอยปกติ vs ฮานอยพิเศษ vs ฮานอย VIP) get different colors
  const key = lotteryId || lotteryName || "lottery";
  const hash = hashStringToNumber(key);
  const paletteIndex = hash % LOTTERY_COLOR_PALETTE.length;
  return LOTTERY_COLOR_PALETTE[paletteIndex];
}
