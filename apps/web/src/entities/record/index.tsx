import type { ReactNode } from "react";
import { describeRecord } from "@pabom/core/entities/record";
import type { CareRecord } from "@pabom/core/domain/record";
import type { FeedResultSet } from "@pabom/core/domain/species";
import { formatTime } from "@pabom/core/lib/date";
import { cn } from "@/shared/lib/utils";
import { PhotoBox } from "@/shared/ui/display";
import { CareItemIcon } from "./care-item-icon";

// 조회·표시 로직은 웹·앱이 함께 쓰는 @pabom/core 에 있다. 여기는 웹 UI만
export {
  describeRecord,
  recordMethodLabel,
  recordPhotoCaption,
  recordQueries,
} from "@pabom/core/entities/record";
export { CareItemIcon } from "./care-item-icon";

/** 기록 줄을 담는 흰 묶음 (Figma '묶음': 흰 바탕 · 반경 20). 앱 RecordGroup 과 같다 */
export function RecordGroup({ children, className }: { children: ReactNode; className?: string }) {
  // 묶음 위아래 여백은 줄 안에 둔다. 묶음에 두면 맨 위·아래 줄을 누를 때 눌림 색이 가장자리까지 닿지 않는다
  return <div className={cn("overflow-hidden rounded-2xl bg-card", className)}>{children}</div>;
}

/**
 * 기록 한 줄 (Figma P04 최근 기록 · P07 전체 기록): 항목 아이콘 · 제목 · 아랫줄 · 오른쪽 시각.
 * - list: 개체 상세·전체 기록. 제목은 '급여 · 먹은 흔적 있음', 아랫줄은 날짜 · 메모
 * - day: 홈 지난 날짜. 제목 앞에 개체 이름
 * - date 를 주면 아랫줄 맨 앞에 날짜를 붙인다 (개체 상세 '10월 9일')
 * 사진이 붙은 기록은 아이콘 자리에 첫 사진 (Figma 사진첩 ④ '전체 기록과 개체 상세의 최근 기록에도 같은 규칙').
 * 사진을 누르면 크게 보고(onPhotoClick), 줄의 나머지를 누르면 기록 정정(onClick).
 * RecordGroup 안에 두고, 두 번째 줄부터 first={false} 로 위 구분선을 그린다
 */
export function RecordRow({
  record,
  variant,
  date,
  prefix,
  first = true,
  feedResultSet = null,
  onClick,
  onPhotoClick,
}: {
  record: CareRecord;
  variant: "day" | "list";
  /** 아랫줄 앞에 붙는 날짜 (개체 상세의 '10월 7일') */
  date?: string;
  /** @deprecated date 와 같다 (예전 이름) */
  prefix?: string;
  /** 묶음의 첫 줄이면 위 구분선을 그리지 않는다 */
  first?: boolean;
  /** 급여 기록의 먹이 묶음. 먹은 정도 이름이 묶음에 맞춰 보인다 */
  feedResultSet?: FeedResultSet | null;
  onClick: () => void;
  /** 첫 사진을 눌렀을 때 (사진 크게 보기) */
  onPhotoClick?: () => void;
}) {
  const photo = record.photos[0];
  const summary = describeRecord(record, feedResultSet);
  const title = variant === "day" ? `${record.petName} · ${summary}` : summary;
  const sub = [date ?? prefix ?? null, record.memo?.trim() || null].filter(Boolean).join(" · ");
  const time = formatTime(record.occurredAt);

  return (
    <div className="relative flex min-h-16 w-full items-center gap-3 px-4 py-3.5">
      <button
        type="button"
        aria-label={[title, sub, time].filter(Boolean).join(", ")}
        onClick={onClick}
        className="absolute inset-0 transition-colors outline-none hover:bg-muted focus-visible:bg-muted active:bg-muted"
      />
      {first ? null : (
        <span aria-hidden className="absolute top-0 right-4 left-16 h-px bg-border" />
      )}
      {photo ? (
        <button
          type="button"
          aria-label="사진 크게 보기"
          onClick={onPhotoClick ?? onClick}
          className="relative shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40 active:opacity-80"
        >
          <PhotoBox src={photo.url} size={36} />
        </button>
      ) : (
        <CareItemIcon
          code={record.careItem}
          recordKind={record.recordKind}
          className="pointer-events-none relative"
        />
      )}
      <span
        aria-hidden
        className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5"
      >
        <span className="truncate text-body-xl font-semibold text-foreground">{title}</span>
        {sub ? (
          <span className="truncate text-body-md font-medium text-muted-foreground">{sub}</span>
        ) : null}
      </span>
      <span
        aria-hidden
        className="pointer-events-none relative shrink-0 text-body-md font-medium text-subtle-foreground"
      >
        {time}
      </span>
    </div>
  );
}
