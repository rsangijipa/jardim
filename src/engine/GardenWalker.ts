import * as THREE from 'three';
import { isGardenShortcut } from '../utils/keyboard';
import { getTerrainHeight, POND_CENTER_X, POND_CENTER_Z, pondShoreRadius } from '../utils/noise';

const EYE_HEIGHT = 1.64;
const WALK_SPEED = 4.4;
const SPRINT_SPEED = 7.4;
const walkKeys = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight',
]);

const SOLID_OBSTACLES: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: -1.45, z: 14.3, r: 0.48 }, // Portal esquerda
  { x: 1.45, z: 14.3, r: 0.48 },  // Portal direita
  { x: 7.5, z: -6.5, r: 2.7 },    // Estufa
  { x: 2.2, z: -9.5, r: 0.6 },    // Ipê-Rosa
  { x: -7.5, z: -7.0, r: 0.9 },   // Tronco com Musgo
  { x: 10.2, z: 2.5, r: 1.1 },    // Pérgola Bougainvillea
  { x: -1.8, z: -3.4, r: 0.78 },  // Banco do lago
  { x: -11.4, z: 1.8, r: 1.45 },  // Casa da árvore ao lado do lago
  { x: -8.08, z: 6.22, r: 1.05 }, // Rocha com sulcos na margem do lago
];

