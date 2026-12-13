/*
 * Printable exam paper: pure helpers, no I/O. Takes questions already chosen from the real question
 * bank, makes 1–6 variants (question order and A–D options shuffled; variant 1 keeps the original
 * order) and renders one A4-ready HTML document: a paper per variant and, last, the teacher's key page.
 * The phone prints it with the system print dialog, which also saves it as PDF.
 */

export interface ExamQ {
  id: string;
  type: "Y1" | "O1" | "O";
  stem: string;
  options: { letter: string; html: string }[];
  correct: string;
}

export interface ExamVariant {
  no: number;
  items: { q: ExamQ; options: { letter: string; html: string }[]; correct: string }[];
}

const LETTERS = "ABCDEFGH";

/** Deterministic PRNG so a variant can be reproduced from its seed. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeVariants(qs: ExamQ[], count: number, seed: number): ExamVariant[] {
  const out: ExamVariant[] = [];
  for (let v = 1; v <= count; v++) {
    const r = rng(seed + v * 7919);
    const order = v === 1 ? qs : shuffle(qs, r);
    out.push({
      no: v,
      items: order.map((q) => {
        if (q.type !== "Y1" || v === 1) return { q, options: q.options, correct: q.correct };
        const opts = shuffle(q.options, r);
        const idx = opts.findIndex((o) => o.letter === q.correct);
        return { q, options: opts.map((o, i) => ({ letter: LETTERS[i], html: o.html })), correct: idx >= 0 ? LETTERS[idx] : q.correct };
      }),
    });
  }
  return out;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Booklet HTML is our own published content; still drop anything executable before printing. */
export function cleanHtml(h: string): string {
  return h
    .replace(/<\s*(script|style|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta|base)\b[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, "");
}

export interface PaperInfo {
  centre: string;
  title: string;
  group: string;
  teacher: string;
  date: string;
}

export function renderPaper(info: PaperInfo, variants: ExamVariant[], withKey = true): string {
  const head = (v: ExamVariant) => `
  <header>
    <div class="brand">${esc(info.centre)}</div>
    <h1>${esc(info.title)}</h1>
    <div class="meta">${esc(info.group)} · ${esc(info.teacher)} · ${esc(info.date)} · <b>${v.no}-variant</b> · ${v.items.length} ta savol</div>
    <div class="who">F.I.Sh: <span></span> Sana: <span class="s"></span></div>
  </header>`;
  const paper = (v: ExamVariant) => `
  <section class="paper">${head(v)}
    <ol>${v.items
      .map(
        (it) => `<li><div class="stem">${cleanHtml(it.q.stem)}</div>${
          it.q.type === "Y1"
            ? `<div class="opts">${it.options.map((o) => `<div><b>${esc(o.letter)})</b> ${cleanHtml(o.html)}</div>`).join("")}</div>`
            : `<div class="ans">Javob: ______________________</div>`
        }</li>`,
      )
      .join("")}</ol>
  </section>`;
  const key = `
  <section class="paper key">
    <header><div class="brand">${esc(info.centre)}</div><h1>Javoblar kaliti — faqat o‘qituvchi uchun</h1><div class="meta">${esc(info.title)} · ${esc(info.group)} · ${esc(info.date)}</div></header>
    ${variants
      .map(
        (v) => `<h2>${v.no}-variant</h2><div class="grid">${v.items.map((it, i) => `<span><i>${i + 1}</i>${esc(it.correct)}</span>`).join("")}</div>
        ${v.items.every((it) => it.q.type === "Y1") ? `<div class="compact">Titul uchun kalit: ${esc(v.items.map((it) => it.correct).join(""))}</div>` : ""}`,
      )
      .join("")}
  </section>`;
  return `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(info.title)}</title>
<style>
@page{size:A4;margin:14mm 13mm}
*{box-sizing:border-box}
body{font-family:"Noto Sans","Roboto",Arial,sans-serif;color:#101B36;font-size:11pt;line-height:1.38;margin:0}
.paper{page-break-after:always}
.paper:last-child{page-break-after:auto}
header{border-bottom:2px solid #3868E8;padding-bottom:6px;margin-bottom:10px}
.brand{font-size:8pt;letter-spacing:3px;font-weight:700;color:#3868E8}
h1{font-size:15pt;margin:2px 0}
h2{font-size:12pt;margin:12px 0 6px;color:#3868E8}
.meta{font-size:9pt;color:#5E6A82}
.who{margin-top:8px;font-size:10pt}
.who span{display:inline-block;border-bottom:1px solid #101B36;width:62%;margin-right:10px}
.who span.s{width:18%}
ol{padding-left:22px;margin:0}
li{margin:0 0 9px;page-break-inside:avoid}
.stem img,.opts img{max-width:100%;height:auto}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:3px}
.ans{margin-top:4px;color:#5E6A82}
.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}
.grid span{border:1px solid #E1E7F2;border-radius:6px;padding:3px 5px;font-weight:700;font-size:10pt}
.grid i{font-style:normal;color:#5E6A82;font-weight:400;margin-right:4px;font-size:8pt}
.compact{margin-top:6px;font-family:monospace;font-size:9pt;color:#5E6A82;word-break:break-all}
</style></head><body>${variants.map(paper).join("")}${withKey ? key : ""}</body></html>`;
}
