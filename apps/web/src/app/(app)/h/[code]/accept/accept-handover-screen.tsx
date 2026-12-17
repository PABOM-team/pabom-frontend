"use client";

import Link from "next/link";
import {
  AcceptHandoverForm,
  ClosedNotice,
  HandoverGate,
  useHandoverCard,
} from "@/features/handover";
import { handoverPath } from "@pabom/core/domain/handover";
import { Button } from "@/shared/ui/button";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";

/** SCR-T03 인계 카드로 등록하기 (로그인 · 약관 동의 뒤) */
export function AcceptHandoverScreen() {
  const state = useHandoverCard();
  return (
    <HandoverGate state={state}>
      {(card) => (
        <Screen>
          <TopBar title="인계 카드로 등록하기" fallbackHref={handoverPath(state.code)} />
          {card.cannotAcceptReason === "SELF" ? (
            <ClosedNotice
              title={"내가 보낸\n카드예요"}
              body="보낸 카드는 다른 사람만 등록할 수 있어요."
              action={
                <Button asChild variant="white" size="lg" className="w-full">
                  <Link href="/settings/handover-cards">보낸 카드 보기</Link>
                </Button>
              }
            />
          ) : (
            <AcceptHandoverForm code={state.code} card={card} />
          )}
        </Screen>
      )}
    </HandoverGate>
  );
}
