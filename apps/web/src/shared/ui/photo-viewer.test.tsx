import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PhotoViewer } from "./photo-viewer";

// jsdom 에는 스크롤 이동이 없다
Element.prototype.scrollTo ??= () => undefined;

const photos = [
  { id: "a", url: "https://img.test/a.jpg" },
  { id: "b", url: "https://img.test/b.jpg" },
];

const open = (onOpenChange = vi.fn()) => {
  render(
    <PhotoViewer
      open
      onOpenChange={onOpenChange}
      photos={photos}
      title="콩이 · 메모 · 10월 5일 (월)"
      memo="탈피를 시작했어요."
    />,
  );
  return onOpenChange;
};

/** 사진 한 장의 손가락을 받는 칸 */
const frameOf = (index: number) => {
  const frame = screen.getByRole("dialog").querySelectorAll("img")[index]?.parentElement;
  if (!frame) throw new Error("no frame");
  return frame;
};

it("위에 몇 번째인지, 아래에 어느 기록인지와 메모를 보이고 점은 두지 않는다 (Figma ③-3)", () => {
  open();
  expect(screen.getByText("1 / 2")).toBeInTheDocument();
  expect(screen.getByText("콩이 · 메모 · 10월 5일 (월)")).toHaveClass("font-semibold");
  expect(screen.getByText("탈피를 시작했어요.")).toHaveClass("text-gray-400");
  expect(screen.getByRole("dialog").querySelectorAll(".rounded-full.size-1\\.5")).toHaveLength(0);
});

it("아래로 충분히 밀면 닫히고, 조금 밀다 놓으면 그대로다", () => {
  const onOpenChange = open();
  const frame = frameOf(0);

  fireEvent.pointerDown(frame, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 100 });
  fireEvent.pointerMove(frame, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 150 });
  fireEvent.pointerUp(frame, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 150 });
  expect(onOpenChange).not.toHaveBeenCalled();

  fireEvent.pointerDown(frame, { pointerId: 2, pointerType: "touch", clientX: 100, clientY: 100 });
  fireEvent.pointerMove(frame, { pointerId: 2, pointerType: "touch", clientX: 100, clientY: 300 });
  fireEvent.pointerUp(frame, { pointerId: 2, pointerType: "touch", clientX: 100, clientY: 300 });
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("두 손가락으로 벌리면 확대하고, 확대한 동안은 옆으로 넘기지 않는다", () => {
  open();
  const frame = frameOf(0);
  const image = frame.querySelector("img");

  fireEvent.pointerDown(frame, { pointerId: 1, pointerType: "touch", clientX: 100, clientY: 100 });
  fireEvent.pointerDown(frame, { pointerId: 2, pointerType: "touch", clientX: 200, clientY: 100 });
  fireEvent.pointerMove(frame, { pointerId: 2, pointerType: "touch", clientX: 300, clientY: 100 });
  expect(image?.style.transform).toContain("scale(2)");
  expect(frame).toHaveStyle({ touchAction: "none" });

  fireEvent.pointerUp(frame, { pointerId: 2, pointerType: "touch" });
  fireEvent.pointerUp(frame, { pointerId: 1, pointerType: "touch" });
  expect(frame.parentElement).toHaveClass("overflow-hidden");
});
