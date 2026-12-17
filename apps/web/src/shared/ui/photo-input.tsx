"use client";

import { ExclamationCircleIcon, PlusIcon } from "./icons";
import { useEffect, useRef, useState } from "react";
import { track } from "@pabom/core/analytics/analytics";
import { failReason } from "@pabom/core/analytics/values";
import { filesApi } from "@pabom/core/api/endpoints";
import {
  getApiError,
  isOfflineError,
  isPhotoLimitError,
  PHOTO_LIMIT_MESSAGE,
} from "@pabom/core/api/errors";
import type { Photo } from "@pabom/core/domain/record";
import { resizeImage } from "@/shared/lib/image";
import { useTouchDevice } from "@/shared/lib/use-touch-device";
import { cn } from "@/shared/lib/utils";
import { Menu } from "./menu";
import { Spinner } from "./spinner";
import { toast } from "./toast";

type PhotoSource = "library" | "camera";
type Pending = { key: string; file: File; source: PhotoSource; status: "uploading" | "failed" };

/**
 * 사진 칸 (R03·R02). 고르면 바로 줄여서 올리고, 실패하면 그 칸에서 다시 시도한다 (C2-4).
 * 올린 사진을 누르면 크게 보기. 최대 장수를 넘게 고르면 넘친 사진은 올리지 않는다.
 * 백엔드 기록은 사진을 한 장(photoFileId)만 받아서 기본 최대 장수는 1
 */
export function PhotoInput({
  value,
  onChange,
  max = 1,
  onView,
  onBusyChange,
}: {
  value: Photo[];
  onChange: (photos: Photo[]) => void;
  max?: number;
  onView?: (index: number) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  // 카메라로 찍기는 휴대폰 브라우저에서만 고르게 한다. 데스크톱은 capture 를 무시하고 파일 창을 연다
  const touch = useTouchDevice();
  const [pending, setPending] = useState<Pending[]>([]);
  // 여러 장을 동시에 올릴 때 마지막 값에 이어 붙이려고 최신 목록을 들고 있는다
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);

  // 올리는 중인지 부모(저장 버튼)에 알린다. 상태 갱신 함수 안에서 부르면 렌더 중 갱신 경고가 난다
  const busy = pending.some((p) => p.status === "uploading");
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const upload = async (item: Pending) => {
    setPending((list) => list.map((p) => (p.key === item.key ? { ...p, status: "uploading" } : p)));
    try {
      const blob = await resizeImage(item.file);
      const photo = await filesApi.upload(blob, "record");
      track("photo_add", { purpose: "record", photo_source: item.source, result: "ok" });
      latest.current = [...latest.current, photo];
      onChange(latest.current);
      setPending((list) => list.filter((p) => p.key !== item.key));
    } catch (error) {
      track("photo_add", {
        purpose: "record",
        photo_source: item.source,
        result: "fail",
        reason: failReason({ code: getApiError(error)?.code, offline: isOfflineError(error) }),
      });
      // 사진 한도를 넘었으면 다시 시도해도 같으니 칸을 빼고 이유를 알린다
      if (isPhotoLimitError(error)) {
        toast(PHOTO_LIMIT_MESSAGE);
        setPending((list) => list.filter((p) => p.key !== item.key));
        return;
      }
      // 실패는 그 칸에 '다시 시도'로 보여 준다 (C2-4)
      setPending((list) =>
        list.map((p) => (p.key === item.key ? { ...p, status: "failed" as const } : p)),
      );
    }
  };

  const onFiles = (files: FileList | null, source: PhotoSource) => {
    if (!files) return;
    const room = max - value.length - pending.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    const items = picked.map((file) => ({
      key: `${file.name}-${file.lastModified}-${Math.random()}`,
      file,
      source,
      status: "uploading" as const,
    }));
    if (!items.length) return;
    setPending((list) => [...list, ...items]);
    items.forEach(upload);
  };

  const box =
    "relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg";
  /** Figma 사진 칸: gray-100 바탕 · gray-300 점선 1.5 · 모서리 12 */
  const dashed = "border-[1.5px] border-dashed border-input bg-secondary";

  return (
    <div className="flex flex-wrap gap-2">
      {value.map((photo, index) => (
        <button
          key={photo.id}
          type="button"
          onClick={() => onView?.(index)}
          className={cn(box, "bg-secondary")}
          aria-label={`사진 ${index + 1} 크게 보기`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" className="size-full object-cover" />
        </button>
      ))}
      {pending.map((item) => (
        <button
          key={item.key}
          type="button"
          disabled={item.status === "uploading"}
          onClick={() => upload(item)}
          className={cn(
            box,
            dashed,
            "flex-col gap-0.5 text-body-md font-medium",
            item.status === "failed"
              ? "border-destructive bg-card text-destructive"
              : "text-subtle-foreground",
          )}
          aria-label={item.status === "failed" ? "사진 다시 올리기" : "사진 올리는 중"}
        >
          {item.status === "uploading" ? (
            <>
              <Spinner label="사진 올리는 중" />
              <span>올리는 중</span>
            </>
          ) : (
            <>
              <ExclamationCircleIcon className="size-6" />
              다시 시도
            </>
          )}
        </button>
      ))}
      {value.length + pending.length < max ? (
        touch ? (
          // + 를 누르면 앨범·카메라 중 고른다 (T08-04)
          <Menu
            label="사진 추가"
            align="start"
            trigger={<PlusIcon className="size-5" />}
            triggerClassName={cn(
              box,
              dashed,
              "size-16 rounded-lg text-muted-foreground hover:bg-gray-200 active:bg-gray-200",
            )}
            items={[
              { label: "앨범에서 고르기", onSelect: () => inputRef.current?.click() },
              { label: "카메라로 찍기", onSelect: () => cameraRef.current?.click() },
            ]}
          />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label="사진 추가"
            className={cn(
              box,
              dashed,
              "text-muted-foreground transition-colors hover:bg-gray-200 active:bg-gray-200",
            )}
          >
            <PlusIcon className="size-5" />
          </button>
        )
      ) : null}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          onFiles(event.target.files, "camera");
          event.target.value = "";
        }}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          onFiles(event.target.files, "library");
          event.target.value = "";
        }}
      />
    </div>
  );
}
