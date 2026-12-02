import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HTTPError } from "ky";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { recordsApi, routinesApi } from "@pabom/core/api/endpoints";
import { SKIP_REASONS } from "@pabom/core/domain/care";
import type { Task } from "@pabom/core/domain/today";
import { todayYmd } from "@pabom/core/lib/date";
import { Toaster } from "@/shared/ui/toast";
import { useTaskActions } from ".";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  usePathname: () => "/home",
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
const sent = () =>
  log.map(([name, params]) => [
    name,
    Object.fromEntries(Object.entries(params).filter(([key]) => key !== "app_env")),
  ]);

const task = (over: Partial<Task> = {}): Task => ({
  routineId: "777001",
  petId: "777002",
  petName: "비밀콩이",
  careItem: "MISTING",
  careItemName: "분무",
  recordKind: "check",
  title: "분무",
  foodName: null,
  intervalDays: 1,
  dueOn: todayYmd(),
  originalDueOn: null,
  overdueDays: 0,
  state: "todo",
  record: null,
  ...over,
});

const record = {
  id: "777003",
  occurredAt: "2026-11-30T09:00:00.000Z",
  intake: null,
  weightG: null,
  skipReason: null,
};

/** 화면 대신 체크와 할 일 메뉴만 보이는 자리 */
function Host({ of, source }: { of: Task; source: "home" | "pet_detail" }) {
  const actions = useTaskActions({
    source,
    onEditRecord: () => undefined,
    onEditRoutine: () => undefined,
  });
  return (
    <>
      <button onClick={() => actions.check(of)}>체크</button>
      {actions.menuFor(of).map((item) => (
        <button key={item.label} onClick={item.onSelect}>
          메뉴 {item.label}
        </button>
      ))}
      {actions.sheets}
      <Toaster />
    </>
  );
}

const open = (of: Task, source: "home" | "pet_detail" = "home") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: 0 } } })}>
      <Host of={of} source={source} />
    </QueryClientProvider>,
  );
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const pressIn = async (name: string) =>
  userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name }));

const completed = { record, routine: {}, todayState: "done" } as never;

beforeEach(() => {
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

it("지난 할 일을 홈에서 완료", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  open(task({ overdueDays: 3 }));
  await press("체크");
  await waitFor(() =>
    expect(sent()).toEqual([
      [
        "task_complete",
        { care_item: "MISTING", source: "home", overdue: "yes", input: "check", has_memo: "no" },
      ],
    ]),
  );
});

it("오늘 할 일을 개체 상세에서 완료", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  open(task(), "pet_detail");
  await press("체크");
  await waitFor(() =>
    expect(sent()).toEqual([
      [
        "task_complete",
        {
          care_item: "MISTING",
          source: "pet_detail",
          overdue: "no",
          input: "check",
          has_memo: "no",
        },
      ],
    ]),
  );
});

it("코드 모양이 아닌 항목은 이름이 나가지 않는다", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  open(task({ careItem: "우리 콩이 약" }));
  await press("체크");
  await waitFor(() => expect(log).toHaveLength(1));
  expect(log[0]![1].care_item).toBe("OTHER");
});

it("다른 기기에서 이미 기록했으면 완료 대신 실패 이유만 보낸다", async () => {
  const error = new HTTPError(
    new Response(null, { status: 409 }),
    new Request("https://x.test"),
    {} as never,
  );
  error.data = { error: { code: "ALREADY_RECORDED", message: "이미 기록했어요" } };
  vi.spyOn(routinesApi, "complete").mockRejectedValue(error);
  open(task());
  await press("체크");
  expect(await screen.findByText("다른 기기에서 이미 기록했어요")).toBeInTheDocument();
  expect(sent()).toEqual([
    [
      "save_fail",
      { target: "task", action: "complete", care_item: "MISTING", reason: "ALREADY_RECORDED" },
    ],
  ]);
});

it("토스트에서 되돌리면 task_undo(toast)", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  vi.spyOn(recordsApi, "remove").mockResolvedValue(undefined as never);
  open(task());
  await press("체크");
  await userEvent.click(await screen.findByRole("button", { name: "되돌리기" }));
  await waitFor(() =>
    expect(sent().at(-1)).toEqual(["task_undo", { care_item: "MISTING", undo_from: "toast" }]),
  );
});

it("되돌리기에 실패하면 task_undo 대신 save_fail", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  vi.spyOn(recordsApi, "remove").mockRejectedValue(new Error("실패"));
  open(task());
  await press("체크");
  await userEvent.click(await screen.findByRole("button", { name: "되돌리기" }));
  expect(await screen.findByText("되돌리지 못했어요.")).toBeInTheDocument();
  expect(sent().map(([name]) => name)).toEqual(["task_complete", "save_fail"]);
  expect(sent()[1]![1]).toMatchObject({ target: "task", action: "undo" });
});

