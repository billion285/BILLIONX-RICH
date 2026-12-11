import { useEffect, useRef, useCallback } from "react";
import { queryClient } from "@/lib/queryClient";

export function useBlockedNumbersWebSocket(lotteryId: string | null) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const connect = useCallback(() => {
    if (!lotteryId) return;

    const rawApiUrl = import.meta.env.VITE_API_URL || "";
    let wsUrl = "";
    if (rawApiUrl) {
      const cleanUrl = rawApiUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
      const isHttps = rawApiUrl.startsWith("https") || window.location.protocol === "https:";
      const wsProtocol = isHttps ? "wss:" : "ws:";
      wsUrl = `${wsProtocol}//${cleanUrl}/ws/blocked-numbers`;
    } else {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      wsUrl = `${protocol}//${window.location.host}/ws/blocked-numbers`;
    }

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "subscribe", lotteryId }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "blockedNumbers:update" && data.lotteryId === lotteryId) {
            queryClient.invalidateQueries({ queryKey: ["/api/blocked-for-betting", lotteryId] });
            queryClient.invalidateQueries({ queryKey: ["/api/betting-capacity", lotteryId] });
          }
        } catch (e) {
        }
      };

      ws.onclose = () => {
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connect();
        }, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch (e) {
    }
  }, [lotteryId]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);
}
