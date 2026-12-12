"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { PetPhoto, petQueries } from "@/entities/pet";
import { CareItemIcon } from "@/entities/record";
import { drawCardImage, HandoverGate, saveImage, useHandoverCard } from "@/features/handover";
import { track } from "@pabom/core/analytics/analytics";
import { appEnvOf } from "@pabom/core/analytics/values";
import { env } from "@pabom/core/config/env";
import {
  handoverAppLink,
  handoverPath,
  type HandoverActivePreview,
} from "@pabom/core/domain/handover";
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
import { useTouchDevice } from "@/shared/lib/use-touch-device";
import { Group, GroupRow, RowText, SectionLabel } from "@/shared/ui/group";
import { ChevronRightIcon } from "@/shared/ui/icons";
import { PabomLogo } from "@/shared/ui/pabom-logo";
import { PhotoViewer } from "@/shared/ui/photo-viewer";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { toast } from "@/shared/ui/toast";
import { HandoverFooter } from "./handover-footer";

/** SCR-T02 받은 돌봄 카드 (로그인 없이 본다) */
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
  const touch = useTouchDevice();

  const save = useMutation({
    mutationFn: async () =>
      saveImage(await drawCardImage(card), handoverFileName(pet.name, "card")),
    onMutate: () => track("handover_share", { via: "image" }),
    onError: () => toast("이미지로 저장하지 못했어요."),
  });

  return (
    <Screen>
      <ScreenBody flush className="px-4 pt-0 pb-8">
        <header className="flex h-13 items-center justify-between">
          <PabomLogo size="sm" />
        </header>
        <PetPhoto src={card.photoUrl} className="aspect-[358/300] w-full" iconSize={56} />
        <h1 className="mt-5 text-title-sm whitespace-pre-line text-foreground">
          {handoverTitle(card)}
        </h1>
        <p className="mt-2 text-body-lg text-muted-foreground">
          <strong className="font-semibold text-primary">{expiry.strong}</strong> · {expiry.rest}
        </p>

        <div className="mt-5 rounded-2xl bg-card px-4 py-4">
          <p className="text-title-xs text-foreground">{pet.name}</p>
          <p className="mt-1 text-body-lg text-muted-foreground">{handoverPetLine(pet)}</p>
          <dl className="mt-3 border-t border-border pt-2">
            {[
              ["생애 단계", lifeStageName(pet.lifeStageCode)],
              ["분양일", formatMonthDayKo(card.handoverDate)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between py-1.5 text-body-lg">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {card.routines?.length ? (
          <>
            <SectionLabel>
              체크 리스트 <span className="text-primary">{card.routines.length}</span>
            </SectionLabel>
            <Group>
              {card.routines.map((routine, i) => (
                <GroupRow key={`${routine.careItemName}-${i}`} divider={i > 0} dividerInset={64}>
                  <CareItemIcon code={routine.careItem} />
                  <RowText title={routine.careItemName} description={routine.intervalText} />
                </GroupRow>
              ))}
            </Group>
            <p className="mt-2 text-body-md text-muted-foreground">
              등록한 뒤 내 환경에 맞게 바꿀 수 있어요
            </p>
          </>
        ) : null}

        {card.photos.length > 0 ? (
          <>
            <SectionLabel>
              사진 <span className="text-primary">{card.photos.length}</span>
            </SectionLabel>
            <div className="-mx-4 scrollbar-none flex gap-2 overflow-x-auto px-4">
              {card.photos.map((photo, i) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`사진 ${i + 1} 크게 보기`}
                  onClick={() => setPhotoIndex(i)}
                  className="size-28 shrink-0 overflow-hidden rounded-xl bg-primary-100 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" className="size-full object-cover" />
                </button>
              ))}
            </div>
          </>
        ) : null}

        {summary.length > 0 ? (
          <>
            <SectionLabel>
              {recordDaysLabel(card.recordDays)}{" "}
              <span className="text-body-md font-medium text-muted-foreground">
                · {handoverRecordPeriod(card)}
              </span>
            </SectionLabel>
            <Group>
              {summary.map((row, i) => (
                <GroupRow key={row.title} divider={i > 0} dividerInset={64}>
                  <CareItemIcon code={row.careItem} />
                  <RowText title={row.title} description={row.line} />
                </GroupRow>
              ))}
              <GroupRow href={`${handoverPath(code)}/records`} divider>
                <span className="flex-1 text-body-lg font-medium text-primary">
                  기록 {card.records.length}개 모두 보기
                </span>
                <ChevronRightIcon className="size-5 text-subtle-foreground" />
              </GroupRow>
            </Group>
          </>
        ) : null}
        {card.canAccept ? <MemberLine /> : null}
      </ScreenBody>

      <HandoverFooter code={code} card={card}>
        <div className="flex justify-center gap-5">
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate()}
            className="min-h-9 text-body-lg font-medium text-secondary-text disabled:opacity-50"
          >
            이미지로 저장
          </button>
          {touch ? <OpenInApp code={code} /> : null}
        </div>
      </HandoverFooter>
      <PhotoViewer
        open={photoIndex !== null}
        onOpenChange={(open) => !open && setPhotoIndex(null)}
        photos={card.photos}
        initialIndex={photoIndex ?? 0}
      />
    </Screen>
  );
}

/** 파봄 회원으로 로그인되어 있어요 · 콩이 외 2마리 */
function MemberLine() {
  const { data: pets } = useQuery(petQueries.list());
  const first = pets?.[0]?.name;
  const mine = first ? ` · ${first}${pets.length > 1 ? ` 외 ${pets.length - 1}마리` : ""}` : "";
  return (
    <p className="mt-5 text-center text-body-md text-muted-foreground">
      파봄 회원으로 로그인되어 있어요{mine}
    </p>
  );
}

/** 설치된 앱으로 같은 카드를 연다. 앱이 없으면 이 화면에 남아 안내한다 */
function OpenInApp({ code }: { code: string }) {
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      onClick={() => {
        window.location.href = handoverAppLink(code, appEnvOf(env.apiBaseUrl));
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          if (!document.hidden) toast("앱이 열리지 않으면 여기서 바로 등록해 주세요");
        }, 2000);
      }}
      className="flex min-h-9 items-center text-body-lg font-medium text-primary"
    >
      파봄 앱에서 열기
    </button>
  );
}
