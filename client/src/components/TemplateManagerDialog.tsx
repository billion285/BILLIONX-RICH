import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Settings, Save, X, Loader2 } from "lucide-react";
import { RateTemplate, LotteryGroup, insertRateTemplateSchema } from "@shared/schema";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";

// Extended type for templates with group associations
export type RateTemplateWithGroups = RateTemplate & { allowedGroupIds?: string[] };

export function TemplateManagerDialog({ trigger }: { trigger?: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<RateTemplateWithGroups | null>(null);

    const { data: templates, isLoading } = useQuery<RateTemplateWithGroups[]>({
        queryKey: ["/api/rate-templates"],
        enabled: open
    });

    const { data: lotteryGroups } = useQuery<LotteryGroup[]>({
        queryKey: ["/api/lottery-groups"],
        enabled: open
    });

    return (
        <Dialog open={open} onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditingTemplate(null);
        }}>
            <DialogTrigger asChild>
                {trigger || (
                    <Button variant="outline" size="sm" className="gap-2">
                        <Settings className="h-4 w-4" />
                        จัดการ Template
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>จัดการ Template เรทจ่าย</DialogTitle>
                    <DialogDescription>
                        สร้างและแก้ไข Template สำหรับนำไปใช้กับสมาชิกอย่างรวดเร็ว
                    </DialogDescription>
                </DialogHeader>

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
            </DialogContent>
        </Dialog>
    );
}

export function TemplateList({
    templates,
    lotteryGroups,
    isLoading,
    onEdit,
    onCreateNew
}: {
    templates: RateTemplateWithGroups[],
    lotteryGroups: LotteryGroup[],
    isLoading: boolean,
    onEdit: (t: RateTemplateWithGroups) => void,
    onCreateNew: () => void
}) {
    const queryClient = useQueryClient();
    const { toast } = useToast();

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`/api/rate-templates/${id}`, { method: "DELETE" });
            if (!res.ok) throw new Error(await res.text());
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/rate-templates"] });
            toast({ title: "ลบ Template แล้ว" });
        },
        onError: (e) => toast({ title: "เกิดข้อผิดพลาด", description: e.message, variant: "destructive" })
    });

    // Helper: resolve group names from IDs
    const getGroupNames = (ids?: string[]) => {
        if (!ids || ids.length === 0) return null; // null = all groups
        return ids.map(id => lotteryGroups.find(g => g.id === id)?.name || id);
    };

    if (isLoading) return <div className="p-8 text-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />กำลังโหลด...</div>;

    return (
        <div className="space-y-4">
            <div className="flex justify-end">
                <Button onClick={onCreateNew} size="sm" className="gap-2">
                    <Plus className="h-4 w-4" /> สร้าง Template ใหม่
                </Button>
            </div>

            <div className="border rounded-md overflow-hidden overflow-x-auto">
                <Table>
                    <TableHeader className="bg-slate-50">
                        <TableRow className="text-[11px] uppercase tracking-wider">
                            <TableHead className="w-[120px]">ชื่อ Template</TableHead>
                            <TableHead className="text-center px-1">กลุ่มหวย</TableHead>
                            <TableHead className="text-center px-1">3 ตัวตรง</TableHead>
                            <TableHead className="text-center px-1">3 ตัวโต๊ด</TableHead>
                            <TableHead className="text-center px-1">2 ตัวบน</TableHead>
                            <TableHead className="text-center px-1">2 ตัวล่าง</TableHead>
                            <TableHead className="text-center px-1">วิ่งบน</TableHead>
                            <TableHead className="text-center px-1">วิ่งล่าง</TableHead>
                            <TableHead className="text-right">จัดการ</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {templates.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                                    ยังไม่มี Template
                                </TableCell>
                            </TableRow>
                        ) : (
                            templates.map(t => {
                                const groupNames = getGroupNames(t.allowedGroupIds);
                                return (
                                    <TableRow key={t.id} className="hover:bg-slate-50/50">
                                        <TableCell className="font-medium text-sm">{t.name}</TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            {groupNames === null ? (
                                                <Badge variant="outline" className="text-[10px] bg-green-50 text-green-700 border-green-200">ทุกกลุ่ม</Badge>
                                            ) : (
                                                <div className="flex flex-wrap gap-0.5 justify-center">
                                                    {groupNames.map((name, i) => (
                                                        <Badge key={i} variant="secondary" className="text-[9px] px-1 py-0">{name}</Badge>
                                                    ))}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payTop3}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commTop3}%</div>
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payToad3}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commToad3}%</div>
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payTop2}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commTop2}%</div>
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payBottom2}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commBottom2}%</div>
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payRunTop}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commRunTop}%</div>
                                        </TableCell>
                                        <TableCell className="text-center py-2 px-1">
                                            <div className="text-[11px] font-semibold">{t.payRunBottom}</div>
                                            <div className="text-[10px] text-muted-foreground">{t.commRunBottom}%</div>
                                        </TableCell>
                                        <TableCell className="text-right pr-4">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-600 hover:bg-blue-50" onClick={() => onEdit(t)}>
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-7 w-7 text-red-600 hover:bg-red-50"
                                                    onClick={() => {
                                                        if (confirm(`คุณต้องการลบ Template "${t.name}" ใช่หรือไม่?`)) {
                                                            deleteMutation.mutate(t.id);
                                                        }
                                                    }}
                                                    disabled={deleteMutation.isPending}
                                                >
                                                    {deleteMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}

