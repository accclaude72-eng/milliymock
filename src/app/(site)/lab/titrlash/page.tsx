import type { Metadata } from "next";
import { RequireLab } from "@/components/lab/lab-guard";
import TitrationLab from "@/components/lab/titration/titration-lab";

export const metadata: Metadata = {
  title: "Titrlash laboratoriyasi",
  description: "Byuretka, indikatorlar va zaryad balansi bo‘yicha hisoblangan titrlash egri chizig‘i.",
};

export default function TitrationPage() {
  return (
    <RequireLab lab="chemistry">
      <TitrationLab />
    </RequireLab>
  );
}
