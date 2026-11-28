import type { Metadata } from "next";
import { RequireLab } from "@/components/lab/lab-guard";
import ChemLab from "@/components/lab/chem-lab";

export const metadata: Metadata = {
  title: "Kimyo laboratoriyasi",
  description: "Kimyoviy tenglamani yozing: parser uni tekshiradi, tenglashtiradi, reaksiya turini aniqlaydi va 3D laboratoriyada simulyatsiya qiladi.",
};

export default function ChemLabPage() {
  return (
    <RequireLab lab="chemistry">
      <ChemLab />
    </RequireLab>
  );
}
