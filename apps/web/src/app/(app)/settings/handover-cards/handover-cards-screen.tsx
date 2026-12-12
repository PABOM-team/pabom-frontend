"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { copyLink, QrSheet, type QrCard } from "@/features/handover";
import { track } from "@pabom/core/analytics/analytics";
import { handoverApi } from "@pabom/core/api/endpoints";
import { getErrorMessage } from "@pabom/core/api/errors";
import { queryKeys } from "@pabom/core/api/query-keys";
import type { HandoverCard } from "@pabom/core/domain/handover";
import {
  HANDOVER_STATUS_LABEL,
  handoverDatesLine,
  handoverQueries,
  handoverScopeLine,
  isHandoverStatusChanged,
  revokeInList,
} from "@pabom/core/entities/handover";
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { Badge, LoadError, Skeleton, StateMessage } from "@/shared/ui/display";
import { RoundThumb } from "@/shared/ui/group";
import { LinkIcon } from "@/shared/ui/icons";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { toast } from "@/shared/ui/toast";
import { TopBar } from "@/shared/ui/top-bar";

/** SCR-T04 보낸 인계 카드 */
export function HandoverCardsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useQuery(handoverQueries.list());
  const [qr, setQr] = useState<QrCard | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [target, setTarget] = useState<HandoverCard | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const revoke = useMutation({
    mutationFn: (card: HandoverCard) => handoverApi.revoke(card.code),
    onMutate: async (card) => {
      setConfirmOpen(false);
      await queryClient.cancelQueries({ queryKey: queryKeys.handoverCards });
      const before = queryClient.getQueryData<HandoverCard[]>(queryKeys.handoverCards);
      queryClient.setQueryData(queryKeys.handoverCards, revokeInList(before, card.code));
      return { before };
    },
    onSuccess: () => {
      track("handover_revoke", {});
      toast("카드를 취소했어요. 이제 링크가 열리지 않아요.");
    },
    onError: (error, _card, context) => {
      trackSaveFail("handover", "revoke", error);
      queryClient.setQueryData(queryKeys.handoverCards, context?.before);
      toast(
        isHandoverStatusChanged(error)
          ? "그 사이 카드 상태가 바뀌었어요."
          : getErrorMessage(error, "취소하지 못했어요."),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.handoverCards }),
  });

  return (
    <Screen>
      <TopBar title="보낸 인계 카드" fallbackHref="/settings" />
      {query.data ? (
        query.data.length === 0 ? (
          <StateMessage
            icon={<LinkIcon />}
            title="보낸 인계 카드가 없어요"
            description={"개체 상세의 ⋯ 메뉴에서\n인계 카드를 만들 수 있어요"}
            action={{ label: "내 개체 보기", onClick: () => router.push("/pets") }}
            className="flex-1 justify-center"
          />
        ) : (
          <ScreenBody flush gap={12} className="px-4">
            {query.data.map((card) => (
              <SentCard
                key={card.code}
                card={card}
                onQr={(url) => {
                  track("handover_share", { via: "qr" });
                  setQr({ petName: card.petName, url, expiresAt: card.expiresAt });
                  setQrOpen(true);
                }}
                onRevoke={() => {
                  setTarget(card);
                  setConfirmOpen(true);
                }}
              />
            ))}
          </ScreenBody>
        )
      ) : query.isError ? (
        <LoadError screen="handover_cards" error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <ScreenBody flush gap={12} className="px-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </ScreenBody>
      )}

      {/* 닫히는 동안에도 내용이 남아 있도록 마지막 카드를 들고 있는다 */}
      {qr ? <QrSheet card={qr} open={qrOpen} onOpenChange={setQrOpen} /> : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`${target?.petName ?? ""}의 카드를 취소할까요?`}
        description={"보낸 링크가 더 이상 열리지 않아요.\n다시 보내려면 새로 만들어야 해요."}
        confirmLabel="카드 취소"
        tone="danger"
        onConfirm={() => target && revoke.mutate(target)}
      />
    </Screen>
  );
}

function SentCard({
  card,
  onQr,
  onRevoke,
}: {
  card: HandoverCard;
  onQr: (url: string) => void;
  onRevoke: () => void;
}) {
  const { status, url } = card;
  return (
    <article className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-3">
        <RoundThumb src={card.photoUrl} dim={status !== "ACTIVE"} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-body-xl font-semibold text-foreground">{card.petName}</h2>
            <Badge tone={status === "ACTIVE" ? "primary" : "hint"}>
              {HANDOVER_STATUS_LABEL[status]}
            </Badge>
          </div>
          <p className="mt-0.5 text-body-md text-muted-foreground">{handoverDatesLine(card)}</p>
        </div>
      </div>
      <p className="mt-3 text-body-md text-secondary-text">{handoverScopeLine(card.scope)}</p>
      {status === "ACTIVE" && url ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => copyLink(url)}>
            링크 복사
          </Button>
          <Button variant="secondary" onClick={() => onQr(url)}>
            QR
          </Button>
          <Button variant="secondary" onClick={onRevoke}>
            카드 취소
          </Button>
        </div>
      ) : null}
    </article>
  );
}
