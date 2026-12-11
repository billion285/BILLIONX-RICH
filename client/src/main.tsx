import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Early cleanup: Remove bloated localStorage entries that cause QuotaExceededError
// on in-app browsers (LINE, Facebook WebView) with tiny storage quotas (~2.5MB).
// This runs BEFORE React mounts to prevent the error from blocking the entire app.
try {
    const cachedSettings = localStorage.getItem("site-settings-cache");
    if (cachedSettings && cachedSettings.length > 50000) {
        localStorage.removeItem("site-settings-cache");
    }
} catch (e) {
    // Storage completely blocked — clear everything we own to regain space
    try {
        localStorage.removeItem("site-settings-cache");
        localStorage.removeItem("theme");
        localStorage.removeItem("lottery_sound_enabled");
    } catch (_) {
        // Truly blocked (e.g., private browsing) — continue without storage
    }
}

// Global fetch interceptor to handle cross-domain API calls and session token fallback
const originalFetch = window.fetch;
window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const raw = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
    const baseUrl = raw && !raw.startsWith("http") ? `https://${raw}` : raw;

    let url = "";
    if (typeof input === "string") {
        url = input;
    } else if (input instanceof URL) {
        url = input.toString();
    } else if (input instanceof Request) {
        url = input.url;
    }

    // For /api calls: inject session token header as cookie fallback (iOS Safari ITP)
    if (url.startsWith("/api") || (baseUrl && url.startsWith(baseUrl + "/api"))) {
        const headers = new Headers(init?.headers);
        try {
            const sessionToken = sessionStorage.getItem("session-token");
            if (sessionToken) {
                headers.set("x-session-id", sessionToken);
            }
        } catch (_) {
            // sessionStorage blocked — skip
        }

        const targetUrl = baseUrl && url.startsWith("/api") ? `${baseUrl}${url}` : url;
        return originalFetch(targetUrl, {
            ...init,
            headers,
            credentials: init?.credentials || "include",
        });
    }

    return originalFetch(input, init);
};

createRoot(document.getElementById("root")!).render(<App />);
