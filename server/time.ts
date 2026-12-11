const THAILAND_OFFSET_MINUTES = 7 * 60;
const THAILAND_OFFSET_MS = THAILAND_OFFSET_MINUTES * 60 * 1000;

function toThailandTime(date: Date): Date {
  const utcTime = date.getTime() + (date.getTimezoneOffset() * 60000);
  return new Date(utcTime + THAILAND_OFFSET_MS);
}

export function getThailandNow(): Date {
  return toThailandTime(new Date());
}

export function getThailandNowWithOffset(offsetHours: number): Date {
  const thailandNow = getThailandNow();
  return new Date(thailandNow.getTime() + (offsetHours * 60 * 60 * 1000));
}

export function formatThailandDate(date: Date = new Date()): string {
  const thaiDate = toThailandTime(date);
  const year = thaiDate.getFullYear();
  const month = String(thaiDate.getMonth() + 1).padStart(2, "0");
  const day = String(thaiDate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatThailandDateKey(date: Date): string {
  return formatThailandDate(date).slice(2).replace(/-/g, "");
}

export function getUtcStartOfDayFromLocal(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

// Get local Thailand date string (YYYY-MM-DD) for SQL comparisons
export function toTHDate(d: Date): string {
  // Shift to Thailand timezone (UTC+7)
  const bkkTime = new Date(d.getTime() + (7 * 60 * 60 * 1000));
  const year = bkkTime.getUTCFullYear();
  const month = String(bkkTime.getUTCMonth() + 1).padStart(2, "0");
  const day = String(bkkTime.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseThailandDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }

  return new Date(year, month, day);
}
