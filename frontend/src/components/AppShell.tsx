import { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Calendar,
  Building2,
  Trophy,
  User,
  Settings,
  LogOut,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { BottomNav } from "@/components/BottomNav";
import { cn } from "@/lib/utils";
import { clearAuth } from "@/lib/auth";
import { toast } from "sonner";

interface AppShellProps {
  breadcrumb: string[];
  children: ReactNode;
  hero?: ReactNode;
}

export function AppShell({ breadcrumb, children, hero }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const role = localStorage.getItem("tce_user_role");
  const email = localStorage.getItem("tce_user_email") || "";
  const isAuthenticated = localStorage.getItem("tce_isAuthenticated") === "true";

  const dashboardPath =
    role === "organizer"
      ? "/organizer-dashboard"
      : role === "student"
      ? "/student-dashboard"
      : "/login";

  const sidebarItems = [
    { label: "Dashboard", path: dashboardPath, icon: LayoutDashboard },
    { label: "Events", path: "/events", icon: Calendar },
    { label: "Leaderboard", path: "/leaderboard", icon: Trophy },
    ...(role === "organizer" ? [] : [{ label: "Clubs", path: "/clubs", icon: Building2 }]),
    ...(isAuthenticated
      ? [
          { label: "Profile", path: "/profile", icon: User },
          { label: "Settings", path: "/settings", icon: Settings },
        ]
      : []),
  ];

  const handleLogout = () => {
    clearAuth();
    toast.success("Logged out successfully");
    navigate("/login");
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#f8fafc]">
      <Navbar breadcrumb={breadcrumb} />

      <div className="flex flex-1 min-h-0">
        {/* Left Sidebar Navbar (Desktop) */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white border-r border-border sticky top-16 h-[calc(100vh-4rem)]">
          <div className="px-5 pt-6 pb-3">
            <p className="text-xs font-bold tracking-[0.14em] text-primary uppercase">
              TCE Connect
            </p>
          </div>

          <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="Sidebar navigation">
            {sidebarItems.map((item) => {
              const active =
                item.path === dashboardPath
                  ? location.pathname === dashboardPath
                  : location.pathname.startsWith(item.path);
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={cn(
                    "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors text-left",
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-foreground/75 hover:bg-muted hover:text-foreground font-medium"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {isAuthenticated && (
            <div className="border-t border-border p-3 space-y-2">
              <div className="px-2 py-1">
                <p className="text-xs font-medium text-foreground truncate">{email}</p>
                <p className="text-[11px] text-muted-foreground capitalize">{role}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Workspace Area */}
        <main className="flex-1 min-w-0 pb-24 lg:pb-10">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {hero}
            {children}
          </div>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
