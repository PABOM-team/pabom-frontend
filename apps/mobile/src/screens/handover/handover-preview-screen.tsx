import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View, type ViewInstance } from "react-native";
import { PetPhoto, petQueries } from "@/entities/pet";
import { CareItemIcon } from "@/entities/record";
import {
  CardImage,
  HandoverFooter,
  HandoverGate,
  saveViewToAlbum,
  useHandoverCard,
} from "@/features/handover";
import { track } from "@pabom/core/analytics/analytics";
import type { HandoverActivePreview } from "@pabom/core/domain/handover";
import { lifeStageName } from "@pabom/core/domain/species";
import {
  handoverExpiry,
  handoverFileName,
  handoverPetLine,
  handoverRecordPeriod,
  handoverTitle,
  recordDaysLabel,
  summarizeHandoverRecords,
} from "@pabom/core/entities/handover";
import { formatMonthDayKo } from "@pabom/core/lib/date";
import { goBack } from "@/shared/lib/navigation";
import { Button } from "@/shared/ui/button";
import { Group, GroupRow, PAGE_PADDING, RowText, SectionLabel } from "@/shared/ui/group";
import { ChevronRightIcon, XIcon } from "@/shared/ui/icons";
import { PabomLogo } from "@/shared/ui/pabom-logo";
import { PhotoViewer } from "@/shared/ui/photo-viewer";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic } from "@/shared/ui/theme";
import { IconButton } from "@/shared/ui/top-bar";

/** SCR-T02 받은 돌봄 카드 (로그인 없이 본다). 웹 링크의 '파봄 앱에서 열기'로 들어온다 */
export function HandoverPreviewScreen() {
  const state = useHandoverCard();
  const { query, missing } = state;
  const status = missing ? "not_found" : query.data?.status.toLowerCase();

  const viewed = useRef(false);
  useEffect(() => {
    if (!status || viewed.current) return;
    viewed.current = true;
    track("handover_view", {
      card_status: status as "active" | "accepted" | "expired" | "revoked" | "not_found",
    });
  }, [status]);

  return (
    <HandoverGate state={state}>
      {(card) => <PreviewBody code={state.code} card={card} />}
    </HandoverGate>
  );
}

