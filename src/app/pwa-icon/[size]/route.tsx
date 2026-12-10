import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

const SIZES = { "192": 192, "512": 512, "maskable-512": 512, "apple-180": 180 } as const;

/**
 * App icons for the web manifest / home screen: the Best mark on white.
 * "maskable" keeps the mark inside the 80% safe zone so launchers can crop it to any shape.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const key = (await params).size as keyof typeof SIZES;
  const px = SIZES[key];
  if (!px) return new Response("not found", { status: 404 });
  const maskable = key.startsWith("maskable");
  const mark = Math.round(px * (maskable ? 0.55 : 0.72));
  const logo = await readFile(path.join(process.cwd(), "public/brand/best-logo.png"));
  const src = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by ImageResponse, not the browser */}
      <img src={src} width={mark} height={mark} alt="" />
    </div>,
    { width: px, height: px, headers: { "Cache-Control": "public, max-age=604800, immutable" } },
  );
}
