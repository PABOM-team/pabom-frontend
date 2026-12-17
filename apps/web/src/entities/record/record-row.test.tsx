import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { CareRecord } from "@pabom/core/domain/record";
import { RecordRow } from ".";

const record = (photos: CareRecord["photos"]): CareRecord => ({
  id: "r1",
  petId: "p1",
  petName: "콩이",
  routineId: null,
  careItem: "MEMO",
  careItemName: "메모",
  recordKind: "memo",
  type: "done",
  method: "manual",
  occurredAt: "2026-10-05T12:10:00.000Z",
  createdAt: "2026-10-05T12:10:00.000Z",
  intake: null,
  weightG: null,
  memo: "탈피를 시작했어요",
  foodName: null,
  skipReason: null,
  photos,
  revisions: [],
  revisionNo: null,
});

it("사진이 붙은 기록은 아이콘 자리에 첫 사진을 두고, 아랫줄에 사진 장수를 붙이지 않는다 (Figma 사진첩 ④)", async () => {
  const onClick = vi.fn();
  const onPhotoClick = vi.fn();
  render(
    <RecordRow
      record={record([
        { id: "a", url: "https://img.test/a.jpg" },
        { id: "b", url: "https://img.test/b.jpg" },
      ])}
      variant="list"
      date="10월 5일"
      onClick={onClick}
      onPhotoClick={onPhotoClick}
    />,
  );

  expect(screen.getByText("10월 5일 · 탈피를 시작했어요")).toBeInTheDocument();
  expect(screen.queryByText(/사진 2/)).not.toBeInTheDocument();
  const photo = screen.getByRole("button", { name: "사진 크게 보기" });
  expect(photo.querySelector("img")).toHaveAttribute("src", "https://img.test/a.jpg");

  await userEvent.click(photo);
  expect(onPhotoClick).toHaveBeenCalledOnce();
  expect(onClick).not.toHaveBeenCalled();
});

it("사진이 없는 기록은 항목 아이콘을 그대로 둔다", () => {
  render(<RecordRow record={record([])} variant="list" onClick={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "사진 크게 보기" })).not.toBeInTheDocument();
});
