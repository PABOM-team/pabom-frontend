import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom 에는 화면 크기·움직임 줄이기 조회가 없다
window.matchMedia ??= vi.fn((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
}));

// jsdom 에는 Web Animations 가 없다
Element.prototype.animate ??= () =>
  ({ cancel: () => undefined, finish: () => undefined, finished: Promise.resolve() }) as never;

// vitest 전역을 켜지 않아 화면을 직접 치운다
afterEach(cleanup);
