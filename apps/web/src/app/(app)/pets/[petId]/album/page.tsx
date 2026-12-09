import type { Metadata } from "next";
import { Suspense } from "react";
import { AlbumScreen } from "./album-screen";

export const metadata: Metadata = { title: "사진첩" };

export default function AlbumPage() {
  return (
    <Suspense>
      <AlbumScreen />
    </Suspense>
  );
}
