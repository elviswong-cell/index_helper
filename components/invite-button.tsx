"use client";

import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toDate } from "@/lib/db";
import { useLang } from "@/lib/i18n";
import {
  RATE_UNIT_LABEL,
  capacityOf,
  lessonsOf,
  rateFor,
  rateUnitFor,
  type LessonCounts,
  type Position,
  type Task,
} from "@/lib/types";
import { formatCurrency, formatDateShort, formatTimeRange } from "@/lib/utils";

/**
 * Opens WhatsApp with the invitation written. The admin picks who gets it and
 * presses send; the link opens the job with the role already chosen.
 */
export function InviteButton({
  task,
  counts,
  position,
  className,
}: {
  task: Task;
  counts: LessonCounts;
  position: Position;
  className?: string;
}) {
  const { t } = useLang();
  const open = lessonsOf(task).filter(
    (l) =>
      capacityOf(task, l)[position] > (counts[l.id]?.[position] ?? 0) &&
      (toDate(l.startAt)?.getTime() ?? 0) > Date.now(),
  );
  const deadline = toDate(task.deadline ?? null);
  if (task.status !== "open" || open.length === 0 || (deadline && deadline < new Date())) {
    return null;
  }

  function invite() {
    const role = position === "mt" ? "主教" : "助教";
    const text = [
      `你好，我是 INDEX Academy。想邀請你做${role}：`,
      task.schoolName.replace("_", " "),
      ...open.map(
        (l) =>
          `${formatDateShort(toDate(l.startAt))} ${formatTimeRange(toDate(l.startAt), toDate(l.endAt))}`,
      ),
      ...(task.address ? [task.address] : []),
      `${formatCurrency(rateFor(task, position))}${RATE_UNIT_LABEL[rateUnitFor(task)]}`,
      "",
      "可以的話請按連結報名：",
      `${window.location.origin}/tasks/${task.id}?role=${position}`,
    ].join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  return (
    <Button type="button" onClick={invite} className={`gap-2 ${className ?? ""}`}>
      <Send className="h-4 w-4" />
      {t(position === "mt" ? "invite_mt" : "invite_ta")}
    </Button>
  );
}
