import { Link, useLocation } from "wouter";
import { BarChart3, Clock, Receipt } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export function ReportsNavHeader() {
  const [location] = useLocation();
  const { user } = useAuth();
  const isMember = user?.level === "member";

  // Hide for members since they only have summary reports (no pending results or all bills)
  if (isMember) {
    return null;
  }

  const tabs = [
    {
      title: "รายงานสรุป",
      url: "/reports",
      icon: BarChart3,
    },
    {
      title: "รายการรอผล",
      url: "/pending-results",
      icon: Clock,
    },
    {
      title: "บิลทั้งหมด",
      url: "/all-bills",
      icon: Receipt,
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
