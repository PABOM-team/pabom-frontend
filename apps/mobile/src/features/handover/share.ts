import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import type { RefObject } from "react";
import { Platform, Share, type ViewInstance } from "react-native";
import { track } from "@pabom/core/analytics/analytics";
import { toast } from "@/shared/ui/toast";

export async function copyLink(url: string) {
  track("handover_share", { via: "copy" });
  try {
    await Clipboard.setStringAsync(url);
    toast("링크를 복사했어요");
  } catch {
    toast("복사하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

/** 기기 공유 창. 창을 닫으면 보던 화면 그대로 */
export async function shareLink(url: string, petName: string) {
  track("handover_share", { via: "share" });
  try {
    await Share.share(
      // iOS 는 url, Android 는 message 만 받는다
      Platform.OS === "ios" ? { url } : { title: `${petName}의 돌봄 카드`, message: url },
    );
  } catch {
    await copyLink(url);
  }
}

/** 사진첩에 넣기만 하는 권한. Android 11 부터는 내 그림을 넣는 데 권한이 필요 없다 */
async function canSaveToAlbum() {
  if (Platform.OS === "android" && Platform.Version >= 30) return true;
  const { requestPermissionsAsync } = await import("expo-media-library");
  return (await requestPermissionsAsync(true)).granted;
}

/** 화면의 한 부분을 그림으로 만들어 사진첩에 넣는다 */
export async function saveViewToAlbum(
  view: RefObject<ViewInstance | null>,
  fileName: string,
  saved: string,
) {
  track("handover_share", { via: "image" });
  try {
    if (!(await canSaveToAlbum())) {
      toast("기기 설정에서 사진 추가를 허용하면 저장할 수 있어요.", {
        action: { label: "설정 열기", onClick: () => void Linking.openSettings() },
      });
      return;
    }
    const [{ captureRef }, { Asset }] = await Promise.all([
      import("react-native-view-shot"),
      import("expo-media-library"),
    ]);
    const uri = await captureRef(view, { format: "png", fileName });
    await Asset.create(uri.startsWith("file:") ? uri : `file://${uri}`);
    toast(saved);
  } catch (error) {
    console.error("[handover] 이미지 저장 실패", error);
    toast("이미지로 저장하지 못했어요.");
  }
}
