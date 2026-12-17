"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useWeightStageToast } from "@/features/pet-lifecycle";
import { track } from "@pabom/core/analytics/analytics";
import type { EventParams } from "@pabom/core/analytics/events";
import { createCompleteAttempt } from "@pabom/core/analytics/sheet-attempt";
import {
  careItemValue,
  failReason,
  isTaskOverdue,
  skipReasonValue,
  yesNo,
} from "@pabom/core/analytics/values";
import { recordsApi, routinesApi } from "@pabom/core/api/endpoints";
import { getApiError, getErrorMessage, isOfflineError } from "@pabom/core/api/errors";
import { invalidateCareData } from "@pabom/core/api/query-keys";
import type { CompleteInput } from "@pabom/core/domain/record";
import { canPostpone, type Task } from "@pabom/core/domain/today";
import { differenceInCalendarDays, formatShortDay, fromYmd } from "@pabom/core/lib/date";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { toast } from "@/shared/ui/toast";
import { BasisSheet } from "./basis-sheet";
import { CompleteSheet } from "./complete-sheet";
import { PostponeSheet, SkipSheet } from "./postpone-sheet";
import { TaskSheet, type TaskMenuItem } from "./task-sheet";

export type { TaskMenuItem } from "./task-sheet";

/**
 * 오늘 할 일 카드의 행동 모음 (FL-02·FL-03).
 * 기록 정정·일정 수정은 다른 기능이라 화면에서 콜백으로 넘겨받는다.
 */
