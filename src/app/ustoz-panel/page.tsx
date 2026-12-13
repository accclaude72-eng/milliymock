import type { Metadata } from "next";
import { EmbeddedTeacherPanel } from "@/components/school/teacher-panel";
import "./skin.css";

export const metadata: Metadata = { title: "Platforma · Ustoz kabineti", robots: { index: false } };

/** The platform teacher panel, opened inside the USTOZ program («Platforma»). */
export default function Page() {
  return <EmbeddedTeacherPanel />;
}
