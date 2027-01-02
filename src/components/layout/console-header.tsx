"use client";

import { LanguageToggle } from "@/components/language/language-toggle";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useLocale } from "@/i18n/locale-provider";
import { bffPost } from "@/lib/bff-client";
import { CircleHelp, LogOut, Menu, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

type ConsoleHeaderProps = {
  title?: string;
  sidebar?: ReactNode;
  onOpenHelp?: () => void;
};

export function ConsoleHeader({
  title = "Console",
  sidebar,
  onOpenHelp,
}: ConsoleHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLocale();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setSidebarOpen(false);
  }

  async function handleLogout() {
    try {
      const { portal } = await bffPost<{ portal?: string | null }>("/api/auth/logout", {});
      toast.success(t.header.logoutSuccess);
      // Sans passer par YowAuth, « Connexion » rouvrirait aussitôt la même session.
      if (portal) window.location.assign(portal);
      else router.push("/");
    } catch {
      toast.error(t.header.logoutError);
    }
  }

  return (
    <header className="yypay:sticky yypay:top-0 yypay:z-40 yypay:border-b yypay:border-border yypay:bg-card/95 yypay:backdrop-blur">
      <div className="yypay:mx-auto yypay:flex yypay:h-16 yypay:max-w-6xl yypay:items-center yypay:justify-between yypay:gap-3 yypay:px-4 yypay:sm:px-6">
        <div className="yypay:flex yypay:min-w-0 yypay:items-center yypay:gap-1">
          {sidebar && (
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="yypay:shrink-0 yypay:lg:hidden"
                  aria-label={t.header.openNav}
                >
                  <Menu className="yypay:h-5 yypay:w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="yypay:w-72">
                <SheetHeader>
                  <SheetTitle>{t.header.navigationTitle}</SheetTitle>
                </SheetHeader>
                <div className="yypay:overflow-y-auto yypay:px-4 yypay:pb-6">
                  {sidebar}
                </div>
              </SheetContent>
            </Sheet>
          )}
          <Link
            href="/console"
            className="yypay:flex yypay:min-w-0 yypay:items-center yypay:gap-2"
          >
            <span className="yypay:flex yypay:h-8 yypay:w-8 yypay:shrink-0 yypay:items-center yypay:justify-center yypay:rounded-lg yypay:bg-primary yypay:text-primary-foreground">
              <Wallet className="yypay:h-4 yypay:w-4" />
            </span>
            <span className="yypay:truncate yypay:font-semibold yypay:text-foreground">
              YowYob Payment
            </span>
            <span className="yypay:hidden yypay:text-muted-foreground yypay:sm:inline">
              / {title}
            </span>
          </Link>
        </div>

        <div className="yypay:flex yypay:items-center yypay:gap-1 yypay:sm:gap-2">
          {onOpenHelp && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenHelp}
              aria-label={t.header.help}
            >
              <CircleHelp className="yypay:h-4 yypay:w-4" />
            </Button>
          )}
          <LanguageToggle />
          <ThemeToggle />
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label={t.header.logout}>
            <LogOut className="yypay:h-4 yypay:w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