it("메뉴에서 완료를 취소하면 task_undo(menu)", async () => {
  vi.spyOn(recordsApi, "remove").mockResolvedValue(undefined as never);
  open(task({ state: "done", record }));
  await press("메뉴 완료 취소");
  await waitFor(() =>
    expect(sent()).toEqual([["task_undo", { care_item: "MISTING", undo_from: "menu" }]]),
  );
});

it("건너뛰기를 취소한 것은 task_undo 가 아니라 task_skip_cancel", async () => {
  const remove = vi.spyOn(recordsApi, "remove").mockResolvedValue(undefined as never);
  open(task({ state: "skipped", record: { ...record, skipReason: "기타" } }));
  await press("메뉴 건너뛰기 취소");
  await waitFor(() => expect(remove).toHaveBeenCalled());
  await waitFor(() =>
    expect(sent()).toEqual([["task_skip_cancel", { care_item: "MISTING", source: "home" }]]),
  );
});

it("이유를 골라 건너뛰면 칩 코드만 보내고 칩 글자는 보내지 않는다", async () => {
  vi.spyOn(routinesApi, "skip").mockResolvedValue(completed);
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("메뉴 이번만 건너뛰기");
  await userEvent.click(await screen.findByText(SKIP_REASONS[0]));
  await pressIn("건너뛰기");
  await waitFor(() =>
    expect(sent()).toEqual([
      ["task_skip", { care_item: "FEED", has_reason: "yes", skip_reason: "PET_CONDITION" }],
    ]),
  );
  expect(JSON.stringify(log)).not.toContain(SKIP_REASONS[0]);
});

it("이유 없이 건너뛰기", async () => {
  vi.spyOn(routinesApi, "skip").mockResolvedValue(completed);
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("메뉴 이번만 건너뛰기");
  await pressIn("건너뛰기");
  await waitFor(() =>
    expect(sent()).toEqual([
      ["task_skip", { care_item: "FEED", has_reason: "no", skip_reason: "none" }],
    ]),
  );
});

it("미루면 task_postpone", async () => {
  vi.spyOn(routinesApi, "postpone").mockResolvedValue({} as never);
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("메뉴 미루기");
  await pressIn("미루기");
  await waitFor(() =>
    expect(sent()).toEqual([
      ["task_postpone", { care_item: "FEED", postpone_days: expect.any(Number), via: "chip" }],
    ]),
  );
});

it("개체 이름과 ID 가 어느 이벤트에도 없다", async () => {
  vi.spyOn(routinesApi, "complete").mockResolvedValue(completed);
  open(task());
  await press("체크");
  await waitFor(() => expect(log).toHaveLength(1));
  ["비밀콩이", "777001", "777002", "777003"].forEach((secret) =>
    expect(JSON.stringify(log)).not.toContain(secret),
  );
});

it("값을 넣는 완료 창을 열었다 그냥 닫으면 start·exit", async () => {
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("체크");
  await waitFor(() => expect(sent().map(([name]) => name)).toEqual(["task_complete_start"]));
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(sent().at(-1)).toEqual([
      "task_complete_exit",
      { care_item: "FEED", source: "home", dirty: "no" },
    ]),
  );
});

it("할 일을 삭제하면 task_delete", async () => {
  vi.spyOn(routinesApi, "update").mockResolvedValue({} as never);
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("메뉴 삭제하기");
  await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
  await waitFor(() =>
    expect(sent()).toEqual([["task_delete", { care_item: "FEED", source: "home" }]]),
  );
});

it("저장 중에 완료 창을 닫아도 저장이 성공하면 이탈로 세지 않는다", async () => {
  const done: { resolve: (value: never) => void } = { resolve: () => undefined };
  vi.spyOn(routinesApi, "complete").mockReturnValue(
    new Promise((resolve) => (done.resolve = resolve)) as never,
  );
  open(task({ careItem: "FEED", recordKind: "intake" }));
  await press("체크");
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(await within(dialog).findByRole("radio", { name: "전부 먹음" }));
  await userEvent.click(within(dialog).getByRole("button", { name: "기록하기" }));
  await userEvent.keyboard("{Escape}");
  done.resolve(completed);
  await waitFor(() =>
    expect(sent().map(([name]) => name)).toEqual(["task_complete_start", "task_complete"]),
  );
  expect(sent()[1]![1]).toMatchObject({ input: "sheet", duration_sec: expect.any(Number) });
});
