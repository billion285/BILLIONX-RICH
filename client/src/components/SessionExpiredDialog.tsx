import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ShieldAlert, LogIn } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { motion } from "framer-motion";

export function SessionExpiredDialog() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleSessionExpired = () => {
      setIsOpen(true);
    };

    window.addEventListener("session-expired", handleSessionExpired);
    return () => {
      window.removeEventListener("session-expired", handleSessionExpired);
    };
  }, []);

  const handleLoginRedirect = () => {
    // Clear storage token
    try {
      sessionStorage.removeItem("session-token");
    } catch (_) {}

    // Clear React Query Auth state to trigger router redirect
    queryClient.setQueryData(["/api/auth/user"], null);
    
    // Hard redirect to root to ensure all states are fresh
    window.location.href = "/";
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => {}}>
      <DialogContent
        className="sm:max-w-md border border-destructive/20 bg-background/95 backdrop-blur-xl shadow-2xl p-6 rounded-2xl"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex flex-col items-center justify-center text-center space-y-4">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              type: "spring",
              stiffness: 260,
              damping: 20,
            }}
            className="p-4 bg-destructive/10 rounded-full text-destructive border border-destructive/20 relative"
          >
            <ShieldAlert className="h-10 w-10" />
            <span className="absolute inset-0 rounded-full bg-destructive/20 animate-ping opacity-75" />
          </motion.div>
          
          <div className="space-y-2">
            <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
              เซสชันหมดอายุแล้ว
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground leading-relaxed px-2">
              เพื่อความปลอดภัยในการเข้าถึงข้อมูลบัญชีและการทำรายการของคุณ กรุณาเข้าสู่ระบบใหม่อีกครั้งเพื่อดำเนินการต่อ
            </DialogDescription>
          </div>
        </DialogHeader>

        <DialogFooter className="sm:justify-center mt-6">
          <Button
            onClick={handleLoginRedirect}
            className="w-full sm:w-48 h-11 font-semibold rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white shadow-lg shadow-destructive/20 hover:shadow-xl hover:shadow-destructive/30 transition-all duration-300 gap-2"
            data-testid="button-session-expired-login"
          >
            <LogIn className="h-4 w-4" />
            เข้าสู่ระบบใหม่
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
