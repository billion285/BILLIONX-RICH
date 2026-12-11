import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Settings,
  Palette,
  Type,
  RefreshCw,
  Bold,
  Italic,
  Underline,
  Paintbrush,
  Image as ImageIcon,
  Upload,
  X,
  Globe,
  Layout,
  Save,
  Check,
  Share2,
} from "lucide-react";
import type { SiteSettings } from "@shared/schema";
import { motion, AnimatePresence } from "framer-motion";
import { SettingsNavHeader } from "@/components/navigation/SettingsNavHeader";

const DEFAULT_PRIMARY_COLOR = "#dc2626";

const PRESET_COLORS = [
  { name: "แดง (ค่าเริ่มต้น)", value: "#dc2626" },
  { name: "ส้ม", value: "#ea580c" },
  { name: "เหลือง", value: "#ca8a04" },
  { name: "เขียว", value: "#16a34a" },
  { name: "ฟ้า", value: "#0284c7" },
  { name: "น้ำเงิน", value: "#2563eb" },
  { name: "ม่วง", value: "#7c3aed" },
  { name: "ชมพู", value: "#db2777" },
  { name: "ทอง", value: "#d97706" },
  { name: "เขียวมรกต", value: "#10b981" },
  { name: "ดาร์กเนวี่", value: "#1e293b" },
];

const TEXT_COLORS = [
  { name: "ขาว", value: "#ffffff" },
  { name: "ดำ", value: "#000000" },
  { name: "แดง", value: "#ef4444" },
  { name: "ส้ม", value: "#f97316" },
  { name: "เหลือง", value: "#eab308" },
  { name: "เขียว", value: "#22c55e" },
  { name: "ฟ้า", value: "#3b82f6" },
  { name: "ม่วง", value: "#a855f7" },
  { name: "ชมพู", value: "#ec4899" },
  { name: "ทอง", value: "#f59e0b" },
];

const FONT_OPTIONS = [
  { name: "Noto Sans Thai (แนะนำ)", value: "Noto Sans Thai" },
  { name: "Prompt", value: "Prompt" },
  { name: "Sarabun", value: "Sarabun" },
  { name: "Kanit", value: "Kanit" },
  { name: "Mitr", value: "Mitr" },
  { name: "Chakra Petch", value: "Chakra Petch" },
  { name: "Pridi", value: "Pridi" },
  { name: "Charm", value: "Charm" },
  { name: "K2D", value: "K2D" },
  { name: "Sriracha", value: "Sriracha" },
  { name: "Niramit", value: "Niramit" },
  { name: "Mali", value: "Mali" },
  { name: "Bai Jamjuree", value: "Bai Jamjuree" },
  { name: "Kodchasan", value: "Kodchasan" },
  { name: "Athiti", value: "Athiti" },
];

const FONT_SIZES = [
  { name: "เล็ก", value: "0.875rem" },
  { name: "ปกติ", value: "1rem" },
  { name: "ใหญ่", value: "1.25rem" },
  { name: "ใหญ่มาก", value: "1.5rem" },
  { name: "ใหญ่พิเศษ", value: "2rem" },
];

