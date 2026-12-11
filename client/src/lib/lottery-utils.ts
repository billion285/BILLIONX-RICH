// Shared lottery utilities - moved outside components for better performance

export const LOTTERY_FLAGS: Record<string, { code: string; name: string }> = {
  "ลาว": { code: "la", name: "Laos" },
  "เวียดนาม": { code: "vn", name: "Vietnam" },
  "ฮานอย": { code: "vn", name: "Vietnam" },
  "ไทย": { code: "th", name: "Thailand" },
  "รัฐบาล": { code: "th", name: "Thailand" },
  "สลากกินแบ่ง": { code: "th", name: "Thailand" },
  "จีน": { code: "cn", name: "China" },
  "ฮั่งเส็ง": { code: "hk", name: "Hong Kong" },
  "ฮ่องกง": { code: "hk", name: "Hong Kong" },
  "มาเลย์": { code: "my", name: "Malaysia" },
  "มาเลเซีย": { code: "my", name: "Malaysia" },
  "สิงคโปร์": { code: "sg", name: "Singapore" },
  "ไต้หวัน": { code: "tw", name: "Taiwan" },
  "เกาหลี": { code: "kr", name: "Korea" },
  "ญี่ปุ่น": { code: "jp", name: "Japan" },
  "นิเคอิ": { code: "jp", name: "Japan" },
  "อินเดีย": { code: "in", name: "India" },
  "รัสเซีย": { code: "ru", name: "Russia" },
  "อังกฤษ": { code: "gb", name: "UK" },
  "เยอรมัน": { code: "de", name: "Germany" },
  "ดาวโจนส์": { code: "us", name: "USA" },
  "อเมริกา": { code: "us", name: "USA" },
  "อียิปต์": { code: "eg", name: "Egypt" },
  "Egypt": { code: "eg", name: "Egypt" },
  "ธ.ก.ส.": { code: "th", name: "BAAC (Thailand)" },
  "ธกส": { code: "th", name: "BAAC (Thailand)" },
  "ออมสิน": { code: "th", name: "GSB (Thailand)" },
  "ยูโร": { code: "eu", name: "Europe" },
  "EURO": { code: "eu", name: "Europe" },
};

export const LOTTERY_CATEGORIES: Record<string, { name: string; color: string }> = {
  "ลาว": { name: "หวยลาว", color: "bg-emerald-100 dark:bg-emerald-100" },
  "ฮานอย": { name: "หวยฮานอย", color: "bg-teal-100 dark:bg-teal-100" },
  "เวียดนาม": { name: "หวยเวียดนาม", color: "bg-teal-100 dark:bg-teal-100" },
  "ไทย": { name: "หวยรัฐบาล", color: "bg-red-100 dark:bg-red-100" },
  "หุ้น": { name: "หวยหุ้น", color: "bg-amber-100 dark:bg-amber-100" },
  "นิเคอิ": { name: "หวยหุ้น", color: "bg-amber-100 dark:bg-amber-100" },
  "จีน": { name: "หวยหุ้น", color: "bg-amber-100 dark:bg-amber-100" },
  "ฮั่งเส็ง": { name: "หวยหุ้น", color: "bg-amber-100 dark:bg-amber-100" },
  "ดาวโจนส์": { name: "หวยหุ้น", color: "bg-amber-100 dark:bg-amber-100" },
  "ยี่กี": { name: "ยี่กี", color: "bg-indigo-100 dark:bg-indigo-100" },
  "ยูโร": { name: "หวยต่างประเทศ", color: "bg-blue-100 dark:bg-blue-100" },
};

export function getLotteryFlagCode(lotteryName: string | null | undefined): string | null {
  if (!lotteryName) return null;
  const normalizedName = lotteryName.toLowerCase();
  for (const [key, value] of Object.entries(LOTTERY_FLAGS)) {
    if (normalizedName.includes(key.toLowerCase())) {
      return value.code;
    }
  }
  return null;
}

export function getLotteryCategory(lotteryName: string): { name: string; color: string } {
  for (const [key, value] of Object.entries(LOTTERY_CATEGORIES)) {
    if (lotteryName.includes(key)) {
      return value;
    }
  }
  return { name: "อื่นๆ", color: "bg-slate-600" };
}

// Pre-generated shortcut numbers for 2-digit bets
export const DOUBLE_2DIGIT = ["00", "11", "22", "33", "44", "55", "66", "77", "88", "99"];
export const SIBLING_2DIGIT = ["01", "12", "23", "34", "45", "56", "67", "78", "89", "90"];
export const REVERSE_SIBLING_2DIGIT = ["10", "21", "32", "43", "54", "65", "76", "87", "98", "09"];
export const TEN_POINTS_2DIGIT = ["19", "28", "37", "46", "55", "64", "73", "82", "91"];

// Pre-generated shortcut numbers for 3-digit bets
export const TRIPLE_3DIGIT = ["000", "111", "222", "333", "444", "555", "666", "777", "888", "999"];

