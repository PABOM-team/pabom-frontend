import { colors } from "@pabom/core/design/tokens";
import type { HandoverActivePreview } from "@pabom/core/domain/handover";
import { lifeStageName } from "@pabom/core/domain/species";
import {
  handoverPetLine,
  handoverRoutinesLine,
  recordDaysLabel,
} from "@pabom/core/entities/handover";
import { formatMonthDayKo } from "@pabom/core/lib/date";

const WIDTH = 390;
const SCALE = 3;
const PADDING = 24;

function createSheet(height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("그림을 만들지 못했어요.");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = colors.white;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = "top";
  return { canvas, ctx };
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("그림을 만들지 못했어요."))),
      "image/png",
    ),
  );

const font = (size: number, weight = 400) =>
  `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;

/** 칸을 넘는 글은 말줄임표로 자른다 */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** 사진 저장소가 다른 주소라 그대로 그리면 저장이 막힌다. 파일로 받아 그리고, 못 받으면 사진 없이 만든다 */
async function loadPhoto(url: string | null) {
  if (!url) return null;
  try {
    const response = await fetch(url, { cache: "reload", referrerPolicy: "no-referrer" });
    return response.ok ? await createImageBitmap(await response.blob()) : null;
  } catch {
    return null;
  }
}

/** QR 저장: 개체 이름과 쓸 수 있는 날 아래에 QR 을 크게 */
export async function drawQrImage(svg: SVGElement, title: string, until: string) {
  const size = 280;
  const { canvas, ctx } = createSheet(400);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  ctx.textAlign = "center";
  ctx.fillStyle = colors.gray[900];
  ctx.font = font(20, 700);
  ctx.fillText(fit(ctx, title, WIDTH - PADDING * 2), WIDTH / 2, 28);
  ctx.fillStyle = colors.gray[500];
  ctx.font = font(14);
  ctx.fillText(until, WIDTH / 2, 58);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, (WIDTH - size) / 2, 92, size, size);
  return toBlob(canvas);
}

/** 받은 카드 저장: 사진 · 이름 · 기본 정보 · 체크 리스트. 링크와 코드는 넣지 않는다 */
export async function drawCardImage(card: HandoverActivePreview) {
  const photo = await loadPhoto(card.photoUrl);
  const photoHeight = photo ? 300 : 0;
  const rows: [string, string][] = [
    ["생애 단계", lifeStageName(card.pet.lifeStageCode)],
    ["분양일", formatMonthDayKo(card.handoverDate)],
  ];
  if (card.routines) rows.push(["체크 리스트", handoverRoutinesLine(card.routines)]);
  if (card.recordDays > 0) {
    rows.push(["최근 기록", `${recordDaysLabel(card.recordDays)} · ${card.records.length}개`]);
  }

  const top = photoHeight + 28;
  const rowTop = top + 76;
  const { canvas, ctx } = createSheet(rowTop + rows.length * 38 + 44);

  if (photo) {
    // 가운데를 기준으로 칸을 채운다
    const scale = Math.max(WIDTH / photo.width, photoHeight / photo.height);
    const w = WIDTH / scale;
    const h = photoHeight / scale;
    const x = (photo.width - w) / 2;
    const y = (photo.height - h) / 2;
    ctx.drawImage(photo, x, y, w, h, 0, 0, WIDTH, photoHeight);
    photo.close();
  }
  const inner = WIDTH - PADDING * 2;
  ctx.fillStyle = colors.gray[900];
  ctx.font = font(24, 700);
  ctx.fillText(fit(ctx, card.pet.name, inner), PADDING, top);
  ctx.fillStyle = colors.gray[500];
  ctx.font = font(15);
  ctx.fillText(fit(ctx, handoverPetLine(card.pet), inner), PADDING, top + 36);

  rows.forEach(([label, value], i) => {
    const y = rowTop + i * 38;
    ctx.textAlign = "left";
    ctx.fillStyle = colors.gray[500];
    ctx.font = font(15);
    ctx.fillText(label, PADDING, y);
    ctx.textAlign = "right";
    ctx.fillStyle = colors.gray[900];
    ctx.font = font(15, 600);
    ctx.fillText(fit(ctx, value, inner - 96), WIDTH - PADDING, y);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = colors.gray[400];
  ctx.font = font(12);
  ctx.fillText("파봄 돌봄 카드", PADDING, rowTop + rows.length * 38 + 6);
  return toBlob(canvas);
}
