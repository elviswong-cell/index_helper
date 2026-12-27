"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  CheckCircle2,
  Hourglass,
  LogIn,
  MapPin,
  Receipt,
  UserPen,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { loadMyWork, nextStep, type MyWork } from "@/lib/my-work";
import { INVOICE_CUTOFF_DAY } from "@/lib/types";
import {
  formatCurrency,
  formatDateShort,
  formatMonth,
  formatTimeRange,
} from "@/lib/utils";
import { useLang } from "@/lib/i18n";

/** Shows a helper the one thing to do now, and nothing else. */
export default function HomePage() {
  const { user, loading, signInWithGoogle } = useAuth();
  const { t, lang } = useLang();
  const router = useRouter();
  const [work, setWork] = useState<MyWork | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (user.isAdmin) {
      router.replace("/admin");
      return;
    }
    let cancelled = false;
    setFailed(false);
    loadMyWork(user.uid)
      .then((w) => !cancelled && setWork(w))
      .catch((err) => {
        console.error(err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user, router]);

  if (!loading && !user) {
    return (
      <Step icon={LogIn} title={t("step_signin")} text={t("step_signin_desc")}>
        <Button size="lg" className="w-full" onClick={() => signInWithGoogle()}>
          {t("google_login")}
        </Button>
      </Step>
    );
  }
  if (failed) {
    return (
      <Step icon={Hourglass} title={t("load_failed_generic")}>
        <Button size="lg" className="w-full" onClick={() => window.location.reload()}>
          {t("refresh")}
        </Button>
      </Step>
    );
  }
  if (!work) return <div className="text-muted-foreground">{t("loading")}</div>;

  const step = nextStep(work);
  switch (step.kind) {
    case "profile":
      return (
        <Step
          icon={UserPen}
          title={t("step_profile")}
          text={`${t("profile_incomplete_desc")} ${step.missing
            .map((f) => t(`field_${f}` as never))
            .join("、")}`}
        >
          <Go href="/settings">{t("step_profile_go")}</Go>
        </Step>
      );
    case "invoice":
      return (
        <Step
          icon={Receipt}
          title={`${t("step_invoice")} ${formatCurrency(step.total)}`}
          text={`${formatMonth(step.month, lang)} · ${step.count} ${t("lessons_count_suffix")}`}
          note={t(new Date().getDate() > INVOICE_CUTOFF_DAY ? "cutoff_after" : "cutoff_before")}
        >
          <Go href="/invoices">{t("step_invoice_go")}</Go>
        </Step>
      );
    case "lesson": {
      const { task, start, end, position } = step.lesson;
      return (
        <Step
          icon={CalendarCheck}
          title={t(step.today ? "step_today" : "step_next_lesson")}
          text={`${formatDateShort(start)} ${formatTimeRange(start, end)}`}
          note={t("step_arrive_early")}
        >
          <div className="space-y-1 text-base">
            <p className="font-bold">
              {task.schoolName} · {t(position === "mt" ? "pos_mt" : "pos_ta")}
            </p>
            {task.address && <p>{task.address}</p>}
            {task.notes && <p className="whitespace-pre-wrap text-sm">{task.notes}</p>}
          </div>
          {(task.mapUrl || task.address) && (
            <Button asChild size="lg" className="w-full gap-2">
              <a
                href={
                  task.mapUrl ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(task.address ?? "")}`
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin className="h-5 w-5" />
                {t("open_in_maps")}
              </a>
            </Button>
          )}
        </Step>
      );
    }
    case "waiting":
      return <Step icon={Hourglass} title={t("step_waiting")} text={t("step_waiting_desc")} />;
    default:
      return <Step icon={CheckCircle2} title={t("step_none")} text={t("step_none_desc")} />;
  }
}

function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild size="lg" className="w-full">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

function Step({
  icon: Icon,
  title,
  text,
  note,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <Card className="mx-auto mt-4 max-w-md space-y-5 p-6 text-center md:mt-12">
      <div className="block-btn mx-auto grid h-16 w-16 -rotate-6 place-items-center rounded-lg bg-brand text-ink">
        <Icon className="h-9 w-9" aria-hidden />
      </div>
      <div className="space-y-2">
        <h1>{title}</h1>
        {text && <p className="text-base">{text}</p>}
      </div>
      {children}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </Card>
  );
}
