import { expect, it, vi } from "vitest";
import RootPage from "./page";

const nav = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: nav.redirect }));

const open = async (searchParams: Record<string, string | string[] | undefined>) => {
  nav.redirect.mockClear();
  await RootPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) });
  return nav.redirect.mock.calls[0]![0] as string;
};

it("홈으로 보낸다", async () => {
  expect(await open({})).toBe("/home");
});

it("어디서 왔는지(UTM)를 잃지 않고 홈으로 보낸다", async () => {
  expect(await open({ utm_source: "instagram", utm_medium: "social" })).toBe(
    "/home?utm_source=instagram&utm_medium=social",
  );
});

it("UTM 이 아닌 값은 넘기지 않는다", async () => {
  expect(await open({ code: "SECRET", next: "/pets/1", utm_source: "kakao" })).toBe(
    "/home?utm_source=kakao",
  );
});
