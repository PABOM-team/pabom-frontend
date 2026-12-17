import { isHTTPError, isNetworkError, isTimeoutError } from "ky";
import { z } from "zod";

/**
 * 서버 오류 형식: {resultType:"FAIL", error:{code,message,details}}. message는 그대로 화면에 보여 준다.
 * fields(칸별 오류) 모양도 함께 받아 둔다
 */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
    details: z.unknown().optional(),
    traceId: z.string().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>["error"];

export function getApiError(error: unknown): ApiErrorBody | null {
  if (!isHTTPError(error)) return null;
  const parsed = apiErrorSchema.safeParse(error.data);
  return parsed.success ? parsed.data.error : null;
}

/** 칸별 오류. fields 또는 details {field, message} 하나로 온다 */
export function getFieldErrors(error: unknown): Record<string, string> {
  const body = getApiError(error);
  const detail = z.object({ field: z.string(), message: z.string() }).safeParse(body?.details);
  return {
    ...(detail.success ? { [detail.data.field]: detail.data.message } : {}),
    ...body?.fields,
  };
}

export function getHttpStatus(error: unknown) {
  return isHTTPError(error) ? error.response.status : null;
}

export function isOfflineError(error: unknown) {
  return (
    isNetworkError(error) ||
    isTimeoutError(error) ||
    // React Native의 navigator에는 onLine이 없다(undefined). 분명히 false일 때만 오프라인으로 본다
    (typeof navigator !== "undefined" && navigator.onLine === false)
  );
}

/** 사진 보유 한도(사용자당 200장, 백엔드 PhotoUsageService.LIMIT). 넘으면 업로드가 409 PHOTO_LIMIT_EXCEEDED */
export const PHOTO_LIMIT = 200;
export const PHOTO_LIMIT_MESSAGE = `사진은 ${PHOTO_LIMIT}장까지 둘 수 있어요. 기록에서 사진을 지우면 다시 올릴 수 있어요.`;

/** 사진 보유 한도를 넘어 올리지 못했나. 다시 시도해도 같으니 '다시 올리기'를 두지 않는다 */
export const isPhotoLimitError = (error: unknown) =>
  getApiError(error)?.code === "PHOTO_LIMIT_EXCEEDED";

export function getErrorMessage(error: unknown, fallback = "잠시 뒤 다시 시도해 주세요.") {
  if (isOfflineError(error)) return "연결을 확인해 주세요.";
  if (isPhotoLimitError(error)) return PHOTO_LIMIT_MESSAGE;
  return getApiError(error)?.message ?? fallback;
}
