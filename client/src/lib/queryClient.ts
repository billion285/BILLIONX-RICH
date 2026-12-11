import { QueryClient, QueryFunction } from "@tanstack/react-query";

export class APIError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
    this.name = 'APIError';
  }
}

// Render's fromService gives hostname without protocol — normalize to full URL
function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
  if (!raw) return "";
  return raw.startsWith("http") ? raw : `https://${raw}`;
}
const API_BASE_URL = getApiBaseUrl();

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    let parsedError: string | undefined;
    try {
      const json = JSON.parse(text);
      if (json.error) {
        parsedError = json.error;
      } else if (json.message) {
        parsedError = json.message;
      }
    } catch (e) {
      // Not JSON or no error field
    }
    if (parsedError) {
      throw new APIError(parsedError, res.status);
    }
    throw new APIError(`${res.status}: ${text}`, res.status);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const fullUrl = url.startsWith('/api') && API_BASE_URL ? `${API_BASE_URL}${url}` : url;

  // [FIX] Add timeout to prevent requests from hanging indefinitely (causes "Failed to fetch")
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000); // 60 second timeout for peak hours

  try {
    const res = await fetch(fullUrl, {
      method,
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
      credentials: "include",
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      if (url.includes("/api/auth/login")) {
        let errorMessage = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
        try {
          const body = await res.json();
          if (body && body.error) errorMessage = body.error;
        } catch (_) {}
        throw new APIError(errorMessage, res.status);
      }
      if (res.status === 401) {
        window.dispatchEvent(new CustomEvent("session-expired"));
        throw new APIError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง", 401);
      }
    }

    await throwIfResNotOk(res);
    return res;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new APIError("การเชื่อมต่อหมดเวลา กรุณาลองใหม่อีกครั้ง", 408);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
    async ({ queryKey }) => {
      const url = queryKey.join("/") as string;
      const fullUrl = url.startsWith('/api') && API_BASE_URL ? `${API_BASE_URL}${url}` : (url.startsWith('/') ? url : `/${url}`);

      const res = await fetch(fullUrl, {
        credentials: "include",
        cache: "no-store",
      });

      if (res.status === 401) {
        if (unauthorizedBehavior === "returnNull") {
          return null;
        }
        window.dispatchEvent(new CustomEvent("session-expired"));
        throw new APIError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง", 401);
      }

      await throwIfResNotOk(res);
      return await res.json();
    };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: (failureCount, error) => {
        // Don't retry client errors (4xx)
        if (error instanceof APIError && error.status && error.status >= 400 && error.status < 500) return false;
        if (error instanceof Error && /^4\d{2}:/.test(error.message)) return false;
        // Retry network errors up to 2 times
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});
