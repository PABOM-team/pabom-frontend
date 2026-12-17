"use client";

import { XIcon } from "./icons";
import { Dialog } from "radix-ui";
import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/shared/lib/utils";
import { usePortalContainer } from "./portal";

type Point = { readonly x: number; readonly y: number };
type Zoom = { readonly scale: number; readonly x: number; readonly y: number };
type Gesture =
  | { readonly kind: "pinch"; readonly startDistance: number; readonly start: Zoom }
  | { readonly kind: "pan"; readonly origin: Point; readonly start: Zoom }
  | { readonly kind: "dismiss"; readonly origin: Point }
  | null;

const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };
const MAX_SCALE = 4;
/** 이만큼 아래로 끌어 놓으면 닫는다 */
const DISMISS_DISTANCE = 120;
/** 끄는 만큼 바탕이 옅어지는 거리 */
const FADE_DISTANCE = 400;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const distanceOf = ([a, b]: readonly Point[]) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);
const pointOf = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY });

/**
 * 사진 크게 보기 (Figma 사진첩 ③-3 · U9). 검은 바탕에 사진만 원본 비율로, 옆으로 밀면 같은 기록의 다음 사진.
 * 두 손가락으로 확대하고, ✕ 또는 아래로 밀면 닫힌다. 아래에 어느 기록인지(title)와 메모
 */
