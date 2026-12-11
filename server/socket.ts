import { Server as HttpServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { Redis } from "ioredis";
import type { RequestHandler } from "express";
import { storage } from "./storage";

function log(message: string, source = "socket") {
    const formattedTime = new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    });

    console.log(`${formattedTime} [${source}] ${message}`);
}

let io: SocketIOServer | null = null;
let adapterPubClient: Redis | null = null;
let adapterSubClient: Redis | null = null;

/**
 * Initializes the Socket.io server with Redis Adapter + server-verified user/role rooms.
 */
export function setupSocketIO(
    httpServer: HttpServer,
    sessionMiddleware?: RequestHandler,
    sessionStore?: any
) {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",").map(s => s.trim()).filter(Boolean) || [];
    io = new SocketIOServer(httpServer, {
        cors: {
            origin: allowedOrigins.length > 0 ? allowedOrigins : true,
            methods: ["GET", "POST"],
            credentials: true,
        },
        path: "/socket.io/"
    });

    // Attach Express session middleware to Socket.IO handshake so cookies populate req.session.userId
    if (sessionMiddleware) {
        io.engine.use((req: any, res: any, next: any) => {
            if (!res || typeof res.writeHead !== "function") {
                return next();
            }
            try {
                sessionMiddleware(req, res, next);
            } catch (err) {
                log(`Socket sessionMiddleware warning: ${err}`, "socket");
                next();
            }
        });
    }

    // Redis Adapter for multi-server scaling (with error listeners so Redis blips never crash Node)
    if (process.env.REDIS_URL) {
        try {
            log("Setting up Redis Adapter for Socket.io...", "socket");
            adapterPubClient = new Redis(process.env.REDIS_URL, {
                maxRetriesPerRequest: 3,
                retryStrategy(times) {
                    return Math.min(times * 50, 2000);
                },
            });
            adapterSubClient = adapterPubClient.duplicate();

            adapterPubClient.on("error", (err) => {
                log(`Socket.io Redis pubClient error: ${err.message}`, "socket");
            });
            adapterSubClient.on("error", (err) => {
                log(`Socket.io Redis subClient error: ${err.message}`, "socket");
            });

            io.adapter(createAdapter(adapterPubClient, adapterSubClient));
            log("Redis Adapter configured", "socket");
        } catch (e) {
            log(`Failed to setup Redis Adapter: ${e}`, "socket");
        }
    }

    // Resolve authenticated userId from cookie session OR handshake auth.sessionToken (Safari ITP fallback)
    io.use(async (socket, next) => {
        try {
            const req = socket.request as any;
            let userId: string | undefined = req.session?.userId;

            if (!userId && sessionStore) {
                const token = (socket.handshake.auth as any)?.sessionToken
                    || (socket.handshake.headers["x-session-id"] as string | undefined);
                if (token && typeof token === "string") {
                    const sessData: any = await new Promise((resolve) => {
                        sessionStore.get(token, (err: any, data: any) => {
                            if (err || !data) resolve(null);
                            else resolve(data);
                        });
                    });
                    if (sessData?.userId) {
                        userId = sessData.userId;
                    }
                }
            }

            if (userId) {
                socket.data.userId = userId;
                const user = await storage.getUser(userId);
                if (user) {
                    socket.data.level = user.level;
                }
            }
        } catch (err: any) {
            log(`Socket auth resolution warning: ${err?.message || err}`, "socket");
        }
        next();
    });

    io.on("connection", (socket: Socket) => {
        const userId = socket.data.userId as string | undefined;
        const level = socket.data.level as string | undefined;

        if (userId) {
            socket.join(`user:${userId}`);
            if (level === "member") {
                socket.join("role:member");
            } else if (level) {
                socket.join("role:agent");
            }
        }

        // Only allow joining safe non-spoofable rooms
        socket.on("join", (room: string) => {
            if (typeof room !== "string") return;
            if (room.startsWith("user:") && room !== `user:${socket.data.userId}`) {
                return; // Prevent joining another user's private room
            }
            if (room === "role:agent" && socket.data.level === "member") {
                return;
            }
            socket.join(room);
        });
    });

    log("Socket.io server initialized (Room isolation active)", "socket");
    return io;
}

/**
 * Emits an event to targeted rooms or all connected clients.
 * Automatically routes user-specific events to `user:<userId>` and global stats updates to `role:agent`
 * to eliminate broadcast thundering herds and protect user data privacy.
 */
export function socketEmit(event: string, data: any, room?: string) {
    if (!io) {
        log(`Warning: socketEmit called before initialization for event: ${event}`, "socket");
        return;
    }

    if (room) {
        io.to(room).emit(event, data);
        return;
    }

    // Automatic targeted routing when explicit room is not provided
    if (data && typeof data === "object" && data.userId && !data.all) {
        io.to(`user:${data.userId}`).emit(event, data);
        return;
    }

    // stats:update without userId (e.g. pre-aggregation / result settlement) is for Agent/Admin dashboards only
    if (event === "stats:update") {
        io.to("role:agent").emit(event, data);
        return;
    }

    io.emit(event, data);
}

export async function closeSocketIO(): Promise<void> {
    if (io) {
        await new Promise<void>((resolve) => {
            io!.close(() => resolve());
        });
        io = null;
    }
    if (adapterSubClient) {
        try { await adapterSubClient.quit(); } catch { adapterSubClient.disconnect(); }
        adapterSubClient = null;
    }
    if (adapterPubClient) {
        try { await adapterPubClient.quit(); } catch { adapterPubClient.disconnect(); }
        adapterPubClient = null;
    }
}