function loadGoogleFont(fontFamily: string): void {
  const linkId = `google-font-preview-${fontFamily.replace(/\s+/g, '-')}`;
  if (document.getElementById(linkId)) return;

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

export default function SiteSettingsPage() {
  const { toast } = useToast();
  const [siteName, setSiteName] = useState("");
  const [siteNameHtml, setSiteNameHtml] = useState("");
  const [fontFamily, setFontFamily] = useState("Noto Sans Thai");
  const [primaryColor, setPrimaryColor] = useState(DEFAULT_PRIMARY_COLOR);
  const [bgColor, setBgColor] = useState("#0f1219");
  const editorRef = useRef<HTMLDivElement>(null);
  const [isEditorFocused, setIsEditorFocused] = useState(false);
  const [browserTitle, setBrowserTitle] = useState("");
  const [ogTitle, setOgTitle] = useState("");
  const [ogDescription, setOgDescription] = useState("");
  const [ogImageUrl, setOgImageUrl] = useState<string | null>(null);
  const [isUploadingOgImage, setIsUploadingOgImage] = useState(false);
  const ogImageInputRef = useRef<HTMLInputElement>(null);

  const { data: settings, isLoading } = useQuery<SiteSettings>({
    queryKey: ["/api/site-settings"],
    refetchOnMount: true,
  });

  useEffect(() => {
    if (settings) {
      if (settings.siteName) setSiteName(settings.siteName);
      if (settings.siteNameHtml) {
        setSiteNameHtml(settings.siteNameHtml);
      } else if (settings.siteName) {
        setSiteNameHtml(`<span style="color: ${settings.primaryColor || DEFAULT_PRIMARY_COLOR}">${settings.siteName}</span>`);
      }
      if (settings.fontFamily) setFontFamily(settings.fontFamily);
      if (settings.primaryColor) setPrimaryColor(settings.primaryColor);
      if (settings.bgColor) setBgColor(settings.bgColor);
      if (settings.browserTitle) setBrowserTitle(settings.browserTitle);
      if (settings.ogTitle) setOgTitle(settings.ogTitle);
      if (settings.ogDescription) setOgDescription(settings.ogDescription);
      if (settings.ogImageUrl) setOgImageUrl(settings.ogImageUrl);
    }
  }, [settings]);

  useEffect(() => {
    loadGoogleFont(fontFamily);
    // Preview font change instantly on the root element for immediate feedback
    document.documentElement.style.setProperty("--font-main", `'${fontFamily}', sans-serif`);
  }, [fontFamily]);

  useEffect(() => {
    // Preload some popular fonts
    ["Noto Sans Thai", "Prompt", "Kanit", "Sarabun"].forEach(font => loadGoogleFont(font));
  }, []);

  useEffect(() => {
    if (editorRef.current && siteNameHtml && !isEditorFocused) {
      editorRef.current.innerHTML = siteNameHtml;
    }
  }, [siteNameHtml, isEditorFocused]);

  const updateSettingsMutation = useMutation({
    mutationFn: async (data: {
      siteName?: string;
      siteNameHtml?: string;
      fontFamily?: string;
      primaryColor?: string;
      bgColor?: string;
      browserTitle?: string;
      faviconUrl?: string | null;
      logoUrl?: string | null;
      logoType?: "text" | "image";
      ogTitle?: string;
      ogDescription?: string;
      ogImageUrl?: string | null;
    }) => {
      return apiRequest("PATCH", "/api/site-settings", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/site-settings"] });
      toast({
        title: "บันทึกสำเร็จ",
        description: "เปลี่ยนการตั้งค่าเรียบร้อยแล้ว",
      });
    },
    onError: (error: any) => {
      toast({
        title: "เกิดข้อผิดพลาด",
        description: error.message || "ไม่สามารถบันทึกการตั้งค่าได้",
        variant: "destructive",
      });
    },
  });

  const handleEditorInput = useCallback(() => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const text = editorRef.current.textContent || "";
      setSiteNameHtml(html);
      setSiteName(text);
    }
  }, []);

  const execCommand = useCallback((command: string, value?: string) => {
    document.execCommand(command, false, value);
    handleEditorInput();
    editorRef.current?.focus();
  }, [handleEditorInput]);

  const applyTextColor = useCallback((color: string) => {
    execCommand('foreColor', color);
  }, [execCommand]);

  const applyFontSize = useCallback((size: string) => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (range.collapsed) return;

    const span = document.createElement('span');
    span.style.fontSize = size;

    try {
      range.surroundContents(span);
      handleEditorInput();
    } catch (e) {
      execCommand('fontSize', '7');
      const fontElements = editorRef.current?.querySelectorAll('font[size="7"]');
      fontElements?.forEach(el => {
        const newSpan = document.createElement('span');
        newSpan.style.fontSize = size;
        newSpan.innerHTML = el.innerHTML;
        el.parentNode?.replaceChild(newSpan, el);
      });
      handleEditorInput();
    }
    editorRef.current?.focus();
  }, [handleEditorInput, execCommand]);

  const handleFileUpload = async (file: File) => {
    setIsUploadingOgImage(true);

    try {
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/announcements/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Upload failed');
      }

      const data = await response.json();
      setOgImageUrl(data.imageUrl);

      toast({
        title: "อัพโหลดเรียบร้อย",
        description: "อัพโหลดรูปภาพสำเร็จ",
      });
    } catch (error: any) {
      toast({
        title: "อัพโหลดล้มเหลว",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsUploadingOgImage(false);
    }
  };

  const handleSaveAll = () => {
    const htmlToSave = editorRef.current?.innerHTML || siteNameHtml;
    const textToSave = editorRef.current?.textContent || siteName;
    updateSettingsMutation.mutate({
      siteName: textToSave,
      siteNameHtml: htmlToSave,
      fontFamily,
      primaryColor,
      bgColor,
      browserTitle,
      faviconUrl: null,
      logoUrl: null,
      logoType: "image",
      ogTitle,
      ogDescription,
      ogImageUrl
    });
  };

  const hasChanges =
    siteName !== (settings?.siteName || "") ||
    siteNameHtml !== (settings?.siteNameHtml || "") ||
    fontFamily !== (settings?.fontFamily || "Noto Sans Thai") ||
    primaryColor !== (settings?.primaryColor || DEFAULT_PRIMARY_COLOR) ||
    bgColor !== (settings?.bgColor || "#0f1219") ||
    browserTitle !== (settings?.browserTitle || "") ||
    ogTitle !== (settings?.ogTitle || "") ||
    ogDescription !== (settings?.ogDescription || "") ||
    ogImageUrl !== (settings?.ogImageUrl || null);

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <Skeleton className="h-12 w-64" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto p-2">
      <SettingsNavHeader />
      {/* Dynamic Header */}
      <div className="relative overflow-hidden rounded-3xl bg-card border p-8 md:p-12">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-primary/10 text-primary">
                <Settings className="w-8 h-8" />
              </div>
              <h1 className="text-4xl font-bold tracking-tight">ตั้งค่าเว็บไซต์</h1>
            </div>
            <p className="text-muted-foreground text-lg ml-1">ปรับแต่งภาพลักษณ์และฟอนต์ที่แสดงผลทั่วทั้งระบบ</p>
          </div>

          <Button
            onClick={handleSaveAll}
            disabled={updateSettingsMutation.isPending || !hasChanges}
            size="lg"
            className="px-8 rounded-2xl shadow-xl hover:shadow-2xl transition-all hover:-translate-y-1"
          >
            {updateSettingsMutation.isPending ? (
              <>
                <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
                กำลังบันทึก...
              </>
            ) : (
              <>
                <Save className="mr-2 h-5 w-5" />
                บันทึกการตั้งค่า
              </>
            )}
          </Button>
        </div>

        {/* Decor */}
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-accent/10 rounded-full blur-3xl" />
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Column - Branding & Identity */}
        <div className="lg:col-span-2 space-y-8">

          {/* Tab & Browser Branding */}
          <Card className="rounded-3xl border-2 overflow-hidden hover:shadow-lg transition-shadow">
            <CardHeader className="bg-muted/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-background shadow-sm border">
                  <Globe className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle>Browser Branding</CardTitle>
                  <CardDescription>ตั้งค่าที่จะแสดงบน Tab ของ Browser</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-3">
                  <Label htmlFor="browser-title" className="text-base font-semibold">ชื่อ Tab Browser</Label>
                  <Input
                    id="browser-title"
                    value={browserTitle}
                    onChange={(e) => setBrowserTitle(e.target.value)}
                    className="h-12 rounded-xl focus:ring-2"
                    placeholder="เช่น ชื่อเว็บไซต์ของคุณ..."
                  />
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Check className="w-3 h-3 text-primary" /> แสดงเป็นข้อความบนหัวข้อหน้าเว็บ
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-base font-semibold">ไอคอนเว็บไซต์ (Favicon)</Label>
                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-xs">
                      Static Asset
                    </Badge>
                  </div>
                  
                  <div className="flex items-center gap-4 p-4 border rounded-2xl bg-muted/20">
                    <div className="p-2 border rounded-xl bg-background shadow-sm shrink-0 flex items-center justify-center w-14 h-14">
                      <img 
                        src="/favicon.png" 
                        alt="Favicon Preview" 
                        className="w-8 h-8 object-contain" 
                        onError={(e) => {
                          e.currentTarget.src = "/favicon.svg";
                        }}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground text-xs">
                        ไฟล์: <code className="bg-background px-1 py-0.5 rounded font-mono font-bold text-primary">client/public/favicon.png</code>
                      </p>
                      <p>เปลี่ยนไอคอนโดยการนำไฟล์รูปภาพ (.png สี่เหลี่ยมจัตุรัส 32×32 หรือ 64×64 px) ไปวางทับไฟล์เดิมได้โดยตรง</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Site Logo Section - Static Asset Info */}
          <Card className="rounded-3xl border-2 overflow-hidden hover:shadow-lg transition-shadow">
            <CardHeader className="bg-muted/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-background shadow-sm border">
                  <ImageIcon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <CardTitle>โลโก้เว็บไซต์ (Site Logo)</CardTitle>
                  <CardDescription>จัดการไฟล์รูปภาพโลโก้ของระบบ (Static Asset)</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="bg-muted/30 border border-border/80 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border/60">
                  <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    สถานะการทำงาน: Static Logo
                  </span>
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-xs">
                    โหลดเร็วทันที (0ms)
                  </Badge>
                </div>

                {/* Logo Preview */}
                <div className="py-4 bg-background/80 rounded-xl border flex flex-col items-center justify-center min-h-[120px]">
                  <img
                    src="/logo.png"
                    alt="Site Logo"
                    className="max-h-24 w-auto object-contain drop-shadow-sm"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                      const fallback = document.getElementById('admin-logo-fallback');
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                  <div id="admin-logo-fallback" style={{ display: 'none' }} className="flex-col items-center justify-center text-center p-4">
                    <p className="text-sm font-bold text-muted-foreground">ยังไม่พบไฟล์ logo.png</p>
                    <p className="text-xs text-muted-foreground mt-1">ระบบกำลังแสดงข้อความชื่อเว็บแทนชั่วคราว</p>
                  </div>
                </div>

                {/* Instruction details */}
                <div className="space-y-2.5 text-xs text-muted-foreground bg-muted/40 p-4 rounded-xl">
                  <p className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                    💡 วิธีเปลี่ยนโลโก้ของระบบ:
                  </p>
                  <p>1. เตรียมไฟล์รูปภาพโลโก้ของคุณ (แนะนำไฟล์ <strong>.png</strong> พื้นหลังโปร่งใส)</p>
                  <p>2. เปลี่ยนชื่อไฟล์เป็น: <code className="bg-background px-1.5 py-0.5 rounded font-mono text-primary font-bold">logo.png</code></p>
                  <p>3. นำไปวางที่โฟลเดอร์: <code className="bg-background px-1.5 py-0.5 rounded font-mono text-foreground font-semibold">Quick/client/public/logo.png</code></p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 pt-1">
                    ✓ เมื่อวางไฟล์แล้ว โลโก้จะแสดงผลทั้งหน้า Login และแถบบาร์ทันที โดยไม่ต้องผ่านฐานข้อมูล
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Typography & Global Colors */}
        <div className="space-y-8">
          {/* Global Typography */}
          <Card className="rounded-3xl border-2 overflow-hidden hover:shadow-lg transition-shadow">
            <CardHeader className="bg-muted/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-background shadow-sm border">
                  <Type className="w-5 h-5 text-primary" />
                </div>
                <CardTitle>Typography</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                <Label className="font-semibold text-lg flex items-center gap-2">
                  ฟอนต์เริ่มต้นทั้งระบบ
                  <Badge variant="outline" className="text-primary border-primary/20 bg-primary/5">Global</Badge>
                </Label>
                <Select value={fontFamily} onValueChange={setFontFamily}>
                  <SelectTrigger className="h-14 rounded-2xl border-2 text-lg">
                    <SelectValue placeholder="เลือกฟอนต์..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-xl">
                    {FONT_OPTIONS.map(font => (
                      <SelectItem key={font.value} value={font.value}>
                        <span className="text-lg py-1 inline-block" style={{ fontFamily: `'${font.value}', sans-serif` }}>{font.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="p-6 bg-muted/10 rounded-2xl border-2 border-dashed border-primary/10">
                  <p className="text-sm text-center mb-3 text-muted-foreground italic">ตัวอย่างฟอนต์:</p>
                  <p className="text-center text-xl font-medium tracking-tight" style={{ fontFamily: `'${fontFamily}', sans-serif` }}>
                    สบายดีไหม? 1234567890<br />
                    <span className="text-3xl font-bold">The Quick Brown Fox</span>
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Global Colors */}
          <Card className="rounded-3xl border-2 overflow-hidden hover:shadow-lg transition-shadow">
            <CardHeader className="bg-muted/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-background shadow-sm border">
                  <Palette className="w-5 h-5 text-primary" />
                </div>
                <CardTitle>Global Theme Color</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold">สีหลัก (Primary Color)</Label>
                  <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground bg-muted/50 px-2 py-1 rounded">
                    {primaryColor}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  {PRESET_COLORS.map(color => (
                    <button
                      key={color.value}
                      onClick={() => setPrimaryColor(color.value)}
                      className={`aspect-square rounded-2xl border-4 transition-all hover:scale-110 relative ${primaryColor === color.value ? 'border-primary ring-2 ring-primary/20 scale-105' : 'border-transparent'}`}
                      style={{ backgroundColor: color.value }}
                      title={color.name}
                    >
                      {primaryColor === color.value && <div className="absolute inset-0 flex items-center justify-center"><Check className="w-6 h-6 text-white drop-shadow-md" /></div>}
                    </button>
                  ))}
                  <div className="aspect-square rounded-2xl border-4 border-dashed flex items-center justify-center hover:bg-muted/30 transition-all cursor-pointer relative overflow-hidden group">
                    <Input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
                    />
                    <Paintbrush className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                </div>

                <div className="pt-6 mt-6 border-t space-y-4">
                  <div className="flex items-center justify-between">
                    <Label className="font-semibold text-base">สีพื้นหลังระบบ (Background Color)</Label>
                    <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground bg-muted/50 px-2 py-1 rounded">
                      {bgColor}
                    </div>
                  </div>

                  <div className="flex gap-4 items-center">
                    <div className="w-16 h-16 rounded-2xl border-2 border-dashed flex items-center justify-center relative overflow-hidden group shadow-sm" style={{ backgroundColor: bgColor }}>
                      <Input
                        type="color"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
                      />
                    </div>

                    <div className="flex-1 grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {[{ n: "มืด (ค่าเริ่มต้น)", v: "#0f1219" }, { n: "สเปซเกรย์", v: "#1c1c21" }, { n: "น้ำเงินเข้ม", v: "#0f172a" }, { n: "แดงเข้ม", v: "#2E0808" }, { n: "ดำสนิท", v: "#000000" }].map(c => (
                        <button
                          key={c.v}
                          onClick={() => setBgColor(c.v)}
                          className={`h-10 rounded-xl border-2 transition-all ${bgColor === c.v ? 'border-primary ring-1 ring-primary/30' : 'border-white/10'}`}
                          style={{ backgroundColor: c.v }}
                          title={c.n}
                        >
                          {bgColor === c.v && <Check className="w-4 h-4 text-white mx-auto" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t space-y-3">
                  <Label className="text-xs text-muted-foreground">ผลลัพธ์ UI ของปุ่ม:</Label>
                  <div className="flex gap-3">
                    <Button className="rounded-xl flex-1 h-12 shadow-lg hover:shadow-xl transition-all" style={{ backgroundColor: primaryColor, color: "#fff" }}>ปุ่มหลัก</Button>
                    <Button variant="outline" className="rounded-xl flex-1 h-12 border-2" style={{ color: primaryColor, borderColor: primaryColor, backgroundColor: bgColor }}>ปุ่มรอง</Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Open Graph / SEO Settings */}
          <Card className="rounded-3xl border-2 overflow-hidden hover:shadow-lg transition-shadow">
            <CardHeader className="bg-muted/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-background shadow-sm border">
                  <Share2 className="w-5 h-5 text-blue-500" />
                </div>
                <div>
                  <CardTitle>Open Graph / Link Preview</CardTitle>
                  <CardDescription>ตั้งค่าการแสดงผลเมื่อแชร์ลิงก์ไปยัง Facebook/Line</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-base font-semibold">หัวข้อ (Title)</Label>
                  <Input
                    value={ogTitle}
                    onChange={(e) => setOgTitle(e.target.value)}
                    className="h-12 rounded-xl"
                    placeholder="เช่น INFINITY - เว็บหวยที่ดีที่สุด"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-base font-semibold">คำอธิบาย (Description)</Label>
                  <Input
                    value={ogDescription}
                    onChange={(e) => setOgDescription(e.target.value)}
                    className="h-12 rounded-xl"
                    placeholder="เช่น สมัครสมาชิกวันนี้ รับโปรโมชั่นพิเศษ..."
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-base font-semibold">รูปภาพตัวอย่าง (Preview Image)</Label>
                  <div
                    className="border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-muted/10 transition-all min-h-[120px] relative group"
                    onClick={() => ogImageInputRef.current?.click()}
                  >
                    <input type="file" ref={ogImageInputRef} className="hidden" accept="image/*" onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])} />
                    {ogImageUrl ? (
                      <div className="relative w-full h-full min-h-[120px] flex items-center justify-center bg-black/5 rounded-xl overflow-hidden">
                        <img src={ogImageUrl} className="max-h-32 object-contain" alt="OG Preview" />
                        <div className="absolute top-2 right-2 p-1 bg-destructive text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => { e.stopPropagation(); setOgImageUrl(null); }}>
                          <X className="w-4 h-4" />
                        </div>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Share2 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                        <span className="text-sm text-muted-foreground">คลิกเพื่ออัพโหลดรูปภาพ (1200x630px)</span>
                      </div>
                    )}
                    {isUploadingOgImage && <div className="absolute inset-0 bg-background/50 flex items-center justify-center rounded-2xl"><RefreshCw className="w-8 h-8 animate-spin text-primary" /></div>}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Footer Disclaimer */}
      <footer className="py-6 text-center text-muted-foreground text-sm max-w-2xl mx-auto border-t">
        <p>ระบบจะทำการประมวลผลและปรับใช้สไตล์ทั่วทั้งระบบเมื่อกด "บันทึกการตั้งค่า" รวมไปถึงหน้า Login ของสมาชิกและเมนูตัวแทนทั้งหมด</p>
      </footer>
    </div>
  );
}
