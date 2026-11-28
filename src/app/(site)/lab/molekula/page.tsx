import type { Metadata } from "next";
import { RequireLab } from "@/components/lab/lab-guard";
import MolecularStudio from "@/components/lab/studio/molecular-studio";

export const metadata: Metadata = {
  title: "Molecular Studio",
  description: "Molekulani atomdan quring: valentlik tekshiruvi, VSEPR geometriyasi, SMILES, o‘lchashlar va taqqoslash.",
};

export default function StudioPage() {
  return (
    <RequireLab lab="chemistry">
      <MolecularStudio />
    </RequireLab>
  );
}
