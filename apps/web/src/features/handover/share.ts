import { track } from "@pabom/core/analytics/analytics";
import { toast } from "@/shared/ui/toast";

export async function copyLink(url: string) {
  track("handover_share", { via: "copy" });
  try {
    await navigator.clipboard.writeText(url);
    toast("링크를 복사했어요");
  } catch {
    toast("복사하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

/** 휴대폰 공유 창. 창을 닫으면 보던 화면 그대로, 지원하지 않으면 링크를 복사한다 */
export async function shareLink(url: string, petName: string) {
  if (!navigator.share) return copyLink(url);
  track("handover_share", { via: "share" });
  try {
    await navigator.share({ title: `${petName}의 돌봄 카드`, url });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) await copyLink(url);
  }
}

/**
 * 그림을 기기에 남긴다. 휴대폰 브라우저는 사진첩에 바로 넣을 수 없어 공유 창(이미지 저장)을 열고,
 * 안 되면 파일로 내려받는다
 */
export async function saveImage(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("이미지로 저장했어요");
}