// Form Schema based on insertRateTemplateSchema but ensuring strings/numbers are handled
const formSchema = insertRateTemplateSchema.omit({ userId: true }).extend({
    // Override number fields to accept strings from inputs (and coerce)
    payTop2: z.coerce.number().min(0),
    payBottom2: z.coerce.number().min(0),
    payTop3: z.coerce.number().min(0),
    payToad3: z.coerce.number().min(0),
    payRunTop: z.coerce.number().min(0),
    payRunBottom: z.coerce.number().min(0),
    commTop2: z.coerce.number().min(0).max(100),
    commBottom2: z.coerce.number().min(0).max(100),
    commTop3: z.coerce.number().min(0).max(100),
    commToad3: z.coerce.number().min(0).max(100),
    commRunTop: z.coerce.number().min(0).max(100),
    commRunBottom: z.coerce.number().min(0).max(100),
});

export function TemplateEditor({
    template,
    lotteryGroups,
    onCancel,
    onSuccess
}: {
    template: Partial<RateTemplateWithGroups>,
    lotteryGroups: LotteryGroup[],
    onCancel: () => void,
    onSuccess: () => void
}) {
    const isEditing = !!template.id;
    const queryClient = useQueryClient();
    const { toast } = useToast();

    // State for selected lottery groups
    const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(
        template.allowedGroupIds || []
    );
    const [allGroupsMode, setAllGroupsMode] = useState<boolean>(
        !template.allowedGroupIds || template.allowedGroupIds.length === 0
    );

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: template.name || "",
            payTop3: template.payTop3 ? Number(template.payTop3) : 800,
            payToad3: template.payToad3 ? Number(template.payToad3) : 130,
            payTop2: template.payTop2 ? Number(template.payTop2) : 90,
            payBottom2: template.payBottom2 ? Number(template.payBottom2) : 90,
            payRunTop: template.payRunTop ? Number(template.payRunTop) : 3.2,
            payRunBottom: template.payRunBottom ? Number(template.payRunBottom) : 4.2,
            commTop3: template.commTop3 ? Number(template.commTop3) : 30,
            commToad3: template.commToad3 ? Number(template.commToad3) : 30,
            commTop2: template.commTop2 ? Number(template.commTop2) : 28,
            commBottom2: template.commBottom2 ? Number(template.commBottom2) : 28,
            commRunTop: template.commRunTop ? Number(template.commRunTop) : 12,
            commRunBottom: template.commRunBottom ? Number(template.commRunBottom) : 12,
        }
    });

    const toggleGroup = (groupId: string) => {
        setSelectedGroupIds(prev =>
            prev.includes(groupId)
                ? prev.filter(id => id !== groupId)
                : [...prev, groupId]
        );
    };

    const mutation = useMutation({
        mutationFn: async (values: z.infer<typeof formSchema>) => {
            const url = isEditing ? `/api/rate-templates/${template.id}` : "/api/rate-templates";
            const method = isEditing ? "PATCH" : "POST";

            // Include allowedGroupIds in payload
            const payload = {
                ...values,
                allowedGroupIds: allGroupsMode ? [] : selectedGroupIds,
            };

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error(await res.text());
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["/api/rate-templates"] });
            toast({ title: isEditing ? "บันทึกแก้ไขแล้ว" : "สร้าง Template แล้ว" });
            onSuccess();
        },
        onError: (e) => toast({ title: "บันทึกไม่สำเร็จ", description: e.message, variant: "destructive" })
    });

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                    <h3 className="font-semibold">{isEditing ? `แก้ไข: ${template.name}` : "สร้าง Template ใหม่"}</h3>
                </div>

                <div className="grid grid-cols-1 gap-4">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>ชื่อ Template (เช่น A, B, C, VIP)</FormLabel>
                                <FormControl>
                                    <Input placeholder="ระบุชื่อ..." {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                {/* Lottery Group Selector */}
                <div className="space-y-3 p-3 border rounded-md bg-slate-50/50">
                    <Label className="text-sm font-semibold">กลุ่มหวยที่ใช้ Template นี้ได้</Label>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="all-groups"
                            checked={allGroupsMode}
                            onCheckedChange={(checked) => {
                                setAllGroupsMode(!!checked);
                                if (checked) setSelectedGroupIds([]);
                            }}
                        />
                        <label htmlFor="all-groups" className="text-sm cursor-pointer select-none">
                            ใช้ได้ทุกกลุ่มหวย
                        </label>
                    </div>

                    {!allGroupsMode && (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                            {lotteryGroups.filter(g => g.isActive).map(group => (
                                <div key={group.id} className="flex items-center gap-2">
                                    <Checkbox
                                        id={`group-${group.id}`}
                                        checked={selectedGroupIds.includes(group.id)}
                                        onCheckedChange={() => toggleGroup(group.id)}
                                    />
                                    <label htmlFor={`group-${group.id}`} className="text-sm cursor-pointer select-none">
                                        {group.name}
                                    </label>
                                </div>
                            ))}
                            {lotteryGroups.filter(g => g.isActive).length === 0 && (
                                <p className="text-xs text-muted-foreground col-span-full">ไม่พบกลุ่มหวย</p>
                            )}
                        </div>
                    )}
                    {!allGroupsMode && selectedGroupIds.length === 0 && (
                        <p className="text-xs text-amber-600">กรุณาเลือกอย่างน้อย 1 กลุ่ม หรือเลือก "ใช้ได้ทุกกลุ่มหวย"</p>
                    )}
                </div>

                <Separator />

                <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                    <div className="space-y-4">
                        <h4 className="font-medium text-sm text-center bg-slate-100 py-1 rounded">3 ตัว</h4>
                        <RatePair form={form} label="3 ตัวตรง" payName="payTop3" commName="commTop3" />
                        <RatePair form={form} label="3 ตัวโต๊ด" payName="payToad3" commName="commToad3" />
                    </div>
                    <div className="space-y-4">
                        <h4 className="font-medium text-sm text-center bg-slate-100 py-1 rounded">2 ตัว</h4>
                        <RatePair form={form} label="2 ตัวบน" payName="payTop2" commName="commTop2" />
                        <RatePair form={form} label="2 ตัวล่าง" payName="payBottom2" commName="commBottom2" />
                    </div>
                    <div className="space-y-4">
                        <h4 className="font-medium text-sm text-center bg-slate-100 py-1 rounded">เลขวิ่ง</h4>
                        <RatePair form={form} label="วิ่งบน" payName="payRunTop" commName="commRunTop" />
                        <RatePair form={form} label="วิ่งล่าง" payName="payRunBottom" commName="commRunBottom" />
                    </div>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t">
                    <Button type="button" variant="ghost" onClick={onCancel} disabled={mutation.isPending}>ยกเลิก</Button>
                    <Button
                        type="submit"
                        disabled={mutation.isPending || (!allGroupsMode && selectedGroupIds.length === 0)}
                        className="gap-2"
                    >
                        {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        บันทึก
                    </Button>
                </div>
            </form>
        </Form>
    );
}

function RatePair({ form, label, payName, commName }: any) {
    return (
        <div className="grid grid-cols-2 gap-2 p-2 border rounded-md relative group hover:border-blue-300 transition-colors">
            <div className="col-span-2 text-xs font-semibold text-slate-500 mb-1">{label}</div>
            <FormField
                control={form.control}
                name={payName}
                render={({ field }) => (
                    <FormItem className="space-y-0">
                        <FormLabel className="text-[10px] text-muted-foreground">จ่าย</FormLabel>
                        <FormControl>
                            <Input type="number" step="0.01" className="h-8 text-center" {...field} />
                        </FormControl>
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name={commName}
                render={({ field }) => (
                    <FormItem className="space-y-0">
                        <FormLabel className="text-[10px] text-muted-foreground">คอม %</FormLabel>
                        <FormControl>
                            <Input type="number" step="0.01" className="h-8 text-center text-slate-500" {...field} />
                        </FormControl>
                    </FormItem>
                )}
            />
        </div>
    )
}
