import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { SiteSettings } from "@shared/schema";

declare global {
  interface Window {
    __INITIAL_SITE_SETTINGS__?: SiteSettings;
  }
}

const CACHE_KEY = "site-settings-cache";

function getCachedSettings(): SiteSettings | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    return cached ? JSON.parse(cached) : undefined;
  } catch (e) {
    return undefined;
  }
}

const DEFAULT_PRIMARY_COLOR = "#64748b";
const DEFAULT_SITE_NAME = "BILLIONXRICH";
const DEFAULT_FONT_FAMILY = "Noto Sans Thai";

function hexToHSL(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return "0 84% 60%";

  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  const hDeg = Math.round(h * 360);
  const sPercent = Math.round(s * 100);
  const lPercent = Math.round(l * 100);

  return `${hDeg} ${sPercent}% ${lPercent}%`;
}

function generateForegroundColor(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return "0 0% 100%";

  const r = parseInt(result[1], 16);
  const g = parseInt(result[2], 16);
  const b = parseInt(result[3], 16);

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.5 ? "0 0% 0%" : "0 0% 100%";
}

function loadGoogleFont(fontFamily: string): void {
  const linkId = `google-font-${fontFamily.replace(/\s+/g, '-')}`;

  if (document.getElementById(linkId)) {
    return;
  }

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

function getFullUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http")) return url;
  if (url.startsWith("data:")) return url;
  const baseUrl = import.meta.env.VITE_API_URL || "";
  // Ensure we don't double slash if baseUrl has trailing slash and url has leading slash
  if (baseUrl.endsWith('/') && url.startsWith('/')) {
    return `${baseUrl.slice(0, -1)}${url}`;
  }
  return `${baseUrl}${url}`;
}

