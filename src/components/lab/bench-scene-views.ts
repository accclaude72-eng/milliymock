/* CameraController presets for the chemistry bench (no three.js import — safe for the main bundle). */

export type CameraView = "room" | "overview" | "bench" | "top" | "side" | "hood" | "instruments" | "safety";
export const CAMERA_VIEWS: Record<CameraView, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  room: { label: "Butun xona", pos: [0.45, 1.35, 4.55], target: [0.15, 0.1, 0.7] },
  overview: { label: "Umumiy (stol)", pos: [0, 0.55, 1.25], target: [0, 0.12, -0.1] },
  bench: { label: "Ish joyi", pos: [0, 0.31, 0.6], target: [0, 0.06, 0] },
  top: { label: "Yuqoridan", pos: [0, 0.85, 0.08], target: [0, 0, 0] },
  side: { label: "Yon tomondan", pos: [0.7, 0.25, 0.15], target: [0, 0.07, 0] },
  hood: { label: "Tortish shkafi", pos: [-1.35, 0.62, 1.15], target: [-1.5, 0.35, -0.12] },
  instruments: { label: "Asboblar stoli", pos: [1.05, 0.55, 1.55], target: [2.4, 0.1, 1.45] },
  safety: { label: "Xavfsizlik jihozlari", pos: [0.9, 0.7, 1.7], target: [1.8, 0.3, -0.3] },
};
