import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";
import {
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  Megaphone,
  Users,
  Globe,
  MonitorSmartphone,
  MessageSquareText,
  X,
  Image as ImageIcon,
  Eye
} from "lucide-react";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import type { Announcement, User } from "@shared/schema";

// --- Constants & Helpers ---

const SIZE_OPTIONS = [
  { value: "sm", label: "เล็ก", class: "text-sm" },
  { value: "md", label: "ปกติ", class: "text-base" },
  { value: "lg", label: "ใหญ่", class: "text-lg" },
  { value: "xl", label: "ใหญ่มาก", class: "text-xl" },
  { value: "2xl", label: "ใหญ่พิเศษ", class: "text-2xl" },
];

const COLOR_OPTIONS = [
  { value: "default", label: "ปกติ", class: "text-foreground", bg: "bg-foreground" },
  { value: "muted", label: "จาง", class: "text-muted-foreground", bg: "bg-muted-foreground" },
  { value: "primary", label: "หลัก", class: "text-primary", bg: "bg-primary" },
  { value: "red", label: "แดง", class: "text-red-500", bg: "bg-red-500" },
  { value: "blue", label: "น้ำเงิน", class: "text-blue-500", bg: "bg-blue-500" },
  { value: "green", label: "เขียว", class: "text-green-500", bg: "bg-green-500" },
  { value: "yellow", label: "เหลือง", class: "text-yellow-500", bg: "bg-yellow-500" },
  { value: "purple", label: "ม่วง", class: "text-purple-500", bg: "bg-purple-500" },
];

const WEIGHT_OPTIONS = [
  { value: "normal", label: "ปกติ", class: "font-normal" },
  { value: "medium", label: "กลาง", class: "font-medium" },
  { value: "semibold", label: "หนา", class: "font-semibold" },
  { value: "bold", label: "หนามาก", class: "font-bold" },
];

const announcementSchema = z.object({
  title: z.string().min(1, "กรุณากรอกหัวข้อ"),
  content: z.string().min(1, "กรุณากรอกเนื้อหา"),
  displayMode: z.enum(["popup", "header"]),
  targetUserId: z.string().nullable(),
  isActive: z.boolean().default(true),
  titleSize: z.string().default("lg"),
  titleColor: z.string().default("default"),
  titleWeight: z.string().default("bold"),
  contentSize: z.string().default("md"),
  contentColor: z.string().default("default"),
  contentWeight: z.string().default("normal"),
  imageUrl: z.string().nullable().optional(),
});

type FormValues = z.infer<typeof announcementSchema>;

// Helper function to generate preview classes (matching the banner/popup logic)
const getStyleClass = (
  size: string,
  color: string,
  weight: string,
  type: 'title' | 'content'
) => {
  const sizeClass = SIZE_OPTIONS.find(o => o.value === size)?.class || (type === 'title' ? "text-lg" : "text-base");
  const colorClass = COLOR_OPTIONS.find(o => o.value === color)?.class || "text-foreground";
  const weightClass = WEIGHT_OPTIONS.find(o => o.value === weight)?.class || (type === 'title' ? "font-bold" : "font-normal");

  return `${sizeClass} ${colorClass} ${weightClass}`;
};

