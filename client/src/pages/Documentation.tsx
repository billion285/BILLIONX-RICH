import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users, TrendingUp, Ticket, Shield, BarChart3,
  ArrowUp, ArrowDown, AlertTriangle, Calculator,
  Percent, DollarSign, Lock, Settings, Bell,
  ChevronRight, Home, CreditCard, FileText,
  CheckCircle, XCircle, MinusCircle, ArrowRight,
  Layers, GitBranch, PieChart, Target
} from "lucide-react";
import { useLocation } from "wouter";
import { useSiteSettings } from "@/hooks/useSiteSettings";

const USER_LEVELS = [
  { level: "admin", name: "Admin", color: "bg-red-500", description: "ผู้ดูแลระบบสูงสุด มีสิทธิ์ทุกอย่าง" },
  { level: "partner", name: "Partner", color: "bg-blue-500", description: "พาร์ทเนอร์ สามารถตั้งเป็นสายอิสระได้" },
  { level: "super", name: "Super", color: "bg-cyan-500", description: "ซุปเปอร์ ผู้จัดการสายงานระดับ 3" },
  { level: "senior", name: "Senior", color: "bg-teal-500", description: "ซีเนียร์ ผู้จัดการสายงานระดับ 4" },
  { level: "master", name: "Master", color: "bg-green-500", description: "มาสเตอร์ ผู้จัดการสายงานระดับ 5" },
  { level: "agent", name: "Agent", color: "bg-yellow-500 text-black", description: "ตัวแทน รับสมาชิกโดยตรง" },
  { level: "member", name: "Member", color: "bg-gray-500", description: "สมาชิก แทงหวยได้" },
];

function ExampleBox({ title, children, variant = "default" }: { title: string; children: React.ReactNode; variant?: "default" | "success" | "danger" | "warning" }) {
  const variants = {
    default: "bg-muted/50 border-muted",
    success: "bg-green-500/10 border-green-500/30",
    danger: "bg-red-500/10 border-red-500/30",
    warning: "bg-amber-500/10 border-amber-500/30",
  };
  return (
    <div className={`p-4 rounded-lg border ${variants[variant]} space-y-3`}>
      <p className="font-medium">{title}</p>
      {children}
    </div>
  );
}

function FormulaBox({ formula }: { formula: string }) {
  return (
    <div className="bg-muted/30 p-3 rounded text-sm font-mono text-center">
      {formula}
    </div>
  );
}

function ResultRow({ label, value, highlight }: { label: string; value: string; highlight?: "success" | "danger" | "neutral" }) {
  const colors = {
    success: "text-green-600 font-bold",
    danger: "text-red-600 font-bold",
    neutral: "font-medium",
  };
  return (
    <div className="flex justify-between items-center p-2 bg-background/50 rounded">
      <span>{label}</span>
      <span className={highlight ? colors[highlight] : ""}>{value}</span>
    </div>
  );
}

