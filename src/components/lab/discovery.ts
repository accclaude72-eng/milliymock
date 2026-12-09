/*
 * Discovery mode camera framing, shared by the chemistry and biology rooms.
 * Finds the selected Selectable (group named `sel:<id>`), frames its bounding box from the
 * object's front (+z of the Selectable), slightly from above, and keeps the camera inside the room.
 */

import * as THREE from "three";

export interface RoomBounds {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

export function focusGoal(scene: THREE.Object3D, camera: THREE.PerspectiveCamera, id: string, bounds: RoomBounds): { pos: THREE.Vector3; target: THREE.Vector3 } | null {
  const obj = scene.getObjectByName(`sel:${id}`);
  if (!obj) return null;
  const r = (obj.userData.focusR as number | undefined) ?? 0.2;
  const box = new THREE.Box3().setFromObject(obj);
  const target = box.isEmpty() ? obj.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
  // floor-standing objects (legs, columns): aim at their upper part, where the interesting bits are
  const up = (obj.userData.focusUp as number | undefined) ?? 0;
  if (up && !box.isEmpty()) target.y += (box.max.y - target.y) * up;
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()));
  front.y = 0;
  if (front.lengthSq() < 1e-6) front.set(0, 0, 1);
  const dir = front.normalize().multiplyScalar(0.9).add(new THREE.Vector3(0, 0.42, 0)).normalize();
  const vfov = (camera.fov * Math.PI) / 180;
  const dist = Math.min(3.2, Math.max(0.28, (r / Math.tan(vfov / 2)) * 1.25));
  const pos = target.clone().addScaledVector(dir, dist);
  pos.set(Math.min(bounds.x[1], Math.max(bounds.x[0], pos.x)), Math.min(bounds.y[1], Math.max(bounds.y[0], pos.y)), Math.min(bounds.z[1], Math.max(bounds.z[0], pos.z)));
  return { pos, target };
}
