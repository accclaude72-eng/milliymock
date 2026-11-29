import type { Metadata } from "next";
import { RequireLab } from "@/components/lab/lab-guard";
import StudioShell from "@/components/lab/studio/studio-shell";

export const metadata: Metadata = {
  title: "Molecular Studio",
  description: "Istalgan moddani nomi, formulasi, SMILES, CAS yoki PDB ID bo‘yicha toping va haqiqiy 3D tuzilmasini ko‘ring; molekulani atomdan quring.",
};

export default function StudioPage() {
  return (
    <RequireLab lab="chemistry">
      <StudioShell />
    </RequireLab>
  );
}
