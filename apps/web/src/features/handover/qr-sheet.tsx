"use client";

import { useMutation } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useRef } from "react";
import { track } from "@pabom/core/analytics/analytics";
import { handoverFileName, handoverUntil } from "@pabom/core/entities/handover";
import { Button } from "@/shared/ui/button";
import { SheetFrame } from "@/shared/ui/sheet";
import { toast } from "@/shared/ui/toast";
import { drawQrImage } from "./card-image";
import { saveImage } from "./share";

export type QrCard = { petName: string; url: string; expiresAt: string };

/** T01·T04 QR 로 보여주기. QR 에는 링크만 담는다 */
export function QrSheet({
  card,
  open,
  onOpenChange,
}: {
  card: QrCard;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const title = `${card.petName}의 인계 카드`;
  const until = handoverUntil(card.expiresAt);
  const save = useMutation({
    mutationFn: async () => {
      const svg = box.current?.querySelector("svg");
      if (!svg) throw new Error("QR 이 없어요.");
      await saveImage(await drawQrImage(svg, title, until), handoverFileName(card.petName, "qr"));
    },
    onMutate: () => track("handover_share", { via: "image" }),
    onError: () => toast("이미지로 저장하지 못했어요."),
  });

  return (
    <SheetFrame open={open} onOpenChange={onOpenChange} label={`${title} QR`}>
      <div className="flex flex-col items-center pb-2 text-center">
        <p className="text-title-xs text-foreground">받는 분이 카메라로 찍으면 열려요</p>
        <p className="mt-1.5 text-body-lg text-muted-foreground">
          {title} · {until}
        </p>
        <div ref={box} className="my-6 rounded-2xl border border-border bg-white p-5">
          <QRCodeSVG value={card.url} size={220} marginSize={0} />
        </div>
        <Button variant="link" size="lg" loading={save.isPending} onClick={() => save.mutate()}>
          이미지로 저장
        </Button>
        <Button variant="secondary" size="xl" className="mt-5" onClick={() => onOpenChange(false)}>
          닫기
        </Button>
      </div>
    </SheetFrame>
  );
}
