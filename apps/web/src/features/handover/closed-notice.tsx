import type { ReactNode } from "react";
import { ExclamationCircleIcon } from "@/shared/ui/icons";
import { ScreenCenter } from "@/shared/ui/screen";

/** 열 수 없는 카드의 안내 (만료 · 취소 · 이미 등록 · 없는 링크) */
export function ClosedNotice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: ReactNode;
}) {
  return (
    <ScreenCenter className="items-center px-6 pb-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-gray-200 text-muted-foreground">
        <ExclamationCircleIcon className="size-8" />
      </span>
      <h1 className="mt-5 text-title-sm whitespace-pre-line text-foreground">{title}</h1>
      <p className="mt-2.5 text-body-lg whitespace-pre-line text-muted-foreground">{body}</p>
      <div className="mt-7 w-54">{action}</div>
    </ScreenCenter>
  );
}
