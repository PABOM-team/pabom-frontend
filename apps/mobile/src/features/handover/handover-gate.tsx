import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { isHandoverCode, type HandoverActivePreview } from "@pabom/core/domain/handover";
import {
  handoverClosedNotice,
  handoverQueries,
  isHandoverNotFound,
} from "@pabom/core/entities/handover";
import { LoadError, Skeleton } from "@/shared/ui/display";
import { PAGE_PADDING } from "@/shared/ui/group";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";
import { ClosedNotice } from "./closed-notice";

/** 주소의 카드를 불러온다. 코드 모양이 틀리면 부르지 않고 없는 카드로 본다 */
export function useHandoverCard() {
  const { code = "" } = useLocalSearchParams<{ code: string }>();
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
        <TopBar leading="close" title="" fallbackHref="/" />
        <ClosedNotice {...notice} action={{ label: "파봄 홈으로", href: "/" }} />
      </Screen>
    );
  }
  if (!card) {
    return (
      <Screen>
        <TopBar leading="close" title="" fallbackHref="/" />
        {query.isError ? (
          <LoadError
            screen="handover_preview"
            error={query.error}
            style={{ flex: 1, justifyContent: "center" }}
            onRetry={() => query.refetch()}
          />
        ) : (
          <ScreenBody flush gap={16} contentStyle={{ paddingHorizontal: PAGE_PADDING }}>
            <Skeleton width="100%" height={280} />
            <Skeleton width={240} height={64} />
            <Skeleton width="100%" height={160} />
          </ScreenBody>
        )}
      </Screen>
    );
  }
  return children(card as HandoverActivePreview);
}
