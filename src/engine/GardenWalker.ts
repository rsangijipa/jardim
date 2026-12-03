import * as THREE from 'three';
import { isGardenShortcut } from '../utils/keyboard';
import { getTerrainHeight, POND_CENTER_X, POND_CENTER_Z, pondShoreRadius } from '../utils/noise';

const EYE_HEIGHT = 1.64;
const walkKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft']);

const SOLID_OBSTACLES: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: -1.45, z: 14.3, r: 0.48 }, // Portal esquerda
  { x: 1.45, z: 14.3, r: 0.48 },  // Portal direita
  { x: 7.5, z: -6.5, r: 2.7 },    // Estufa
  { x: 2.2, z: -9.5, r: 0.6 },    // Ipê-Rosa
  { x: -7.5, z: -7.0, r: 0.9 },   // Tronco com Musgo
  { x: 10.2, z: 2.5, r: 1.1 },    // Pérgola Bougainvillea
  { x: -1.8, z: -3.4, r: 0.78 },   // Banco do lago
];

function walkable(x: number, z: number): boolean {
  if (Math.hypot(x, z) > 16.5) return false;
  const dx = x - POND_CENTER_X;
  const dz = z - POND_CENTER_Z;
  if (Math.hypot(dx, dz) <= pondShoreRadius(Math.atan2(dz, dx)) + 0.24) return false;
  for (const obs of SOLID_OBSTACLES) {
    if (Math.hypot(x - obs.x, z - obs.z) < obs.r) return false;
  }
  return true;
}

export class GardenWalker {
  readonly target = new THREE.Vector3();
  readonly mobileControls = document.createElement('div');
  private readonly keys = new Set<string>();
  private readonly look = new THREE.Vector3();
  private readonly stick = new THREE.Vector2();
  private readonly angle = new THREE.Spherical();
  private lookPointer: number | null = null;
  private lookX = 0;
  private lookY = 0;
  private stickPointer: number | null = null;
  private enabled = true;
  private yaw = 0;
  private pitch = 0;
  private sensitivity = 1.0;
  private velX = 0;
  private velZ = 0;