export function useSiteSettings() {
  const { data: settings, isLoading } = useQuery<SiteSettings>({
    queryKey: ["/api/site-settings"],
    staleTime: 300000, // 5 minutes - Settings change rarely
    refetchOnWindowFocus: false, // Don't refetch just because window regained focus
    initialData: window.__INITIAL_SITE_SETTINGS__ || getCachedSettings(),
    // Treat initialData as stale immediately so React Query always fetches fresh data
    // from the API. This ensures admin changes propagate to all users on page reload.
    initialDataUpdatedAt: 0,
  });

  useEffect(() => {
    if (settings && !isLoading) {
      try {
        // Strip large data URI fields to prevent QuotaExceededError
        // on in-app browsers (LINE, Facebook) with tiny localStorage quotas (~2.5MB)
        const cacheableSettings = { ...settings };
        const stripIfDataUri = (key: keyof typeof cacheableSettings) => {
          const val = cacheableSettings[key];
          if (typeof val === 'string' && val.startsWith('data:')) {
            (cacheableSettings as any)[key] = null;
          }
        };
        stripIfDataUri('faviconUrl');
        stripIfDataUri('logoUrl');
        stripIfDataUri('ogImageUrl');

        const settingsStr = JSON.stringify(cacheableSettings);
        // Only cache if it's reasonably sized (under 50KB) for WebView safety
        if (settingsStr.length < 50000) {
          localStorage.setItem(CACHE_KEY, settingsStr);
        }
      } catch (e) {
        // QuotaExceededError — clear our cache and continue silently
        try { localStorage.removeItem(CACHE_KEY); } catch (_) { }
        console.warn("Failed to cache site settings to localStorage:", e);
      }
    }
  }, [settings, isLoading]);

  const lastLoadedFont = useRef<string | null>(null);

  useEffect(() => {
    if (settings?.primaryColor) {
      const primaryHSL = hexToHSL(settings.primaryColor);
      const foregroundHSL = generateForegroundColor(settings.primaryColor);

      document.documentElement.style.setProperty("--primary", primaryHSL);
      document.documentElement.style.setProperty("--primary-foreground", foregroundHSL);
      document.documentElement.style.setProperty("--sidebar-primary", primaryHSL);
      document.documentElement.style.setProperty("--sidebar-primary-foreground", foregroundHSL);
    }
  }, [settings?.primaryColor]);

  useEffect(() => {
    if (settings?.bgColor) {
      const baseResult = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(settings.bgColor);
      if (!baseResult) return;

      let r = parseInt(baseResult[1], 16) / 255;
      let g = parseInt(baseResult[2], 16) / 255;
      let b = parseInt(baseResult[3], 16) / 255;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      let h = 0, s = 0;
      const l = (max + min) / 2;

      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
          case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
          case g: h = ((b - r) / d + 2) / 6; break;
          case b: h = ((r - g) / d + 4) / 6; break;
        }
      }

      const hDeg = Math.round(h * 360);
      const sPct = Math.round(s * 100);
      const lPct = Math.round(l * 100);

      // Evaluate admin color intent: Was it meant to be dark or light?
      // Generally, bgColor is dark for this application by default, but we should make sure
      // both Light and Dark modes get a correctly tinted version of the admin's chosen color.

      const lightBgL = Math.max(90, Math.min(97, lPct > 50 ? lPct : 97)); // Make background slightly darker (97%) to contrast with pure white card
      const lightCardL = 100; // Force card to be pure white for ultimate crisp contrast
      const lightMutedL = Math.max(88, lightBgL - 8);
      const lightSecondaryL = Math.max(90, lightBgL - 6);
      const lightSecondaryBorderL = Math.max(82, lightSecondaryL - 8);
      const lightBorderL = Math.max(82, lightBgL - 15);
      const lightForeground = `${hDeg} ${Math.max(sPct, 15)}% 12%`; // Rich slate foreground
      const lightMutedForeground = `${hDeg} ${Math.max(sPct - 5, 10)}% 40%`;

      const darkBgL = Math.min(20, Math.max(2, lPct < 50 ? lPct : 6));
      const darkCardL = Math.min(25, darkBgL + 4);
      const darkMutedL = Math.min(30, darkBgL + 8);
      const darkSecondaryL = Math.min(25, darkBgL + 8);
      const darkSecondaryBorderL = Math.min(30, darkSecondaryL + 6);
      const darkBorderL = Math.min(35, darkBgL + 12);
      const darkForeground = `${hDeg} ${Math.max(sPct - 10, 0)}% 96%`;
      const darkMutedForeground = `${hDeg} ${Math.max(sPct - 10, 0)}% 65%`;

      const css = `
        :root {
          --background: ${hDeg} ${sPct}% ${lightBgL}%;
          --card: ${hDeg} ${sPct}% ${lightCardL}%;
          --popover: ${hDeg} ${sPct}% ${lightCardL}%;
          --muted: ${hDeg} ${sPct}% ${lightMutedL}%;
          --muted-border: ${hDeg} ${sPct}% ${lightSecondaryBorderL}%;
          --secondary: ${hDeg} ${sPct}% ${lightSecondaryL}%;
          --secondary-border: ${hDeg} ${sPct}% ${lightSecondaryBorderL}%;
          --accent: ${hDeg} ${sPct}% ${lightMutedL}%;
          --accent-border: ${hDeg} ${sPct}% ${lightSecondaryBorderL}%;
          --border: ${hDeg} ${sPct}% ${lightBorderL}%;
          --card-border: ${hDeg} ${sPct}% ${Math.max(70, lightBorderL - 4)}%;
          --foreground: ${lightForeground};
          --card-foreground: ${lightForeground};
          --popover-foreground: ${lightForeground};
          --muted-foreground: ${lightMutedForeground};
          --sidebar-background: ${hDeg} ${sPct}% ${Math.max(95, lightBgL - 2)}%;
          --sidebar: ${hDeg} ${sPct}% ${lightCardL}%;
          --sidebar-accent: ${hDeg} ${sPct}% ${lightMutedL}%;
          --sidebar-border: ${hDeg} ${sPct}% ${lightBorderL}%;
        }
        
        .dark {
          --background: ${hDeg} ${sPct}% ${darkBgL}%;
          --card: ${hDeg} ${sPct}% ${darkCardL}%;
          --popover: ${hDeg} ${sPct}% ${darkCardL}%;
          --muted: ${hDeg} ${sPct}% ${darkMutedL}%;
          --muted-border: ${hDeg} ${sPct}% ${darkSecondaryBorderL}%;
          --secondary: ${hDeg} ${sPct}% ${darkSecondaryL}%;
          --secondary-border: ${hDeg} ${sPct}% ${darkSecondaryBorderL}%;
          --accent: ${hDeg} ${sPct}% ${darkMutedL}%;
          --accent-border: ${hDeg} ${sPct}% ${darkSecondaryBorderL}%;
          --border: ${hDeg} ${sPct}% ${darkBorderL}%;
          --card-border: ${hDeg} ${sPct}% ${darkBorderL}%;
          --foreground: ${darkForeground};
          --card-foreground: ${darkForeground};
          --popover-foreground: ${darkForeground};
          --muted-foreground: ${darkMutedForeground};
          --sidebar-background: ${hDeg} ${sPct}% ${Math.max(0, darkBgL - 2)}%;
          --sidebar: ${hDeg} ${sPct}% ${darkCardL}%;
          --sidebar-accent: ${hDeg} ${sPct}% ${darkMutedL}%;
          --sidebar-border: ${hDeg} ${sPct}% ${darkBorderL}%;
        }
      `;

      let styleEl = document.getElementById("dynamic-theme-vars");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "dynamic-theme-vars";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = css;

      // Clean up old inline styles if they were previously injected
      document.documentElement.style.removeProperty("--background");
      document.documentElement.style.removeProperty("--card");
      document.documentElement.style.removeProperty("--popover");
      document.documentElement.style.removeProperty("--muted");
      document.documentElement.style.removeProperty("--accent");
      document.documentElement.style.removeProperty("--border");
      document.documentElement.style.removeProperty("--foreground");
      document.documentElement.style.removeProperty("--card-foreground");
      document.documentElement.style.removeProperty("--popover-foreground");
      document.documentElement.style.removeProperty("--muted-foreground");
      document.documentElement.style.removeProperty("--sidebar-background");
      document.documentElement.style.removeProperty("--sidebar");
      document.documentElement.style.removeProperty("--sidebar-accent");
      document.documentElement.style.removeProperty("--sidebar-border");
    }
  }, [settings?.bgColor]);

  useEffect(() => {
    const fontFamily = settings?.fontFamily || DEFAULT_FONT_FAMILY;

    if (fontFamily !== lastLoadedFont.current) {
      loadGoogleFont(fontFamily);
      document.documentElement.style.setProperty("--font-main", `'${fontFamily}', sans-serif`);
      lastLoadedFont.current = fontFamily;
    }
  }, [settings?.fontFamily]);

  useEffect(() => {
    if (settings?.browserTitle) {
      document.title = settings.browserTitle;
    }
  }, [settings?.browserTitle]);

  useEffect(() => {
    if (settings?.faviconUrl && settings.faviconUrl !== '/favicon.png' && settings.faviconUrl !== '/favicon.ico') {
      // Remove ALL existing favicon links to prevent conflicts
      const oldLinks = document.querySelectorAll("link[rel~='icon'], link[rel='shortcut icon']");
      oldLinks.forEach(oldLink => oldLink.parentNode?.removeChild(oldLink));
      
      const link1 = document.createElement('link');
      link1.rel = 'icon';
      link1.id = 'dynamic-favicon-1';
      
      const link2 = document.createElement('link');
      link2.rel = 'shortcut icon';
      link2.id = 'dynamic-favicon-2';

      // Update href
      link1.href = settings.faviconUrl;
      link2.href = settings.faviconUrl;

      // Extract and update mime type if it's a data URL
      if (settings.faviconUrl.startsWith('data:')) {
        const mimeType = settings.faviconUrl.split(';')[0].split(':')[1];
        if (mimeType) {
          link1.type = mimeType;
          link2.type = mimeType;
        }
      } else {
        // Validation/Fallback: If it's not a data URL, we might want to clear type or assume based on extension
        // verifying if it's the default svg
        if (settings.faviconUrl.endsWith('.svg')) {
          link1.type = 'image/svg+xml';
          link2.type = 'image/svg+xml';
        } else if (settings.faviconUrl.endsWith('.png')) {
          link1.type = 'image/png';
          link2.type = 'image/png';
        } else {
          // Clear type to let browser detect
          link1.removeAttribute('type');
          link2.removeAttribute('type');
        }
      }
      
      document.head.appendChild(link1);
      document.head.appendChild(link2);
    }
  }, [settings?.faviconUrl]);

  return {
    settings,
    isLoading,
    siteName: settings?.siteName || DEFAULT_SITE_NAME,
    siteNameHtml: settings?.siteNameHtml || null,
    fontFamily: settings?.fontFamily || DEFAULT_FONT_FAMILY,
    primaryColor: settings?.primaryColor || DEFAULT_PRIMARY_COLOR,
    bgColor: settings?.bgColor || "#0f1219",
    browserTitle: settings?.browserTitle || "BILLIONXRICH",
    faviconUrl: "/favicon.png",
    logoUrl: "/logo.png",
    logoType: "image",
    siteDescription: settings?.ogDescription || "",
  };
}
