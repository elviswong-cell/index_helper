import {
  getTask,
  getUserProfile,
  invoicedKeys,
  isInvoiced,
  listInvoicesForUser,
  listRegistrationsForUser,
  toDate,
} from "./db";
import {
  billableSlots,
  buildInvoiceItems,
  confirmedSlots,
  dailyBillingKey,
  itemKey,
  missingProfileFields,
  monthKey,
  needsDecision,
  type Invoice,
  type InvoiceItem,
  type Position,
  type Task,
  type UserProfile,
} from "./types";

export interface Billable {
  key: string;
  item: InvoiceItem;
  month: string;
  invoiced: boolean;
  paid: boolean;
}

export interface UpcomingLesson {
  task: Task;
  position: Position;
  start: Date;
  end: Date;
}

export interface MyWork {
  profile: UserProfile | null;
  invoices: Invoice[];
  billables: Billable[];
  /** Confirmed lessons that have not finished, soonest first. */
  upcoming: UpcomingLesson[];
  /** Applications still waiting on the admin. */
  waiting: number;
}

const byStart = (a: Date | null, b: Date | null) =>
  (a?.getTime() ?? 0) - (b?.getTime() ?? 0);

/** Everything one helper has on, used by the home page and the invoice page. */
export async function loadMyWork(uid: string): Promise<MyWork> {
  const [regs, invoices, profile] = await Promise.all([
    listRegistrationsForUser(uid),
    listInvoicesForUser(uid),
    getUserProfile(uid),
  ]);
  const billed = invoicedKeys(invoices);
  const paidKeys = invoicedKeys(invoices.filter((inv) => inv.status === "paid"));
  const tasks = await Promise.all(
    Array.from(new Set(regs.map((r) => r.taskId))).map((id) =>
      getTask(id).catch(() => null),
    ),
  );
  const byId = new Map(tasks.flatMap((task) => (task ? [[task.id, task] as const] : [])));

  const now = Date.now();
  const billables: Billable[] = [];
  const upcoming: UpcomingLesson[] = [];
  let waiting = 0;
  for (const reg of regs) {
    const task = byId.get(reg.taskId);
    if (!task) continue;
    const items = buildInvoiceItems(
      billableSlots(reg, task).map(({ lesson, position }) => ({ task, lesson, position })),
    );
    for (const item of items) {
      billables.push({
        key:
          item.rateUnit === "daily"
            ? dailyBillingKey(item.taskId, item.startAt, item.position)
            : itemKey(item.taskId, item.lessonId),
        item,
        month: monthKey(item.startAt),
        invoiced: isInvoiced(item, billed),
        paid: isInvoiced(item, paidKeys),
      });
    }
    if (task.status === "cancelled") continue;
    if (needsDecision(reg)) waiting += 1;
    for (const { lesson, position } of confirmedSlots(reg, task)) {
      const start = toDate(lesson.startAt);
      const end = toDate(lesson.endAt);
      if (start && end && end.getTime() > now) upcoming.push({ task, position, start, end });
    }
  }
  billables.sort((a, b) => byStart(toDate(a.item.startAt), toDate(b.item.startAt)));
  upcoming.sort((a, b) => byStart(a.start, b.start));
  return { profile, invoices, billables, upcoming, waiting };
}

/** The earliest month with a finished lesson that was never invoiced. */
export function monthToInvoice(billables: Billable[]): string | null {
  return (
    billables
      .filter((b) => !b.invoiced)
      .map((b) => b.month)
      .sort()[0] ?? null
  );
}

/**
 * What to put on a month's invoice. A new invoice replaces the month's earlier
 * unpaid one, so when anything is new, every unpaid lesson goes on it. With
 * nothing new there is nothing to send.
 */
export function lessonsToInvoice(billables: Billable[], month: string): Billable[] {
  const unpaid = billables.filter((b) => b.month === month && !b.paid);
  return unpaid.some((b) => !b.invoiced) ? unpaid : [];
}

export type NextStep =
  | { kind: "profile"; missing: ReturnType<typeof missingProfileFields> }
  | { kind: "lesson"; lesson: UpcomingLesson; today: boolean }
  | { kind: "invoice"; month: string; count: number; total: number }
  | { kind: "waiting"; count: number }
  | { kind: "none" };

/** The single most useful thing to do now, most urgent first. */
export function nextStep(work: MyWork, now = new Date()): NextStep {
  const missing = missingProfileFields(work.profile);
  const next = work.upcoming[0];
  const today = !!next && next.start.toDateString() === now.toDateString();
  if (next && today) return { kind: "lesson", lesson: next, today };
  if (missing.length > 0) return { kind: "profile", missing };
  const month = monthToInvoice(work.billables);
  if (month) {
    const rows = lessonsToInvoice(work.billables, month);
    const total = Math.round(rows.reduce((sum, b) => sum + b.item.amount, 0) * 100) / 100;
    return { kind: "invoice", month, count: rows.length, total };
  }
  if (next) return { kind: "lesson", lesson: next, today };
  if (work.waiting > 0) return { kind: "waiting", count: work.waiting };
  return { kind: "none" };
}