  constructor(private camera: THREE.PerspectiveCamera, private canvas: HTMLCanvasElement, openNearby: () => void) {
    this.mobileControls.className = 'garden-walk-touch';
    const joystick = document.createElement('div');
    joystick.className = 'garden-joystick';
    joystick.setAttribute('aria-label', 'Mover pelo jardim');
    const thumb = document.createElement('div');
    joystick.append(thumb);
    const interact = document.createElement('button');
    interact.type = 'button';
    interact.className = 'hud-btn';
    interact.textContent = 'Abrir estudo';
    interact.onclick = openNearby;
    this.mobileControls.append(joystick, interact);
    document.body.append(this.mobileControls);

    const moveStick = (event: PointerEvent) => {
      const box = joystick.getBoundingClientRect();
      this.stick.set((event.clientX - box.left - box.width / 2) / (box.width * 0.34),
        (event.clientY - box.top - box.height / 2) / (box.height * 0.34)).clampLength(0, 1);
      thumb.style.translate = `${this.stick.x * 29}px ${this.stick.y * 29}px`;
    };
    joystick.addEventListener('pointerdown', (event) => {
      if (!this.enabled || this.stickPointer !== null) return;
      this.stickPointer = event.pointerId;
      joystick.setPointerCapture(event.pointerId);
      moveStick(event);
    });
    joystick.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.stickPointer) moveStick(event);
    });
    const releaseStick = (event: PointerEvent) => {
      if (event.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      this.stick.set(0, 0);
      thumb.style.translate = '';
    };
    joystick.addEventListener('pointerup', releaseStick);
    joystick.addEventListener('pointercancel', releaseStick);
    joystick.addEventListener('lostpointercapture', releaseStick);

    canvas.addEventListener('pointerdown', (event) => {
      if (!this.enabled || this.lookPointer !== null || event.button !== 0) return;
      this.lookPointer = event.pointerId;
      this.lookX = event.clientX;
      this.lookY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });
    window.addEventListener('pointermove', (event) => {
      if (this.enabled && document.pointerLockElement === this.canvas) {
        this.turn(event.movementX, event.movementY);
      } else if (this.enabled && event.pointerId === this.lookPointer) {
        this.turn(event.clientX - this.lookX, event.clientY - this.lookY);
        this.lookX = event.clientX;
        this.lookY = event.clientY;
      }
    });
    const releaseLook = (event: PointerEvent) => {
      if (event.pointerId === this.lookPointer) this.lookPointer = null;
    };
    canvas.addEventListener('pointerup', releaseLook);
    canvas.addEventListener('pointercancel', releaseLook);
    canvas.addEventListener('lostpointercapture', releaseLook);
    window.addEventListener('keydown', (event) => {
      if (!this.enabled || !isGardenShortcut(event)) return;
      if (walkKeys.has(event.code)) {
        this.keys.add(event.code);
        event.preventDefault();
      }
      if (event.code === 'KeyF' && !event.repeat && document.pointerLockElement !== canvas) {
        const request = canvas.requestPointerLock?.();
        request?.catch(() => {});
      }
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    document.addEventListener('pointerlockchange', () => { this.lookPointer = null; });
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear();
    });
    document.addEventListener('focusin', () => this.clear());
  }

  private clear(): void {
    this.keys.clear();
    this.stick.set(0, 0);
    this.velX = 0;
    this.velZ = 0;
    this.stickPointer = null;
    this.lookPointer = null;
    const thumb = this.mobileControls.querySelector<HTMLElement>('.garden-joystick > div');
    if (thumb) thumb.style.translate = '';
  }

  public setSensitivity(value: number): void {
    this.sensitivity = THREE.MathUtils.clamp(value, 0.4, 2.2);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.mobileControls.inert = !enabled;
    this.mobileControls.classList.toggle('inactive', !enabled);
    if (!enabled) {
      this.clear();
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }
  }

  setNearby(available: boolean): void {
    this.mobileControls.querySelector('button')!.disabled = !available;
  }

  place(position: THREE.Vector3, target: THREE.Vector3): void {
    this.camera.position.copy(position);
    this.camera.position.y = getTerrainHeight(position.x, position.z) + EYE_HEIGHT;
    this.face(target);
  }

  face(target: THREE.Vector3): void {
    this.angle.setFromVector3(this.look.subVectors(target, this.camera.position));
    this.yaw = this.angle.theta;
    this.pitch = Math.PI / 2 - this.angle.phi;
    this.applyLook();
  }

  private turn(x: number, y: number): void {
    this.yaw -= x * 0.004 * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch - y * 0.0035 * this.sensitivity, -1.42, 1.42);
    this.applyLook();
  }

  private applyLook(): void {
    this.look.setFromSphericalCoords(2, Math.PI / 2 - this.pitch, this.yaw);
    this.target.copy(this.camera.position).add(this.look);
    this.camera.lookAt(this.target);
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const left = Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const right = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight'));
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
    const back = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const side = right - left + this.stick.x;
    const ahead = forward - back - this.stick.y;
    const magnitude = Math.hypot(side, ahead);
    let targetVx = 0;
    let targetVz = 0;
    if (magnitude > 0.035) {
      const speed = (this.keys.has('ShiftLeft') ? 4.3 : 2.55) / Math.max(1, magnitude);
      targetVx = (-Math.cos(this.yaw) * side + Math.sin(this.yaw) * ahead) * speed;
      targetVz = (Math.sin(this.yaw) * side + Math.cos(this.yaw) * ahead) * speed;
    }
    const dampRate = magnitude > 0.035 ? 18 : 34;
    this.velX = THREE.MathUtils.damp(this.velX, targetVx, dampRate, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, targetVz, dampRate, dt);
    if (Math.hypot(this.velX, this.velZ) < 0.005 && magnitude <= 0.035) {
      this.velX = 0;
      this.velZ = 0;
      return;
    }
    const dx = this.velX * dt;
    const dz = this.velZ * dt;
    const p = this.camera.position;
    if (walkable(p.x + dx, p.z)) p.x += dx;
    else this.velX = 0;
    if (walkable(p.x, p.z + dz)) p.z += dz;
    else this.velZ = 0;
    p.y = THREE.MathUtils.damp(p.y, getTerrainHeight(p.x, p.z) + EYE_HEIGHT, 14, dt);
    this.applyLook();
  }
}
