import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { LoginButtons } from "@/features/auth";
import { handoverAcceptPath, type HandoverActivePreview } from "@pabom/core/domain/handover";
import { handoverImportLine } from "@pabom/core/entities/handover";
import { Button } from "@/shared/ui/button";
import { PAGE_PADDING } from "@/shared/ui/group";
import { ScreenFooter } from "@/shared/ui/screen";
import { Sheet } from "@/shared/ui/sheet";
import { Text } from "@/shared/ui/text";
import { semantic } from "@/shared/ui/theme";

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

  if (card.cannotAcceptReason === "SELF") {
    return (
      <ScreenFooter style={{ paddingHorizontal: PAGE_PADDING }}>
        <FooterNote>내가 보낸 카드예요. 받는 분에게는 이렇게 보여요</FooterNote>
        <Button size="xl" onPress={() => router.push("/settings/handover-cards")}>
          보낸 카드 보기
        </Button>
        {children}
      </ScreenFooter>
    );
  }

  return (
    <ScreenFooter style={{ paddingHorizontal: PAGE_PADDING }}>
      <FooterNote>{handoverImportLine(card, "그대로")}</FooterNote>
      {card.canAccept ? (
        <Button
          size="xl"
          onPress={() => router.push({ pathname: "/h/[code]/accept", params: { code } })}
        >
          내 개체로 가져오기
        </Button>
      ) : (
        <Button size="xl" onPress={() => setLoginOpen(true)}>
          {`${card.pet.name} 등록하기`}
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
        <Button
          variant="ghost"
          size="xl"
          style={{ marginTop: 4 }}
          onPress={() => setLoginOpen(false)}
        >
          다음에 할게요
        </Button>
      </Sheet>
    </ScreenFooter>
  );
}

export function FooterNote({ children }: { children: ReactNode }) {
  return (
    <Text variant="body-md" color={semantic.mutedForeground} align="center">
      {children}
    </Text>
  );
}