export function useTaskActions({
  source,
  onEditRecord,
  onEditRoutine,
}: {
  /** 어느 화면에서 하는 행동인지 (이용 통계) */
  source: EventParams<"task_complete">["source"];
  onEditRecord: (recordId: string) => void;
  onEditRoutine: (task: Task) => void;
}) {
  const queryClient = useQueryClient();
  const [completing, setCompleting] = useState<Task | null>(null);
  const [postponing, setPostponing] = useState<Task | null>(null);
  const [skipping, setSkipping] = useState<Task | null>(null);
  const [basis, setBasis] = useState<Task | null>(null);
  const [menuTask, setMenuTask] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [alreadyOpen, setAlreadyOpen] = useState(false);

  const [completeAttempt] = useState(() => createCompleteAttempt());

  const refresh = () => invalidateCareData(queryClient);
  const suggestStage = useWeightStageToast();

  /** 그 할 일의 완료 창만 닫는다. 늦게 온 결과가 그사이 연 다른 할 일의 창을 닫지 않게 */
  const closeCompleting = (task: Task) =>
    setCompleting((open) => (open?.routineId === task.routineId ? null : open));

  const taskParams = (task: Task) => ({ care_item: careItemValue(task.careItem), source });
  const trackFail = (action: EventParams<"save_fail">["action"], task: Task, error: unknown) =>
    track("save_fail", {
      target: "task",
      action,
      care_item: careItemValue(task.careItem),
      reason: failReason({ code: getApiError(error)?.code, offline: isOfflineError(error) }),
    });

  const trackUndo = (task: Task, undo_from: EventParams<"task_undo">["undo_from"]) =>
    track("task_undo", { care_item: careItemValue(task.careItem), undo_from });

  const undoRecord = (recordId: string, task: Task) =>
    recordsApi
      .remove(recordId)
      .then(() => {
        trackUndo(task, "toast");
        return refresh();
      })
      .catch((error) => {
        trackFail("undo", task, error);
        toast(getErrorMessage(error, "되돌리지 못했어요."));
      });

  const complete = useMutation({
    mutationFn: ({ task, input }: { task: Task; input: CompleteInput }) =>
      routinesApi.complete(task.routineId, input),
    onMutate: ({ task }) => {
      setCheckingId(task.routineId);
      completeAttempt.saving(task.routineId);
    },
    onSuccess: ({ record }, { task, input }) => {
      const viaSheet = task.recordKind !== "check";
      track("task_complete", {
        ...taskParams(task),
        overdue: yesNo(isTaskOverdue(task)),
        input: viaSheet ? "sheet" : "check",
        has_memo: yesNo(Boolean(input.memo?.trim())),
        duration_sec: viaSheet ? completeAttempt.succeed(task.routineId) : undefined,
      });
      closeCompleting(task);
      toast(`'${task.careItemName}' 기록을 저장했어요`, {
        action: { label: "되돌리기", onClick: () => undoRecord(record.id, task) },
      });
      // 체중을 남기면 단계 확인 전·성체 참고 체중·체중 정체에 맞춰 체크 리스트 바꾸기를 제안한다 (C3)
      if (record.weightG) {
        void suggestStage({ petId: task.petId, weightG: record.weightG, recordId: record.id });
      }
    },
    onError: (error, variables) => {
      trackFail("complete", variables.task, error);
      if (getApiError(error)?.code === "ALREADY_RECORDED") {
        completeAttempt.cancel(variables.task.routineId);
        closeCompleting(variables.task);
        setAlreadyOpen(true);
        return;
      }
      completeAttempt.fail(variables.task.routineId);
      // 시트는 그대로 두고 다시 시도 (C3-4). 오프라인이면 연결 안내 (C5-1)
      toast(navigator.onLine ? "저장하지 못했어요" : "체크하지 못했어요. 연결을 확인해 주세요", {
        action: { label: "다시 시도", onClick: () => complete.mutate(variables) },
      });
    },
    onSettled: () => {
      setCheckingId(null);
      return refresh();
    },
  });

  /** 다른 날로 미루기. 이미 미룬 할 일도 다시 미룬다 (미루기 취소는 Q-50에 따라 화면에서 뺐다) */
  const postpone = useMutation({
    mutationFn: ({ task, date }: { task: Task; date: string; via: "chip" | "calendar" }) =>
      routinesApi.postpone(task.routineId, date),
    onSuccess: (_, { task, date, via }) => {
      track("task_postpone", {
        care_item: careItemValue(task.careItem),
        postpone_days: differenceInCalendarDays(fromYmd(date), new Date()),
        via,
      });
      setPostponing(null);
      toast(`${formatShortDay(date)}로 미뤘어요`);
    },
    onError: (error, { task }) => {
      trackFail("postpone", task, error);
      toast(getErrorMessage(error, "미루지 못했어요."));
    },
    onSettled: refresh,
  });

  const skip = useMutation({
    mutationFn: ({ task, reason }: { task: Task; reason: string | null }) =>
      routinesApi.skip(task.routineId, reason),
    // 건너뛴 할 일은 '완료·건너뜀'으로 옮겨 가니 토스트는 두지 않는다 (Figma에 없음)
    onSuccess: (_, { task, reason }) => {
      track("task_skip", {
        care_item: careItemValue(task.careItem),
        has_reason: yesNo(Boolean(reason)),
        skip_reason: skipReasonValue(reason),
      });
      setSkipping(null);
    },
    onError: (error, { task }) => {
      trackFail("skip", task, error);
      toast(getErrorMessage(error, "건너뛰지 못했어요."));
    },
    onSettled: refresh,
  });

  const disable = useMutation({
    mutationFn: (task: Task) => routinesApi.update(task.routineId, { enabled: false }),
    onSuccess: (_, task) => {
      track("task_delete", taskParams(task));
      setDeleting(null);
    },
    onError: (error, task) => {
      trackFail("delete", task, error);
      toast(getErrorMessage(error, "삭제하지 못했어요."));
    },
    onSettled: refresh,
  });

  const cancelRecord = useMutation({
    mutationFn: ({ recordId }: { recordId: string; task: Task }) => recordsApi.remove(recordId),
    // 건너뛰기 취소는 완료를 되돌린 것이 아니다
    onSuccess: (_, { task }) => {
      if (task.state === "done") trackUndo(task, "menu");
      else track("task_skip_cancel", taskParams(task));
    },
    onError: (error, { task }) => {
      trackFail(task.state === "done" ? "undo" : "skip_cancel", task, error);
      toast(getErrorMessage(error, "되돌리지 못했어요."));
    },
    onSettled: refresh,
  });

  /** 체크 동그라미: 값이 필요 없는 O/X 항목(분무·청소·모르는 항목 등)은 시트 없이 바로 저장 */
  const check = (task: Task) => {
    if (task.recordKind === "check") {
      complete.mutate({ task, input: {} });
      return;
    }
    completeAttempt.open(
      { ...taskParams(task), overdue: yesNo(isTaskOverdue(task)) },
      task.routineId,
    );
    setCompleting(task);
  };

  /** '왜 이 할 일이 있나요?' 창. 할 일 시트와 화면(개체 상세)에서 연다 */
  const openBasis = (task: Task) => {
    track("task_basis_view", taskParams(task));
    setBasis(task);
  };

  /** 할 일 시트(H02) 항목. 자주 쓰는 순: 미루기 → 이번만 건너뛰기 → 수정하기, 삭제는 맨 아래 회색 */
  const menuFor = (task: Task): TaskMenuItem[] => {
    if (task.state === "done") {
      return [
        {
          label: "수정하기",
          icon: "edit",
          onSelect: () => task.record && onEditRecord(task.record.id),
        },
        {
          label: "완료 취소",
          icon: "undo",
          onSelect: () => task.record && cancelRecord.mutate({ recordId: task.record.id, task }),
        },
      ];
    }
    if (task.state === "skipped") {
      return [
        {
          label: "건너뛰기 취소",
          icon: "undo",
          onSelect: () => task.record && cancelRecord.mutate({ recordId: task.record.id, task }),
        },
        { label: "수정하기", icon: "edit", onSelect: () => onEditRoutine(task) },
      ];
    }
    // 미룬 할 일은 다시 미루기만 할 수 있다 (U3). 미루기 취소는 Q-50에 따라 화면에서 뺀다
    const postponeItem: TaskMenuItem[] = canPostpone(task)
      ? [{ label: "미루기", icon: "postpone", onSelect: () => setPostponing(task) }]
      : [];
    const deleteItem: TaskMenuItem = {
      label: "삭제하기",
      icon: "delete",
      tone: "danger",
      onSelect: () => setDeleting(task),
    };
    // 앞 날짜(U1): 그날 할 일은 아직 체크를 못 하니 일정 자체를 고치거나 지운다.
    // 이미 미룬 할 일이면 그 날짜에서도 다시 미룰 수 있다 (T06-04)
    if (task.state === "planned") {
      return [
        ...postponeItem,
        { label: "수정하기", icon: "edit", onSelect: () => onEditRoutine(task) },
        deleteItem,
      ];
    }
    return [
      ...postponeItem,
      { label: "이번만 건너뛰기", icon: "skip", onSelect: () => setSkipping(task) },
      { label: "수정하기", icon: "edit", onSelect: () => onEditRoutine(task) },
      deleteItem,
    ];
  };

  const sheets = (
    <>
      <CompleteSheet
        task={completing}
        onOpenChange={(open) => {
          if (open) return;
          completeAttempt.close();
          setCompleting(null);
        }}
        pending={complete.isPending}
        onSubmit={(task, input) => complete.mutate({ task, input })}
        onDirtyChange={completeAttempt.dirty}
      />
      <PostponeSheet
        task={postponing}
        onOpenChange={(open) => !open && setPostponing(null)}
        pending={postpone.isPending}
        onSubmit={(task, date, via) => postpone.mutate({ task, date, via })}
      />
      <SkipSheet
        task={skipping}
        onOpenChange={(open) => !open && setSkipping(null)}
        pending={skip.isPending}
        onSubmit={(task, reason) => skip.mutate({ task, reason })}
      />
      <TaskSheet
        task={menuTask}
        items={menuTask ? menuFor(menuTask) : []}
        onOpenChange={(open) => !open && setMenuTask(null)}
        onOpenBasis={openBasis}
      />
      <BasisSheet task={basis} onOpenChange={(open) => !open && setBasis(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting ? `'${deleting.careItemName}' 할 일을 삭제할까요?` : ""}
        description="앞으로 오늘 할 일에 뜨지 않아요. 체크 리스트에서 다시 켤 수 있어요."
        confirmLabel="삭제"
        tone="inverse"
        pending={disable.isPending}
        onConfirm={() => deleting && disable.mutate(deleting)}
      />
      <ConfirmDialog
        open={alreadyOpen}
        onOpenChange={setAlreadyOpen}
        title="다른 기기에서 이미 기록했어요"
        description="목록을 새로 불러올게요."
        confirmLabel="확인"
        cancelLabel={null}
        onConfirm={() => {
          setAlreadyOpen(false);
          void refresh();
        }}
      />
    </>
  );

  // openMenu: 할 일 줄을 누르면 할 일 시트(H02). menuFor 는 ⋯ 메뉴(Menu)로 그리고 싶은 화면용
  return { check, openMenu: setMenuTask, menuFor, openBasis, checkingId, sheets };
}
