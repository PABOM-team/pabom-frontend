"use client";

import { CareItemIcon } from "@/entities/record";
import { HandoverGate, useHandoverCard } from "@/features/handover";
import { handoverPath, type HandoverActivePreview } from "@pabom/core/domain/handover";
import {
  groupHandoverRecords,
  handoverRecordPeriod,
  handoverRecordTitle,
} from "@pabom/core/entities/handover";
import { formatTime } from "@pabom/core/lib/date";
import { Group, GroupRow, SectionLabel } from "@/shared/ui/group";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";
import { HandoverFooter } from "../handover-footer";

/** SCR-T02 최근 기록 모두 보기 */
export function HandoverRecordsScreen() {
  const state = useHandoverCard();
  return (
    <HandoverGate state={state}>
      {(card) => <RecordsBody code={state.code} card={card} />}
    </HandoverGate>
  );
}

function RecordsBody({ code, card }: { code: string; card: HandoverActivePreview }) {
  return (
    <Screen>
      <TopBar title={`${card.pet.name}의 최근 기록`} fallbackHref={handoverPath(code)} />
      <ScreenBody flush className="px-4">
        <p className="text-body-md text-muted-foreground">
          {[
            handoverRecordPeriod(card),
            `기록 ${card.records.length}개`,
            card.senderNickname && `${card.senderNickname}님이 남긴 기록이에요`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {groupHandoverRecords(card.records).map((group) => (
          <section key={group.date}>
            <SectionLabel>{group.heading}</SectionLabel>
            <Group>
              {group.items.map((record, i) => (
                <GroupRow
                  key={`${record.occurredAt}-${record.careItemName}-${i}`}
                  divider={i > 0}
                  dividerInset={64}
                >
                  <CareItemIcon code={record.careItem} />
                  <span className="min-w-0 flex-1 text-body-lg font-medium text-foreground">
                    {handoverRecordTitle(record)}
                  </span>
                  <span className="shrink-0 text-body-md text-muted-foreground">
                    {formatTime(record.occurredAt)}
                  </span>
                </GroupRow>
              ))}
            </Group>
          </section>
        ))}
      </ScreenBody>
      <HandoverFooter code={code} card={card} />
    </Screen>
  );
}
