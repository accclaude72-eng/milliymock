import type { Metadata } from "next";
import { CeoPanel } from "@/components/ceo/ceo-panel";

export const metadata: Metadata = { title: "CEO paneli", robots: { index: false } };

export default function Page() {
  return <CeoPanel />;
}