export function PhotoViewer({
  open,
  onOpenChange,
  photos,
  initialIndex = 0,
  title,
  memo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: { id: string; url: string }[];
  initialIndex?: number;
  /** 콩이 · 메모 · 10월 5일 (월) */
  title?: string;
  memo?: string | null;
}) {
  const container = usePortalContainer();
  const [index, setIndex] = useState(initialIndex);
  const [lastOpen, setLastOpen] = useState(open);
  const [zoomed, setZoomed] = useState(false);
  const [drag, setDrag] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setIndex(initialIndex);
      setZoomed(false);
      setDrag(0);
    }
  }
  const fade = 1 - Math.min(drag / FADE_DISTANCE, 0.8);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container}>
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            trackRef.current?.scrollTo({ left: initialIndex * trackRef.current.clientWidth });
          }}
          className="absolute inset-0 flex flex-col text-white outline-none"
        >
          <div aria-hidden className="absolute inset-0 bg-black" style={{ opacity: fade }} />
          <Dialog.Title className="sr-only">사진 크게 보기</Dialog.Title>
          <Dialog.Description className="sr-only">
            옆으로 밀면 다음 사진을 볼 수 있어요
          </Dialog.Description>
          <div
            className="relative flex h-[52px] shrink-0 items-center justify-between px-4"
            style={{ opacity: fade }}
          >
            <Dialog.Close
              aria-label="닫기"
              className="-m-2 flex size-10 items-center justify-center rounded-full hover:bg-white/10"
            >
              <XIcon className="size-6" />
            </Dialog.Close>
            <span className="text-body-lg tabular-nums">
              {index + 1} / {photos.length}
            </span>
            <span aria-hidden className="size-6" />
          </div>
          <div
            ref={trackRef}
            onScroll={(event) => {
              const el = event.currentTarget;
              setIndex(Math.round(el.scrollLeft / el.clientWidth));
            }}
            className={cn(
              "relative scrollbar-none flex min-h-0 flex-1 snap-x snap-mandatory",
              zoomed ? "overflow-hidden" : "overflow-x-auto",
            )}
          >
            {photos.map((photo, i) => (
              <ZoomablePhoto
                key={photo.id}
                src={photo.url}
                active={i === index}
                dragY={i === index ? drag : 0}
                onZoomChange={setZoomed}
                onDrag={setDrag}
                onDismiss={() => onOpenChange(false)}
              />
            ))}
          </div>
          <div
            className="relative flex shrink-0 flex-col gap-0.5 px-[18px] pb-[max(34px,env(safe-area-inset-bottom))]"
            style={{ opacity: fade }}
          >
            {title ? <p className="text-body-lg font-semibold break-words">{title}</p> : null}
            {memo ? (
              <p className="text-body-lg break-words whitespace-pre-line text-gray-400">{memo}</p>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * 한 장. 두 손가락으로 확대·축소, 확대한 채로 한 손가락으로 옮기고, 확대 전에는 아래로 끌어 닫는다.
 * 옆으로 미는 동작은 브라우저 스크롤에 맡긴다 (touch-action: pan-x)
 */
function ZoomablePhoto({
  src,
  active,
  dragY,
  onZoomChange,
  onDrag,
  onDismiss,
}: {
  src: string;
  active: boolean;
  dragY: number;
  onZoomChange: (zoomed: boolean) => void;
  onDrag: (y: number) => void;
  onDismiss: () => void;
}) {
  const [zoom, setZoom] = useState(NO_ZOOM);
  /** 손가락이 닿아 있는 동안은 애니메이션 없이 바로 따라간다 */
  const [touching, setTouching] = useState(false);
  const pointers = useRef<ReadonlyMap<number, Point>>(new Map());
  const gesture = useRef<Gesture>(null);
  const frame = useRef<HTMLDivElement>(null);

  // 다른 장으로 넘어가면 확대를 푼다
  if (!active && zoom !== NO_ZOOM) setZoom(NO_ZOOM);

  /** 확대한 사진이 칸 밖으로 빠져나가지 않게 옮김을 묶는다 */
  const bounded = ({ scale, x, y }: Zoom): Zoom => {
    const width = frame.current?.clientWidth ?? 0;
    const height = frame.current?.clientHeight ?? 0;
    const maxX = ((scale - 1) * width) / 2;
    const maxY = ((scale - 1) * height) / 2;
    return { scale, x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
  };

  const begin = (next: ReadonlyMap<number, Point>) => {
    const points = [...next.values()];
    const [first] = points;
    gesture.current =
      points.length >= 2
        ? { kind: "pinch", startDistance: distanceOf(points), start: zoom }
        : first && zoom.scale > 1
          ? { kind: "pan", origin: first, start: zoom }
          : first
            ? { kind: "dismiss", origin: first }
            : null;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.pointerType === "mouse") event.currentTarget.setPointerCapture(event.pointerId);
    setTouching(true);
    pointers.current = new Map(pointers.current).set(event.pointerId, pointOf(event));
    if (pointers.current.size === 2) onDrag(0);
    begin(pointers.current);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current = new Map(pointers.current).set(event.pointerId, pointOf(event));
    const current = gesture.current;
    const point = pointOf(event);
    if (current?.kind === "pinch") {
      const ratio = distanceOf([...pointers.current.values()]) / (current.startDistance || 1);
      const scale = clamp(current.start.scale * ratio, 1, MAX_SCALE);
      setZoom(bounded({ ...current.start, scale }));
    } else if (current?.kind === "pan") {
      setZoom(
        bounded({
          scale: current.start.scale,
          x: current.start.x + point.x - current.origin.x,
          y: current.start.y + point.y - current.origin.y,
        }),
      );
    } else if (current?.kind === "dismiss") {
      onDrag(Math.max(0, point.y - current.origin.y));
    }
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    const current = gesture.current;
    pointers.current = new Map([...pointers.current].filter(([id]) => id !== event.pointerId));
    if (!pointers.current.size) setTouching(false);
    if (current?.kind === "dismiss") {
      gesture.current = null;
      if (event.type === "pointerup" && dragY > DISMISS_DISTANCE) onDismiss();
      else onDrag(0);
      return;
    }
    const settled = zoom.scale <= 1.02 ? NO_ZOOM : zoom;
    if (settled !== zoom) setZoom(settled);
    onZoomChange(settled.scale > 1);
    // 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 옮긴다
    if (pointers.current.size) {
      const [rest] = [...pointers.current.values()];
      gesture.current =
        rest && settled.scale > 1 ? { kind: "pan", origin: rest, start: settled } : null;
    } else {
      gesture.current = null;
    }
  };

  return (
    <div
      ref={frame}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      className="flex w-full shrink-0 snap-center items-center justify-center overflow-hidden select-none"
      style={{ touchAction: zoom.scale > 1 ? "none" : "pan-x" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        draggable={false}
        className={cn(
          "max-h-full w-full object-contain",
          !touching && "transition-transform duration-200 ease-out",
        )}
        style={{
          transform: `translate3d(${zoom.x}px, ${zoom.y + dragY}px, 0) scale(${zoom.scale})`,
        }}
      />
    </div>
  );
}
