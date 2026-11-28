import type { Metadata } from "next";
import { RequireLab } from "@/components/lab/lab-guard";
import PhysLab from "@/components/lab/phys/phys-lab";

export const metadata: Metadata = {
  title: "Fizika laboratoriyasi",
  description: "Mayatnik, prujina, qiya tekislik, otilgan jism, to‘qnashuv, Arximed qonuni, elektr zanjiri, RC zanjir, yorug‘lik sinishi, linza, ideal gaz va turg‘un to‘lqinlar — real vaqtda 3D.",
};

export default function PhysLabPage() {
  return (
    <RequireLab lab="physics">
      <PhysLab />
    </RequireLab>
  );
}
