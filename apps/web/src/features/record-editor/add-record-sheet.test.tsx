import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { petsApi, recordsApi, routinesApi, speciesApi } from "@pabom/core/api/endpoints";
import type { Pet } from "@pabom/core/domain/pet";
import type { Routine } from "@pabom/core/domain/routine";
import { Toaster } from "@/shared/ui/toast";
import { AddRecordSheet } from "./add-record-sheet";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  usePathname: () => "/home",
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];

const pet = { id: "999001", name: "비밀콩이", speciesId: "crested_gecko" } as Pet;
const routine = {
  id: "999002",
  petId: "999001",
  careItem: "MISTING",
  careItemName: "분무",
  recordKind: "check",
  enabled: true,
} as Routine;

beforeEach(() => {
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
  vi.spyOn(petsApi, "list").mockResolvedValue([pet]);
  vi.spyOn(routinesApi, "list").mockResolvedValue([routine]);
  vi.spyOn(speciesApi, "list").mockResolvedValue([]);
  vi.spyOn(recordsApi, "list").mockResolvedValue({ items: [], nextCursor: null });
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

/** 저장하면 닫히는 시트 (홈과 같다) */
function Host() {
  const [open, setOpen] = useState(true);
  return (
    <AddRecordSheet
      open={open}
      onOpenChange={setOpen}
      defaultPetId="999001"
      defaultItem="MISTING"
      entry="home_add"
    />
  );
}

async function save() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Host />
      <Toaster />
    </QueryClientProvider>,
  );
  const button = await screen.findByRole("button", { name: "기록하기" });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

const saved = { id: "999003", petId: "999001", weightG: null } as never;

it("기록을 저장하면 start·단계·record_add, 이름과 ID 는 없다", async () => {
  vi.spyOn(recordsApi, "create").mockResolvedValue(saved);
  await save();
  await waitFor(() =>
    expect(log).toEqual([
      ["record_start", { entry: "home_add", preset_pet: "yes", app_env: "dev" }],
      ["record_step", { step_name: "value", entry: "home_add", app_env: "dev" }],
      [
        "record_add",
        {
          care_item: "MISTING",
          pet_count: 1,
          has_memo: "no",
          has_photo: "no",
          backdated: "no",
          duration_sec: expect.any(Number),
          app_env: "dev",
        },
      ],
    ]),
  );
});

it("되돌리면 record_add_undo", async () => {
  vi.spyOn(recordsApi, "create").mockResolvedValue(saved);
  const remove = vi.spyOn(recordsApi, "remove").mockResolvedValue(undefined as never);
  await save();
  await userEvent.click(await screen.findByRole("button", { name: "되돌리기" }));
  await waitFor(() =>
    expect(log.map(([name]) => name)).toEqual([
      "record_start",
      "record_step",
      "record_add",
      "record_add_undo",
    ]),
  );
  expect(remove).toHaveBeenCalled();
});

it("저장에 실패하면 record_add 대신 save_fail", async () => {
  vi.spyOn(recordsApi, "create").mockRejectedValue(new Error("실패"));
  await save();
  expect(await screen.findByText("저장하지 못했어요.")).toBeInTheDocument();
  expect(log.map(([name]) => name)).toEqual(["record_start", "record_step", "save_fail"]);
  expect(log[2]![1]).toMatchObject({ target: "record", action: "add", care_item: "MISTING" });
});

it("개체가 한 마리면 목록이 늦게 와도 '누구' 단계를 보내지 않는다", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddRecordSheet open onOpenChange={() => undefined} entry="home_add" />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(log.filter(([name]) => name === "record_step").map(([, p]) => p.step_name)).toEqual([
      "what",
    ]),
  );
});

it("저장하지 않고 닫으면 record_exit", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Host />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "기록하기" });
  await userEvent.keyboard("{Escape}");
  await waitFor(() =>
    expect(log.at(-1)).toEqual([
      "record_exit",
      { step_name: "value", dirty: "no", entry: "home_add", app_env: "dev" },
    ]),
  );
});
