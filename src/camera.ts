import type { Mat4, Vec3 } from "./math";
import { mat4, vec3 } from "./math";

export class Camera {
  position: Vec3 = [0, 0, 6.0];
  target: Vec3 = [0, 0, 0];
  distance = 6.0;
  yaw = -Math.PI / 2;
  pitch = 0;

  moveSpeed = 3.5;
  turnSpeed = 1.9;

  private clampPitch() {
    const lim = Math.PI / 2 - 0.01;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
  }

  getForward(): Vec3 {
    const cp = Math.cos(this.pitch);
    return vec3.normalize([
      Math.cos(this.yaw) * cp,
      Math.sin(this.pitch),
      Math.sin(this.yaw) * cp,
    ]);
  }

  updateOrbitPosition() {
    const forward = this.getForward();
    this.position = [
      this.target[0] - forward[0] * this.distance,
      this.target[1] - forward[1] * this.distance,
      this.target[2] - forward[2] * this.distance,
    ];
  }

  orbit(deltaYaw: number, deltaPitch: number) {
    this.yaw += deltaYaw;
    this.pitch += deltaPitch;
    this.clampPitch();
    this.updateOrbitPosition();
  }

  getViewMatrix(): Mat4 {
    return mat4.lookAt(this.position, this.target, [0, 1, 0]);
  }

  setOrbitTarget(target: Vec3) {
    this.target = [...target];
    this.updateOrbitPosition();
  }

  setOrbitDistance(distance: number) {
    this.distance = Math.max(distance, 0.01);
    this.updateOrbitPosition();
  }

  update(keys: Set<string>, dt: number) {
    if (keys.has("ArrowLeft"))  this.yaw   -= this.turnSpeed * dt;
    if (keys.has("ArrowRight")) this.yaw   += this.turnSpeed * dt;
    if (keys.has("ArrowUp"))    this.pitch += this.turnSpeed * dt;
    if (keys.has("ArrowDown"))  this.pitch -= this.turnSpeed * dt;
    this.clampPitch();
    this.updateOrbitPosition();
  }
}
