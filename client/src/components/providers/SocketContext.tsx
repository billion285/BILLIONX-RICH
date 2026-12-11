import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "@/hooks/useAuth";

interface SocketContextType {
    socket: Socket | null;
    isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
    socket: null,
    isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [socket, setSocket] = useState<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const { user } = useAuth();

    useEffect(() => {
        // Only connect if user is authenticated
        if (!user) {
            if (socket) {
                socket.disconnect();
                setSocket(null);
                setIsConnected(false);
            }
            return;
        }

        const rawApiUrl = import.meta.env.VITE_API_URL || "";
        const cleanApiUrl = rawApiUrl.replace(/\/$/, "");
        const socketUrl = cleanApiUrl 
            ? (cleanApiUrl.startsWith("http") ? cleanApiUrl : `https://${cleanApiUrl}`) 
            : window.location.origin;

        let sessionToken: string | undefined;
        try {
            sessionToken = sessionStorage.getItem("session-token") || undefined;
        } catch {
            // sessionStorage blocked
        }

        const socketInstance = io(socketUrl, {
            path: "/socket.io/",
            withCredentials: true,
            auth: sessionToken ? { sessionToken } : undefined,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
        });

        socketInstance.on("connect", () => {
            console.log("[Socket] Connected:", socketInstance.id);
            setIsConnected(true);
        });

        socketInstance.on("disconnect", () => {
            console.log("[Socket] Disconnected");
            setIsConnected(false);
        });

        setSocket(socketInstance);

        return () => {
            socketInstance.disconnect();
        };
    }, [user?.id]);

    return (
        <SocketContext.Provider value={{ socket, isConnected }}>
            {children}
        </SocketContext.Provider>
    );
};
