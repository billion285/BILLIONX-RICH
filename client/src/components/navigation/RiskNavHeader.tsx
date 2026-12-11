import { Link, useLocation } from "wouter";
import { AlertTriangle, ShieldAlert, BarChart3 } from "lucide-react";

export function RiskNavHeader() {
  const [location] = useLocation();

  const tabs = [
    {
      title: "เพดานความเสี่ยง",
      url: "/risk",
      icon: ShieldAlert,
    },
    {
      title: "บล็อคเลข / เลขอั้น",
      url: "/blocked-numbers",
      icon: AlertTriangle,
    },
    {
      title: "ตรวจจับเลข",
      url: "/win-loss-note",
      icon: BarChart3,
    },
  ];

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none mb-4">
      <div className="inline-flex p-1.5 bg-muted dark:bg-muted/60 rounded-2xl border border-primary/30 shadow-xs gap-1.5">
        {tabs.map((tab) => {
          const isActive = location === tab.url;
          return (
            <Link key={tab.url} href={tab.url}>
              <button
                type="button"
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/25 border border-primary scale-[1.02] font-bold"
                    : "text-foreground hover:text-primary bg-background/80 hover:bg-primary/5 border border-primary/30 hover:border-primary shadow-2xs"
                }`}
              >
                <tab.icon className={`h-4 w-4 ${isActive ? "text-primary-foreground" : "text-primary/80"}`} />
                <span>{tab.title}</span>
              </button>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
