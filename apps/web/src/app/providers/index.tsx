"use client";

import { SerwistProvider } from "@serwist/next/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { ReactNode } from "react";
import { getQueryClient } from "@pabom/core/api/query-client";
import { AppShell } from "@/shared/ui/app-shell";
import { OfflineBanner } from "@/shared/ui/offline-banner";
import { Toaster } from "@/shared/ui/toast";
import { Analytics } from "./analytics";
import { SessionExpiredDialog } from "./session-expired-dialog";

export function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();

  return (
    // 개발 중에는 캐시가 화면 갱신을 가리지 않게 Serwist 서비스 워커를 끈다
    <SerwistProvider swUrl="/sw.js" disable={process.env.NODE_ENV === "development"}>
      <QueryClientProvider client={queryClient}>
        {/* 자식 화면보다 먼저 지금 화면을 알도록 맨 앞에 둔다 */}
        <Analytics />
        <AppShell>
          <OfflineBanner />
          {children}
          <Toaster />
          <SessionExpiredDialog />
        </AppShell>
        <ReactQueryDevtools buttonPosition="bottom-left" />
      </QueryClientProvider>
    </SerwistProvider>
  );
}
