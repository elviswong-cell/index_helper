"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  FileWarning,
  Hourglass,
  Loader2,
  MapPin,
  Users,
  Video,
} from "lucide-react";
import {
  ApplicationTermsDialog,
  TermsAndConduct,
} from "@/components/terms-and-conduct";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toaster-context";
import {
  getTask,
  registerForTask,
  confirmedCountsFor,
  listRegistrationsForUser,
  cancelRegistration,
  getUserProfile,
  toDate,
} from "@/lib/db";
import {
  formatDate,
  formatDateRange,
  formatDateShort,
  formatTimeRange,
  formatCurrency,
  durationHours,
  roundHours,
} from "@/lib/utils";
import {
  POSITIONS,
  RATE_UNIT_LABEL,
  appliedSlots,
  capacityLabel,
  capacityOf,
  lessonsOf,
  isProfileComplete,
  missingProfileFields,
  rateFor,
  rateUnitFor,
  slotKey,
  slotStatusFor,
  slotsLeft,
  taskSlots,
  type Lesson,
  type LessonCounts,
  type Position,
  type RegistrationStatus,
  type Task,
  type Registration,
  type UserProfile,
} from "@/lib/types";
import { useLang } from "@/lib/i18n";

function hasStarted(lesson: Lesson): boolean {
  return (toDate(lesson.startAt)?.getTime() ?? 0) <= Date.now();
}

/** Lessons still to come that have room for this role. */
function openLessonIds(task: Task, counts: LessonCounts, role: Position): string[] {
  return lessonsOf(task)
    .filter((l) => !hasStarted(l) && slotsLeft(task, counts, l.id, role) > 0)
    .map((l) => l.id);
}

