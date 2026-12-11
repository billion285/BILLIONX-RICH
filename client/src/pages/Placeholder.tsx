import { Card, CardContent } from "@/components/ui/card";
import { Construction, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function Placeholder() {
    const [, setLocation] = useLocation();

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 text-center">
            <Card className="max-w-md w-full border-dashed">
                <CardContent className="pt-10 pb-10 flex flex-col items-center gap-6">
                    <div className="p-4 rounded-full bg-primary/10 text-primary animate-pulse">
                        <Construction className="h-16 w-16" />
                    </div>

                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold tracking-tight">อยู่ระหว่างการพัฒนา</h2>
                        <p className="text-muted-foreground">
                            ขออภัย ฟีเจอร์นี้ยังไม่พร้อมใช้งานในขณะนี้
                            ทีมพัฒนาของเรากำลังเร่งดำเนินการเพื่อให้พร้อมใช้งานโดยเร็วที่สุด
                        </p>
                    </div>

                    <Button
                        variant="outline"
                        className="mt-4 gap-2"
                        onClick={() => setLocation("/")}
                    >
                        <ArrowLeft className="h-4 w-4" />
                        กลับหน้าหลัก
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
