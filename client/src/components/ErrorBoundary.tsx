import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
    errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
        errorInfo: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error, errorInfo: null };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
        this.setState({ errorInfo });
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center p-4 bg-background">
                    <Card className="w-full max-w-md border-destructive/50">
                        <CardHeader className="text-destructive">
                            <CardTitle className="flex items-center gap-2">
                                <AlertCircle className="h-5 w-5" />
                                เกิดข้อผิดพลาด
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-muted-foreground">
                                ระบบเกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่
                            </p>

                            {this.state.error && (
                                <div className="p-3 bg-muted rounded-md text-xs font-mono break-all text-destructive">
                                    {this.state.error.toString()}
                                </div>
                            )}

                            <Button
                                onClick={() => window.location.reload()}
                                className="w-full"
                                variant="default"
                            >
                                <RotateCcw className="mr-2 h-4 w-4" />
                                รีโหลดหน้าเว็บ
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            );
        }

        return this.props.children;
    }
}