export default function Documentation() {
  const [, setLocation] = useLocation();
  const { siteName, fontFamily, primaryColor } = useSiteSettings();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setLocation("/")} data-testid="button-back-home">
              <Home className="h-5 w-5" />
            </Button>
            <span
              className="text-2xl font-bold"
              style={{ fontFamily: `'${fontFamily}', sans-serif`, color: primaryColor }}
              data-testid="text-doc-logo"
            >
              {siteName}
            </span>
          </div>
          <Button onClick={() => setLocation("/login")} data-testid="button-login-doc">
            เข้าสู่ระบบ
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2" data-testid="text-doc-title">คู่มือการใช้งานระบบ</h1>
          <p className="text-muted-foreground">
            รายละเอียดการทำงานของระบบจัดการหวยออนไลน์แบบครบวงจร พร้อมตัวอย่างการคำนวณทุกกรณี
          </p>
        </div>

        <div className="space-y-8">

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                ระบบสมาชิก 7 ระดับ
              </CardTitle>
              <CardDescription>
                โครงสร้างสายงานแบบลำดับชั้น รองรับการขยายสายงานไม่จำกัด
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2 mb-4">
                {USER_LEVELS.map((level) => (
                  <Badge key={level.level} className={`${level.color} text-white`}>
                    {level.name}
                  </Badge>
                ))}
              </div>

              <div className="space-y-3">
                {USER_LEVELS.map((level, index) => (
                  <div key={level.level} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                    <Badge className={`${level.color} text-white min-w-[80px] justify-center`}>
                      {level.name}
                    </Badge>
                    <div>
                      <p className="font-medium">{level.description}</p>
                      <p className="text-sm text-muted-foreground">
                        {index < USER_LEVELS.length - 1 && (
                          <span className="flex items-center gap-1">
                            <ChevronRight className="h-3 w-3" />
                            สามารถสร้าง {USER_LEVELS[index + 1].name} ในสายงานได้
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 p-4 rounded-lg border border-dashed">
                <h4 className="font-medium mb-2 flex items-center gap-2">
                  <Lock className="h-4 w-4" />
                  Partner อิสระ (Independent Partner)
                </h4>
                <p className="text-sm text-muted-foreground">
                  Admin สามารถตั้ง Partner เป็น "อิสระ" ได้ ทำให้สายงานของ Partner นั้นแยกทางการเงินออกจากระบบหลัก
                  Overflow จะหยุดที่ Partner อิสระ ไม่ส่งขึ้นไปถึง Admin
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                ระบบเพดาน (Ceiling) - ละเอียดทุกกรณี
              </CardTitle>
              <CardDescription>
                ระบบควบคุมยอดรับสู้แบบ SUM + Overflow ไหลขึ้นบนอัตโนมัติ
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">

              <ExampleBox title="เพดานคืออะไร?">
                <p className="text-sm text-muted-foreground">
                  เพดาน = ยอดสูงสุดที่ยินดีรับสู้ "ต่อเลข ต่อประเภท ต่องวด"
                </p>
                <div className="text-sm space-y-1">
                  <p>เช่น ตั้งเพดาน 2 ตัวบน = 100 บาท หมายความว่า:</p>
                  <ul className="list-disc list-inside text-muted-foreground ml-2">
                    <li>เลข 00 รับได้สูงสุด 100 บาท</li>
                    <li>เลข 01 รับได้สูงสุด 100 บาท</li>
                    <li>แต่ละเลขแยกกัน ไม่รวมกัน</li>
                  </ul>
                </div>
              </ExampleBox>

              <Tabs defaultValue="case1" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="case1">กรณีพอดี</TabsTrigger>
                  <TabsTrigger value="case2">กรณีเกิน</TabsTrigger>
                  <TabsTrigger value="case3">กรณีน้อยกว่า</TabsTrigger>
                  <TabsTrigger value="case4">หลายสาย</TabsTrigger>
                </TabsList>

                <TabsContent value="case1" className="space-y-4 mt-4">
                  <ExampleBox title="กรณีที่ 1: ยอดพอดีเพดาน" variant="success">
                    <div className="space-y-2 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent เพดาน 100 บาท | Member แทง 100 บาท</p>
                      <div className="space-y-2">
                        <ResultRow label="Member แทง:" value="100 บาท" />
                        <ResultRow label="Agent เพดาน:" value="100 บาท" />
                        <Separator />
                        <ResultRow label="Agent รับ:" value="100 บาท" highlight="success" />
                        <ResultRow label="ส่ง Overflow:" value="0 บาท" highlight="neutral" />
                      </div>
                      <p className="text-muted-foreground mt-2">
                        <CheckCircle className="h-4 w-4 inline text-green-500 mr-1" />
                        Agent รับเต็มเพดาน ไม่มี Overflow
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="case2" className="space-y-4 mt-4">
                  <ExampleBox title="กรณีที่ 2: ยอดเกินเพดาน (Overflow)" variant="warning">
                    <div className="space-y-2 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent เพดาน 100 บาท | Member แทง 250 บาท</p>
                      <div className="space-y-2">
                        <ResultRow label="Member แทง:" value="250 บาท" />
                        <ResultRow label="Agent เพดาน:" value="100 บาท" />
                        <Separator />
                        <ResultRow label="Agent รับ:" value="100 บาท (เต็มเพดาน)" highlight="success" />
                        <ResultRow label="Overflow ส่งขึ้น Superagent:" value="150 บาท" highlight="danger" />
                      </div>
                    </div>
                  </ExampleBox>

                  <ExampleBox title="Overflow ไหลต่อขึ้นไปเรื่อยๆ" variant="warning">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 300 บาท</p>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 p-2 bg-yellow-500/20 rounded">
                          <Badge className="bg-yellow-500 text-black">Agent</Badge>
                          <span>เพดาน 100 → รับ 100</span>
                          <ArrowUp className="h-4 w-4 ml-auto" />
                          <span className="text-muted-foreground">ส่ง 200</span>
                        </div>
                        <div className="flex items-center gap-2 p-2 bg-purple-500/20 rounded">
                          <Badge className="bg-purple-500 text-white">Superagent</Badge>
                          <span>เพดาน 200 → รับ 200</span>
                        </div>
                      </div>
                      <Separator />
                      <p className="text-muted-foreground">
                        รวม: 100 + 200 = 300 บาท (ครบ!)
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="case3" className="space-y-4 mt-4">
                  <ExampleBox title="กรณีที่ 3: ยอดน้อยกว่าเพดาน" variant="success">
                    <div className="space-y-2 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent เพดาน 100 บาท | Member แทง 30 บาท</p>
                      <div className="space-y-2">
                        <ResultRow label="Member แทง:" value="30 บาท" />
                        <ResultRow label="Agent เพดาน:" value="100 บาท" />
                        <Separator />
                        <ResultRow label="Agent รับ:" value="30 บาท (ตามที่แทง)" highlight="success" />
                        <ResultRow label="เพดานคงเหลือ:" value="70 บาท" highlight="neutral" />
                        <ResultRow label="Overflow:" value="0 บาท" highlight="neutral" />
                      </div>
                      <p className="text-muted-foreground mt-2">
                        <CheckCircle className="h-4 w-4 inline text-green-500 mr-1" />
                        รับทั้งหมด ไม่มี Overflow | เพดานยังเหลือรับเพิ่มได้อีก 70 บาท
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="case4" className="space-y-4 mt-4">
                  <ExampleBox title="กรณีที่ 4: รับจากหลายสาย/หลายคน" variant="warning">
                    <div className="space-y-3 text-sm">
                      <p><strong>หลักการ:</strong> เพดานคิดรวมจากทุกแหล่งที่ส่งมา</p>
                      <p><strong>สถานการณ์:</strong> Superagent เพดาน 100 บาท สำหรับเลข 25</p>

                      <div className="space-y-2 p-3 bg-background/50 rounded">
                        <p className="font-medium">ลำดับการรับ:</p>
                        <div className="space-y-1">
                          <div className="flex justify-between">
                            <span>1. Agent1 ส่ง overflow เลข 25:</span>
                            <span>50 บาท → Superagent รับ 50</span>
                          </div>
                          <div className="flex justify-between">
                            <span>2. Agent2 ส่ง overflow เลข 25:</span>
                            <span>30 บาท → Superagent รับ 30</span>
                          </div>
                          <div className="flex justify-between">
                            <span>3. Agent3 ส่ง overflow เลข 25:</span>
                            <span>40 บาท → Superagent รับ 20 (เต็ม!)</span>
                          </div>
                        </div>
                        <Separator className="my-2" />
                        <div className="flex justify-between font-medium">
                          <span>รวม Superagent รับ:</span>
                          <span>50 + 30 + 20 = 100 บาท (เต็มเพดาน)</span>
                        </div>
                        <div className="flex justify-between text-red-600">
                          <span>Agent3 ส่งต่อไป Admin:</span>
                          <span>40 - 20 = 20 บาท</span>
                        </div>
                      </div>

                      <p className="text-muted-foreground">
                        <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                        หลังจาก Superagent เต็ม ยอดใหม่ที่เข้ามาจะส่งต่อขึ้นไป Admin ทันที
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>
              </Tabs>

              <ExampleBox title="เลขจำกัดเฉพาะ (Number Limits)" variant="danger">
                <div className="space-y-2 text-sm">
                  <p>นอกจากเพดานมาตรฐาน สามารถตั้งเพดานเฉพาะบางเลขได้</p>
                  <div className="p-3 bg-background/50 rounded space-y-2">
                    <p className="font-medium">ลำดับการเช็ค:</p>
                    <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                      <li>เช็คเลขจำกัดก่อน (ถ้ามี)</li>
                      <li>ถ้าตั้ง 0 = ปิดรับเลขนี้ (ข้ามระดับนี้)</li>
                      <li>ถ้าไม่มีเลขจำกัด → ใช้เพดานมาตรฐาน</li>
                    </ol>
                  </div>
                  <div className="p-3 bg-red-500/10 rounded">
                    <p><strong>ตัวอย่าง:</strong></p>
                    <ul className="text-muted-foreground">
                      <li>- เพดาน 2 ตัวบน = 100 บาท</li>
                      <li>- เลขจำกัด 00 = 50 บาท</li>
                      <li>- แทงเลข 00 มา 100 บาท → รับได้แค่ 50 (ตามเลขจำกัด)</li>
                    </ul>
                  </div>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart className="h-5 w-5 text-primary" />
                ระบบแบ่งหุ้น (Share) - ละเอียดทุกกรณี
              </CardTitle>
              <CardDescription>
                การคำนวณกำไร-ขาดทุนตามเปอร์เซ็นต์หุ้นที่ตั้งไว้
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">

              <ExampleBox title="หุ้นคืออะไร?">
                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">
                    หุ้น = เปอร์เซ็นต์ส่วนแบ่งความรับผิดชอบ กำไร หรือ ขาดทุน
                  </p>
                  <FormulaBox formula="หุ้น 60% = รับผิดชอบ/ได้กำไร 60% | ส่งหัวสาย 40%" />
                </div>
              </ExampleBox>

              <Tabs defaultValue="profit" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="profit">กำไร (ไม่ถูกรางวัล)</TabsTrigger>
                  <TabsTrigger value="loss">ขาดทุน (ถูกรางวัล)</TabsTrigger>
                  <TabsTrigger value="chain">การไหลทั้งสาย</TabsTrigger>
                </TabsList>

                <TabsContent value="profit" className="space-y-4 mt-4">
                  <ExampleBox title="กรณี: ไม่ถูกรางวัล = กำไร" variant="success">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent หุ้น 60% | Member แทง 100 บาท | ไม่ถูกรางวัล</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium">การคำนวณ:</p>
                        <ResultRow label="ยอดแทง (กำไรทั้งหมด):" value="100 บาท" />
                        <ResultRow label="Agent ได้ (60%):" value="100 × 60% = 60 บาท" highlight="success" />
                        <ResultRow label="ส่งหัวสาย (40%):" value="100 × 40% = 40 บาท" highlight="neutral" />
                      </div>

                      <p className="text-muted-foreground">
                        <CheckCircle className="h-4 w-4 inline text-green-500 mr-1" />
                        Agent กำไร 60 บาท | Superagent ได้รับ 40 บาทไปแบ่งต่อ
                      </p>
                    </div>
                  </ExampleBox>

                  <ExampleBox title="ตัวอย่าง: หุ้นต่างกัน" variant="success">
                    <div className="grid md:grid-cols-3 gap-4 text-sm">
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium text-center mb-2">หุ้น 50%</p>
                        <ResultRow label="แทง:" value="100 บาท" />
                        <ResultRow label="Agent ได้:" value="50 บาท" highlight="success" />
                        <ResultRow label="ส่งหัวสาย:" value="50 บาท" />
                      </div>
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium text-center mb-2">หุ้น 70%</p>
                        <ResultRow label="แทง:" value="100 บาท" />
                        <ResultRow label="Agent ได้:" value="70 บาท" highlight="success" />
                        <ResultRow label="ส่งหัวสาย:" value="30 บาท" />
                      </div>
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium text-center mb-2">หุ้น 100%</p>
                        <ResultRow label="แทง:" value="100 บาท" />
                        <ResultRow label="Agent ได้:" value="100 บาท" highlight="success" />
                        <ResultRow label="ส่งหัวสาย:" value="0 บาท" />
                      </div>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="loss" className="space-y-4 mt-4">
                  <ExampleBox title="กรณี: ถูกรางวัล = ขาดทุน" variant="danger">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent หุ้น 60% | Member แทง 2 ตัวบน 100 บาท เรท 90 | ถูกรางวัล!</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium">การคำนวณ:</p>
                        <ResultRow label="ยอดแทง:" value="100 บาท" />
                        <ResultRow label="ถูกรางวัล:" value="100 × 90 = 9,000 บาท" />
                        <ResultRow label="ขาดทุนสุทธิ์:" value="9,000 - 100 = 8,900 บาท" />
                        <Separator />
                        <ResultRow label="Agent รับผิดชอบ (60%):" value="8,900 × 60% = 5,340 บาท" highlight="danger" />
                        <ResultRow label="หัวสายรับผิดชอบ (40%):" value="8,900 × 40% = 3,560 บาท" highlight="neutral" />
                      </div>

                      <p className="text-muted-foreground">
                        <XCircle className="h-4 w-4 inline text-red-500 mr-1" />
                        Agent ขาดทุน 5,340 บาท | Superagent รับผิดชอบ 3,560 บาท
                      </p>
                    </div>
                  </ExampleBox>

                  <ExampleBox title="ตัวอย่าง: หุ้นสูง = ขาดทุนมาก" variant="danger">
                    <div className="grid md:grid-cols-2 gap-4 text-sm">
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium text-center mb-2">หุ้น 50% (ขาดทุน 8,900)</p>
                        <ResultRow label="Agent รับผิดชอบ:" value="4,450 บาท" highlight="danger" />
                        <ResultRow label="หัวสายรับผิดชอบ:" value="4,450 บาท" />
                      </div>
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium text-center mb-2">หุ้น 100% (ขาดทุน 8,900)</p>
                        <ResultRow label="Agent รับผิดชอบ:" value="8,900 บาท" highlight="danger" />
                        <ResultRow label="หัวสายรับผิดชอบ:" value="0 บาท" />
                      </div>
                    </div>
                    <p className="text-muted-foreground text-sm mt-2">
                      <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                      หุ้นมาก = กำไรมากเมื่อไม่ถูก แต่ขาดทุนมากเมื่อถูกรางวัล
                    </p>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="chain" className="space-y-4 mt-4">
                  <ExampleBox title="การไหลของหุ้นทั้งสายงาน" variant="default">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 1,000 บาท | ไม่ถูกรางวัล | กำไร 1,000 บาท</p>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between p-3 bg-yellow-500/20 rounded">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-yellow-500 text-black">Agent</Badge>
                            <span>หุ้น 60%</span>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-green-600">ได้ 600 บาท</p>
                            <p className="text-muted-foreground text-xs">ส่งต่อ 400</p>
                          </div>
                        </div>
                        <div className="flex justify-center">
                          <ArrowDown className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="flex items-center justify-between p-3 bg-purple-500/20 rounded">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-purple-500 text-white">Superagent</Badge>
                            <span>หุ้น 50% (ของ 400)</span>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-green-600">ได้ 200 บาท</p>
                            <p className="text-muted-foreground text-xs">ส่งต่อ 200</p>
                          </div>
                        </div>
                        <div className="flex justify-center">
                          <ArrowDown className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="flex items-center justify-between p-3 bg-red-500/20 rounded">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-red-500 text-white">Admin</Badge>
                            <span>รับส่วนที่เหลือ</span>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-green-600">ได้ 200 บาท</p>
                          </div>
                        </div>
                      </div>

                      <Separator />
                      <p className="text-center font-medium">
                        รวม: 600 + 200 + 200 = 1,000 บาท (ครบ!)
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>
              </Tabs>

              <ExampleBox title="Overflow กับหุ้น (สำคัญ!)" variant="warning">
                <div className="space-y-3 text-sm">
                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="p-3 bg-green-500/10 rounded">
                      <p className="font-medium text-green-600 mb-2">ยอดที่รับปกติ</p>
                      <p className="text-muted-foreground">ใช้ระบบหุ้นแบ่งตามปกติ</p>
                      <p className="mt-2">เช่น รับ 100, หุ้น 60% = ได้/เสีย 60</p>
                    </div>
                    <div className="p-3 bg-amber-500/10 rounded">
                      <p className="font-medium text-amber-600 mb-2">ยอด Overflow ที่รับ</p>
                      <p className="text-muted-foreground">รับผิดชอบ 100% ไม่แบ่งหุ้น</p>
                      <p className="mt-2">เช่น รับ overflow 50 = ได้/เสีย 50 เต็ม</p>
                    </div>
                  </div>
                </div>
              </ExampleBox>

              <Tabs defaultValue="overflow-profit" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="overflow-profit" data-testid="tab-overflow-profit">Overflow กำไร</TabsTrigger>
                  <TabsTrigger value="overflow-loss" data-testid="tab-overflow-loss">Overflow ขาดทุน</TabsTrigger>
                </TabsList>

                <TabsContent value="overflow-profit" className="mt-4">
                  <ExampleBox title="Overflow + Share: กรณีกำไร" variant="success">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 150 บาท | ไม่ถูกรางวัล</p>
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium mb-2">ข้อมูล:</p>
                        <ul className="space-y-1 text-muted-foreground">
                          <li>- Agent เพดาน 100, หุ้น 60%</li>
                          <li>- Superagent หุ้น 50% (ของส่วนที่ Agent ส่งมา)</li>
                        </ul>
                      </div>

                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="p-3 bg-yellow-500/10 rounded">
                          <p className="font-medium text-yellow-600 mb-2">Agent รับ 100 บาท</p>
                          <ul className="space-y-1 text-muted-foreground">
                            <li>ยอด: 100 บาท</li>
                            <li>หุ้น 60%: ได้ 60 บาท</li>
                            <li>ส่ง Superagent: 40 บาท</li>
                          </ul>
                          <p className="mt-2 font-medium text-green-600">Agent กำไร: +60 บาท</p>
                        </div>
                        <div className="p-3 bg-purple-500/10 rounded">
                          <p className="font-medium text-purple-600 mb-2">Superagent รับ Overflow + Share</p>
                          <ul className="space-y-1 text-muted-foreground">
                            <li>1. Overflow 50 บาท = ได้เต็ม 50</li>
                            <li>2. Share จาก Agent 40 × 50% = 20</li>
                          </ul>
                          <Separator className="my-2" />
                          <p className="font-medium text-green-600">Superagent กำไร: 50 + 20 = +70 บาท</p>
                        </div>
                      </div>

                      <div className="p-3 bg-muted/50 rounded">
                        <p className="font-medium">สรุป:</p>
                        <div className="flex justify-between">
                          <span>Agent กำไร:</span>
                          <span className="text-green-600 font-medium">+60 บาท</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Superagent กำไร:</span>
                          <span className="text-green-600 font-medium">+70 บาท</span>
                        </div>
                        <Separator className="my-2" />
                        <div className="flex justify-between">
                          <span>รวม:</span>
                          <span className="font-medium">60 + 70 = 130 บาท</span>
                        </div>
                        <p className="text-muted-foreground text-xs mt-1">
                          (ไม่ครบ 150 เพราะส่วนที่เหลือ 20 ไหลขึ้น Admin)
                        </p>
                      </div>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="overflow-loss" className="mt-4">
                  <ExampleBox title="Overflow + Share: กรณีขาดทุน" variant="danger">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 2 ตัวบน 150 บาท เรท 90 | ถูกรางวัล!</p>
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium mb-2">ข้อมูล:</p>
                        <ul className="space-y-1 text-muted-foreground">
                          <li>- Agent เพดาน 100, หุ้น 60%</li>
                          <li>- Superagent หุ้น 50% (ของส่วนที่ Agent ส่งมา)</li>
                          <li>- ถูกรางวัล: 150 × 90 = 13,500 บาท</li>
                        </ul>
                      </div>

                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="p-3 bg-yellow-500/10 rounded">
                          <p className="font-medium text-yellow-600 mb-2">Agent รับสู้ 100 บาท</p>
                          <ul className="space-y-1 text-muted-foreground">
                            <li>ยอดสู้: 100 บาท</li>
                            <li>ถูก: 100 × 90 = 9,000</li>
                            <li>ขาดทุน: 9,000 - 100 = 8,900</li>
                            <li>หุ้น 60%: 8,900 × 60% = 5,340</li>
                          </ul>
                          <p className="mt-2 font-medium text-red-600">Agent ขาดทุน: -5,340 บาท</p>
                          <p className="text-xs text-muted-foreground">ส่งหัวสาย: 8,900 × 40% = 3,560</p>
                        </div>
                        <div className="p-3 bg-purple-500/10 rounded">
                          <p className="font-medium text-red-600 mb-2">Superagent รับสู้ Overflow 50 บาท</p>
                          <ul className="space-y-1 text-muted-foreground">
                            <li>ยอดสู้: 50 บาท (100% เต็ม)</li>
                            <li>ถูก: 50 × 90 = 4,500</li>
                            <li>ขาดทุน Overflow: 4,500 - 50 = 4,450</li>
                          </ul>
                          <Separator className="my-2" />
                          <p className="text-muted-foreground">+ Share จาก Agent:</p>
                          <ul className="text-muted-foreground">
                            <li>3,560 × 50% = 1,780</li>
                          </ul>
                          <Separator className="my-2" />
                          <p className="font-medium text-red-600">Superagent ขาดทุน: 4,450 + 1,780 = -6,230 บาท</p>
                        </div>
                      </div>

                      <div className="p-3 bg-muted/50 rounded">
                        <p className="font-medium">สรุป:</p>
                        <div className="flex justify-between">
                          <span>Agent ขาดทุน:</span>
                          <span className="text-red-600 font-medium">-5,340 บาท</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Superagent ขาดทุน:</span>
                          <span className="text-red-600 font-medium">-6,230 บาท</span>
                        </div>
                        <Separator className="my-2" />
                        <div className="flex justify-between">
                          <span>รวมขาดทุน:</span>
                          <span className="text-red-600 font-medium">-11,570 บาท</span>
                        </div>
                        <p className="text-muted-foreground text-xs mt-1">
                          (ส่วนที่เหลืออีก 1,780 ไหลขึ้น Admin รับผิดชอบ)
                        </p>
                      </div>

                      <p className="text-muted-foreground p-2 bg-red-500/10 rounded">
                        <AlertTriangle className="h-4 w-4 inline text-red-500 mr-1" />
                        Overflow ที่รับมา = รับผิดชอบ 100% เต็ม ไม่สามารถแบ่งหุ้นให้หัวสายได้!
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Percent className="h-5 w-5 text-primary" />
                ค่าคอมมิชชั่น - ละเอียดทุกกรณี
              </CardTitle>
              <CardDescription>
                เปอร์เซ็นต์ที่จ่ายคืนให้สมาชิกเมื่อแทงหวย (ไม่กระทบยอดจ่ายรางวัล)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">

              <ExampleBox title="ค่าคอมคืออะไร?">
                <div className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    ค่าคอม = เงินที่จ่ายคืน Member ทันทีเมื่อแทง ไม่ว่าจะถูกหรือไม่ถูกรางวัล
                  </p>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="p-3 bg-muted/50 rounded">
                      <p className="font-medium mb-2">สูตรที่ใช้:</p>
                      <FormulaBox formula="ค่าคอม = ยอดแทง × %คอม" />
                      <FormulaBox formula="Agent ถือ = ยอดแทง - ค่าคอม" />
                    </div>
                    <div className="p-3 bg-amber-500/10 rounded">
                      <p className="font-medium text-amber-600 mb-2">หลักการสำคัญ:</p>
                      <ul className="space-y-1 text-muted-foreground">
                        <li>- ค่าคอมลด "เงินที่ Agent ถือ"</li>
                        <li>- แต่ไม่ลด "ยอดจ่ายรางวัล"</li>
                        <li>- รางวัล = ยอดแทงเดิม × เรท</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </ExampleBox>

              <Tabs defaultValue="com-profit" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="com-profit" data-testid="tab-com-profit">กำไร (ไม่ถูกรางวัล)</TabsTrigger>
                  <TabsTrigger value="com-loss" data-testid="tab-com-loss">ขาดทุน (ถูกรางวัล)</TabsTrigger>
                </TabsList>

                <TabsContent value="com-profit" className="mt-4">
                  <ExampleBox title="กรณี: ไม่ถูกรางวัล (กำไร)" variant="success">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 100 บาท | ค่าคอม 5% | Agent หุ้น 60%</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium">ขั้นตอนที่ 1: รับแทง</p>
                        <ResultRow label="Member จ่าย:" value="100 บาท" />
                        <ResultRow label="ค่าคอม (5%):" value="100 × 5% = 5 บาท" highlight="success" />
                        <Separator />
                        <ResultRow label="Agent ถือเงิน:" value="100 - 5 = 95 บาท" highlight="neutral" />
                      </div>

                      <div className="p-3 bg-green-500/10 rounded space-y-2">
                        <p className="font-medium text-green-600">ขั้นตอนที่ 2: ออกผล (ไม่ถูก)</p>
                        <ResultRow label="ไม่ถูกรางวัล:" value="Agent เก็บเงินที่ถือ" />
                        <ResultRow label="ยอดสุทธิ์ (กำไร):" value="95 บาท" highlight="success" />
                        <Separator />
                        <ResultRow label="Agent หุ้น 60%:" value="95 × 60% = 57 บาท" highlight="success" />
                        <ResultRow label="ส่งหัวสาย 40%:" value="95 × 40% = 38 บาท" />
                      </div>

                      <div className="p-3 bg-muted/50 rounded">
                        <p className="font-medium">สรุป:</p>
                        <div className="flex justify-between">
                          <span>Member ได้คืน (คอม):</span>
                          <span className="text-green-600 font-medium">5 บาท</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Agent กำไร:</span>
                          <span className="text-green-600 font-medium">+57 บาท</span>
                        </div>
                        <div className="flex justify-between">
                          <span>หัวสายได้:</span>
                          <span className="font-medium">+38 บาท</span>
                        </div>
                      </div>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="com-loss" className="mt-4">
                  <ExampleBox title="กรณี: ถูกรางวัล (ขาดทุน)" variant="danger">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Member แทง 100 บาท | ค่าคอม 5% | เรท 90 | Agent หุ้น 60% | ถูกรางวัล!</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium">ขั้นตอนที่ 1: รับแทง</p>
                        <ResultRow label="Member จ่าย:" value="100 บาท" />
                        <ResultRow label="ค่าคอม (5%):" value="100 × 5% = 5 บาท" highlight="success" />
                        <Separator />
                        <ResultRow label="Agent ถือเงิน:" value="100 - 5 = 95 บาท" highlight="neutral" />
                      </div>

                      <div className="p-3 bg-red-500/10 rounded space-y-2">
                        <p className="font-medium text-red-600">ขั้นตอนที่ 2: ออกผล (ถูกรางวัล!)</p>
                        <ResultRow label="จ่าย Member:" value="100 × 90 = 9,000 บาท" highlight="danger" />
                        <p className="text-xs text-muted-foreground">(ใช้ยอดแทงเดิม 100 ไม่ใช่ 95!)</p>
                        <Separator />
                        <ResultRow label="ยอดสุทธิ์:" value="100 - 5 - 9,000 = -8,905 บาท" highlight="danger" />
                      </div>

                      <div className="grid md:grid-cols-2 gap-3">
                        <div className="p-3 bg-background/50 rounded">
                          <p className="font-medium mb-2">Agent รับผิดชอบ:</p>
                          <ResultRow label="หุ้น 60%:" value="8,905 × 60%" />
                          <ResultRow label="ขาดทุน:" value="-5,343 บาท" highlight="danger" />
                        </div>
                        <div className="p-3 bg-background/50 rounded">
                          <p className="font-medium mb-2">หัวสายรับผิดชอบ:</p>
                          <ResultRow label="หุ้น 40%:" value="8,905 × 40%" />
                          <ResultRow label="ขาดทุน:" value="-3,562 บาท" highlight="danger" />
                        </div>
                      </div>

                      <p className="text-muted-foreground p-2 bg-amber-500/10 rounded">
                        <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                        สำคัญ: ยอดจ่ายรางวัล = ยอดแทงเดิม × เรท (ไม่หักคอม!)
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>
              </Tabs>

              <ExampleBox title="เปรียบเทียบ: มีคอม vs ไม่มีคอม" variant="default">
                <div className="space-y-3 text-sm">
                  <p className="font-medium">สถานการณ์: แทง 100 บาท | เรท 90 | Agent หุ้น 60%</p>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">รายการ</th>
                          <th className="text-center p-2">ไม่มีคอม (0%)</th>
                          <th className="text-center p-2">มีคอม (5%)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b">
                          <td className="p-2">ยอดแทง</td>
                          <td className="text-center p-2">100</td>
                          <td className="text-center p-2">100</td>
                        </tr>
                        <tr className="border-b">
                          <td className="p-2">ค่าคอม</td>
                          <td className="text-center p-2">0</td>
                          <td className="text-center p-2 text-green-600">5</td>
                        </tr>
                        <tr className="border-b">
                          <td className="p-2">Agent ถือ</td>
                          <td className="text-center p-2">100</td>
                          <td className="text-center p-2">95</td>
                        </tr>
                        <tr className="border-b bg-green-500/10">
                          <td className="p-2 font-medium">ไม่ถูก: Agent กำไร</td>
                          <td className="text-center p-2 text-green-600">+60</td>
                          <td className="text-center p-2 text-green-600">+57</td>
                        </tr>
                        <tr className="border-b">
                          <td className="p-2">ถูก: จ่าย Member</td>
                          <td className="text-center p-2">9,000</td>
                          <td className="text-center p-2">9,000 (เท่ากัน!)</td>
                        </tr>
                        <tr className="bg-red-500/10">
                          <td className="p-2 font-medium">ถูก: Agent ขาดทุน</td>
                          <td className="text-center p-2 text-red-600">-5,340</td>
                          <td className="text-center p-2 text-red-600">-5,343</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <p className="text-muted-foreground p-2 bg-muted/50 rounded">
                    <CheckCircle className="h-4 w-4 inline text-green-500 mr-1" />
                    คอมลดกำไรเล็กน้อย (60→57) แต่ขาดทุนเพิ่มเล็กน้อย (5,340→5,343) เพราะถือเงินน้อยลง
                  </p>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                ส่วนต่างเรท (Rate Difference) - ละเอียดทุกกรณี
              </CardTitle>
              <CardDescription>
                กำไร/ขาดทุนจากการตั้งอัตราจ่ายต่างจากที่ได้รับ
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">

              <ExampleBox title="ส่วนต่างเรทคืออะไร? (storage.ts:1785-1809)">
                <div className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    คือกำไร/ขาดทุนที่เกิดจากการตั้งอัตราจ่าย/คอมให้ลูกสายต่างจากที่ตัวเองได้รับจากหัวสาย
                  </p>

                  <div className="p-3 bg-muted/50 rounded space-y-3">
                    <p className="font-medium text-xs">การคำนวณตามโค้ดจริง:</p>
                    <div className="grid md:grid-cols-2 gap-3 text-xs">
                      <div className="p-2 bg-background/50 rounded">
                        <p className="font-medium">1. payRateDiff (line 1808)</p>
                        <code className="block bg-muted px-2 py-1 rounded mt-1">
                          = (childPayRate - viewerPayRate) × amount
                        </code>
                        <p className="text-muted-foreground mt-1">เกิดเฉพาะเมื่อถูกรางวัล</p>
                      </div>
                      <div className="p-2 bg-background/50 rounded">
                        <p className="font-medium">2. commRateDiff (line 1785)</p>
                        <code className="block bg-muted px-2 py-1 rounded mt-1">
                          = (childCommRate - viewerCommRate) × amount / 100
                        </code>
                        <p className="text-muted-foreground mt-1">เกิดทุกครั้ง</p>
                      </div>
                    </div>
                    <div className="p-2 bg-amber-500/10 rounded">
                      <p className="font-medium">3. รวม rateDiffTotal (line 1786, 1809)</p>
                      <code className="block bg-background px-2 py-1 rounded mt-1">
                        rateDiffTotal -= payRateDiff<br />
                        rateDiffTotal -= commRateDiff
                      </code>
                      <p className="text-muted-foreground mt-1">หมายเหตุ: ใช้ -= (ลบออก) ไม่ใช่ +=</p>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="p-3 bg-green-500/10 rounded">
                      <p className="font-medium text-green-600">rateDiffTotal บวก = กำไร</p>
                      <p className="text-muted-foreground text-xs">เกิดเมื่อ diff ติดลบ (child &lt; viewer)</p>
                      <p className="text-muted-foreground text-xs">-= (-x) = +x</p>
                      <p className="text-muted-foreground text-xs">→ ลดยอดส่งหัวสาย</p>
                    </div>
                    <div className="p-3 bg-red-500/10 rounded">
                      <p className="font-medium text-red-600">rateDiffTotal ลบ = ขาดทุน</p>
                      <p className="text-muted-foreground text-xs">เกิดเมื่อ diff เป็นบวก (child &gt; viewer)</p>
                      <p className="text-muted-foreground text-xs">-= (+x) = -x</p>
                      <p className="text-muted-foreground text-xs">→ เพิ่มยอดส่งหัวสาย</p>
                    </div>
                  </div>
                  <p className="p-2 bg-amber-500/10 rounded text-amber-600">
                    <AlertTriangle className="h-4 w-4 inline mr-1" />
                    payToUpline = basePayToUpline - rateDiffTotal (line 1847)
                  </p>
                </div>
              </ExampleBox>

              <Tabs defaultValue="profit-rate" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="profit-rate">กำไร (ตั้งต่ำกว่า)</TabsTrigger>
                  <TabsTrigger value="loss-rate">ขาดทุน (ตั้งสูงกว่า)</TabsTrigger>
                  <TabsTrigger value="same-rate">เท่ากัน</TabsTrigger>
                </TabsList>

                <TabsContent value="profit-rate" className="space-y-4 mt-4">
                  <ExampleBox title="กรณี: ตั้งเรทต่ำกว่า = กำไร" variant="success">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent ได้เรท 90, คอม 4% | ให้ Member เรท 85, คอม 5%</p>
                      <p className="text-xs text-muted-foreground">Member ถูกรางวัล 10 บาท</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">การคำนวณ rateDiffTotal:</p>
                        <div className="grid md:grid-cols-2 gap-2 text-xs">
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">payRateDiff:</p>
                            <p>= (85 - 90) × 10 = -50</p>
                            <p>rateDiffTotal -= (-50) → +50</p>
                          </div>
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">commRateDiff:</p>
                            <p>= (5 - 4) × 10 / 100 = 0.1</p>
                            <p>rateDiffTotal -= 0.1 → +49.9</p>
                          </div>
                        </div>
                        <p className="text-green-600 font-medium text-xs">rateDiffTotal = +49.9 (กำไร)</p>
                      </div>

                      <div className="p-3 bg-green-500/10 rounded">
                        <p className="font-medium text-green-600">ผลลัพธ์:</p>
                        <p className="text-muted-foreground">Agent ได้กำไรส่วนต่างเรท +49.9 บาท (เป็นกำไรส่วนตัว)</p>
                      </div>
                    </div>
                  </ExampleBox>

                  <ExampleBox title="ตัวอย่างยอดใหญ่ (100 บาท)" variant="success">
                    <div className="space-y-2 text-sm">
                      <p><strong>สถานการณ์:</strong> เรทลูก 85, คอมลูก 5% | เรทเรา 90, คอมเรา 4% | ถูก 100 บาท</p>
                      <div className="p-2 bg-muted/30 rounded text-xs space-y-1">
                        <p>payRateDiff = (85 - 90) × 100 = -500 → rateDiffTotal -= (-500) = +500</p>
                        <p>commRateDiff = (5 - 4) × 100 / 100 = 1 → rateDiffTotal -= 1 = +499</p>
                      </div>
                      <ResultRow label="rateDiffTotal สุดท้าย:" value="+499 บาท" highlight="success" />
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="loss-rate" className="space-y-4 mt-4">
                  <ExampleBox title="กรณี: ตั้งเรทสูงกว่า = ขาดทุน" variant="danger">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent ได้เรท 90, คอม 4% | ให้ Member เรท 95, คอม 6%</p>
                      <p className="text-xs text-muted-foreground">Member ถูกรางวัล 10 บาท</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">การคำนวณ rateDiffTotal:</p>
                        <div className="grid md:grid-cols-2 gap-2 text-xs">
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">payRateDiff:</p>
                            <p>= (95 - 90) × 10 = +50</p>
                            <p>rateDiffTotal -= (+50) → -50</p>
                          </div>
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">commRateDiff:</p>
                            <p>= (6 - 4) × 10 / 100 = 0.2</p>
                            <p>rateDiffTotal -= 0.2 → -50.2</p>
                          </div>
                        </div>
                        <p className="text-red-600 font-medium text-xs">rateDiffTotal = -50.2 (ขาดทุน)</p>
                      </div>

                      <div className="p-3 bg-red-500/10 rounded">
                        <p className="font-medium text-red-600">ผลลัพธ์:</p>
                        <p className="text-muted-foreground">Agent ขาดทุนส่วนต่างเรท -50.2 บาท</p>
                        <p className="text-xs text-muted-foreground">(ต้องส่งหัวสายมากขึ้น 50.2 บาท)</p>
                      </div>
                    </div>
                  </ExampleBox>

                  <ExampleBox title="ตัวอย่างยอดใหญ่ (100 บาท)" variant="danger">
                    <div className="space-y-2 text-sm">
                      <p><strong>สถานการณ์:</strong> เรทลูก 95, คอมลูก 6% | เรทเรา 90, คอมเรา 4% | ถูก 100 บาท</p>
                      <div className="p-2 bg-muted/30 rounded text-xs space-y-1">
                        <p>payRateDiff = (95 - 90) × 100 = +500 → rateDiffTotal -= 500 = -500</p>
                        <p>commRateDiff = (6 - 4) × 100 / 100 = 2 → rateDiffTotal -= 2 = -502</p>
                      </div>
                      <ResultRow label="rateDiffTotal สุดท้าย:" value="-502 บาท" highlight="danger" />
                      <p className="text-muted-foreground text-xs">
                        <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                        ยิ่งถูกมาก ยิ่งขาดทุนมาก! ต้องระวังการตั้งเรท/คอมสูงกว่าที่ได้
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>

                <TabsContent value="same-rate" className="space-y-4 mt-4">
                  <ExampleBox title="กรณี: ตั้งเรทเท่ากัน = ไม่มีส่วนต่าง" variant="default">
                    <div className="space-y-3 text-sm">
                      <p><strong>สถานการณ์:</strong> Agent ได้เรท 2 ตัวบน = 90 | ตั้งให้ Member = 90</p>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <ResultRow label="เรทที่ Agent ได้:" value="90 บาท/บาท" />
                        <ResultRow label="เรทที่ให้ Member:" value="90 บาท/บาท" />
                        <Separator />
                        <ResultRow label="ส่วนต่าง:" value="0 บาท/บาท" highlight="neutral" />
                      </div>

                      <p className="text-muted-foreground p-2 bg-muted/50 rounded">
                        <MinusCircle className="h-4 w-4 inline text-muted-foreground mr-1" />
                        ไม่มีกำไร/ขาดทุนจากส่วนต่างเรท กำไร-ขาดทุนมาจากระบบหุ้นอย่างเดียว
                      </p>
                    </div>
                  </ExampleBox>
                </TabsContent>
              </Tabs>

              <ExampleBox title="ตัวอย่างครบวงจร: คอม + หุ้น + ส่วนต่างเรท" variant="warning">
                <div className="space-y-4 text-sm">
                  <p className="font-medium">สถานการณ์จำลองครบทุกองค์ประกอบ:</p>
                  <div className="p-3 bg-muted/50 rounded">
                    <ul className="space-y-1">
                      <li>- Agent หุ้น 60% | ได้เรท 90 | ตั้งให้ Member เรท 85</li>
                      <li>- ได้คอม 4% จากหัวสาย | ให้คอม 5% แก่ Member</li>
                      <li>- Member แทงเลข 25 จำนวน 100 บาท</li>
                      <li>- <strong>เลข 25 ออก! → ถูกรางวัล</strong></li>
                    </ul>
                  </div>

                  <div className="p-3 bg-background/50 rounded space-y-2">
                    <p className="font-medium">ขั้นตอน 1: รับแทง</p>
                    <ResultRow label="Member จ่าย:" value="100 บาท" />
                    <ResultRow label="คอมคืน Member (5%):" value="5 บาท" highlight="success" />
                    <ResultRow label="Agent ถือเงิน:" value="95 บาท" highlight="neutral" />
                  </div>

                  <div className="p-3 bg-red-500/10 rounded space-y-2">
                    <p className="font-medium text-red-600">ขั้นตอน 2: ออกผล - ถูกรางวัล</p>
                    <ResultRow label="จ่าย Member (100 × 85):" value="8,500 บาท" highlight="danger" />
                    <p className="text-xs text-muted-foreground">(ใช้ยอดแทงเดิม 100 ไม่หักคอม)</p>
                    <Separator />
                    <ResultRow label="ยอดสุทธิ์:" value="100 - 5 - 8,500 = -8,405 บาท" highlight="danger" />
                  </div>

                  <div className="p-3 bg-background/50 rounded space-y-2">
                    <p className="font-medium text-xs mb-2">ขั้นตอน 3: คำนวณส่วนต่างเรท (ตาม storage.ts)</p>
                    <div className="grid md:grid-cols-2 gap-3">
                      <div className="p-2 bg-muted/30 rounded text-xs">
                        <p className="font-medium mb-1">ส่วนต่างเรทจ่าย:</p>
                        <p>payRateDiff = (85 - 90) × 100 = -500</p>
                        <p>rateDiffTotal -= (-500) → +500</p>
                        <p className="text-green-600">= กำไร +500</p>
                      </div>
                      <div className="p-2 bg-muted/30 rounded text-xs">
                        <p className="font-medium mb-1">ส่วนต่างเรทคอม:</p>
                        <p>commRateDiff = (5 - 4) × 100 / 100 = 1</p>
                        <p>rateDiffTotal -= 1 → +499</p>
                        <p className="text-red-600">ลดกำไร -1</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      rateDiffTotal สุดท้าย = +499 (กำไรจากส่วนต่างเรท)
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="p-3 bg-background/50 rounded">
                      <p className="font-medium mb-2 text-xs">ขาดทุนจากหุ้น (60%)</p>
                      <p className="text-xs text-muted-foreground">8,405 × 60%</p>
                      <p className="font-medium text-red-600">-5,043 บาท</p>
                    </div>
                    <div className="p-3 bg-green-500/10 rounded">
                      <p className="font-medium mb-2 text-xs">กำไรส่วนต่างเรท (ของตัวเอง)</p>
                      <p className="text-xs text-muted-foreground">rateDiffTotal</p>
                      <p className="font-medium text-green-600">+499 บาท</p>
                    </div>
                  </div>

                  <div className="p-3 bg-muted/50 rounded">
                    <p className="font-medium mb-2">สรุปผล Agent:</p>
                    <div className="space-y-1">
                      <ResultRow label="ขาดทุนจากหุ้น (60%):" value="-5,043 บาท" highlight="danger" />
                      <ResultRow label="กำไรส่วนต่างเรท:" value="+499 บาท" highlight="success" />
                      <Separator />
                      <ResultRow label="ผลสุทธิ์ Agent:" value="-4,544 บาท" highlight="danger" />
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      ส่วนต่างเรท +499 ลดยอดส่งหัวสาย (ไม่ต้องแบ่ง)
                    </p>
                  </div>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-primary" />
                สูตรคำนวณที่ใช้จริงในระบบ
              </CardTitle>
              <CardDescription>
                สูตรทั้งหมดที่ระบบใช้คำนวณ พร้อมอ้างอิงตำแหน่งในโค้ด
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ExampleBox title="สูตรหลัก" variant="default">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">1</Badge>
                      ค่าคอมมิชชั่น
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      ค่าคอม = ยอดแทง × %คอม
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1246</p>
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">2</Badge>
                      ยอดถูกรางวัล
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      รางวัล = ยอดแทงเดิม × เรท
                    </code>
                    <p className="text-xs text-amber-600">ใช้ยอดเดิม ไม่หักคอม! (routes.ts:857)</p>
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">3</Badge>
                      ยอดสุทธิ์
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      ยอดสุทธิ์ = ยอดแทง - คอม - รางวัล
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1817</p>
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">4</Badge>
                      เก็บจากลูกสาย
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      เก็บ = ยอดสุทธิ์ × (100 - %หุ้นลูก)
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1836</p>
                  </div>
                </div>
              </ExampleBox>

              <ExampleBox title="สูตรส่วนต่างเรท" variant="default">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">5</Badge>
                      ส่วนต่างเรทคอม
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      = (คอมลูก - คอมเรา) × ยอดแทง / 100
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1785</p>
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">6</Badge>
                      ส่วนต่างเรทจ่าย (ถูกรางวัล)
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      = (เรทลูก - เรทเรา) × ยอดแทง
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1808</p>
                  </div>
                </div>

                <div className="p-3 bg-amber-500/10 rounded mt-4">
                  <p className="text-sm">
                    <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                    <strong>หลักการ:</strong> บวก = กำไร (ตั้งต่ำกว่าที่ได้) | ลบ = ขาดทุน (ตั้งสูงกว่าที่ได้)
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    ส่วนต่างเรทเป็นกำไร/ขาดทุนส่วนตัว ไม่ต้องแบ่งหุ้นให้หัวสาย
                  </p>
                </div>
              </ExampleBox>

              <ExampleBox title="สูตร Overflow (เพดาน)" variant="default">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">7</Badge>
                      คำนวณ Overflow
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      รับได้ = min(เพดาน - ใช้ไป, ยอดเหลือ)
                    </code>
                    <p className="text-xs text-muted-foreground">storage.ts:1143</p>
                  </div>

                  <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">8</Badge>
                      ส่งต่อหัวสาย
                    </p>
                    <code className="text-sm bg-background px-2 py-1 rounded block">
                      Overflow = ยอดแทง - ยอดที่รับได้
                    </code>
                    <p className="text-xs text-muted-foreground">ไหลขึ้นหัวสายจนถึง Admin</p>
                  </div>
                </div>
              </ExampleBox>

              <ExampleBox title="สูตรส่งหัวสาย" variant="default">
                <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                  <p className="font-medium flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">9</Badge>
                    ยอดส่งหัวสาย
                  </p>
                  <code className="text-sm bg-background px-2 py-1 rounded block">
                    ส่งหัวสาย = ยอดสุทธิ์ × (100 - %หุ้นเรา) - ส่วนต่างเรท
                  </code>
                  <p className="text-xs text-muted-foreground">storage.ts:1847</p>
                  <p className="text-xs text-amber-600 mt-1">
                    ส่วนต่างเรทหักออกจากยอดส่ง (บวก=ส่งน้อยลง, ลบ=ส่งมากขึ้น)
                  </p>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Full Flow: การไหลของเงินครบวงจร
              </CardTitle>
              <CardDescription>
                แสดงขั้นตอนการทำงานตั้งแต่รับแทงจนถึงสรุปยอด
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ExampleBox title="ตัวอย่างครบวงจร: 3 ระดับสาย" variant="default">
                <div className="space-y-4 text-sm">
                  <div className="p-3 bg-muted/50 rounded">
                    <p className="font-medium mb-2">โครงสร้างสาย:</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline">Admin</Badge>
                      <span>→</span>
                      <Badge variant="outline">Superagent (หุ้น 80%)</Badge>
                      <span>→</span>
                      <Badge variant="outline">Agent (หุ้น 60%)</Badge>
                      <span>→</span>
                      <Badge variant="outline">Member</Badge>
                    </div>
                    <div className="mt-3 grid md:grid-cols-2 gap-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Agent ตั้งค่าให้ Member:</p>
                        <p>- เรท 2 ตัวบน: 85 | คอม: 5%</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Superagent ตั้งค่าให้ Agent:</p>
                        <p>- เรท 2 ตัวบน: 90 | คอม: 4%</p>
                      </div>
                    </div>
                  </div>

                  <Tabs defaultValue="flow-profit" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="flow-profit" data-testid="tab-flow-profit">กำไร (ไม่ถูก)</TabsTrigger>
                      <TabsTrigger value="flow-loss" data-testid="tab-flow-loss">ขาดทุน (ถูก)</TabsTrigger>
                    </TabsList>

                    <TabsContent value="flow-profit" className="mt-4 space-y-4">
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium">Member แทง 100 บาท | ไม่ถูกรางวัล</p>
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 1: รับแทง</p>
                        <ResultRow label="Member จ่าย:" value="100 บาท" />
                        <ResultRow label="คอมคืน (5%):" value="-5 บาท" highlight="success" />
                        <ResultRow label="Agent ถือ:" value="95 บาท" highlight="neutral" />
                      </div>

                      <div className="p-3 bg-green-500/10 rounded space-y-2">
                        <p className="font-medium text-green-600 text-xs">ขั้นตอน 2: ออกผล - ไม่ถูก</p>
                        <ResultRow label="netTotal:" value="100 - 5 - 0 = 95 บาท (กำไร)" highlight="success" />
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 3: rateDiffTotal (ไม่ถูก = เฉพาะคอม)</p>
                        <div className="text-xs p-2 bg-muted/30 rounded">
                          <p>commRateDiff = (5 - 4) × 100 / 100 = 1</p>
                          <p>rateDiffTotal -= 1 → <span className="text-red-600">-1</span> (ขาดทุนจากคอมสูง)</p>
                        </div>
                        <p className="text-xs text-muted-foreground">(ไม่มี payRateDiff เพราะไม่ถูกรางวัล)</p>
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 4: payToUpline</p>
                        <div className="text-xs">
                          <p>= 95 × 40% - (-1) = 38 + 1 = 39 (ส่งมากขึ้น 1)</p>
                        </div>
                      </div>

                      <div className="grid md:grid-cols-3 gap-3">
                        <div className="p-3 bg-green-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Agent (หุ้น 60%)</p>
                          <p className="text-xs text-muted-foreground">กำไร: 95 × 60%</p>
                          <p className="font-medium text-green-600">+57 บาท</p>
                          <p className="text-xs text-muted-foreground">rateDiffTotal</p>
                          <p className="text-xs text-red-600">-1 บาท</p>
                          <Separator className="my-1" />
                          <p className="text-xs font-medium">สุทธิ: +56 บาท</p>
                        </div>
                        <div className="p-3 bg-green-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Superagent (collectFromDownline)</p>
                          <p className="text-xs text-muted-foreground">netTotal × 40%</p>
                          <p className="font-medium text-green-600">+38 บาท</p>
                          <p className="text-xs text-muted-foreground">เก็บหุ้น 80%</p>
                          <p className="text-xs text-green-600">+30.4 บาท</p>
                        </div>
                        <div className="p-3 bg-green-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Admin (20% จาก Superagent)</p>
                          <p className="text-xs text-muted-foreground">38 × 20%</p>
                          <p className="font-medium text-green-600">+7.6 บาท</p>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="flow-loss" className="mt-4 space-y-4">
                      <div className="p-3 bg-background/50 rounded">
                        <p className="font-medium">Member แทง 100 บาท | ถูกรางวัล!</p>
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 1: รับแทง</p>
                        <ResultRow label="Member จ่าย:" value="100 บาท" />
                        <ResultRow label="คอมคืน (5%):" value="-5 บาท" highlight="success" />
                        <ResultRow label="Agent ถือ:" value="95 บาท" highlight="neutral" />
                      </div>

                      <div className="p-3 bg-red-500/10 rounded space-y-2">
                        <p className="font-medium text-red-600 text-xs">ขั้นตอน 2: ออกผล - ถูก!</p>
                        <ResultRow label="จ่าย Member (100 × 85):" value="8,500 บาท" highlight="danger" />
                        <p className="text-xs text-muted-foreground">(ใช้ยอดเดิม 100 ไม่หักคอม)</p>
                        <ResultRow label="netTotal:" value="100 - 5 - 8,500 = -8,405 บาท" highlight="danger" />
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 3: คำนวณ rateDiffTotal (storage.ts:1785-1809)</p>
                        <div className="grid md:grid-cols-2 gap-2 text-xs">
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">payRateDiff (line 1808):</p>
                            <p>= (childPay - viewerPay) × amount</p>
                            <p>= (85 - 90) × 100 = -500</p>
                          </div>
                          <div className="p-2 bg-muted/30 rounded">
                            <p className="font-medium">commRateDiff (line 1785):</p>
                            <p>= (childComm - viewerComm) × amt / 100</p>
                            <p>= (5 - 4) × 100 / 100 = 1</p>
                          </div>
                        </div>
                        <div className="p-2 bg-green-500/10 rounded text-xs">
                          <p className="font-medium">rateDiffTotal (line 1786, 1809):</p>
                          <p>rateDiffTotal -= payRateDiff → 0 - (-500) = +500</p>
                          <p>rateDiffTotal -= commRateDiff → 500 - 1 = <span className="text-green-600 font-bold">+499</span></p>
                        </div>
                      </div>

                      <div className="p-3 bg-background/50 rounded space-y-2">
                        <p className="font-medium text-xs">ขั้นตอน 4: คำนวณ payToUpline (storage.ts:1845-1847)</p>
                        <div className="text-xs space-y-1">
                          <p>basePayToUpline = netTotal × (100 - myShare)%</p>
                          <p>= -8,405 × (100 - 60)% = -3,362</p>
                          <p className="font-medium">payToUpline = basePayToUpline - rateDiffTotal</p>
                          <p>= -3,362 - 499 = <span className="text-green-600">-3,861</span> (ส่งน้อยลง 499)</p>
                        </div>
                      </div>

                      <div className="grid md:grid-cols-3 gap-3">
                        <div className="p-3 bg-red-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Agent (หุ้น 60%)</p>
                          <p className="text-xs text-muted-foreground">ขาดทุน: 8,405 × 60%</p>
                          <p className="font-medium text-red-600">-5,043 บาท</p>
                          <p className="text-xs text-muted-foreground">+ rateDiffTotal</p>
                          <p className="text-xs text-green-600">+499 บาท</p>
                          <Separator className="my-1" />
                          <p className="text-xs font-medium">สุทธิ: -4,544 บาท</p>
                        </div>
                        <div className="p-3 bg-red-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Superagent (collectFromDownline)</p>
                          <p className="text-xs text-muted-foreground">netTotal × 40%</p>
                          <p className="font-medium text-red-600">-3,362 บาท</p>
                          <p className="text-xs text-muted-foreground">เก็บหุ้น 80%</p>
                          <p className="text-xs text-red-600">-2,689.6 บาท</p>
                        </div>
                        <div className="p-3 bg-red-500/10 rounded">
                          <p className="font-medium text-xs mb-1">Admin (20% จาก Superagent)</p>
                          <p className="text-xs text-muted-foreground">3,362 × 20%</p>
                          <p className="font-medium text-red-600">-672.4 บาท</p>
                        </div>
                      </div>

                      <div className="p-3 bg-amber-500/10 rounded">
                        <p className="text-sm">
                          <AlertTriangle className="h-4 w-4 inline text-amber-500 mr-1" />
                          <strong>สังเกต:</strong> rateDiffTotal +499 ลดยอดส่งหัวสาย (เป็นกำไรส่วนตัว Agent)
                        </p>
                      </div>
                    </TabsContent>
                  </Tabs>
                </div>
              </ExampleBox>

              <ExampleBox title="สูตรการคำนวณใน storage.ts" variant="default">
                <div className="space-y-3 text-sm">
                  <div className="p-3 bg-muted/50 rounded space-y-2">
                    <p className="font-medium mb-2">สูตรหลักในระบบ (line 1831-1847)</p>
                    <div className="space-y-2 text-xs">
                      <div className="p-2 bg-background/50 rounded">
                        <p className="font-medium">collectFromDownline</p>
                        <code>= netTotal × (100 - childShare)%</code>
                        <p className="text-muted-foreground">เรียกเก็บจากลูกสาย (ไม่รวม rateDiff)</p>
                      </div>
                      <div className="p-2 bg-background/50 rounded">
                        <p className="font-medium">payToUpline</p>
                        <code>= netTotal × (100 - myShare)% - rateDiffTotal</code>
                        <p className="text-muted-foreground">ส่งให้หัวสาย (หัก rateDiff ออก)</p>
                      </div>
                      <div className="p-2 bg-background/50 rounded">
                        <p className="font-medium">rateDiffTotal</p>
                        <code>= -payRateDiff - commRateDiff</code>
                        <p className="text-muted-foreground">บวก=กำไร(ส่งน้อย) ลบ=ขาดทุน(ส่งมาก)</p>
                      </div>
                    </div>
                  </div>
                </div>
              </ExampleBox>

              <ExampleBox title="สรุปหลักการสำคัญ" variant="default">
                <div className="space-y-3 text-sm">
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="p-3 bg-muted/50 rounded space-y-2">
                      <p className="font-medium">การไหลของ Overflow</p>
                      <p className="text-xs text-muted-foreground">
                        Member → Agent → Superagent → Admin
                      </p>
                      <p className="text-xs">ไหลขึ้นทางเดียว ไม่ย้อนกลับ</p>
                    </div>
                    <div className="p-3 bg-muted/50 rounded space-y-2">
                      <p className="font-medium">การแบ่งหุ้น</p>
                      <p className="text-xs text-muted-foreground">
                        แบ่งตาม % หุ้นที่ตั้งไว้
                      </p>
                      <p className="text-xs">กำไร/ขาดทุนไหลขึ้นตามหุ้น</p>
                    </div>
                    <div className="p-3 bg-muted/50 rounded space-y-2">
                      <p className="font-medium">ส่วนต่างเรท (rateDiffTotal)</p>
                      <p className="text-xs text-muted-foreground">
                        กำไร/ขาดทุนส่วนตัว
                      </p>
                      <p className="text-xs">หักจากยอดส่งหัวสาย ไม่แบ่ง</p>
                    </div>
                    <div className="p-3 bg-muted/50 rounded space-y-2">
                      <p className="font-medium">Independent Superagent</p>
                      <p className="text-xs text-muted-foreground">
                        แยกการเงินจาก Admin
                      </p>
                      <p className="text-xs">Overflow หยุดที่ Superagent อิสระ</p>
                    </div>
                  </div>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-primary" />
                ประเภทหวยและอัตราจ่าย
              </CardTitle>
              <CardDescription>
                ประเภทการแทงหวยที่ระบบรองรับ
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { type: "3 ตัวบน", digits: 3, example: "000-999", rate: "500-900" },
                  { type: "3 ตัวโต๊ด", digits: 3, example: "สลับได้", rate: "100-150" },
                  { type: "2 ตัวบน", digits: 2, example: "00-99", rate: "80-95" },
                  { type: "2 ตัวล่าง", digits: 2, example: "00-99", rate: "80-95" },
                  { type: "วิ่งบน", digits: 1, example: "0-9", rate: "3-4" },
                  { type: "วิ่งล่าง", digits: 1, example: "0-9", rate: "3-4" },
                ].map((bet) => (
                  <div key={bet.type} className="p-3 rounded-lg bg-muted/50">
                    <p className="font-medium">{bet.type}</p>
                    <p className="text-sm text-muted-foreground">
                      {bet.digits} หลัก ({bet.example})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      อัตราจ่ายประมาณ: {bet.rate}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                เมนูทั้งหมดในระบบ
              </CardTitle>
              <CardDescription>
                รายละเอียดและวิธีใช้งานแต่ละเมนู
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="dashboard">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-primary" />
                      <span>แดชบอร์ด (Dashboard)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ภาพรวมสถิติและ Quick Actions</p>
                      <p className="text-sm text-muted-foreground">
                        แสดงยอดสมาชิก, ยอดแทงวันนี้, กำไร/ขาดทุน พร้อม Quick links ไปยังเมนูที่ใช้บ่อย
                        ข้อมูลแตกต่างตามระดับผู้ใช้ (Admin เห็นมากกว่า Member)
                      </p>
                      <Badge>ทุกระดับ</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="members">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" />
                      <span>จัดการสมาชิก (Members)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> จัดการสมาชิกในสายงาน</p>
                      <p className="text-sm text-muted-foreground">
                        เพิ่ม/แก้ไข/ลบ สมาชิก, ตั้งค่าเครดิต, หุ้น%, คอมมิชชั่น, เรทจ่าย,
                        ตั้งค่า Independent Super และ Collect Overflow
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        <strong>กฎสำคัญ:</strong>
                        <ul className="list-disc list-inside">
                          <li>ไม่สามารถตั้งหุ้น% ให้ลูกสายมากกว่าที่ตัวเองมี</li>
                          <li>ไม่สามารถให้เครดิตเกินกว่าที่ตัวเองมี (ยกเว้น Admin)</li>
                        </ul>
                      </div>
                      <Badge className="bg-yellow-500 text-black">Agent ขึ้นไป</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="lotteries">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-primary" />
                      <span>จัดการหวย (Lotteries)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> สร้างและจัดการกลุ่มหวย/หวย</p>
                      <p className="text-sm text-muted-foreground">
                        สร้างกลุ่มหวย (เช่น หวยเวียดนาม, หุ้นต่างประเทศ), สร้างหวยใหม่พร้อมตั้งเวลาปิด/ออกผล,
                        ตั้งตารางเปิดรับ (รายสัปดาห์/รายเดือน), ตั้งค่า Advance Days (เปิดรับล่วงหน้า)
                      </p>
                      <Badge className="bg-red-500">Admin เท่านั้น</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="today-lotteries">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-primary" />
                      <span>หวยวันนี้ (Today's Lotteries)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> จัดการหวยที่เปิดรับวันนี้</p>
                      <p className="text-sm text-muted-foreground">
                        แสดง Countdown เวลาปิดรับ, กรอกผลหวย (ต้องใส่ Round Key),
                        จัดการเลขอั้น (Blocked Numbers), เปิด/ปิดรอบหวย
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        <strong>Round Key:</strong> รหัสยืนยันการกรอกผล ป้องกันการกรอกผิดรอบ
                      </div>
                      <Badge className="bg-purple-500">Super ขึ้นไป</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="betting">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>แทงหวย (Betting)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> หน้าแทงหวยสำหรับ Member</p>
                      <p className="text-sm text-muted-foreground">
                        เลือกหวยและงวด, กรอกเลข ยอดแทง ตามประเภท (2 ตัวบน/ล่าง, 3 ตัวบน, โต๊ด, วิ่งบน/ล่าง),
                        แสดงเลขอั้นแบบ Real-time (WebSocket), เครื่องมือสร้างเลขอัตโนมัติ (กลับเลข, รูด, 19 ประตู)
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        <strong>Blocked Numbers:</strong> แสดงผ่าน WebSocket ความล่าช้า 0-1 วินาที
                      </div>
                      <Badge className="bg-gray-500">Member เท่านั้น</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="bet-history">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>ประวัติการแทง (Bet History)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ดูประวัติบิลที่แทงไปแล้ว</p>
                      <p className="text-sm text-muted-foreground">
                        กรองตามวันที่, หวย, สถานะ, ดูรายละเอียดบิล, ยกเลิกบิลได้ก่อนหวยปิดรับ
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        <strong>สถานะ:</strong> รอผล / ถูกรางวัล / ไม่ถูก / ยกเลิก
                      </div>
                      <Badge>ทุกระดับ</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="lottery-results">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-primary" />
                      <span>ผลหวย (Lottery Results)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ดูผลหวยวันนี้</p>
                      <p className="text-sm text-muted-foreground">
                        แสดงผลหวยทั้งหมดที่ออกวันนี้, จัดกลุ่มตามกลุ่มหวย, แสดงเวลาออกผล
                      </p>
                      <Badge>ทุกระดับ</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="reports">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-primary" />
                      <span>รายงาน (Reports)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> สรุปยอดกำไร/ขาดทุนสายงาน</p>
                      <p className="text-sm text-muted-foreground">
                        เลือกช่วงวันที่ (วันนี้/สัปดาห์นี้/เดือนนี้/กำหนดเอง), แสดงยอดแทง, คอม, รางวัล, กำไร/ขาดทุน,
                        แสดงยอดเก็บจากลูกสาย/ส่งหัวสาย, ดู Rate Difference (ส่วนต่างเรท)
                      </p>
                      <Badge className="bg-yellow-500 text-black">Agent ขึ้นไป</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="credits">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      <span>จัดการเครดิต (Credits)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> เติม/ถอน เครดิตสมาชิก</p>
                      <p className="text-sm text-muted-foreground">
                        เพิ่มเครดิตให้ลูกสาย, ถอนเครดิตจากลูกสาย, ดูประวัติ Transaction
                      </p>
                      <Badge className="bg-yellow-500 text-black">Agent ขึ้นไป</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="risk">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-primary" />
                      <span>จัดการความเสี่ยง (Risk Management)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ตั้งค่าเพดานรับสู้</p>
                      <p className="text-sm text-muted-foreground">
                        ตั้งเพดานรับสู้ตามประเภทหวย (maxTop2, maxBottom2, maxTop3), ตั้งเพดานรายเลข (Number Limits), อั้นเลข (Blocked Numbers)
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        <strong>กฎเพดาน:</strong>
                        <ul className="list-disc list-inside">
                          <li><code>null/ว่าง</code> = ไม่จำกัด</li>
                          <li><code>0</code> = ปิดรับทั้งหมด</li>
                          <li><code>&gt;0</code> = เพดานสูงสุดที่รับได้</li>
                        </ul>
                      </div>
                      <Badge className="bg-yellow-500 text-black">Agent ขึ้นไป</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="admin-bills">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>บิลทั้งหมด (Admin Bills)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ดูบิลทั้งระบบ</p>
                      <p className="text-sm text-muted-foreground">
                        ดูบิลทั้งหมดของทุกสมาชิก, กรองตามวันที่, หวย, สถานะ
                      </p>
                      <Badge className="bg-red-500">Admin เท่านั้น</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="announcements">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-primary" />
                      <span>ประกาศ (Announcements)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> จัดการประกาศระบบ</p>
                      <p className="text-sm text-muted-foreground">
                        สร้างประกาศใหม่ (Popup/Banner), ตั้งวันหมดอายุ, เปิด/ปิดประกาศ
                      </p>
                      <Badge className="bg-red-500">Admin เท่านั้น</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="site-settings">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-primary" />
                      <span>ตั้งค่าเว็บ (Site Settings)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> ปรับแต่ง Branding</p>
                      <p className="text-sm text-muted-foreground">
                        เปลี่ยนชื่อเว็บ (รองรับ HTML), เปลี่ยนฟอนต์ (Google Fonts), เปลี่ยนสีหลัก
                      </p>
                      <Badge className="bg-red-500">Admin เท่านั้น</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="change-password">
                  <AccordionTrigger>
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-primary" />
                      <span>เปลี่ยนรหัสผ่าน (Change Password)</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 p-3 bg-muted/30 rounded">
                      <p><strong>วัตถุประสงค์:</strong> เปลี่ยนรหัสผ่านตัวเอง</p>
                      <p className="text-sm text-muted-foreground">
                        กรอกรหัสผ่านเก่า และรหัสผ่านใหม่
                      </p>
                      <Badge>ทุกระดับ</Badge>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-primary" />
                สูตร Settlement (อัพเดทล่าสุด)
              </CardTitle>
              <CardDescription>
                การคำนวณยอดเก็บจากลูกสาย และส่งหัวสาย รวม Overflow
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ExampleBox title="สูตร collectFromDownline (เก็บจากลูกสาย)">
                <FormulaBox formula="collectFromDownline = (childNetTotal × (100 - childShare)%) + viewerNetTotal + rateDiff" />
                <div className="text-sm space-y-1 mt-3">
                  <p><strong>childNetTotal</strong> = ยอดที่ลูกสายตรงรับสู้จริง (amount - commission - win)</p>
                  <p><strong>viewerNetTotal</strong> = ยอด overflow ที่ viewer รับ (หลังหักคอม/รางวัล)</p>
                  <p><strong>rateDiff</strong> = ส่วนต่างเรท (ค่าลบ = ขาดทุน, ค่าบวก = กำไร)</p>
                </div>
              </ExampleBox>

              <ExampleBox title="สูตร payToUpline (ส่งหัวสาย)">
                <FormulaBox formula="payToUpline = uplineNetTotal + (viewerNetTotal × (100 - viewerShare)%)" />
                <div className="text-sm space-y-1 mt-3">
                  <p><strong>uplineNetTotal</strong> = ยอด overflow ที่ส่งไป upline (หลังหักคอม/รางวัล)</p>
                  <p><strong>viewerNetTotal</strong> = ยอดที่ viewer รับสู้</p>
                  <p><strong>viewerShare</strong> = หุ้น% ของ viewer</p>
                </div>
              </ExampleBox>

              <ExampleBox title="ตัวอย่าง: Overflow ข้ามระดับ" variant="warning">
                <div className="space-y-3 text-sm">
                  <p><strong>สถานการณ์:</strong> Member แทง 300, Agent ceiling 100, overflow 200 ไป Super (Agent หุ้น 50%)</p>

                  <div className="space-y-2 p-3 bg-background/50 rounded">
                    <p className="font-medium">Agent ดู Member:</p>
                    <ResultRow label="collectFromDownline:" value="285 บาท (ยอดสุทธิ์ทั้งหมด)" />
                    <ResultRow label="payToUpline:" value="190 (overflow) + 47.5 (share) = 237.5" highlight="danger" />
                  </div>

                  <div className="space-y-2 p-3 bg-background/50 rounded">
                    <p className="font-medium">Super ดู Agent:</p>
                    <ResultRow label="directChildNetTotal:" value="95 (Agent รับ 100 - คอม 5)" />
                    <ResultRow label="viewerNetTotal:" value="190 (Super รับ 200 - คอม 10)" />
                    <ResultRow label="collectFromDownline:" value="(95 × 50%) + 190 = 237.5" highlight="success" />
                  </div>

                  <div className="p-2 bg-green-500/20 rounded text-center">
                    <CheckCircle className="h-4 w-4 inline text-green-500 mr-1" />
                    <strong>ยอดตรงกัน!</strong> Agent payToUpline = Super collectFromDownline = 237.5
                  </div>
                </div>
              </ExampleBox>
            </CardContent>
          </Card>

        </div>

        <div className="mt-8 text-center">
          <Button size="lg" onClick={() => setLocation("/login")} data-testid="button-start-using">
            เริ่มต้นใช้งาน
          </Button>
        </div>
      </main>

      <footer className="border-t py-8 px-4 mt-12">
        <div className="container mx-auto flex flex-col items-center gap-3">
          <span
            className="text-xl font-bold"
            style={{ fontFamily: `'${fontFamily}', sans-serif`, color: primaryColor }}
          >
            {siteName}
          </span>
          <p className="text-muted-foreground text-sm">จัดการสายงานหวยครบวงจร</p>
        </div>
      </footer>
    </div>
  );
}
