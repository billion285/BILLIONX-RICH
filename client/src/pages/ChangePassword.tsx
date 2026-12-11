import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiRequest } from "@/lib/queryClient";
import {
  Key,
  Save,
  Eye,
  EyeOff,
  User,
  Shield,
  Percent,
  Users,
  Calendar,
  Mail,
  IdCard,
  Pencil,
  X,
  Check,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { USER_LEVEL_NAMES, type UserLevel } from "@shared/schema";
import { format } from "date-fns";
import { th } from "date-fns/locale";

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "กรุณากรอกรหัสผ่านปัจจุบัน"),
    newPassword: z.string().min(6, "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร"),
    confirmPassword: z.string().min(1, "กรุณายืนยันรหัสผ่าน"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "รหัสผ่านไม่ตรงกัน",
    path: ["confirmPassword"],
  });

const profileSchema = z.object({
  name: z.string().optional(),
  email: z.string().email("รูปแบบอีเมลไม่ถูกต้อง").optional().or(z.literal("")),
});

function getLevelColor(level: UserLevel): string {
  const colors: Record<UserLevel, { bg: string; text: string }> = {
    admin: { bg: "bg-red-500/10", text: "text-red-600 dark:text-red-400" },
    partner: { bg: "bg-blue-500/10", text: "text-blue-600 dark:text-blue-400" },
    super: { bg: "bg-cyan-500/10", text: "text-cyan-600 dark:text-cyan-400" },
    senior: { bg: "bg-teal-500/10", text: "text-teal-600 dark:text-teal-400" },
    master: { bg: "bg-green-500/10", text: "text-green-600 dark:text-green-400" },
    superagent: { bg: "bg-purple-500/10", text: "text-purple-600 dark:text-purple-400" },
    agent: { bg: "bg-yellow-500/10", text: "text-yellow-600 dark:text-yellow-400" },
    member: { bg: "bg-gray-500/10", text: "text-gray-600 dark:text-gray-400" },
  };
  return `${colors[level]?.bg || "bg-gray-500/10"} ${colors[level]?.text || "text-gray-600"}`;
}

function getLevelBadgeColor(level: UserLevel): string {
  const colors: Record<UserLevel, string> = {
    admin: "bg-red-500",
    partner: "bg-blue-500",
    super: "bg-cyan-500",
    senior: "bg-teal-500",
    master: "bg-green-500",
    superagent: "bg-purple-500",
    agent: "bg-yellow-500 text-black",
    member: "bg-gray-500",
  };
  return colors[level] || "bg-gray-500";
}

