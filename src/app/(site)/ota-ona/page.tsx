import type { Metadata } from "next";
import { ParentPanel } from "@/components/school/parent-panel";

export const metadata: Metadata = { title: "Ota-onalar paneli", description: "Farzandingizning haftalik test natijalari va mock imtihon ballari." };

export default function Page() {
  return <ParentPanel />;
}
