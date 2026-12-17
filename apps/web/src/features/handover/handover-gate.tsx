"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { isHandoverCode, type HandoverActivePreview } from "@pabom/core/domain/handover";
import {
  handoverClosedNotice,
  handoverQueries,
  isHandoverNotFound,
} from "@pabom/core/entities/handover";
import { ClosedNotice } from "./closed-notice";
import { Button } from "@/shared/ui/button";
import { LoadError, Skeleton } from "@/shared/ui/display";
import { Screen, ScreenBody, ScreenCenter } from "@/shared/ui/screen";

/** 주소의 카드를 불러온다. 코드 모양이 틀리면 부르지 않고 없는 카드로 본다 */
export function useHandoverCard() {
  const { code } = useParams<{ code: string }>();
  const valid = isHandoverCode(code);
  const query = useQuery({ ...handoverQueries.preview(code), enabled: valid });
  return { code, query, missing: !valid || isHandoverNotFound(query.error) };
}

/** 볼 수 있는 카드일 때만 안을 그린다. 불러오는 중·실패·닫힌 카드는 여기서 안내한다 */
export function HandoverGate({
  state: { query, missing },
  children,
}: {
  state: ReturnType<typeof useHandoverCard>;
  children: (card: HandoverActivePreview) => ReactNode;
}) {
  const card = query.data;
  if (missing || (card && card.status !== "ACTIVE")) {
    const notice =
      !missing && card && card.status !== "ACTIVE"
        ? handoverClosedNotice(card.status, card.expiresAt)
        : handoverClosedNotice("NOT_FOUND");
    return (
      <Screen>
        <ClosedNotice
          {...notice}
          action={
            <Button asChild variant="white" size="lg" className="w-full">
              <Link href="/welcome">파봄 알아보기</Link>
            </Button>
          }
        />
      </Screen>
    );
  }
  if (!card) {
    return (
      <Screen>
        {query.isError ? (
          <ScreenCenter>
            <LoadError
              screen="handover_preview"
              error={query.error}
              onRetry={() => query.refetch()}
            />
          </ScreenCenter>
        ) : (
          <ScreenBody flush gap={16} className="px-4 pt-14">
            <Skeleton className="h-70 rounded-2xl" />
            <Skeleton className="h-16 w-60" />
            <Skeleton className="h-40 rounded-2xl" />
          </ScreenBody>
        )}
      </Screen>
    );
  }
  return children(card as HandoverActivePreview);
}
