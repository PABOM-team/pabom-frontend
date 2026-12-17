import { StyleSheet, View } from "react-native";
import { CareItemIcon } from "@/entities/record";
import { HandoverFooter, HandoverGate, useHandoverCard } from "@/features/handover";
import type { HandoverActivePreview } from "@pabom/core/domain/handover";
import {
  groupHandoverRecords,
  handoverRecordPeriod,
  handoverRecordTitle,
} from "@pabom/core/entities/handover";
import { formatTime } from "@pabom/core/lib/date";
import { Group, GroupRow, PAGE_PADDING, SectionLabel } from "@/shared/ui/group";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { semantic } from "@/shared/ui/theme";
import { TopBar } from "@/shared/ui/top-bar";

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
      <TopBar
        title={`${card.pet.name}의 최근 기록`}
        fallbackHref={{ pathname: "/h/[code]", params: { code } }}
      />
      <ScreenBody flush contentStyle={{ paddingHorizontal: PAGE_PADDING }}>
        <Text variant="body-md" color={semantic.mutedForeground}>
          {[
            handoverRecordPeriod(card),
            `기록 ${card.records.length}개`,
            card.senderNickname && `${card.senderNickname}님이 남긴 기록이에요`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {groupHandoverRecords(card.records).map((group) => (
          <View key={group.date}>
            <SectionLabel>{group.heading}</SectionLabel>
            <Group>
              {group.items.map((record, i) => (
                <GroupRow
                  key={`${record.occurredAt}-${record.careItemName}-${i}`}
                  divider={i > 0}
                  dividerInset={64}
                >
                  <CareItemIcon code={record.careItem} />
                  <Text variant="body-lg" weight="medium" style={styles.grow}>
                    {handoverRecordTitle(record)}
                  </Text>
                  <Text variant="body-md" color={semantic.mutedForeground}>
                    {formatTime(record.occurredAt)}
                  </Text>
                </GroupRow>
              ))}
            </Group>
          </View>
        ))}
      </ScreenBody>
      <HandoverFooter code={code} card={card} />
    </Screen>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1, minWidth: 0 } });
