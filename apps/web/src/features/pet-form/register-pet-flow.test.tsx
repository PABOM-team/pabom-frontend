import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { petsApi, recordsApi, routinesApi, speciesApi } from "@pabom/core/api/endpoints";
import type { Pet } from "@pabom/core/domain/pet";
import { toSpeciesList } from "@pabom/core/domain/species";
import { RegisterPetFlow } from "./register-pet-flow";

const nav = vi.hoisted(() => ({ router: { replace: vi.fn(), push: vi.fn(), back: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  usePathname: () => "/pets/new",
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
const sent = () =>
  log.map(([name, params]) => [
    name,
    Object.fromEntries(Object.entries(params).filter(([key]) => key !== "app_env")),
  ]);
const names = () => log.map(([name]) => name);

const pet: Pet = {
  id: "888001",
  name: "비밀콩이",
  speciesId: "crested_gecko",
  morph: null,
  sex: "unknown",
  hatchedOn: null,
  lifeStageCode: "unknown",
  lifeStageSource: "manual",
  stageUncertain: false,
  acquiredOn: null,
  photoUrl: null,
  createdAt: "2026-11-30T00:00:00.000Z",
  todayRemaining: 0,
  recordCount: 0,
  firstRecordOn: null,
} as Pet;

const later = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  log = [];
  nav.router.replace.mockClear();
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
  });
  vi.spyOn(speciesApi, "list").mockResolvedValue(
    toSpeciesList([
      {
        id: 1,
        code: "CRESTED",
        commonName: "크레스티드 게코",
        category: "LIZARD",
        displayOrder: 1,
      },
    ]),
  );
  vi.spyOn(speciesApi, "morphs").mockResolvedValue([]);
  vi.spyOn(routinesApi, "list").mockReturnValue(new Promise(() => undefined));
});
afterEach(async () => {
  // 이 테스트의 화면이 닫히며 남기는 이탈이 다음 테스트에 섞이지 않게 기다린다
  cleanup();
  await later();
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

const open = (onboarding = false, strict = false) => {
  const flow = (
    <QueryClientProvider client={new QueryClient()}>
      <RegisterPetFlow onboarding={onboarding} />
    </QueryClientProvider>
  );
  return render(strict ? <StrictMode>{flow}</StrictMode> : flow);
};
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

/** 3단계까지 가서 이름을 적는다 */
async function fill() {
  await press("다음");
  await userEvent.click(await screen.findByText("크레스티드 게코"));
  await press("다음");
  await userEvent.type(await screen.findByLabelText("이름"), "비밀콩이");
}

it("열면 시작, 다음을 누르면 들어간 단계를 보낸다", async () => {
  open(true);
  await fill();
  expect(sent()).toEqual([
    ["pet_register_start", { entry: "onboarding" }],
    ["pet_register_step", { step_name: "species", entry: "onboarding" }],
    ["pet_register_step", { step_name: "basic", entry: "onboarding" }],
  ]);
});

it("개발 모드의 이중 마운트에서도 시작은 하나, 이탈은 없다", async () => {
  open(false, true);
  await later();
  expect(sent()).toEqual([["pet_register_start", { entry: "in_app" }]]);
});

it("등록하면 complete 하나, 이름과 ID 는 없고 나가도 이탈이 아니다", async () => {
  vi.spyOn(petsApi, "create").mockResolvedValue(pet);
  const view = open();
  await fill();
  await press("등록하기");
  await waitFor(() => expect(names()).toContain("pet_register_complete"));
  view.unmount();
  await later();
  expect(sent().slice(3)).toEqual([
    [
      "pet_register_complete",
      {
        entry: "in_app",
        species: "crested_gecko",
        stage_known: "no",
        has_photo: "no",
        has_weight: "no",
      },
    ],
  ]);
  ["비밀콩이", "888001"].forEach((secret) => expect(JSON.stringify(log)).not.toContain(secret));
});

it("목록을 새로 불러오는 동안 화면을 닫아도 이탈로 세지 않는다", async () => {
  vi.spyOn(petsApi, "create").mockResolvedValue(pet);
  vi.spyOn(QueryClient.prototype, "invalidateQueries").mockReturnValue(
    new Promise(() => undefined),
  );
  const view = open();
  await fill();
  await press("등록하기");
  await waitFor(() => expect(names()).toContain("pet_register_complete"));
  view.unmount();
  await later();
  expect(names()).not.toContain("pet_register_exit");
});

it("등록 실패는 오류 코드만 보낸다", async () => {
  vi.spyOn(petsApi, "create").mockRejectedValue(new Error("비밀콩이를 저장하지 못했어요"));
  const record = vi.spyOn(recordsApi, "create");
  open();
  await fill();
  await press("등록하기");
  await waitFor(() => expect(sent().at(-1)).toEqual(["pet_register_fail", { reason: "unknown" }]));
  expect(record).not.toHaveBeenCalled();
});

it("'나중에 할게요'는 이탈이 아니다", async () => {
  const view = open(true);
  await press("나중에 할게요");
  view.unmount();
  await later();
  expect(names()).toEqual(["pet_register_start", "pet_register_later"]);
});

it("다른 길로 화면을 떠나면 그 단계와 입력 여부로 이탈을 남긴다", async () => {
  const view = open();
  await fill();
  view.unmount();
  await later();
  expect(sent().at(-1)).toEqual(["pet_register_exit", { step_name: "basic", dirty: "yes" }]);
});

it("아무것도 고르지 않고 떠나면 입력이 없는 이탈이다", async () => {
  const view = open();
  view.unmount();
  await later();
  expect(sent().at(-1)).toEqual(["pet_register_exit", { step_name: "group", dirty: "no" }]);
});
