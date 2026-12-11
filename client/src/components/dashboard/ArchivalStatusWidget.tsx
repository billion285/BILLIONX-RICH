import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle, AlertTriangle, Clock, Database, Trash2, FileText } from "lucide-react";

interface ArchivalLog {
  id: string;
  runDate: string;
  status: string;
  roundsProcessed: number;
  billsDeleted: number;
  summariesCreated: number;
  message: string | null;
  durationMs: number | null;
}

export function ArchivalStatusWidget() {
  const { data: logs, isLoading, error } = useQuery<ArchivalLog[]>({
    queryKey: ["/api/archival-logs"],
    refetchInterval: 60000, // Refresh every 60s
  });

  const latestLog = logs?.[0];

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("th-TH", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "success":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" />
            สำเร็จ
          </span>
        );
      case "partial":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/20">
            <AlertTriangle className="h-3 w-3" />
            บางส่วน
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-500/15 text-red-400 border border-red-500/20">
            <XCircle className="h-3 w-3" />
            ล้มเหลว
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-500/15 text-gray-400 border border-gray-500/20">
            {status}
          </span>
        );
    }
  };

  if (error) return null; // Silently hide on error (e.g. non-admin)

  return (
    <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 border-b bg-muted/30 flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-cyan-500/10">
          <Database className="h-4 w-4 text-cyan-500" />
        </div>
        <h3 className="font-semibold text-sm">ระบบทำความสะอาดฐานข้อมูล</h3>
        <span className="ml-auto text-xs text-muted-foreground">ทุกวัน 02:00 น.</span>
      </div>

      {/* Latest Status */}
      {isLoading ? (
        <div className="p-5 text-center text-muted-foreground text-sm">
          <Clock className="h-4 w-4 animate-spin inline mr-2" />
          กำลังโหลด...
        </div>
      ) : !latestLog ? (
        <div className="p-5 text-center text-muted-foreground text-sm">
          <Clock className="h-5 w-5 mx-auto mb-2 opacity-50" />
          <p>ยังไม่มีบันทึกการทำงาน</p>
          <p className="text-xs mt-1">ระบบจะเริ่มทำงานตอน 02:00 น. คืนนี้</p>
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {/* Latest Run Summary */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {getStatusBadge(latestLog.status)}
              <span className="text-xs text-muted-foreground">
                {formatDate(latestLog.runDate)}
              </span>
            </div>
            {latestLog.durationMs && (
              <span className="text-xs text-muted-foreground">
                ⏱ {(latestLog.durationMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 mb-1">
                <FileText className="h-3 w-3 text-blue-400" />
              </div>
              <div className="text-lg font-bold">{latestLog.roundsProcessed}</div>
              <div className="text-[10px] text-muted-foreground">รอบที่ประมวลผล</div>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 mb-1">
                <Trash2 className="h-3 w-3 text-red-400" />
              </div>
              <div className="text-lg font-bold">{latestLog.billsDeleted.toLocaleString()}</div>
              <div className="text-[10px] text-muted-foreground">บิลที่ลบ</div>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 mb-1">
                <Database className="h-3 w-3 text-emerald-400" />
              </div>
              <div className="text-lg font-bold">{latestLog.summariesCreated}</div>
              <div className="text-[10px] text-muted-foreground">สรุปที่สร้าง</div>
            </div>
          </div>

          {/* Message */}
          {latestLog.message && (
            <div className="text-xs text-muted-foreground bg-muted/30 rounded-lg px-3 py-2 leading-relaxed">
              {latestLog.message}
            </div>
          )}

          {/* History (last 5) */}
          {logs && logs.length > 1 && (
            <div className="pt-2 border-t">
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5 font-medium">ประวัติย้อนหลัง</div>
              <div className="space-y-1">
                {logs.slice(1, 6).map((log) => (
                  <div key={log.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      {log.status === "success" ? (
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      ) : log.status === "partial" ? (
                        <AlertTriangle className="h-3 w-3 text-amber-400" />
                      ) : (
                        <XCircle className="h-3 w-3 text-red-400" />
                      )}
                      <span className="text-muted-foreground">{formatDate(log.runDate)}</span>
                    </div>
                    <span className="text-muted-foreground">
                      ลบ {log.billsDeleted.toLocaleString()} บิล
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
