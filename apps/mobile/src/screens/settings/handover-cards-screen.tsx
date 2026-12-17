import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { PAGE_PADDING, RoundThumb } from "@/shared/ui/group";
import { LinkIcon } from "@/shared/ui/icons";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";
import { TopBar } from "@/shared/ui/top-bar";

/** SCR-T04 보낸 인계 카드 */
export function HandoverCardsScreen() {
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
            action={{ label: "내 개체 보기", onPress: () => router.push("/pets") }}
            style={styles.center}
          />
        ) : (
          <ScreenBody flush gap={12} contentStyle={styles.body}>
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
        <LoadError
          screen="handover_cards"
          error={query.error}
          style={styles.center}
          onRetry={() => query.refetch()}
        />
      ) : (
        <ScreenBody flush gap={12} contentStyle={styles.body}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} width="100%" height={128} />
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
    <View style={styles.card}>
      <View style={styles.head}>
        <RoundThumb src={card.photoUrl} dim={status !== "ACTIVE"} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={styles.nameLine}>
            <Text variant="body-xl" weight="semibold" numberOfLines={1} style={styles.name}>
              {card.petName}
            </Text>
            <Badge tone={status === "ACTIVE" ? "primary" : "hint"}>
              {HANDOVER_STATUS_LABEL[status]}
            </Badge>
          </View>
          <Text variant="body-md" color={semantic.mutedForeground}>
            {handoverDatesLine(card)}
          </Text>
        </View>
      </View>
      <Text variant="body-md" color={semantic.secondaryText}>
        {handoverScopeLine(card.scope)}
      </Text>
      {status === "ACTIVE" && url ? (
        <View style={styles.actions}>
          <Button variant="secondary" style={styles.action} onPress={() => void copyLink(url)}>
            링크 복사
          </Button>
          <Button variant="secondary" style={styles.action} onPress={() => onQr(url)}>
            QR
          </Button>
          <Button variant="secondary" style={styles.action} onPress={onRevoke}>
            카드 취소
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center" },
  body: { paddingHorizontal: PAGE_PADDING },
  card: { gap: 12, padding: 16, borderRadius: radius["2xl"], backgroundColor: semantic.card },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flexShrink: 1 },
  actions: { flexDirection: "row", gap: 8 },
  action: { flex: 1, paddingHorizontal: 8 },
});
