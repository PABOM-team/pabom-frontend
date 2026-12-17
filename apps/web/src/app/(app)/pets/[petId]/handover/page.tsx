import type { Metadata } from "next";
import { HandoverScreen } from "./handover-screen";

export const metadata: Metadata = { title: "인계 카드 만들기" };

export default function HandoverPage() {
  return <HandoverScreen />;
}