function PreviewBody({ code, card }: { code: string; card: HandoverActivePreview }) {
  const { pet } = card;
  const expiry = handoverExpiry(card.expiresAt);
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const summary = summarizeHandoverRecords(card.records, card.recordDays);
  const picture = useRef<ViewInstance>(null);
  const save = useMutation({
    mutationFn: () =>
      saveViewToAlbum(
        picture,
        handoverFileName(pet.name, "card"),
        `${pet.name}의 돌봄 카드를 사진첩에 저장했어요`,
      ),
  });

  return (
    <Screen>
      <View style={styles.header}>
        <PabomLogo size="sm" />
        <IconButton accessibilityLabel="닫기" style={styles.close} onPress={() => goBack("/")}>
          <XIcon />
        </IconButton>
      </View>
      <ScreenBody flush contentStyle={styles.body}>
        <PetPhoto src={card.photoUrl} style={styles.hero} iconSize={56} />
        <Text variant="title-sm" accessibilityRole="header" style={{ marginTop: 20 }}>
          {handoverTitle(card)}
        </Text>
        <Text variant="body-lg" color={semantic.mutedForeground} style={{ marginTop: 8 }}>
          <Text variant="body-lg" weight="semibold" color={semantic.primary}>
            {expiry.strong}
          </Text>
          {` · ${expiry.rest}`}
        </Text>

        <View style={styles.card}>
          <Text variant="title-xs">{pet.name}</Text>
          <Text variant="body-lg" color={semantic.mutedForeground} style={{ marginTop: 4 }}>
            {handoverPetLine(pet)}
          </Text>
          <View style={styles.rows}>
            {[
              ["생애 단계", lifeStageName(pet.lifeStageCode)],
              ["분양일", formatMonthDayKo(card.handoverDate)],
            ].map(([label, value]) => (
              <View key={label} style={styles.row}>
                <Text variant="body-lg" color={semantic.mutedForeground}>
                  {label}
                </Text>
                <Text variant="body-lg" weight="semibold">
                  {value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {card.routines?.length ? (
          <>
            <CountLabel label="체크 리스트" count={card.routines.length} />
            <Group>
              {card.routines.map((routine, i) => (
                <GroupRow key={`${routine.careItemName}-${i}`} divider={i > 0} dividerInset={64}>
                  <CareItemIcon code={routine.careItem} />
                  <RowText title={routine.careItemName} description={routine.intervalText} />
                </GroupRow>
              ))}
            </Group>
            <Text variant="body-md" color={semantic.mutedForeground} style={{ marginTop: 8 }}>
              등록한 뒤 내 환경에 맞게 바꿀 수 있어요
            </Text>
          </>
        ) : null}

        {card.photos.length > 0 ? (
          <>
            <CountLabel label="사진" count={card.photos.length} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.photos}
              contentContainerStyle={styles.photosContent}
            >
              {card.photos.map((photo, i) => (
                <Pressable
                  key={photo.id}
                  accessibilityRole="button"
                  accessibilityLabel={`사진 ${i + 1} 크게 보기`}
                  onPress={() => setPhotoIndex(i)}
                  style={styles.photo}
                >
                  <Image source={{ uri: photo.url }} alt="" style={StyleSheet.absoluteFill} />
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        {summary.length > 0 ? (
          <>
            <SectionLabel>
              {recordDaysLabel(card.recordDays)}{" "}
              <Text variant="body-md" weight="medium" color={semantic.mutedForeground}>
                · {handoverRecordPeriod(card)}
              </Text>
            </SectionLabel>
            <Group>
              {summary.map((row, i) => (
                <GroupRow key={row.title} divider={i > 0} dividerInset={64}>
                  <CareItemIcon code={row.careItem} />
                  <RowText title={row.title} description={row.line} />
                </GroupRow>
              ))}
              <GroupRow href={{ pathname: "/h/[code]/records", params: { code } }} divider>
                <Text
                  variant="body-lg"
                  weight="medium"
                  color={semantic.primary}
                  style={styles.grow}
                >
                  기록 {card.records.length}개 모두 보기
                </Text>
                <ChevronRightIcon size={20} color={semantic.subtleForeground} />
              </GroupRow>
            </Group>
          </>
        ) : null}
        {card.canAccept ? <MemberLine /> : null}
      </ScreenBody>

      <HandoverFooter code={code} card={card}>
        <Button
          variant="ghost"
          size="md"
          loading={save.isPending}
          onPress={() => save.mutate()}
          style={{ alignSelf: "center" }}
        >
          이미지로 저장
        </Button>
      </HandoverFooter>
      <CardImage ref={picture} card={card} />
      <PhotoViewer
        open={photoIndex !== null}
        onOpenChange={(open) => !open && setPhotoIndex(null)}
        photos={card.photos}
        initialIndex={photoIndex ?? 0}
      />
    </Screen>
  );
}

function CountLabel({ label, count }: { label: string; count: number }) {
  return (
    <SectionLabel>
      {label}{" "}
      <Text variant="body-lg" weight="semibold" color={semantic.primary}>
        {count}
      </Text>
    </SectionLabel>
  );
}

/** 파봄 회원으로 로그인되어 있어요 · 콩이 외 2마리 */
function MemberLine() {
  const { data: pets } = useQuery(petQueries.list());
  const first = pets?.[0]?.name;
  const mine = first ? ` · ${first}${pets.length > 1 ? ` 외 ${pets.length - 1}마리` : ""}` : "";
  return (
    <Text
      variant="body-md"
      align="center"
      color={semantic.mutedForeground}
      style={{ marginTop: 20 }}
    >
      파봄 회원으로 로그인되어 있어요{mine}
    </Text>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 52,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: PAGE_PADDING,
  },
  close: { marginRight: -10 },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: 0, paddingBottom: 32 },
  grow: { flex: 1, minWidth: 0 },
  hero: { width: "100%", aspectRatio: 358 / 300 },
  card: {
    marginTop: 20,
    marginBottom: 4,
    padding: 16,
    borderRadius: radius["2xl"],
    backgroundColor: semantic.card,
  },
  rows: { marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: semantic.border },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  photos: { marginHorizontal: -PAGE_PADDING, flexGrow: 0 },
  photosContent: { gap: 8, paddingHorizontal: PAGE_PADDING },
  photo: {
    width: 112,
    height: 112,
    overflow: "hidden",
    borderRadius: radius.xl,
    backgroundColor: colors.primary[100],
  },
});