export function walkable(x: number, z: number): boolean {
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
  private movePointer: number | null = null;
  private lookX = 0;
  private lookY = 0;
  private moveDragX = 0;
  private moveDragY = 0;
  private stickPointer: number | null = null;
  private enabled = true;
  private yaw = 0;
  private pitch = 0;
  private sensitivity = 1.0;
  private velX = 0;
  private velZ = 0;
  private scrollAhead = 0;
  private walkToTarget: THREE.Vector3 | null = null;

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
      this.walkToTarget = null;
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

    canvas.addEventListener('contextmenu', (event) => {
      if (this.enabled) event.preventDefault();
    });

    canvas.addEventListener('pointerdown', (event) => {
      if (!this.enabled) return;
      if (event.button === 0 && this.lookPointer === null) {
        this.lookPointer = event.pointerId;
        this.lookX = event.clientX;
        this.lookY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
      } else if ((event.button === 2 || event.button === 1) && this.movePointer === null) {
        this.walkToTarget = null;
        this.movePointer = event.pointerId;
        this.moveDragX = event.clientX;
        this.moveDragY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
      }
    });

    window.addEventListener('pointermove', (event) => {
      if (!this.enabled) return;
      if (document.pointerLockElement === this.canvas) {
        this.turn(event.movementX, event.movementY);
      } else if (event.pointerId === this.lookPointer) {
        this.turn(event.clientX - this.lookX, event.clientY - this.lookY);
        this.lookX = event.clientX;
        this.lookY = event.clientY;
      } else if (event.pointerId === this.movePointer) {
        const dx = event.clientX - this.moveDragX;
        const dy = event.clientY - this.moveDragY;
        this.moveDragX = event.clientX;
        this.moveDragY = event.clientY;
        this.stepLocal(-dx * 0.018, dy * 0.024);
      }
    });

    const releasePointer = (event: PointerEvent) => {
      if (event.pointerId === this.lookPointer) this.lookPointer = null;
      if (event.pointerId === this.movePointer) this.movePointer = null;
    };
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
    canvas.addEventListener('lostpointercapture', releasePointer);

    // Mouse wheel / trackpad scroll navigation: scroll up moves forward, scroll down moves backward.
    canvas.addEventListener('wheel', (event) => {
      if (!this.enabled) return;
      event.preventDefault();
      this.walkToTarget = null;
      const stepScale = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 120 : 1;
      const delta = THREE.MathUtils.clamp(event.deltaY * stepScale, -220, 220);
      const boost = event.shiftKey ? 1.65 : 1.0;
      this.scrollAhead = THREE.MathUtils.clamp(this.scrollAhead - (delta / 100) * 5.2 * boost, -11, 11);
    }, { passive: false });

    window.addEventListener('keydown', (event) => {
      if (!this.enabled || !isGardenShortcut(event)) return;
      if (walkKeys.has(event.code)) {
        this.walkToTarget = null;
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
    this.scrollAhead = 0;
    this.walkToTarget = null;
    this.stickPointer = null;
    this.lookPointer = null;
    this.movePointer = null;
    const thumb = this.mobileControls.querySelector<HTMLElement>('.garden-joystick > div');
    if (thumb) thumb.style.translate = '';
  }

  public setSensitivity(value: number): void {
    this.sensitivity = THREE.MathUtils.clamp(value, 0.4, 2.2);
  }

  public walkTo(point: THREE.Vector3): void {
    if (!this.enabled) return;
    this.walkToTarget = point.clone();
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
    this.clear();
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

  private stepLocal(sideDist: number, aheadDist: number): void {
    const dx = -Math.cos(this.yaw) * sideDist + Math.sin(this.yaw) * aheadDist;
    const dz = Math.sin(this.yaw) * sideDist + Math.cos(this.yaw) * aheadDist;
    this.moveWorld(dx, dz);
  }

  private moveWorld(dx: number, dz: number): boolean {
    const p = this.camera.position;
    let moved = false;
    if (walkable(p.x + dx, p.z)) {
      p.x += dx;
      moved = true;
    } else {
      this.velX = 0;
    }
    if (walkable(p.x, p.z + dz)) {
      p.z += dz;
      moved = true;
    } else {
      this.velZ = 0;
    }
    if (moved) {
      p.y = getTerrainHeight(p.x, p.z) + EYE_HEIGHT;
      this.applyLook();
    }
    return moved;
  }

  update(dt: number): void {
    if (!this.enabled) return;

    // 1. Scroll-wheel forward/back momentum
    if (Math.abs(this.scrollAhead) > 0.05) {
      const step = this.scrollAhead * dt;
      this.stepLocal(0, step);
      this.scrollAhead = THREE.MathUtils.damp(this.scrollAhead, 0, 8.5, dt);
      if (Math.abs(this.scrollAhead) <= 0.05) this.scrollAhead = 0;
    }

    // 2. Keyboard & virtual joystick movement
    const left = Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const right = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight'));
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
    const back = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    const side = right - left + this.stick.x;
    const ahead = forward - back - this.stick.y;
    const magnitude = Math.hypot(side, ahead);

    if (magnitude > 0.035) {
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = (sprint ? SPRINT_SPEED : WALK_SPEED) / Math.max(1, magnitude);
      const targetVx = (-Math.cos(this.yaw) * side + Math.sin(this.yaw) * ahead) * speed;
      const targetVz = (Math.sin(this.yaw) * side + Math.cos(this.yaw) * ahead) * speed;
      this.velX = THREE.MathUtils.damp(this.velX, targetVx, 20, dt);
      this.velZ = THREE.MathUtils.damp(this.velZ, targetVz, 20, dt);
      const p = this.camera.position;
      if (walkable(p.x + this.velX * dt, p.z)) p.x += this.velX * dt;
      else this.velX = 0;
      if (walkable(p.x, p.z + this.velZ * dt)) p.z += this.velZ * dt;
      else this.velZ = 0;
      p.y = THREE.MathUtils.damp(p.y, getTerrainHeight(p.x, p.z) + EYE_HEIGHT, 16, dt);
      this.applyLook();
      return;
    }

    this.velX = 0;
    this.velZ = 0;

    // 3. Double-click click-to-walk on ground
    if (this.walkToTarget) {
      const p = this.camera.position;
      const tx = this.walkToTarget.x - p.x;
      const tz = this.walkToTarget.z - p.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.45) {
        this.walkToTarget = null;
        return;
      }
      const step = Math.min(dist, WALK_SPEED * 1.15 * dt);
      const moved = this.moveWorld((tx / dist) * step, (tz / dist) * step);
      if (!moved) this.walkToTarget = null;
    }
  }
}