// Password Input with Eye Toggle
function PasswordInput({
  value,
  onChange,
  placeholder,
  showPassword,
  onToggle,
  testId,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder: string;
  showPassword: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <div className="relative">
      <Input
        type={showPassword ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        className="pr-10"
        data-testid={testId}
      />
      <button
        type="button"
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        onClick={onToggle}
      >
        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export default function UserProfile() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || "",
      email: user?.email || "",
    },
  });

  // Update profile form when user data changes
  useState(() => {
    if (user) {
      profileForm.reset({
        name: user.name || "",
        email: user.email || "",
      });
    }
  });

  const changePasswordMutation = useMutation({
    mutationFn: async (data: z.infer<typeof passwordSchema>) => {
      return apiRequest("POST", "/api/auth/change-password", {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
      passwordForm.reset();
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (data: z.infer<typeof profileSchema>) => {
      return apiRequest("PATCH", "/api/auth/profile", data);
    },
    onSuccess: () => {
      toast({ title: "สำเร็จ", description: "อัปเดตข้อมูลเรียบร้อยแล้ว" });
      setIsEditingProfile(false);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    },
    onError: (error: Error) => {
      toast({ title: "เกิดข้อผิดพลาด", description: error.message, variant: "destructive" });
    },
  });

  const userInitials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : user?.username?.slice(0, 2).toUpperCase() || 'U';

  const handleEditProfile = () => {
    profileForm.reset({
      name: user?.name || "",
      email: user?.email || "",
    });
    setIsEditingProfile(true);
  };

  const handleCancelEdit = () => {
    setIsEditingProfile(false);
    profileForm.reset({
      name: user?.name || "",
      email: user?.email || "",
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <User className="h-6 w-6 text-primary" />
          ข้อมูลผู้ใช้
        </h1>
        <p className="text-muted-foreground">ดูและแก้ไขข้อมูลบัญชีของคุณ</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* User Info Card - Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Profile Card */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <Avatar className="h-20 w-20 border-4 border-primary/20">
                    <AvatarImage src={user?.profileImageUrl || undefined} />
                    <AvatarFallback className="text-2xl font-bold bg-primary/10 text-primary">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-2xl font-bold">{user?.name || user?.username || "-"}</h2>
                      {user?.level && (
                        <Badge className={cn("text-white", getLevelBadgeColor(user.level as UserLevel))}>
                          {USER_LEVEL_NAMES[user.level as UserLevel] || user.level}
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground mt-1">@{user?.username}</p>
                  </div>
                </div>
                {!isEditingProfile && (
                  <Button variant="outline" size="sm" onClick={handleEditProfile}>
                    <Pencil className="h-4 w-4 mr-1" />
                    แก้ไข
                  </Button>
                )}
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="pt-6">
              {isEditingProfile ? (
                /* Edit Mode */
                <Form {...profileForm}>
                  <form
                    onSubmit={profileForm.handleSubmit((data) => updateProfileMutation.mutate(data))}
                    className="space-y-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField
                        control={profileForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>ชื่อ-นามสกุล</FormLabel>
                            <FormControl>
                              <Input placeholder="กรอกชื่อ-นามสกุล" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={profileForm.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>อีเมล</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="กรอกอีเมล" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button type="submit" disabled={updateProfileMutation.isPending}>
                        <Check className="h-4 w-4 mr-1" />
                        {updateProfileMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
                      </Button>
                      <Button type="button" variant="outline" onClick={handleCancelEdit}>
                        <X className="h-4 w-4 mr-1" />
                        ยกเลิก
                      </Button>
                    </div>
                  </form>
                </Form>
              ) : (
                /* View Mode */
                <div className="grid gap-6 sm:grid-cols-2">
                  {/* Username */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10">
                      <IdCard className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">ชื่อผู้ใช้</p>
                      <p className="font-medium">{user?.username || "-"}</p>
                    </div>
                  </div>

                  {/* Name */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/10">
                      <User className="h-5 w-5 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">ชื่อ-นามสกุล</p>
                      <p className="font-medium">{user?.name || "-"}</p>
                    </div>
                  </div>

                  {/* Email */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-500/10">
                      <Mail className="h-5 w-5 text-green-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">อีเมล</p>
                      <p className="font-medium">{user?.email || "-"}</p>
                    </div>
                  </div>

                  {/* Level */}
                  <div className="flex items-center gap-3">
                    <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", getLevelColor(user?.level as UserLevel))}>
                      <Shield className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">ระดับ</p>
                      <p className="font-medium">
                        {user?.level ? USER_LEVEL_NAMES[user.level as UserLevel] || user.level : "-"}
                      </p>
                    </div>
                  </div>

                  {/* Share Percent */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10">
                      <Percent className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">เปอร์เซ็นต์หุ้น</p>
                      <p className="font-medium">{user?.sharePercent || 0}%</p>
                    </div>
                  </div>

                  {/* Created At */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/10">
                      <Calendar className="h-5 w-5 text-cyan-600" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">วันที่สมัคร</p>
                      <p className="font-medium">
                        {user?.createdAt
                          ? format(new Date(user.createdAt), "d MMM yyyy", { locale: th })
                          : "-"
                        }
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Credit Info */}
          <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20">
                    <Users className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">เครดิตคงเหลือ</p>
                    <p className="text-3xl font-bold text-primary">
                      {user?.level === "admin"
                        ? "ไม่จำกัด"
                        : new Intl.NumberFormat("th-TH", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          }).format(Number(user?.credit) || 0)}
                    </p>
                  </div>
                </div>
                {user?.level !== "admin" && (
                  <div className="text-right">
                    <Badge variant="outline" className="text-sm">
                      บาท
                    </Badge>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Change Password Card - Right Column */}
        <div>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Key className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg">เปลี่ยนรหัสผ่าน</CardTitle>
                  <CardDescription>แนะนำให้เปลี่ยนเป็นประจำ</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form
                  onSubmit={passwordForm.handleSubmit((data) => changePasswordMutation.mutate(data))}
                  className="space-y-4"
                >
                  <FormField
                    control={passwordForm.control}
                    name="currentPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>รหัสผ่านปัจจุบัน</FormLabel>
                        <FormControl>
                          <PasswordInput
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="กรอกรหัสผ่านปัจจุบัน"
                            showPassword={showCurrent}
                            onToggle={() => setShowCurrent(!showCurrent)}
                            testId="input-current-password"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={passwordForm.control}
                    name="newPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>รหัสผ่านใหม่</FormLabel>
                        <FormControl>
                          <PasswordInput
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="กรอกรหัสผ่านใหม่"
                            showPassword={showNew}
                            onToggle={() => setShowNew(!showNew)}
                            testId="input-new-password"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={passwordForm.control}
                    name="confirmPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>ยืนยันรหัสผ่านใหม่</FormLabel>
                        <FormControl>
                          <PasswordInput
                            value={field.value}
                            onChange={field.onChange}
                            placeholder="ยืนยันรหัสผ่านใหม่"
                            showPassword={showConfirm}
                            onToggle={() => setShowConfirm(!showConfirm)}
                            testId="input-confirm-password"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={changePasswordMutation.isPending}
                    data-testid="button-change-password"
                  >
                    <Save className="mr-2 h-4 w-4" />
                    {changePasswordMutation.isPending ? "กำลังบันทึก..." : "เปลี่ยนรหัสผ่าน"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
      </div>


    </div>
  );
}
