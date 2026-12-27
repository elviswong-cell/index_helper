"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  ListChecks,
  LogIn,
  LogOut,
  Receipt,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { watchAllRegistrations, watchAllTasks } from "@/lib/db";
import { needsDecision, type Registration, type Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

/**
 * Live count of applications waiting on the admin. Subscribed rather than
 * fetched so a new application shows up as a notice without a reload.
 *
 * Jobs are watched too, so the count only includes applications the admin can
 * actually act on: an application whose job was deleted (older ones were left
 * behind rather than cascaded) or cancelled is not something to decide, and
 * must not sit in the badge forever.
 */
function usePendingApplications(enabled: boolean): number {
  const [regs, setRegs] = useState<Registration[]>([]);
  const [tasks, setTasks] = useState<Map<string, Task>>(new Map());

  useEffect(() => {
    if (!enabled) {
      setRegs([]);
      setTasks(new Map());
      return;
    }
    // A denied listener must never break the header.
    const onError = (err: Error) => console.error(err);
    try {
      const stopRegs = watchAllRegistrations(setRegs, onError);
      const stopTasks = watchAllTasks(
        (list) => setTasks(new Map(list.map((task) => [task.id, task]))),
        onError,
      );
      return () => {
        stopRegs();
        stopTasks();
      };
    } catch (err) {
      console.error(err);
      return;
    }
  }, [enabled]);

  return useMemo(
    () =>
      regs.filter((reg) => {
        const task = tasks.get(reg.taskId);
        return !!task && task.status !== "cancelled" && needsDecision(reg);
      }).length,
    [regs, tasks],
  );
}

/** The current page's icon sits in a tilted orange block, as in INDEX 營運平台. */
function NavIcon({ icon: Icon, on }: { icon: LucideIcon; on: boolean }) {
  return on ? (
    <span
      aria-hidden
      className="grid h-9 w-9 shrink-0 -rotate-6 place-items-center rounded-lg border-2 border-ink bg-brand text-ink shadow-[0_2px_0_0_#000]"
    >
      <Icon size={24} strokeWidth={2.25} />
    </span>
  ) : (
    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center">
      <Icon size={26} strokeWidth={1.75} />
    </span>
  );
}

/** Ink frame around every page: sidebar on wide screens, icon tabs on phones. */
export function Shell({ children }: { children: ReactNode }) {
  const { user, signInWithGoogle, signOut, loading } = useAuth();
  const pathname = usePathname();
  const { lang, setLang, t } = useLang();
  const pending = usePendingApplications(!!user?.isAdmin);

  const NAV = [
    { href: "/", label: t("nav_home"), icon: ListChecks, auth: true },
    { href: "/my-registrations", label: t("nav_my_registrations"), icon: CalendarCheck, auth: true },
    { href: "/invoices", label: t("nav_invoices"), icon: Receipt, auth: true },
    { href: "/settings", label: t("nav_settings"), icon: Settings, auth: true },
    { href: "/admin", label: t("nav_admin"), icon: ShieldCheck, admin: true, badge: pending },
  ];

  const items = NAV.filter((n) => (!n.auth || user) && (!n.admin || user?.isAdmin));
  const isOn = (href: string) =>
    href === "/"
      ? pathname === "/" || pathname.startsWith("/tasks/")
      : pathname === href || pathname.startsWith(href + "/");
  const badge = (n?: number) =>
    n ? (
      <span
        title={`${n} ${t("pending_applications")}`}
        className="rounded-full bg-brand px-1.5 text-xs font-bold leading-5 text-ink"
      >
        {n}
      </span>
    ) : null;

  const langSwitch = (
    <div className="flex items-center rounded-lg border border-white/25 p-0.5 text-xs font-bold">
      {(["en", "zh"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={cn(
            "min-h-[36px] min-w-[36px] rounded-md px-2 transition-colors",
            lang === l ? "bg-white text-ink" : "text-white/70 hover:text-white",
          )}
        >
          {l === "en" ? "EN" : "中"}
        </button>
      ))}
    </div>
  );

  const account = loading ? (
    <div className="h-9 w-20 animate-pulse rounded-lg bg-white/10" />
  ) : user ? (
    <div className="flex items-center gap-1.5 text-white">
      <div className="hidden flex-col items-end leading-tight sm:flex">
        <span className="text-sm font-bold">{user.displayName ?? user.email}</span>
        {user.isAdmin && <span className="text-[11px] text-brand">{t("admin_badge")}</span>}
      </div>
      <button
        onClick={() => signOut()}
        aria-label={t("logout")}
        title={t("logout")}
        className="grid h-11 w-11 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
      >
        <LogOut size={19} aria-hidden />
      </button>
    </div>
  ) : (
    <Button size="sm" onClick={() => signInWithGoogle()} className="gap-1.5">
      <LogIn className="h-4 w-4" />
      <span className="hidden sm:inline">{t("google_login")}</span>
      <span className="sm:hidden">{lang === "zh" ? "登入" : "Sign in"}</span>
    </Button>
  );

  return (
    <div className="min-h-screen bg-ink">
      <header className="flex items-center gap-2 px-4 pb-2 pt-3 lg:gap-5 lg:px-6 lg:pb-5 lg:pt-6">
        <Link href="/" className="mr-auto flex min-w-0 items-center" aria-label="INDEX Academy">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/index-logo-white.png"
            alt=""
            width={1543}
            height={183}
            className="h-auto w-[150px] sm:w-[260px] lg:w-[420px]"
          />
        </Link>
        {langSwitch}
        {account}
      </header>

      <div className="lg:flex">
        <aside className="sticky top-0 hidden h-screen w-[216px] shrink-0 px-3 pt-6 lg:block">
          <nav className="flex flex-col gap-0.5">
            {items.map((n) => {
              const on = isOn(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-[52px] items-center gap-3 rounded-lg px-2.5 text-[15px]",
                    on
                      ? "bg-white/10 font-bold text-white"
                      : "text-white/60 hover:bg-white/5 hover:text-white",
                  )}
                >
                  <NavIcon icon={n.icon} on={on} />
                  {n.label}
                  <span className="ml-auto">{badge(n.badge)}</span>
                  {on && (
                    <span
                      aria-hidden
                      className="absolute -right-3 top-1/2 h-7 w-3.5 -translate-y-1/2 bg-paper [clip-path:polygon(100%_0,0_50%,100%_100%)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 lg:pb-3 lg:pr-3">
          <nav className="sticky top-0 z-40 flex gap-1 overflow-x-auto bg-ink px-3 pb-2 lg:hidden">
            {items.map((n) => {
              const on = isOn(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-[68px] min-w-[68px] flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-xs",
                    on ? "bg-white/10 font-bold text-white" : "text-white/60",
                  )}
                >
                  <NavIcon icon={n.icon} on={on} />
                  {n.label}
                  <span className="absolute right-1 top-1">{badge(n.badge)}</span>
                </Link>
              );
            })}
          </nav>
          <div className="baseplate min-h-[calc(100vh-24px)] rounded-t-[24px] lg:rounded-[24px]">
            <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 lg:px-8 lg:pt-8">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