// Pre-generate front double (XXY) - 90 numbers (excluding triples)
export const FRONT_DOUBLE_3DIGIT: string[] = (() => {
  const result: string[] = [];
  for (let x = 0; x <= 9; x++) {
    for (let y = 0; y <= 9; y++) {
      if (x !== y) {
        result.push(`${x}${x}${y}`);
      }
    }
  }
  return result;
})();

// Pre-generate back double (XYY) - 90 numbers (excluding triples)
export const BACK_DOUBLE_3DIGIT: string[] = (() => {
  const result: string[] = [];
  for (let x = 0; x <= 9; x++) {
    for (let y = 0; y <= 9; y++) {
      if (x !== y) {
        result.push(`${x}${y}${y}`);
      }
    }
  }
  return result;
})();

// Pre-generate carrier numbers (ABA pattern) - 90 numbers (excluding triples)
export const CARRIER_3DIGIT: string[] = (() => {
  const result: string[] = [];
  for (let a = 0; a <= 9; a++) {
    for (let b = 0; b <= 9; b++) {
      if (a !== b) {
        result.push(`${a}${b}${a}`);
      }
    }
  }
  return result;
})();

// Generate front slide (X0-X9)
export function generateFrontSlide(digit: string): string[] {
  return ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map(d => digit + d);
}

// Generate back slide (0X-9X)
export function generateBackSlide(digit: string): string[] {
  return ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map(d => d + digit);
}

