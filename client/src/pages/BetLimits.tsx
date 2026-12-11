import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Coins, Save, RefreshCcw, ShieldCheck } from "lucide-react";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";

interface SiteSettingsBetLimits {
  minTop2?: string;
  maxTop2?: string;
  minBottom2?: string;
  maxBottom2?: string;
  minTop3?: string;
  maxTop3?: string;
  minToad3?: string;
  maxToad3?: string;
  minRunTop?: string;
  maxRunTop?: string;
  minRunBottom?: string;
  maxRunBottom?: string;
}

const BET_TYPES_CONFIG = [
  { key: "Top2", label: "2 ตัวบน", minKey: "minTop2", maxKey: "maxTop2" },
  { key: "Bottom2", label: "2 ตัวล่าง", minKey: "minBottom2", maxKey: "maxBottom2" },
  { key: "Top3", label: "3 ตัวตรง", minKey: "minTop3", maxKey: "maxTop3" },
  { key: "Toad3", label: "3 ตัวโต๊ด", minKey: "minToad3", maxKey: "maxToad3" },
  { key: "RunTop", label: "วิ่งบน", minKey: "minRunTop", maxKey: "maxRunTop" },
  { key: "RunBottom", label: "วิ่งล่าง", minKey: "minRunBottom", maxKey: "maxRunBottom" },
] as const;

export default function BetLimits() {
  const { toast } = useToast();

  const { data: settings, isLoading } = useQuery<SiteSettingsBetLimits>({
    queryKey: ["/api/site-settings"],
  });

  const [formData, setFormData] = useState<Record<string, string>>({
    minTop2: "1", maxTop2: "10000",
    minBottom2: "1", maxBottom2: "10000",
    minTop3: "1", maxTop3: "10000",
    minToad3: "1", maxToad3: "10000",
    minRunTop: "1", maxRunTop: "10000",
    minRunBottom: "1", maxRunBottom: "10000",
  });

  useEffect(() => {
    if (settings) {
      setFormData({
        minTop2: settings.minTop2 || "1",
        maxTop2: settings.maxTop2 || "10000",
        minBottom2: settings.minBottom2 || "1",
        maxBottom2: settings.maxBottom2 || "10000",
        minTop3: settings.minTop3 || "1",
        maxTop3: settings.maxTop3 || "10000",
        minToad3: settings.minToad3 || "1",
        maxToad3: settings.maxToad3 || "10000",
        minRunTop: settings.minRunTop || "1",
        maxRunTop: settings.maxRunTop || "10000",
        minRunBottom: settings.minRunBottom || "1",
        maxRunBottom: settings.maxRunBottom || "10000",
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const res = await apiRequest("PATCH", "/api/site-settings", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/site-settings"] });
      toast({
        title: "บันทึกสำเร็จ",
        description: "อัปเดตขีดจำกัดการแทง (ขั้นต่ำ - สูงสุด) เรียบร้อยแล้ว",
        variant: "success",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "เกิดข้อผิดพลาด",
        description: error.message || "ไม่สามารถบันทึกข้อมูลได้",
        variant: "destructive",
      });
    },
  });

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleResetDefault = () => {
    setFormData({
      minTop2: "1", maxTop2: "10000",
      minBottom2: "1", maxBottom2: "10000",
      minTop3: "1", maxTop3: "10000",
      minToad3: "1", maxToad3: "10000",
      minRunTop: "1", maxRunTop: "10000",
      minRunBottom: "1", maxRunBottom: "10000",
    });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-4 sm:p-6">
      <SettingsNavHeader />
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-rose-600 to-red-700 text-white p-6 rounded-2xl shadow-lg border border-red-500/20">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm">
            <Coins className="h-8 w-8 text-amber-300" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">ตั้งค่า ขีดจำกัดการแทง (ขั้นต่ำ - สูงสุด)</h1>
            <p className="text-sm text-white/80 mt-1">
              กำหนดขีดจำกัดยอดแทงระดับหลักของเว็บไซต์ (มีผลบังคับใช้กับ Member ทุกคนทั้งเว็บ)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetDefault}
            className="bg-white/10 border-white/20 text-white hover:bg-white/20"
          >
            <RefreshCcw className="mr-2 h-4 w-4" />
            ค่าเริ่มต้น (1-10,000)
          </Button>
          <Button
            size="sm"
            onClick={() => saveMutation.mutate(formData)}
            disabled={saveMutation.isPending}
            className="bg-amber-400 text-black font-bold hover:bg-amber-300 border-0 shadow-md"
          >
            <Save className="mr-2 h-4 w-4" />
            {saveMutation.isPending ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </Button>
        </div>
      </div>

      {/* Main Grid */}
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            ขีดจำกัดการแทงแยกตามประเภทหวย (บาท)
          </CardTitle>
          <CardDescription>
            กรอกจำนวนเงินแทงขั้นต่ำ และแทงสูงสุดต่อรายการต่อประเภทการแทง
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {isLoading ? (
            <div className="py-12 text-center text-muted-foreground">กำลังโหลดข้อมูล...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {BET_TYPES_CONFIG.map(config => (
                <div key={config.key} className="p-4 rounded-xl border bg-muted/20 hover:border-primary/50 transition-colors space-y-4">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="font-bold text-base text-primary">{config.label}</span>
                    <span className="text-xs text-muted-foreground">บาท/รายการ</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">แทงขั้นต่ำ (Min)</Label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={formData[config.minKey] || "1"}
                        onChange={(e) => handleChange(config.minKey, e.target.value.replace(/[^0-9]/g, ""))}
                        onKeyDown={(e) => {
                          if (["e", "E", ".", ",", "+", "-"].includes(e.key)) e.preventDefault();
                        }}
                        className="text-center font-bold text-emerald-600 bg-emerald-500/5 border-emerald-500/30"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">แทงสูงสุด (Max)</Label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={formData[config.maxKey] || "10000"}
                        onChange={(e) => handleChange(config.maxKey, e.target.value.replace(/[^0-9]/g, ""))}
                        onKeyDown={(e) => {
                          if (["e", "E", ".", ",", "+", "-"].includes(e.key)) e.preventDefault();
                        }}
                        className="text-center font-bold text-rose-600 bg-rose-500/5 border-rose-500/30"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t flex justify-end">
            <Button
              size="lg"
              onClick={() => saveMutation.mutate(formData)}
              disabled={saveMutation.isPending}
              className="px-8 font-bold"
            >
              <Save className="mr-2 h-5 w-5" />
              {saveMutation.isPending ? "กำลังบันทึก..." : "บันทึกการตั้งค่าทั้งหมด"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
