"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { LoginButtons } from "@/features/auth";
import { handoverAcceptPath, type HandoverActivePreview } from "@pabom/core/domain/handover";
import { handoverImportLine } from "@pabom/core/entities/handover";
import { Button } from "@/shared/ui/button";
import { ScreenFooter } from "@/shared/ui/screen";
import { Sheet } from "@/shared/ui/sheet";

/** 아래 고정 버튼. 로그인했으면 바로 등록, 아니면 계정 고르기, 내가 보낸 카드면 목록으로 */
export function HandoverFooter({
  code,
  card,
  children,
}: {
  code: string;
  card: HandoverActivePreview;
  children?: ReactNode;
}) {
  const [loginOpen, setLoginOpen] = useState(false);
  const { name } = card.pet;

  if (card.cannotAcceptReason === "SELF") {
    return (
      <ScreenFooter className="px-4">
        <p className="text-center text-body-md text-muted-foreground">
          내가 보낸 카드예요. 받는 분에게는 이렇게 보여요
        </p>
        <Button asChild size="xl">
          <Link href="/settings/handover-cards">보낸 카드 보기</Link>
        </Button>
        {children}
      </ScreenFooter>
    );
  }

  return (
    <ScreenFooter className="px-4">
      <p className="text-center text-body-md text-muted-foreground">
        {handoverImportLine(card, "그대로")}
      </p>
      {card.canAccept ? (
        <Button asChild size="xl">
          <Link href={handoverAcceptPath(code)}>내 개체로 가져오기</Link>
        </Button>
      ) : (
        <Button size="xl" onClick={() => setLoginOpen(true)}>
          {name} 등록하기
        </Button>
      )}
      {children}
      <Sheet
        open={loginOpen}
        onOpenChange={setLoginOpen}
        title="어떤 계정으로 시작할까요?"
        description={handoverImportLine(card, "바로")}
      >
        <LoginButtons
          next={handoverAcceptPath(code)}
          labels={{
            kakao: "카카오로 시작하고 등록하기",
            google: "Google로 시작하고 등록하기",
          }}
        />
        <Button variant="ghost" size="xl" className="mt-1" onClick={() => setLoginOpen(false)}>
          다음에 할게요
        </Button>
      </Sheet>
    </ScreenFooter>
  );
}
