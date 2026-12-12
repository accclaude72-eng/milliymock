/*
 * Draws a printable A4 answer sheet on a canvas (browser only). Must stay in step with layout.ts:
 * the corner squares and the centre name at the top-left are what the OMR reader looks for.
 */
import { sheetLayout, slotsOf, SEC_NAMES, SEC_NAMES_EN, type TestSpec } from "./layout";

export interface SheetInfo {
  centre: string;
  title: string;
  teacher: string;
  subject: string;
  date: string;
  code: string;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function paintSheet(T: TestSpec, info: SheetInfo, k = 8): HTMLCanvasElement {
  const L = sheetLayout(T);
  if ("error" in L) throw new Error(L.error);
  const en = T.lang === "en";
  const W = 210 * k;
  const H = 297 * k;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const x = cv.getContext("2d")!;
  const Pm = (v: number) => v * k;
  const pt = (v: number) => v * 0.3528 * k;
  const F = '"DejaVu Sans", Arial, sans-serif';
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.textBaseline = "alphabetic";
  const txt = (s: string, X0: number, Y0: number, size: number, bold?: boolean, col?: string, al?: CanvasTextAlign) => {
    x.font = `${bold ? "700 " : "400 "}${pt(size)}px ${F}`;
    x.fillStyle = col || "#000";
    x.textAlign = al || "left";
    x.fillText(s, Pm(X0), Pm(Y0));
  };
  const fit = (s: string, maxw: number, size: number, bold?: boolean) => {
    x.font = `${bold ? "700 " : "400 "}${pt(size)}px ${F}`;
    while (s.length > 3 && x.measureText(s).width > Pm(maxw)) s = `${s.slice(0, -2)}…`;
    return s;
  };
  const rbox = (X0: number, Y0: number, w: number, h: number, fill: string, stroke?: string, rad?: number) => {
    x.beginPath();
    x.roundRect(Pm(X0), Pm(Y0), Pm(w), Pm(h), Pm(rad || 2.2));
    x.fillStyle = fill;
    x.fill();
    x.lineWidth = Pm(0.28);
    x.strokeStyle = stroke || "#737f8c";
    x.stroke();
  };
  x.fillStyle = "#000";
  for (const [mx, my] of [
    [8, 8],
    [195, 8],
    [8, 282],
    [195, 282],
  ])
    x.fillRect(Pm(mx), Pm(my), Pm(7), Pm(7));
  // Top-left centre name: the scanner tells the sheet's orientation from it.
  txt(fit(info.centre.toUpperCase(), 80, 17, true), 20, 23, 17, true);
  txt(fit(`${en ? "Prepared by: " : "Tayyorladi: "}${info.teacher}`, 88, 10, true), 190, 19.5, 10, true, "#000", "right");
  txt(fit(`${info.subject}${en ? " teacher" : " fani o‘qituvchisi"}`, 88, 9), 190, 24, 9, false, "#333", "right");
  rbox(20, 27, 170, 11, "#fde3cc", "#333", 1.5);
  txt(`${en ? "ANSWER SHEET · " : "TITUL VARAQ · "}${info.subject.toUpperCase()}`, 105, 34.2, 13.5, true, "#000", "center");
  txt(fit(info.title || "Test", 120, 11, true), 20, 45, 11, true);
  txt(`${en ? "Date: " : "Sana: "}${info.date || "____________"}`, 190, 45, 10, false, "#000", "right");
  const X = slotsOf(T);
  const tm = r2(X.slots.reduce((a, s) => a + s.p, 0));
  const wm = X.wr.reduce((a, w) => a + w.m, 0);
  const infoLine =
    T.secs
      .map((s, si) => {
        const ss = X.slots.filter((z) => z.si === si);
        const ws = X.wr.filter((z) => z.si === si);
        const qs = ss.length ? [ss[0].q, ss[ss.length - 1].q] : ws.length ? [ws[0].q, ws[ws.length - 1].q] : null;
        return qs ? `${qs[0] === qs[1] ? qs[0] : `${qs[0]}–${qs[1]}`} ${(s.t || (en ? SEC_NAMES_EN : SEC_NAMES)[s.ty]).toLowerCase()}` : "";
      })
      .filter(Boolean)
      .join(" · ") + `${en ? " · total " : " · jami "}${r2(tm + wm)}${en ? " points" : " ball"}`;
  {
    let fs = 9;
    x.font = `400 ${pt(fs)}px ${F}`;
    while (fs > 7 && x.measureText(infoLine).width > Pm(170)) {
      fs -= 0.25;
      x.font = `400 ${pt(fs)}px ${F}`;
    }
    txt(fit(infoLine, 170, fs), 20, 51.5, fs, false, "#333");
  }
  txt(en ? "Full name: ..........................................................." : "F.I.Sh.: ......................................................................", 20, 59, 10.5);
  txt(en ? "Group: ................................" : "Guruh: ...................................", 130, 59, 10.5);
  rbox(20, 64, 88, 34.6, "#f0f5fc");
  txt(en ? "Student ID" : "O‘quvchi ID", 23, 69.5, 10.5, true);
  for (let kk = 0; kk < 4; kk++) txt(`${kk + 1}${en ? "" : "-xona"}`, 23, 64 + 11.5 + kk * 6.4 + 1.3, 7.5, false, "#4d4d4d");
  rbox(111, 64, 30, 34.6, "#f0f5fc");
  txt(en ? "Version" : "Variant", 113.5, 69.5, 10.5, true);
  if (T.nv > 1) txt(en ? "fill one" : "bittasini bo‘yang", 126, 96, 7.5, false, "#404040", "center");
  else txt("1", 126, 84, 16, true, "#404040", "center");
  rbox(144, 64, 46, 34.6, "#f2faee", "#80a073");
  txt(en ? "Score (teacher)" : "Natija (o‘qituvchi)", 146.5, 69.5, 9.2, true);
  const rows: [string, number][] = [["Test", tm], ...(wm ? [[en ? "Writing" : "Yozma", wm] as [string, number]] : []), [en ? "Total" : "Jami", r2(tm + wm)]];
  rows.forEach(([l, m], i) => {
    const yy = 77 + i * 7.5;
    txt(l, 146.5, yy, 8.5, i === rows.length - 1);
    x.lineWidth = Pm(0.3);
    x.strokeStyle = "#000";
    x.fillStyle = "#fff";
    x.fillRect(Pm(164), Pm(yy - 4.5), Pm(11), Pm(6));
    x.strokeRect(Pm(164), Pm(yy - 4.5), Pm(11), Pm(6));
    txt(`/${m}`, 176, yy, 8.6, true);
  });
  txt(en ? "Fill the circle completely with a black or blue pen (●). No corrections." : "Javoblar: doirachani qora yoki ko‘k ruchka bilan to‘liq bo‘yang (●). Tuzatish mumkin emas.", 20, 104.5, 9, false, "#262626");
  const SC: Record<string, string> = { C: "#f5f7fa", M: "#f3f0fb", F: "#eef7f6", S: "#fff8e6", W: "#fdf0ec" };
  for (const o of L.ops) {
    if (o[0] === "sec") {
      rbox(o[1], o[2], o[3], o[4], SC[o[7]] || "#f5f7fa");
      txt(fit(o[5], o[6] ? 100 : 165, 9.5, true), o[1] + 3, o[2] + 5, 9.5, true);
      if (o[6]) txt(fit(o[6], 66, 7.5), o[1] + o[3] - 3, o[2] + 5, 7.5, false, "#5a4a20", "right");
    } else if (o[0] === "num") txt(o[3], o[1], o[2] + 1.3, o[3].length > 3 ? 9 : 10.5, true, "#000", "right");
    else if (o[0] === "wlab") txt(o[3], o[1], o[2] + 1.3, 9, true);
    else if (o[0] === "sep") {
      x.strokeStyle = "#9aa3ad";
      x.lineWidth = Pm(0.3);
      x.beginPath();
      x.moveTo(Pm(o[1]), Pm(o[2] - 3));
      x.lineTo(Pm(o[1]), Pm(o[2] + 3));
      x.stroke();
    }
  }
  for (const o of L.ops)
    if (o[0] === "b") {
      const [, bx, by, br, lab] = o;
      x.beginPath();
      x.arc(Pm(bx), Pm(by), Pm(br), 0, Math.PI * 2);
      x.fillStyle = "#fff";
      x.fill();
      x.lineWidth = Pm(0.35);
      x.strokeStyle = "#000";
      x.stroke();
      txt(lab, bx, by + 1.0, lab.length > 1 ? 6 : 7.8, true, "#333", "center");
    }
  txt(`${en ? "Do not fold, do not cover the black squares · " : "Varaqni bukmang, qora kvadratlarni yopmang · "}${info.code}`, 105, 280, 8.5, false, "#404040", "center");
  return cv;
}

/** Image file → greyscale pixels, scaled so the long side is at most `max` px. */
export async function grayOf(file: Blob, max = 2200): Promise<{ g: Uint8ClampedArray; w: number; h: number; canvas: HTMLCanvasElement }> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * sc);
  const h = Math.round(bmp.height * sc);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(bmp, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data;
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
  return { g, w, h, canvas };
}
