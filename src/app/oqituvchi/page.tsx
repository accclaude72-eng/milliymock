import type { Metadata } from "next";
import { TeacherPanel } from "@/components/school/teacher-panel";

export const metadata: Metadata = { title: "O‘qituvchi paneli", description: "Haftalik natijalar va qo‘shimcha darslarni yuklash." };

export default function Page() {
  return <TeacherPanel />;
}
