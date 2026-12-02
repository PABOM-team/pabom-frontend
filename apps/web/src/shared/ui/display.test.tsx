import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { LoadError } from "./display";

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];

beforeEach(() => {
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
});
afterEach(() => configureAnalytics(undefined));

it("다시 불러오기 화면이 보이면 load_fail 한 번, 다시 그려도 한 번", () => {
  const view = render(<LoadError screen="home" error={new Error("x")} onRetry={() => undefined} />);
  view.rerender(<LoadError screen="home" error={new Error("y")} onRetry={() => undefined} />);
  expect(log).toEqual([["load_fail", { screen: "home", reason: "unknown", app_env: "dev" }]]);
});

it("회복했다가 다시 실패하면 또 센다", () => {
  const first = render(<LoadError screen="pets" onRetry={() => undefined} />);
  first.unmount();
  render(<LoadError screen="pets" onRetry={() => undefined} />);
  expect(log.map(([name]) => name)).toEqual(["load_fail", "load_fail"]);
});
