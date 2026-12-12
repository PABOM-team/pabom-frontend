import type { Metadata } from "next";
import { AcceptHandoverScreen } from "./accept-handover-screen";

export const metadata: Metadata = {
  title: "인계 카드로 등록하기",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AcceptHandoverPage() {
  return <AcceptHandoverScreen />;
}
