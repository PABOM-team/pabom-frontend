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

it("기록을 저장하면 record_add 하나, 이름과 ID 는 없다", async () => {
  vi.spyOn(recordsApi, "create").mockResolvedValue(saved);
  await save();
  await waitFor(() =>
    expect(log).toEqual([["record_add", { care_item: "MISTING", pet_count: 1, app_env: "dev" }]]),
  );
});

it("되돌려도 다른 이벤트를 보내지 않는다", async () => {
  vi.spyOn(recordsApi, "create").mockResolvedValue(saved);
  const remove = vi.spyOn(recordsApi, "remove").mockResolvedValue(undefined as never);
  await save();
  await userEvent.click(await screen.findByRole("button", { name: "되돌리기" }));
  await waitFor(() => expect(remove).toHaveBeenCalled());
  expect(log.map(([name]) => name)).toEqual(["record_add"]);
});

it("저장에 실패하면 보내지 않는다", async () => {
  vi.spyOn(recordsApi, "create").mockRejectedValue(new Error("실패"));
  await save();
  expect(await screen.findByText("저장하지 못했어요.")).toBeInTheDocument();
  expect(log).toEqual([]);
});
