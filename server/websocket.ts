import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { EventEmitter } from "events";
import { publishBlockedNumbersUpdate, subscribeBlockedNumbersUpdate } from "./redis";

export const blockedNumbersEvents = new EventEmitter();

interface LotterySubscription {
  ws: WebSocket;
  lotteryId: string;
}

const subscriptions: LotterySubscription[] = [];
let wssInstance: WebSocketServer | null = null;

function broadcastLocalBlockedUpdate(lotteryId: string) {
  const payload = JSON.stringify({ type: "blockedNumbers:update", lotteryId });
  for (let i = subscriptions.length - 1; i >= 0; i--) {
    const sub = subscriptions[i];
    if (sub.lotteryId !== lotteryId) continue;
    if (sub.ws.readyState === WebSocket.OPEN) {
      try {
        sub.ws.send(payload);
      } catch {
        subscriptions.splice(i, 1);
      }
    } else if (sub.ws.readyState === WebSocket.CLOSED || sub.ws.readyState === WebSocket.CLOSING) {
      subscriptions.splice(i, 1);
    }
  }
}

export function setupWebSocket(httpServer: Server) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/blocked-numbers" });
  wssInstance = wss;

  wss.on("connection", (ws) => {
    let currentLotteryId: string | null = null;

    const removeAllForSocket = () => {
      for (let i = subscriptions.length - 1; i >= 0; i--) {
        if (subscriptions[i].ws === ws) {
          subscriptions.splice(i, 1);
        }
      }
    };

    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === "subscribe" && message.lotteryId) {
          if (currentLotteryId) {
            removeAllForSocket();
          }
          currentLotteryId = message.lotteryId;
          subscriptions.push({ ws, lotteryId: message.lotteryId });
        }

        if (message.type === "unsubscribe") {
          removeAllForSocket();
          currentLotteryId = null;
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on("close", removeAllForSocket);
    ws.on("error", removeAllForSocket);
  });

  blockedNumbersEvents.on("update", broadcastLocalBlockedUpdate);

  // Cross-server sync: when Backend updates blocked numbers, Frontend WS clients receive it immediately
  subscribeBlockedNumbersUpdate((lotteryId: string) => {
    blockedNumbersEvents.emit("update", lotteryId);
  });

  console.log("WebSocket server for blocked numbers started on /ws/blocked-numbers (Redis Pub/Sub enabled)");
}

export function notifyBlockedNumbersUpdate(lotteryId: string) {
  blockedNumbersEvents.emit("update", lotteryId);
  publishBlockedNumbersUpdate(lotteryId).catch(() => {});
}

export async function closeWebSocket(): Promise<void> {
  if (!wssInstance) return;
  // ws only fires the close callback after ALL clients disconnect, so terminate them first
  for (const client of wssInstance.clients) {
    try { client.terminate(); } catch { /* ignore */ }
  }
  subscriptions.length = 0;
  await new Promise<void>((resolve) => {
    wssInstance!.close(() => resolve());
  });
  wssInstance = null;
}
