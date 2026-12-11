import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";
import {
  TemplateList,
  TemplateEditor,
  type RateTemplateWithGroups,
} from "@/components/TemplateManagerDialog";
import { LotteryGroup } from "@shared/schema";
import { Layers } from "lucide-react";

export default function RateTemplates() {
  const [editingTemplate, setEditingTemplate] = useState<RateTemplateWithGroups | null>(null);

  const { data: templates, isLoading } = useQuery<RateTemplateWithGroups[]>({
    queryKey: ["/api/rate-templates"],
  });

  const { data: lotteryGroups } = useQuery<LotteryGroup[]>({
    queryKey: ["/api/lottery-groups"],
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-4 sm:p-6">
      <SettingsNavHeader />

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white p-6 rounded-2xl shadow-lg border border-red-500/20">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm">
            <Layers className="h-8 w-8 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">จัดการ Template เรทจ่าย</h1>
            <p className="text-sm text-white/90 mt-1">
              สร้างและแก้ไข Template สำหรับนำไปใช้กับสมาชิกอย่างรวดเร็ว (ต้องกำหนด Template ก่อนเปิดรับสมาชิก)
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Card */}
      <Card className="rounded-2xl border border-border shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-muted/30 border-b pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg sm:text-xl font-bold">
                {editingTemplate ? (editingTemplate.id ? `แก้ไข: ${editingTemplate.name}` : "สร้าง Template ใหม่") : "รายการ Template ทั้งหมด"}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm mt-0.5">
                {editingTemplate
                  ? "กำหนดชื่อ กลุ่มหวยที่รองรับ และอัตราจ่าย/ค่าคอมมิชชั่นสำหรับแต่ละประเภทการแทง"
                  : "Template ที่สร้างไว้จะสามารถเลือกนำไปผูกให้กับสมาชิกระดับต่างๆ ในสายงานได้ทันที"}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {editingTemplate ? (
            <TemplateEditor
              template={editingTemplate}
              lotteryGroups={lotteryGroups || []}
              onCancel={() => setEditingTemplate(null)}
              onSuccess={() => setEditingTemplate(null)}
            />
          ) : (
            <TemplateList
              templates={templates || []}
              lotteryGroups={lotteryGroups || []}
              isLoading={isLoading}
              onEdit={setEditingTemplate}
              onCreateNew={() => setEditingTemplate({} as RateTemplateWithGroups)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