/** The role in an invitation link, or the only role this job is hiring. */
function roleFor(task: Task): Position | null {
  const hiring = POSITIONS.filter((p) => taskSlots(task).some((s) => s.position === p));
  const invited = new URLSearchParams(window.location.search).get("role");
  return hiring.find((p) => p === invited) ?? (hiring.length === 1 ? hiring[0] : null);
}

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const { toast } = useToast();
  const { t } = useLang();
  const [task, setTask] = useState<Task | null>(null);
  const [counts, setCounts] = useState<LessonCounts>({});
  const [myReg, setMyReg] = useState<Registration | null>(null);
  const [role, setRole] = useState<Position | null>(null);
  /** Ticked lesson ids. */
  const [selected, setSelected] = useState<string[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    if (!id || authLoading) return;
    // Jobs can only be read once signed in.
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const fetched = await getTask(id);
      setTask(fetched);
      if (fetched) {
        const nextCounts = await confirmedCountsFor(fetched);
        setCounts(nextCounts);

        // Every date with room starts ticked; people untick what they can't make.
        const nextRole = roleFor(fetched);
        setRole(nextRole);
        setSelected(nextRole ? openLessonIds(fetched, nextCounts, nextRole) : []);
        if (user) {
          const mine = await listRegistrationsForUser(user.uid);
          setMyReg(mine.find((r) => r.taskId === fetched.id) ?? null);
          setProfile(await getUserProfile(user.uid));
        } else {
          setMyReg(null);
          setProfile(null);
        }
      }
    } catch (err) {
      console.error(err);
      toast("error", t("load_failed"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user, authLoading]);

  async function handleRegister() {
    if (!user || !task || !role) return;
    if (!isProfileComplete(profile)) {
      toast("error", t("profile_required_toast"));
      return;
    }
    // Slots may have filled since the page loaded — never submit a full one.
    const stillOpen = openLessonIds(task, counts, role)
      .filter((lessonId) => selected.includes(lessonId))
      .map((lessonId) => ({ lessonId, position: role }));
    if (stillOpen.length === 0) {
      toast("error", t("select_lesson_required"));
      return;
    }
    setSubmitting(true);
    try {
      await registerForTask({
        taskId: task.id,
        userId: user.uid,
        userEmail: user.email ?? "",
        userName: user.displayName ?? user.email ?? t("anonymous"),
        userPhone: profile?.phone ?? "",
        slots: stillOpen,
        acceptedTerms: true,
      });
      toast("success", t("app_submitted"));
      setTermsOpen(false);
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("apply_failed");
      toast("error", msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!myReg || !confirm(t("cancel_application_confirm"))) return;
    try {
      await cancelRegistration(myReg.id);
      toast("success", t("app_cancelled"));
      await refresh();
    } catch (err) {
      console.error(err);
      toast("error", t("cancel_failed"));
    }
  }

  if (!authLoading && !user) {
    return (
      <Card className="mx-auto mt-4 max-w-md space-y-5 p-6 text-center md:mt-12">
        <h1>{t("step_signin")}</h1>
        <p>{t("step_signin_desc")}</p>
        <Button size="lg" className="w-full" onClick={() => signInWithGoogle()}>
          {t("google_login")}
        </Button>
      </Card>
    );
  }

  if (loading) {
    return <div className="text-muted-foreground">{t("loading")}</div>;
  }

  if (!task) {
    return (
      <div className="rounded-2xl glass p-8 text-center">
        <Briefcase className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" />
        <h2 className="text-lg font-medium mb-2">{t("job_not_found")}</h2>
        <Button asChild variant="outline">
          <Link href="/">{t("back_home")}</Link>
        </Button>
      </div>
    );
  }

  const lessons = lessonsOf(task);
  const multi = lessons.length > 1;
  const courseStart = toDate(lessons[0].startAt);
  const courseEnd = toDate(lessons[lessons.length - 1].endAt);
  const totalHours = roundHours(
    lessons.reduce(
      (sum, l) => sum + durationHours(toDate(l.startAt), toDate(l.endAt)),
      0,
    ),
  );
  const deadline = toDate(task.deadline ?? null);
  const meetAt = toDate(task.meetAt ?? null);
  const isOpen = task.status === "open";
  const pastDeadline = !!deadline && new Date() > deadline;
  const unit = rateUnitFor(task);
  const missing = missingProfileFields(profile);
  const shownRoles = role ? [role] : POSITIONS;
  const isFull = shownRoles.every((p) => openLessonIds(task, counts, p).length === 0);

  // While someone is choosing dates, the list below already shows them.
  const picking = isOpen && !myReg && !pastDeadline && !!role && missing.length === 0;

  function chooseRole(next: Position) {
    setRole(next);
    setSelected(openLessonIds(task!, counts, next));
  }

  function toggleLesson(lessonId: string) {
    setSelected((prev) =>
      prev.includes(lessonId) ? prev.filter((x) => x !== lessonId) : [...prev, lessonId],
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <Button asChild variant="ghost" size="sm" className="gap-2 -ml-2">
        <Link href="/">
          <ArrowLeft className="h-4 w-4" />
          {t("back_home")}
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-2">
              <CardTitle className="text-xl md:text-2xl">{task.schoolName}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    task.status === "cancelled"
                      ? "destructive"
                      : !isOpen || isFull
                        ? "muted"
                        : "success"
                  }
                >
                  {task.status === "cancelled"
                    ? t("status_cancelled")
                    : !isOpen
                      ? t("status_closed")
                      : isFull
                        ? t("status_full")
                        : t("status_open")}
                </Badge>
                {multi && (
                  <Badge variant="muted">
                    {lessons.length} {t("lessons_count_suffix")}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {!picking && (
              <InfoRow icon={<Calendar className="h-4 w-4" />} label={t("label_date")}>
                {formatDateRange(courseStart, courseEnd)}
              </InfoRow>
            )}
            {!picking && (
              <InfoRow icon={<Clock className="h-4 w-4" />} label={t("label_time")}>
                {multi ? (
                  <>
                    {lessons.length} {t("lessons_count_suffix")} · {totalHours}{" "}
                    {t("hours_suffix")} {t("total_suffix")}
                  </>
                ) : (
                  <>
                    {formatTimeRange(courseStart, courseEnd)} ({totalHours}{" "}
                    {t("hours_suffix")})
                  </>
                )}
              </InfoRow>
            )}
            <InfoRow icon={<DollarSign className="h-4 w-4" />} label={t("label_pay")}>
              {shownRoles
                .map((p) => `${p.toUpperCase()} ${formatCurrency(rateFor(task, p))}`)
                .join(" · ")}
              {RATE_UNIT_LABEL[unit]}
            </InfoRow>
            {!picking && (
              <InfoRow icon={<Users className="h-4 w-4" />} label={t("label_slots")}>
                {shownRoles
                  .map((p) => `${p.toUpperCase()} ${capacityLabel(task, p)}`)
                  .join(" · ")}
                {multi && ` (${t("per_lesson")})`}
              </InfoRow>
            )}
            {task.address && (
              <div className="md:col-span-2">
                <InfoRow icon={<MapPin className="h-4 w-4" />} label={t("label_address")}>
                  <span className="block">{task.address}</span>
                  {task.mapUrl && (
                    <a
                      href={task.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-primary hover:underline text-sm font-normal"
                    >
                      {t("open_in_maps")}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </InfoRow>
              </div>
            )}
            {deadline && (
              <InfoRow icon={<Hourglass className="h-4 w-4" />} label={t("label_deadline")}>
                <span className={pastDeadline ? "text-destructive" : undefined}>
                  {formatDate(deadline)}{" "}
                  {deadline.toLocaleTimeString("zh-HK", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {pastDeadline && t("deadline_closed_paren")}
                </span>
              </InfoRow>
            )}
            {task.meetUrl && (
              <InfoRow icon={<Video className="h-4 w-4" />} label={t("label_meeting")}>
                <a
                  href={task.meetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  {t("join_meet")}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                {meetAt && (
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    {formatDate(meetAt)}{" "}
                    {meetAt.toLocaleTimeString("zh-HK", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </InfoRow>
            )}
          </div>

          {task.notes && (
            <div className="rounded-2xl border border-border bg-paper p-4">
              <p className="text-xs text-muted-foreground mb-1">{t("label_notes")}</p>
              <p className="text-sm whitespace-pre-wrap">{task.notes}</p>
            </div>
          )}

          {isOpen && (
            <div className="border-t border-border pt-6 space-y-4">
              {myReg ? (
                <div className="rounded-2xl border border-border bg-paper p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`h-5 w-5 ${
                        myReg.status === "confirmed"
                          ? "text-[hsl(var(--success))]"
                          : myReg.status === "declined"
                            ? "text-destructive"
                            : "text-[hsl(var(--warning))]"
                      }`}
                    />
                    <span className="font-medium">
                      {t("already_applied")}{" "}
                      {appliedRoleLabel(myReg, task, t)} —{" "}
                      {t(statusKey(myReg.status))}
                    </span>
                  </div>

                  <MyLessonsTable task={task} reg={myReg} />

                  <Button
                    variant="outline"
                    onClick={handleCancel}
                    className="w-full sm:w-auto"
                  >
                    {t("cancel_application")}
                  </Button>
                </div>
              ) : pastDeadline ? (
                <div className="rounded-2xl border border-border bg-paper p-4 text-center text-sm text-muted-foreground">
                  {t("past_deadline")}
                </div>
              ) : missing.length > 0 ? (
                <div className="rounded-2xl border border-border bg-paper p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <FileWarning className="h-5 w-5 shrink-0 mt-0.5 text-[hsl(var(--warning))]" />
                    <div>
                      <p className="font-medium text-sm">{t("profile_required_title")}</p>
                      <p className="text-sm text-muted-foreground">
                        {t("profile_required_desc")}
                      </p>
                      <ul className="mt-2 space-y-0.5 text-sm">
                        {missing.map((f) => (
                          <li key={f} className="flex items-center gap-1.5">
                            <span className="h-1 w-1 rounded-full bg-[hsl(var(--warning))]" />
                            {t(`field_${f}` as never)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <Button asChild>
                    <Link
                      href={`/settings?next=${encodeURIComponent(
                        `/tasks/${task.id}${role ? `?role=${role}` : ""}`,
                      )}`}
                    >
                      {t("step_profile_go")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-5">
                  {!role && (
                    <div className="space-y-2">
                      <p className="font-bold">{t("choose_role")}</p>
                      <div className="flex flex-wrap gap-2">
                        {(["ta", "mt"] as const).map((p) => (
                          <Button
                            key={p}
                            type="button"
                            variant="outline"
                            size="lg"
                            disabled={openLessonIds(task, counts, p).length === 0}
                            onClick={() => chooseRole(p)}
                          >
                            {t(p === "mt" ? "pos_mt" : "pos_ta")}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                  {role && (
                    <>
                      <p className="text-lg font-bold">
                        {t(role === "mt" ? "pos_mt" : "pos_ta")}
                      </p>
                      <LessonPicker
                        task={task}
                        counts={counts}
                        role={role}
                        selected={selected}
                        onToggle={toggleLesson}
                      />
                      <Button
                        size="lg"
                        onClick={() => setTermsOpen(true)}
                        disabled={submitting || selected.length === 0}
                        className="w-full"
                      >
                        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {submitting
                          ? t("submitting")
                          : `${t("accept_job")} ${selected.length} ${t("lessons_count_suffix")}`}
                      </Button>
                      <p className="text-sm text-muted-foreground">{t("cannot_do")}</p>
                    </>
                  )}
                  <p className="text-xs text-muted-foreground">{t("submit_note")}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <TermsAndConduct />
      <ApplicationTermsDialog
        open={termsOpen}
        onOpenChange={setTermsOpen}
        onAccept={handleRegister}
        submitting={submitting}
      />
    </div>
  );
}

/** "MT 主導師" or "MT 主導師 / TA 助教" when the application mixes roles. */
function appliedRoleLabel(
  reg: Registration,
  task: Task,
  t: (key: never) => string,
): string {
  const roles = appliedSlots(reg, task).map((s) => s.position);
  return POSITIONS.filter((p) => roles.includes(p))
    .map((p) => t((p === "mt" ? "pos_mt" : "pos_ta") as never))
    .join(" / ");
}

function statusKey(status: RegistrationStatus) {
  return status === "confirmed"
    ? "status_confirmed"
    : status === "declined"
      ? "status_declined"
      : status === "reserve"
        ? "status_reserve"
        : "status_pending";
}

function statusVariant(status: RegistrationStatus) {
  return status === "confirmed"
    ? "success"
    : status === "declined"
      ? "destructive"
      : "warning";
}

/** One big row per date for the chosen role, so nothing is off-screen on a phone. */
function LessonPicker({
  task,
  counts,
  role,
  selected,
  onToggle,
}: {
  task: Task;
  counts: LessonCounts;
  role: Position;
  selected: string[];
  onToggle: (lessonId: string) => void;
}) {
  const { t } = useLang();
  const lessons = lessonsOf(task).filter(
    (l) => !hasStarted(l) && capacityOf(task, l)[role] > 0,
  );

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm text-muted-foreground">{t("choose_dates")}</legend>
      {lessons.map((lesson) => {
        const full = slotsLeft(task, counts, lesson.id, role) === 0;
        const on = selected.includes(lesson.id);
        return (
          <label
            key={lesson.id}
            className={`flex min-h-[56px] items-center gap-3 rounded-lg border px-4 py-2 ${
              full
                ? "cursor-not-allowed border-border opacity-50"
                : on
                  ? "cursor-pointer border-ink bg-brand-soft"
                  : "cursor-pointer border-border"
            }`}
          >
            <input
              type="checkbox"
              checked={on}
              disabled={full}
              onChange={() => onToggle(lesson.id)}
              className="h-6 w-6 shrink-0 accent-[hsl(var(--primary))]"
            />
            <span>
              <span className="block font-bold">
                {formatDateShort(toDate(lesson.startAt))}{" "}
                {formatTimeRange(toDate(lesson.startAt), toDate(lesson.endAt))}
              </span>
              {lesson.title && (
                <span className="block text-sm text-muted-foreground">{lesson.title}</span>
              )}
            </span>
            {full && (
              <Badge variant="muted" className="ml-auto">
                {t("full")}
              </Badge>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}

/** Per-slot result table shown after the admin has reviewed. */
function MyLessonsTable({ task, reg }: { task: Task; reg: Registration }) {
  const { t } = useLang();
  const slots = appliedSlots(reg, task);
  const lessons = lessonsOf(task);
  const indexOf = new Map(lessons.map((l, i) => [l.id, i]));
  if (slots.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="bg-paper text-xs text-muted-foreground">
            <th className="px-3 py-2 text-left font-medium">{t("th_lesson")}</th>
            <th className="px-3 py-2 text-left font-medium">{t("th_date")}</th>
            <th className="px-3 py-2 text-left font-medium">{t("th_time")}</th>
            <th className="px-3 py-2 text-left font-medium">{t("th_role")}</th>
            <th className="px-3 py-2 text-left font-medium">{t("th_status")}</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => {
            const lesson = lessons.find((l) => l.id === slot.lessonId);
            if (!lesson) return null;
            const start = toDate(lesson.startAt);
            const end = toDate(lesson.endAt);
            const st = slotStatusFor(reg, slot.lessonId, slot.position);
            return (
              <tr
                key={slotKey(slot.lessonId, slot.position)}
                className="border-t border-border/70"
              >
                <td className="px-3 py-2.5 font-medium">
                  {lesson.title ||
                    `${t("form_lesson")} ${(indexOf.get(lesson.id) ?? 0) + 1}`}
                </td>
                <td className="px-3 py-2.5">{formatDateShort(start)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {formatTimeRange(start, end)}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {t(slot.position === "mt" ? "pos_mt" : "pos_ta")}
                </td>
                <td className="px-3 py-2.5">
                  <Badge variant={statusVariant(st)}>{t(statusKey(st))}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="text-muted-foreground mt-0.5">{icon}</div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="text-sm font-medium">{children}</div>
      </div>
    </div>
  );
}