// Get lottery day (resets at 04:00)
export function getLotteryDay(): Date {
  const now = new Date();
  const currentHour = now.getHours();

  if (currentHour < 4) {
    const previousDay = new Date(now);
    previousDay.setDate(previousDay.getDate() - 1);
    return new Date(previousDay.getFullYear(), previousDay.getMonth(), previousDay.getDate());
  }

  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Check if lottery is still open based on close time
// roundDate is the lottery day (e.g., Dec 8 for a lottery closing at 02:00 on Dec 9)
export function isLotteryStillOpen(closeTime: string, roundDate?: Date | string): boolean {
  const now = new Date();
  const currentHour = now.getHours();
  const [closeHours, closeMinutes] = closeTime.split(":").map(Number);

  // Use backend-provided roundDate if available, otherwise calculate from lottery day
  const hasBackendRoundDate = !!roundDate;
  const baseDate = hasBackendRoundDate
    ? (typeof roundDate === 'string' ? new Date(roundDate) : roundDate)
    : getLotteryDay();
  const closeDate = new Date(baseDate);
  closeDate.setHours(closeHours, closeMinutes, 0, 0);

  // ALWAYS add +1 day for cross-day lotteries (closeHours < 4)
  // because they close on the next calendar day from the lottery day
  // Example: roundDate = Dec 8, closeTime = 02:00 → closes Dec 9 at 02:00
  if (closeHours < 4) {
    closeDate.setDate(closeDate.getDate() + 1);
  }

  // If no backend roundDate and current time is before 04:00 but close time is after 04:00,
  // the lottery from the previous lottery day has already closed
  if (!hasBackendRoundDate && currentHour < 4 && closeHours >= 4) {
    return false;
  }

  return now < closeDate;
}

// Generate numbers for different bet types
export function generateNumbers(baseNumber: string, betType: string): string[] {
  if (betType === "19door" && baseNumber.length === 1) {
    const digit = baseNumber;
    const numbers: string[] = [];
    // Front slide (X0-X9)
    for (let i = 0; i <= 9; i++) {
      numbers.push(digit + i.toString());
    }
    // Back slide (0X-9X, skipping double)
    for (let i = 0; i <= 9; i++) {
      if (i !== parseInt(digit)) {
        numbers.push(i.toString() + digit);
      }
    }
    return Array.from(new Set(numbers)); // No sort, preservation of front-then-back order
  }
  return [baseNumber];
}

// Generate win numbers (วินเลข)
export function generateWinNumbers(
  digits: string[],
  includeReverse: boolean,
  numType: "2digit" | "3digit",
  includeDoubles: boolean = false,
  includeTriples: boolean = false
): string[] {
  const results: Set<string> = new Set();
  const baseDigits = [...digits]; // Follow selection order

  if (numType === "2digit") {
    for (let i = 0; i < baseDigits.length; i++) {
      for (let j = i + 1; j < baseDigits.length; j++) {
        const num = baseDigits[i] + baseDigits[j];
        results.add(num);
        if (includeReverse) {
          results.add(baseDigits[j] + baseDigits[i]);
        }
      }
    }
    if (includeDoubles) {
      for (const d of baseDigits) {
        results.add(d + d);
      }
    }
  } else {
    for (let i = 0; i < baseDigits.length; i++) {
      for (let j = i; j < baseDigits.length; j++) {
        for (let k = j; k < baseDigits.length; k++) {
          const isTriple = (i === j && j === k);
          const isDouble = !isTriple && (i === j || j === k);

          if (isTriple) {
            if (includeTriples) {
              results.add(baseDigits[i] + baseDigits[j] + baseDigits[k]);
            }
          } else if (isDouble) {
            if (includeDoubles) {
              if (includeReverse) {
                const perms = getPermutationsFromArray([baseDigits[i], baseDigits[j], baseDigits[k]]);
                perms.forEach(p => results.add(p));
              } else {
                results.add(baseDigits[i] + baseDigits[j] + baseDigits[k]);
              }
            }
          } else {
            if (includeReverse) {
              const perms = getPermutationsFromArray([baseDigits[i], baseDigits[j], baseDigits[k]]);
              perms.forEach(p => results.add(p));
            } else {
              results.add(baseDigits[i] + baseDigits[j] + baseDigits[k]);
            }
          }
        }
      }
    }
  }

  return Array.from(results); // No sort, follow generation/selection order
}

function getPermutationsFromArray(arr: string[]): string[] {
  const results: Set<string> = new Set();

  function permute(current: string[], remaining: string[]) {
    if (remaining.length === 0) {
      results.add(current.join(""));
      return;
    }
    for (let i = 0; i < remaining.length; i++) {
      const next = [...current, remaining[i]];
      const rest = [...remaining.slice(0, i), ...remaining.slice(i + 1)];
      permute(next, rest);
    }
  }

  permute([], arr);
  return Array.from(results);
}

export function getPermutations(num: string): string[] {
  if (num.length !== 3) return [num.split("").reverse().join("")];

  const [a, b, c] = num.split("");
  // Use Set to deduplicate permutations for doubled digits (e.g., 112 -> 3 unique, 123 -> 6 unique)
  const perms = new Set([
    a + b + c,
    a + c + b,
    b + a + c,
    b + c + a,
    c + a + b,
    c + b + a,
  ]);
  return Array.from(perms);
}

export interface TimeRemaining {
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

export function getTimeRemaining(closeTime: string, roundDate?: Date): TimeRemaining {
  const now = new Date();
  const currentHour = now.getHours();
  const [closeHours, closeMinutes] = closeTime.split(":").map(Number);

  // roundDate = lottery day (e.g., Dec 8)
  // For cross-day lotteries (closeHours < 4), close time is on the NEXT calendar day
  // Example: roundDate = Dec 8, closeTime = 02:00 → closes Dec 9 at 02:00
  const lotteryDay = roundDate || getLotteryDay();
  const closeDate = new Date(lotteryDay);
  closeDate.setHours(closeHours, closeMinutes, 0, 0);

  // ALWAYS add +1 day for cross-day lotteries (closeHours < 4)
  // because they close on the next calendar day from the lottery day
  if (closeHours < 4) {
    closeDate.setDate(closeDate.getDate() + 1);
  }

  // If no backend roundDate and current time is before 04:00 but close time is after 04:00,
  // the lottery from the previous lottery day has already closed
  if (!roundDate && currentHour < 4 && closeHours >= 4) {
    return { hours: 0, minutes: 0, seconds: 0, isExpired: true };
  }

  const diffMs = closeDate.getTime() - now.getTime();

  if (diffMs <= 0) {
    return { hours: 0, minutes: 0, seconds: 0, isExpired: true };
  }

  const diffSeconds = Math.floor(diffMs / 1000);

  return {
    hours: Math.floor(diffSeconds / 3600),
    minutes: Math.floor((diffSeconds % 3600) / 60),
    seconds: diffSeconds % 60,
    isExpired: false,
  };
}

export function formatTimeRemaining(time: TimeRemaining): string {
  return `${String(time.hours).padStart(2, "0")}:${String(time.minutes).padStart(2, "0")}:${String(time.seconds).padStart(2, "0")}`;
}

/** จัดกลุ่มหวยตามกลุ่ม (groupId) และเรียงตามเวลาปิดรับ (closeTime) */
export function groupAndSortLotteries<T extends { id: string; name: string; groupId?: string | null; closeTime?: string }>(
  lotteries: T[],
  groups: { id: string; name: string }[]
): { groupId: string | null; groupName: string; lotteries: T[] }[] {
  const groupMap = new Map<string, string>();
  groups.forEach((g) => groupMap.set(g.id, g.name));

  const byGroup = new Map<string | null, T[]>();
  for (const l of lotteries) {
    const gid = l.groupId ?? null;
    if (!byGroup.has(gid)) byGroup.set(gid, []);
    byGroup.get(gid)!.push(l);
  }

  const sortByCloseTime = (a: T, b: T) => {
    const ta = a.closeTime ?? "99:99";
    const tb = b.closeTime ?? "99:99";
    return ta.localeCompare(tb);
  };

  const result: { groupId: string | null; groupName: string; lotteries: T[] }[] = [];
  const knownGroupsSorted = [...groups].sort((a, b) => a.name.localeCompare(b.name, "th"));

  for (const g of knownGroupsSorted) {
    const list = byGroup.get(g.id);
    if (list?.length) {
      list.sort(sortByCloseTime);
      result.push({ groupId: g.id, groupName: g.name, lotteries: list });
    }
  }
  const noGroup = byGroup.get(null);
  if (noGroup?.length) {
    noGroup.sort(sortByCloseTime);
    result.push({ groupId: null, groupName: "ไม่มีกลุ่ม", lotteries: noGroup });
  }
  return result;
}
