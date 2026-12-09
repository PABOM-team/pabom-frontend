import type { Metadata } from "next";
import { Suspense } from "react";
import { AlbumFeedScreen } from "./album-feed-screen";

export const metadata: Metadata = { title: "사진첩" };

export default function AlbumFeedPage() {
  return (
    <Suspense>
      <AlbumFeedScreen />
    </Suspense>
  );
}
