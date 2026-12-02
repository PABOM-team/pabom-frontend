"use client";

import { useState } from "react";
import { SKIP_REASONS } from "@pabom/core/domain/care";
import { postponeQuickDates, type Task } from "@pabom/core/domain/today";
import { addDays, formatShortDay, toYmd } from "@pabom/core/lib/date";
import { Button } from "@/shared/ui/button";
import { DatePickerSheet } from "@/shared/ui/calendar";
import { Chip, ChipGroup } from "@/shared/ui/chip";
import { InfoBox } from "@/shared/ui/display";
import { Sheet, SheetLabel } from "@/shared/ui/sheet";

const POSTPONE_MAX_DAYS = 30;

/**
 * 다른 날로 미루기 (SCR-H03). 날짜만 옮기고 기록은 남지 않는다.
 * 고를 수 있는 날은 내일~30일 뒤. 이미 미룬 할 일이면 원래·지금 날짜를 먼저 보여 준다 (U3).
 */
export function PostponeSheet({
  task,
  onOpenChange,
  onSubmit,
  pending,
}: {
  task: Task | null;
  onOpenChange: (open: boolean) => void;
  /** via: 빠른 날짜 칩으로 골랐는지 달력으로 골랐는지 (이용 통계) */
  onSubmit: (task: Task, date: string, via: "chip" | "calendar") => void;
  pending: boolean;
}) {
  const [shown, setShown] = useState<Task | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const today = new Date();
  const already = task?.originalDueOn ? task : null;
  // 지금 예정일과 같은 날은 빼고 내일·모레·글피 중 두 개 (이미 미룬 할 일을 같은 날로 다시 미루지 않게)
  const quick = postponeQuickDates({ dueOn: (task ?? shown)?.dueOn ?? "" }, today);

  if (task && task.routineId !== shown?.routineId) {
    setShown(task);
    setDate(quick[0]!.value);
  }
  const current = task ?? shown;
  const custom = date && !quick.some((q) => q.value === date);

  return (
    <>
      <Sheet
        open={Boolean(task)}
        onOpenChange={onOpenChange}
        title="다른 날로 미루기"
        description={
          current && !already
            ? `${current.petName} · ${current.careItemName} · 할 일을 고른 날짜로 옮겨요. 기록은 남지 않아요.`
            : undefined
        }
        footer={
          <Button
            size="xl"
            disabled={!date}
            loading={pending}
            onClick={() => current && date && onSubmit(current, date, custom ? "calendar" : "chip")}
          >
            미루기
          </Button>
        }
      >
        {already?.originalDueOn ? (
          <>
            <InfoBox tone="primary" className="mb-3">
              이미 미룬 할 일이에요 · 원래 {formatShortDay(already.originalDueOn)} → 지금{" "}
              {formatShortDay(already.dueOn)}
            </InfoBox>
            <p className="mb-3 text-body-md font-medium text-muted-foreground">
              {already.petName} · {already.careItemName} · 한 번 더 미룰 수 있어요.
            </p>
          </>
        ) : null}
        <div role="radiogroup" aria-label="미룰 날" className="flex flex-wrap gap-1.5">
          {quick.map((option) => {
            const selected = !custom && date === option.value;
            return (
              <Chip
                key={option.value}
                role="radio"
                aria-checked={selected}
                selected={selected}
                onClick={() => setDate(option.value)}
              >
                {option.label}
              </Chip>
            );
          })}
          <Chip
            role="radio"
            aria-checked={Boolean(custom)}
            selected={Boolean(custom)}
            onClick={() => setCalendarOpen(true)}
          >
            {custom ? formatShortDay(date) : "달력에서 고르기"}
          </Chip>
        </div>
        {date ? (
          <p className="mt-3 text-body-lg font-medium text-primary">
            {formatShortDay(date)}로 옮겨요
          </p>
        ) : null}
      </Sheet>
      <DatePickerSheet
        open={calendarOpen}
        onOpenChange={setCalendarOpen}
        title="날짜 고르기"
        value={date}
        min={toYmd(addDays(today, 1))}
        max={toYmd(addDays(today, POSTPONE_MAX_DAYS))}
        hint="오늘·지난 날·30일 뒤는 고를 수 없어요"
        previewText={(ymd) => `${formatShortDay(ymd)}로 옮겨요`}
        confirmLabel="미루기"
        onConfirm={(ymd) => {
          setDate(ymd);
          if (current) onSubmit(current, ymd, "calendar");
        }}
      />
    </>
  );
}

/** 이번엔 건너뛰기 (SCR-H03). 이유는 선택, 건너뜀 기록이 남고 다음 예정일은 주기대로 */
export function SkipSheet({
  task,
  onOpenChange,
  onSubmit,
  pending,
}: {
  task: Task | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (task: Task, reason: string | null) => void;
  pending: boolean;
}) {
  const [shown, setShown] = useState<Task | null>(task);
  const [reason, setReason] = useState<string | null>(null);
  if (task && task.routineId !== shown?.routineId) {
    setShown(task);
    setReason(null);
  }
  const current = task ?? shown;

  return (
    <Sheet
      open={Boolean(task)}
      onOpenChange={onOpenChange}
      title="이번엔 건너뛰기"
      description={
        current
          ? `${current.petName} · ${current.careItemName} · 이번 회차를 하지 않기로 기록해요. 다음 예정일은 주기대로 다시 계산돼요.`
          : undefined
      }
      footer={
        <Button size="xl" loading={pending} onClick={() => current && onSubmit(current, reason)}>
          건너뛰기
        </Button>
      }
    >
      <SheetLabel first className="mb-1.5">
        이유 (선택)
      </SheetLabel>
      <ChipGroup
        label="건너뛰는 이유"
        className="gap-1.5"
        allowDeselect
        options={SKIP_REASONS.map((value) => ({ value, label: value }))}
        value={reason}
        onChange={setReason}
      />
    </Sheet>
  );
}
