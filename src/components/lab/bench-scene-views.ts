/* CameraController presets for the chemistry bench (no three.js import — safe for the main bundle). */

export type CameraView = "overview" | "bench" | "top" | "side";
export const CAMERA_VIEWS: Record<CameraView, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: "Umumiy", pos: [0, 0.55, 1.25], target: [0, 0.12, -0.1] },
  bench: { label: "Ish joyi", pos: [0, 0.31, 0.6], target: [0, 0.06, 0] },
  top: { label: "Yuqoridan", pos: [0, 0.85, 0.08], target: [0, 0, 0] },
  side: { label: "Yon tomondan", pos: [0.7, 0.25, 0.15], target: [0, 0.07, 0] },
};
