"use client";

/*
 * 3Dmol.js view (BSD-3-Clause, Rego & Koes 2015, doi:10.1093/bioinformatics/btu829).
 * Used for what our own renderer does not compute: molecular surfaces (van der Waals,
 * solvent-accessible, solvent-excluded/"molecular") and secondary-structure cartoons for proteins
 * and nucleic acids. The model is loaded from the very same SDF/PDB text that was retrieved from
 * PubChem/RCSB, so it shows identical atoms. Loaded lazily — the library never ships to other pages.
 */

import { useEffect, useRef, useState } from "react";

export type Mol3dStyle = "cartoon" | "surface-vdw" | "surface-sas" | "surface-ses" | "cartoon-surface";

export const MOL3D_UZ: Record<Mol3dStyle, string> = {
  cartoon: "Ikkilamchi tuzilma (cartoon)",
  "surface-vdw": "Van-der-Vaals sirti",
  "surface-sas": "Erituvchiga ochiq sirt (SAS)",
  "surface-ses": "Molekulyar sirt (SES)",
  "cartoon-surface": "Cartoon + shaffof sirt",
};

interface Props {
  raw: string;
  format: "sdf" | "pdb";
  style: Mol3dStyle;
  dark: boolean;
  onAtom?: (index: number) => void;
  onReady?: (api: { png: () => string }) => void;
}

type Viewer = {
  addModel: (data: string, format: string) => unknown;
  setStyle: (sel: object, style: object) => void;
  addSurface: (type: unknown, style: object, atomsel?: object) => Promise<unknown> | unknown;
  removeAllSurfaces: () => void;
  removeAllModels: () => void;
  setClickable: (sel: object, on: boolean, cb: (atom: { index: number }) => void) => void;
  zoomTo: () => void;
  render: () => void;
  resize: () => void;
  pngURI: () => string;
  setBackgroundColor: (c: string, a?: number) => void;
  clear: () => void;
};

export default function Mol3dView({ raw, format, style, dark, onAtom, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const lib = useRef<{ SurfaceType: Record<string, unknown> } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "surface">("loading");
  const [err, setErr] = useState("");
  const atomCb = useRef(onAtom);
  useEffect(() => {
    atomCb.current = onAtom;
  }, [onAtom]);

  // create the viewer once
  useEffect(() => {
    let alive = true;
    let ro: ResizeObserver | null = null;
    (async () => {
      try {
        const mod = (await import("3dmol")) as unknown as { createViewer: (el: HTMLElement, cfg: object) => Viewer; SurfaceType: Record<string, unknown> };
        if (!alive || !host.current) return;
        lib.current = mod;
        viewer.current = mod.createViewer(host.current, { backgroundColor: dark ? "#0a1018" : "#f1f4f7", antialias: true });
        ro = new ResizeObserver(() => viewer.current?.resize());
        ro.observe(host.current);
        setState("ready");
      } catch (e) {
        if (!alive) return;
        setErr((e as Error).message);
        setState("error");
      }
    })();
    return () => {
      alive = false;
      ro?.disconnect();
      try {
        viewer.current?.clear();
      } catch {
        /* ignore */
      }
      viewer.current = null;
    };
    // the viewer itself does not depend on the theme; the background is updated below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewer.current?.setBackgroundColor(dark ? "#0a1018" : "#f1f4f7", 1);
    viewer.current?.render();
  }, [dark, state]);

  const ready = state !== "loading" && state !== "error";
  // (re)load model + style
  useEffect(() => {
    const v = viewer.current;
    const L = lib.current;
    if (!ready || !v || !L) return;
    let alive = true;
    (async () => {
      v.removeAllSurfaces();
      v.removeAllModels();
      v.addModel(raw, format);
      const macro = format === "pdb";
      const lig = { hetflag: true, not: { resn: ["HOH", "WAT"] } };
      if (style === "cartoon" || style === "cartoon-surface") {
        if (macro) {
          v.setStyle({}, { cartoon: { color: "spectrum", thickness: 0.4 } });
          v.setStyle(lig, { stick: { colorscheme: "Jmol", radius: 0.22 } });
          v.setStyle({ resn: ["HOH", "WAT"] }, {});
        } else v.setStyle({}, { stick: { colorscheme: "Jmol", radius: 0.18 }, sphere: { colorscheme: "Jmol", scale: 0.25 } });
      } else {
        v.setStyle({}, macro ? { line: { colorscheme: "Jmol" } } : { stick: { colorscheme: "Jmol", radius: 0.14 } });
        v.setStyle({ resn: ["HOH", "WAT"] }, {});
      }
      v.setClickable({}, true, (atom) => atomCb.current?.(atom.index));
      v.zoomTo();
      v.render();
      onReady?.({ png: () => v.pngURI() });
      if (style !== "cartoon") {
        setState("surface");
        const type = style === "surface-sas" ? L.SurfaceType.SAS : style === "surface-ses" || style === "cartoon-surface" ? L.SurfaceType.MS : L.SurfaceType.VDW;
        const opacity = style === "cartoon-surface" ? 0.55 : 0.88;
        try {
          await v.addSurface(type, macro ? { opacity, color: "#ffffff", colorscheme: { prop: "b", gradient: "rwb" } } : { opacity, colorscheme: "Jmol" }, { not: { resn: ["HOH", "WAT"] } });
        } catch {
          /* surface workers may fail on very large inputs; the atoms stay visible */
        }
        if (!alive) return;
        v.render();
        setState("ready");
      }
    })();
    return () => {
      alive = false;
    };
  }, [raw, format, style, ready, onReady]);

  return (
    <div className="relative h-full w-full">
      <div ref={host} className="absolute inset-0" />
      {state === "loading" && <div className="absolute inset-0 grid place-items-center text-sm text-muted">3Dmol.js yuklanmoqda…</div>}
      {state === "surface" && <div className="pointer-events-none absolute left-3 top-3 rounded bg-card/90 px-2 py-1 text-xs shadow">Sirt hisoblanmoqda…</div>}
      {state === "error" && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-red-600">3Dmol.js yuklanmadi: {err}</div>}
    </div>
  );
}