export default function Announcements() {
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: announcements, isLoading } = useQuery<Announcement[]>({
    queryKey: ["/api/announcements"],
  });

  const { data: members } = useQuery<User[]>({
    queryKey: ["/api/members"],
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(announcementSchema),
    defaultValues: {
      title: "",
      content: "",
      displayMode: "popup",
      targetUserId: null,
      isActive: true, // Default to active
      titleSize: "lg",
      titleColor: "default",
      titleWeight: "bold",
      contentSize: "md",
      contentColor: "default",
      contentWeight: "normal",
      imageUrl: null,
    },
  });

  // --- Handlers ---

  const handleCreateOpen = () => {
    setEditingAnnouncement(null);
    setImagePreview(null);
    form.reset({
      title: "",
      content: "",
      displayMode: "popup",
      targetUserId: "all", // "all" string for the select value
      isActive: true,
      titleSize: "lg",
      titleColor: "default",
      titleWeight: "bold",
      contentSize: "md",
      contentColor: "default",
      contentWeight: "normal",
      imageUrl: null,
    });
    setIsCreateOpen(true);
  };

  const handleEdit = (announcement: Announcement) => {
    setEditingAnnouncement(announcement);
    setImagePreview(announcement.imageUrl || null);
    form.reset({
      title: announcement.title,
      content: announcement.content,
      displayMode: announcement.showOnLogin ? "popup" : "header",
      targetUserId: announcement.targetUserId || "all",
      isActive: announcement.isActive,
      titleSize: announcement.titleSize || "lg",
      titleColor: announcement.titleColor || "default",
      titleWeight: announcement.titleWeight || "bold",
      contentSize: announcement.contentSize || "md",
      contentColor: announcement.contentColor || "default",
      contentWeight: announcement.contentWeight || "normal",
      imageUrl: announcement.imageUrl || null,
    });
    setIsCreateOpen(true);
  };

  const handleImageUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/announcements/upload', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Upload failed');
      }

      const { imageUrl } = await response.json();
      form.setValue('imageUrl', imageUrl);
      setImagePreview(imageUrl);
      toast({ title: "สำเร็จ", description: "อัพโหลดรูปภาพเรียบร้อย" });
    } catch (error: any) {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      const payload = {
        title: data.title,
        content: data.content,
        showOnLogin: data.displayMode === "popup",
        showOnTop: data.displayMode === "header",
        targetUserId: data.targetUserId === "all" ? null : data.targetUserId,
        isActive: data.isActive,
        titleSize: data.titleSize,
        titleColor: data.titleColor,
        titleWeight: data.titleWeight,
        contentSize: data.contentSize,
        contentColor: data.contentColor,
        contentWeight: data.contentWeight,
        imageUrl: data.imageUrl,
      };

      if (editingAnnouncement) {
        return apiRequest("PATCH", `/api/announcements/${editingAnnouncement.id}`, payload);
      }
      return apiRequest("POST", "/api/announcements", payload);
    },
    onSuccess: () => {
      toast({
        title: "สำเร็จ",
        description: editingAnnouncement ? "แก้ไขประกาศเรียบร้อยแล้ว" : "สร้างประกาศเรียบร้อยแล้ว",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      setIsCreateOpen(false);
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/announcements/${id}`);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "ลบประกาศเรียบร้อยแล้ว" });
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/announcements/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      toast({ title: "สำเร็จ", description: "อัพเดทสถานะเรียบร้อย" });
    },
  });

  // --- Sub-Components ---

  const PreviewSection = () => {
    const values = form.watch();
    const isPopup = values.displayMode === "popup";

    const titleStyle = getStyleClass(values.titleSize, values.titleColor, values.titleWeight, 'title');
    const contentStyle = getStyleClass(values.contentSize, values.contentColor, values.contentWeight, 'content');

    return (
      <div className="flex flex-col gap-4 sticky top-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <Eye className="w-4 h-4" /> ตัวอย่างการแสดงผล
          </h3>
          <Badge variant="outline">{isPopup ? "Popup Mode" : "Header Mode"}</Badge>
        </div>

        <div className="border rounded-lg overflow-hidden bg-background shadow-sm relative min-h-[300px] flex flex-col">
          {/* Header Simulation */}
          <div className="h-14 border-b bg-card flex items-center px-4 justify-between shrink-0">
            <div className="w-24 h-4 bg-muted rounded animate-pulse" />
            <div className="flex gap-2">
              <div className="w-8 h-8 rounded-full bg-muted" />
              <div className="w-8 h-8 rounded-full bg-muted" />
            </div>
          </div>

          {/* Content Simulation */}
          <div className="flex-1 bg-muted/10 p-4 relative">
            {isPopup ? (
              // Popup Preview
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-4">
                <div className="bg-background rounded-lg shadow-lg w-full max-w-sm max-h-[90%] flex flex-col">
                  <div className="p-4 border-b flex items-center gap-2">
                    <Megaphone className="h-5 w-5 text-primary shrink-0" />
                    <span className={titleStyle}>{values.title || "หัวข้อประกาศ"}</span>
                  </div>
                  <ScrollArea className="flex-1 p-4">
                    <div className="space-y-4">
                      {imagePreview && (
                        <img src={imagePreview} className="w-full rounded-md object-cover" alt="Preview" />
                      )}
                      <p className={`whitespace-pre-wrap ${contentStyle}`}>
                        {values.content || "รายละเอียดเนื้อหาประกาศ..."}
                      </p>
                    </div>
                  </ScrollArea>
                  <div className="p-4 border-t flex justify-end">
                    <Button size="sm">รับทราบ</Button>
                  </div>
                </div>
              </div>
            ) : (
              // Header Preview
              <div className="absolute top-0 left-0 right-0">
                <div className="bg-primary text-primary-foreground px-4 py-2 flex items-center gap-2 shadow-md">
                  <Megaphone className="h-4 w-4 shrink-0" />
                  <div className="flex-1 flex flex-wrap items-center gap-x-2">
                    <span className={titleStyle}>{values.title || "หัวข้อประกาศ"}</span>
                    <span className="opacity-90 text-sm">- {values.content || "เนื้อหา..."}</span>
                  </div>
                  {imagePreview && <ImageIcon className="h-4 w-4 shrink-0 opacity-70" />}
                  <X className="h-4 w-4 shrink-0 opacity-50 cursor-pointer" />
                </div>
              </div>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground text-center">
          *ตัวอย่างการแสดงผลอาจะแตกต่างจากจริงเล็กน้อยขึ้นอยู่กับหน้าจอ
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-8 p-6 md:p-8 max-w-7xl mx-auto">
      <SettingsNavHeader />
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
            ประกาศข่าวสาร
          </h1>
          <p className="text-muted-foreground mt-1">
            จัดการประกาศ Popup และแถบข่าวสารบนหน้าเว็บไซต์
          </p>
        </div>
        <Button
          onClick={handleCreateOpen}
          size="lg"
          className="shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5"
        >
          <Plus className="mr-2 h-5 w-5" /> สร้างประกาศใหม่
        </Button>
      </div>

      {/* Grid Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[250px] rounded-xl" />
          ))}
        </div>
      ) : announcements && announcements.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {announcements.map((item) => (
            <Card
              key={item.id}
              className="group hover:shadow-md transition-all border-l-4 overflow-hidden relative"
              style={{ borderLeftColor: item.isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted))' }}
            >
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={item.showOnLogin ? "default" : "secondary"} className="text-[10px] h-5">
                        {item.showOnLogin ? <MonitorSmartphone className="w-3 h-3 mr-1" /> : <MessageSquareText className="w-3 h-3 mr-1" />}
                        {item.showOnLogin ? "Popup" : "Header"}
                      </Badge>
                      <Badge variant={item.isActive ? "outline" : "secondary"} className={item.isActive ? "text-green-600 border-green-200 bg-green-50" : "text-muted-foreground"}>
                        {item.isActive ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                      </Badge>
                    </div>
                    <CardTitle className={`line-clamp-1 ${getStyleClass(item.titleSize || "", item.titleColor || "", item.titleWeight || "", 'title')}`}>
                      {item.title}
                    </CardTitle>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleEdit(item)}>
                        <Pencil className="mr-2 h-4 w-4" /> แก้ไข
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => toggleStatusMutation.mutate({ id: item.id, isActive: !item.isActive })}
                      >
                        {item.isActive ? (
                          <><X className="mr-2 h-4 w-4" /> ปิดการใช้งาน</>
                        ) : (
                          <><Eye className="mr-2 h-4 w-4" /> เปิดการใช้งาน</>
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => deleteMutation.mutate(item.id)}>
                        <Trash2 className="mr-2 h-4 w-4" /> ลบ
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardHeader>
              <CardContent className="pb-3">
                <div className="relative aspect-video bg-muted/30 rounded-md overflow-hidden mb-3 border">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt="Cover" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center justify-center w-full h-full text-muted-foreground/50">
                      <Megaphone className="w-8 h-8 mb-1" />
                      <span className="text-xs">ไม่มีรูปภาพ</span>
                    </div>
                  )}
                </div>
                <p className="text-sm text-muted-foreground line-clamp-2 min-h-[2.5rem]">
                  {item.content}
                </p>
              </CardContent>
              <CardFooter className="text-xs text-muted-foreground border-t pt-3 flex justify-between">
                <div className="flex items-center gap-1">
                  <Globe className="w-3 h-3" />
                  {item.targetUserId ? "เฉพาะรายบุคคล/กลุ่ม" : "ทุกคน"}
                </div>
                <span>{format(new Date(item.createdAt || new Date()), "d MMM yy", { locale: th })}</span>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-muted/10 rounded-xl border-2 border-dashed">
          <Megaphone className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-muted-foreground">ยังไม่มีประกาศ</h3>
          <p className="text-sm text-muted-foreground mb-6">สร้างประกาศใหม่เพื่อแจ้งข่าวสารให้กับสมาชิก</p>
          <Button onClick={handleCreateOpen}>สร้างประกาศแรก</Button>
        </div>
      )
      }

      {/* Editor Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-5xl h-[85vh] p-0 gap-0 overflow-hidden flex flex-col md:flex-row">
          {/* Left: Form */}
          <div className="flex-1 flex flex-col h-full border-r overflow-hidden">
            <DialogHeader className="p-6 pb-2 shrink-0">
              <DialogTitle>{editingAnnouncement ? "แก้ไขประกาศ" : "สร้างประกาศใหม่"}</DialogTitle>
              <DialogDescription>กรอกข้อมูลให้ครบถ้วนเพื่อแสดงผลที่ถูกต้อง</DialogDescription>
            </DialogHeader>

            <ScrollArea className="flex-1 p-6 pt-2">
              <Form {...form}>
                <form id="announcement-form" onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-6">

                  {/* Basic Info */}
                  <div className="space-y-4">
                    <FormField
                      control={form.control}
                      name="displayMode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>รูปแบบการแสดงผล</FormLabel>
                          <FormControl>
                            <div className="grid grid-cols-2 gap-4">
                              <div
                                className={`cursor-pointer rounded-lg border-2 p-4 hover:bg-muted/50 transition-all ${field.value === 'popup' ? 'border-primary bg-primary/5' : ''}`}
                                onClick={() => field.onChange('popup')}
                              >
                                <div className="flex items-center gap-2 mb-2">
                                  <MonitorSmartphone className="w-5 h-5 text-primary" />
                                  <span className="font-semibold">Popup</span>
                                </div>
                                <p className="text-xs text-muted-foreground">เด้งขึ้นมากลางหน้าจอเมื่อเข้าสู่ระบบ เหมาะสำหรับข่าวสำคัญ</p>
                              </div>
                              <div
                                className={`cursor-pointer rounded-lg border-2 p-4 hover:bg-muted/50 transition-all ${field.value === 'header' ? 'border-primary bg-primary/5' : ''}`}
                                onClick={() => field.onChange('header')}
                              >
                                <div className="flex items-center gap-2 mb-2">
                                  <MessageSquareText className="w-5 h-5 text-primary" />
                                  <span className="font-semibold">Header Bar</span>
                                </div>
                                <p className="text-xs text-muted-foreground">แถบวิ่งด้านบนสุดของเว็บ เหมาะสำหรับแจ้งเตือนทั่วไป</p>
                              </div>
                            </div>
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <div className="grid gap-4 p-4 border rounded-lg bg-muted/10">
                      <FormField
                        control={form.control}
                        name="title"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>หัวข้อ</FormLabel>
                            <FormControl>
                              <Input placeholder="เช่น ปิดปรับปรุงระบบ..." {...field} className="bg-background" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="grid grid-cols-3 gap-2">
                        <FormField control={form.control} name="titleSize" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="ขนาด" /></SelectTrigger></FormControl>
                            <SelectContent>{SIZE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        )} />
                        <FormField control={form.control} name="titleColor" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="สี" /></SelectTrigger></FormControl>
                            <SelectContent>
                              {COLOR_OPTIONS.map(o => (
                                <SelectItem key={o.value} value={o.value}>
                                  <div className="flex items-center gap-2"><div className={`w-3 h-3 rounded-full ${o.class.replace('text-', 'bg-')}`} />{o.label}</div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )} />
                        <FormField control={form.control} name="titleWeight" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="ความหนา" /></SelectTrigger></FormControl>
                            <SelectContent>{WEIGHT_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        )} />
                      </div>
                    </div>

                    <div className="grid gap-4 p-4 border rounded-lg bg-muted/10">
                      <FormField
                        control={form.control}
                        name="content"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>เนื้อหา</FormLabel>
                            <FormControl>
                              <Textarea placeholder="รายละเอียดเพิ่มเติม..." {...field} rows={4} className="bg-background resize-none" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <FormField control={form.control} name="contentSize" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="ขนาด" /></SelectTrigger></FormControl>
                            <SelectContent>{SIZE_OPTIONS.slice(0, 3).map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        )} />
                        <FormField control={form.control} name="contentColor" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="สี" /></SelectTrigger></FormControl>
                            <SelectContent>
                              {COLOR_OPTIONS.map(o => (
                                <SelectItem key={o.value} value={o.value}>
                                  <div className="flex items-center gap-2"><div className={`w-3 h-3 rounded-full ${o.class.replace('text-', 'bg-')}`} />{o.label}</div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )} />
                        <FormField control={form.control} name="contentWeight" render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="ความหนา" /></SelectTrigger></FormControl>
                            <SelectContent>{WEIGHT_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        )} />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormItem>
                      <FormLabel>รูปภาพ (ถ้ามี)</FormLabel>
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed rounded-lg p-4 h-[120px] flex flex-col items-center justify-center cursor-pointer hover:bg-muted/50 transition-colors bg-muted/10"
                      >
                        {isUploading ? (
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
                        ) : imagePreview ? (
                          <div className="relative w-full h-full group">
                            <img src={imagePreview} className="w-full h-full object-contain rounded" alt="Preview" />
                            <div className="absolute inset-0 bg-black/40 hidden group-hover:flex items-center justify-center text-white text-xs rounded">
                              คลิกเพื่อเปลี่ยน
                            </div>
                          </div>
                        ) : (
                          <>
                            <ImageIcon className="w-6 h-6 text-muted-foreground mb-2" />
                            <span className="text-xs text-muted-foreground">คลิกเพื่ออัพโหลดรูป</span>
                          </>
                        )}
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
                      />
                      {imagePreview && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-full text-destructive h-8"
                          onClick={() => {
                            form.setValue('imageUrl', null);
                            setImagePreview(null);
                          }}
                        >
                          <Trash2 className="w-3 h-3 mr-1" /> ลบรูปภาพ
                        </Button>
                      )}
                    </FormItem>

                    <div className="space-y-4">
                      <FormField
                        control={form.control}
                        name="targetUserId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>ผู้รับ</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || "all"}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="เลือกผู้รับ" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="all">
                                  <span className="flex items-center gap-2"><Globe className="w-3 h-3 text-muted-foreground" /> ทุกคน</span>
                                </SelectItem>
                                {members?.map(m => (
                                  <SelectItem key={m.id} value={m.id}>
                                    <span className="flex items-center gap-2"><Users className="w-3 h-3 text-muted-foreground" /> {m.name || m.username}</span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="isActive"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">สถานะ</FormLabel>
                              <FormDescription>
                                เปิดใช้งานทันที
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                </form>
              </Form>
            </ScrollArea>

            <div className="p-4 border-t bg-muted/10 shrink-0 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>ยกเลิก</Button>
              <Button type="submit" form="announcement-form" disabled={createMutation.isPending || isUploading}>
                {createMutation.isPending ? "กำลังบันทึก..." : "บันทึกประกาศ"}
              </Button>
            </div>
          </div>

          {/* Right: Preview */}
          <div className="w-[400px] border-l bg-accent/10 p-6 hidden md:block">
            <PreviewSection />
          </div>
        </DialogContent>
      </Dialog>
    </div >
  );
}
