import type { Metadata } from "next";
import BioLab from "@/components/lab/bio/bio-lab";

export const metadata: Metadata = {
  title: "Biologiya laboratoriyasi",
  description: "3D hujayralar, virtual mikroskop, inson anatomiyasi va bosh miya hamda 12 ta interaktiv biologik tajriba.",
};

export default function BioLabPage() {
  return <BioLab />;
}
