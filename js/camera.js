/**
 * camera.js — Flythrough camera system
 * Supports autopilot (Catmull-Rom spline paths) and manual (WASD + mouse) modes
 */
export class Camera {
    constructor() {
        // Camera state
        this.position = [0, 0, 3];
        this.target = [0, 0, 0];
        this.up = [0, 1, 0];
        this.fov = 60;

        // Autopilot
        this.autopilot = true;
        this.speed = 0.3;
        this.pathTime = 0;
        this.controlPoints = [];
        this.pathDuration = 60; // seconds per loop

        // Manual control state
        this.yaw = 0;
        this.pitch = 0;
        this.moveState = { forward: 0, right: 0, up: 0 };
        this.manualSpeed = 1.0;
        this.damping = 0.92;
        this.velocity = [0, 0, 0];

        // Pointer lock state
        this.pointerLocked = false;

        // Generate initial path
        this._generatePath(0);
    }

    /**
     * Generate a procedural Catmull-Rom spline path based on fractal type
     */
    _generatePath(fractalType) {
        const pts = [];
        const count = 12;

        for (let i = 0; i < count; i++) {
            const t = (i / count) * Math.PI * 2;
            let x, y, z;

            switch (fractalType) {
                case 0: // Mandelbulb — orbit around it
                    x = 2.5 * Math.cos(t) + 0.3 * Math.sin(t * 3.7);
                    y = 1.0 * Math.sin(t * 1.3) + 0.5 * Math.cos(t * 2.1);
                    z = 2.5 * Math.sin(t) + 0.3 * Math.cos(t * 2.9);
                    break;
                case 1: // Mandelbox — larger orbits (it's bigger)
                    x = 4.0 * Math.cos(t) + 0.5 * Math.sin(t * 2.3);
                    y = 2.0 * Math.sin(t * 0.7) + 1.0 * Math.cos(t * 1.5);
                    z = 4.0 * Math.sin(t) + 0.5 * Math.cos(t * 3.1);
                    break;
                case 2: // Julia 4D — tighter orbits
                    x = 2.0 * Math.cos(t) + 0.2 * Math.sin(t * 4.1);
                    y = 0.8 * Math.sin(t * 1.7) + 0.3 * Math.cos(t * 2.3);
                    z = 2.0 * Math.sin(t) + 0.2 * Math.cos(t * 3.3);
                    break;
                case 3: // Menger — through the channels
                    x = 2.5 * Math.cos(t);
                    y = 1.5 * Math.sin(t * 1.5);
                    z = 2.5 * Math.sin(t);
                    break;
                case 4: // Sierpinski
                    x = 3.0 * Math.cos(t) + 0.5 * Math.sin(t * 2.7);
                    y = 1.5 * Math.sin(t * 1.1) + 0.5;
                    z = 3.0 * Math.sin(t) + 0.5 * Math.cos(t * 1.9);
                    break;
                default:
                    x = 3.0 * Math.cos(t);
                    y = 1.0 * Math.sin(t * 1.5);
                    z = 3.0 * Math.sin(t);
            }
            pts.push([x, y, z]);
        }

        this.controlPoints = pts;
        this.pathTime = 0;
    }

    /**
     * Catmull-Rom spline interpolation
     */
    _catmullRom(p0, p1, p2, p3, t) {
        const t2 = t * t;
        const t3 = t2 * t;
        const out = [0, 0, 0];
        for (let i = 0; i < 3; i++) {
            out[i] = 0.5 * (
                (2.0 * p1[i]) +
                (-p0[i] + p2[i]) * t +
                (2.0 * p0[i] - 5.0 * p1[i] + 4.0 * p2[i] - p3[i]) * t2 +
                (-p0[i] + 3.0 * p1[i] - 3.0 * p2[i] + p3[i]) * t3
            );
        }
        return out;
    }

    /**
     * Get position on spline at parameter t [0, 1)
     */
    _getSplinePos(t) {
        const n = this.controlPoints.length;
        if (n < 4) return this.position;

        const scaled = t * n;
        const i = Math.floor(scaled);
        const frac = scaled - i;

        const p0 = this.controlPoints[(i - 1 + n) % n];
        const p1 = this.controlPoints[i % n];
        const p2 = this.controlPoints[(i + 1) % n];
        const p3 = this.controlPoints[(i + 2) % n];

        return this._catmullRom(p0, p1, p2, p3, frac);
    }

    /**
     * Update camera each frame
     */
    update(dt, fractalType) {
        if (this.autopilot) {
            this._updateAutopilot(dt);
        } else {
            this._updateManual(dt);
        }
    }

    _updateAutopilot(dt) {
        this.pathTime += dt * this.speed * 0.05;
        if (this.pathTime >= 1.0) this.pathTime -= 1.0;

        const pos = this._getSplinePos(this.pathTime);

        // Look at the fractal center (origin) with a small tangent offset for cinematic drift
        const fractalCenter = [0, 0, 0];
        const lookAheadT = (this.pathTime + 0.03) % 1.0;
        const aheadPos = this._getSplinePos(lookAheadT);

        // Compute path tangent direction
        const tangent = this._normalize(this._sub(aheadPos, pos));

        // Blend: 85% look at fractal center, 15% path tangent offset for gentle drift
        const lookTarget = [
            fractalCenter[0] + tangent[0] * 0.3,
            fractalCenter[1] + tangent[1] * 0.15,
            fractalCenter[2] + tangent[2] * 0.3,
        ];

        // Smooth interpolation
        const lerpFactor = 1.0 - Math.pow(0.001, dt);
        for (let i = 0; i < 3; i++) {
            this.position[i] += (pos[i] - this.position[i]) * lerpFactor;
            this.target[i] += (lookTarget[i] - this.target[i]) * lerpFactor;
        }

        // Gentle banking roll based on lateral movement
        const toCenter = this._normalize(this._sub(fractalCenter, pos));
        const side = this._cross(tangent, toCenter);
        const bankAngle = Math.asin(Math.max(-0.3, Math.min(0.3, side[1]))) * 0.3;
        this.up = [
            Math.sin(bankAngle),
            Math.cos(bankAngle),
            0
        ];
    }

    _updateManual(dt) {
        // Direction vectors
        const forward = this._normalize(this._sub(this.target, this.position));
        const right = this._normalize(this._cross(forward, [0, 1, 0]));
        const up = this._cross(right, forward);

        const accel = this.manualSpeed * dt * 3.0;

        // Accumulate velocity
        for (let i = 0; i < 3; i++) {
            this.velocity[i] += forward[i] * this.moveState.forward * accel;
            this.velocity[i] += right[i] * this.moveState.right * accel;
            this.velocity[i] += up[i] * this.moveState.up * accel;
        }

        // Apply damping
        for (let i = 0; i < 3; i++) {
            this.velocity[i] *= this.damping;
            this.position[i] += this.velocity[i];
        }

        // Update target based on yaw/pitch
        const dist = 1.0;
        this.target = [
            this.position[0] + Math.cos(this.pitch) * Math.sin(this.yaw) * dist,
            this.position[1] + Math.sin(this.pitch) * dist,
            this.position[2] + Math.cos(this.pitch) * Math.cos(this.yaw) * dist
        ];

        this.up = [0, 1, 0];
    }

    // ─── Input handlers ─────────────────────────────────────

    setupControls(canvas) {
        // Keyboard
        document.addEventListener('keydown', (e) => {
            if (this.autopilot) return;
            switch (e.code) {
                case 'KeyW': this.moveState.forward = 1; break;
                case 'KeyS': this.moveState.forward = -1; break;
                case 'KeyA': this.moveState.right = -1; break;
                case 'KeyD': this.moveState.right = 1; break;
                case 'Space': this.moveState.up = 1; e.preventDefault(); break;
                case 'ShiftLeft': this.moveState.up = -1; break;
            }
        });

        document.addEventListener('keyup', (e) => {
            switch (e.code) {
                case 'KeyW': case 'KeyS': this.moveState.forward = 0; break;
                case 'KeyA': case 'KeyD': this.moveState.right = 0; break;
                case 'Space': case 'ShiftLeft': this.moveState.up = 0; break;
            }
        });

        // Mouse look via pointer lock
        canvas.addEventListener('click', () => {
            if (!this.autopilot && !this.pointerLocked) {
                canvas.requestPointerLock();
            }
        });

        document.addEventListener('pointerlockchange', () => {
            this.pointerLocked = document.pointerLockElement === canvas;
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.pointerLocked || this.autopilot) return;
            this.yaw -= e.movementX * 0.002;
            this.pitch -= e.movementY * 0.002;
            this.pitch = Math.max(-Math.PI * 0.45, Math.min(Math.PI * 0.45, this.pitch));
        });
    }

    setAutopilot(enabled, fractalType) {
        this.autopilot = enabled;
        if (enabled) {
            this._generatePath(fractalType);
            this.moveState = { forward: 0, right: 0, up: 0 };
            this.velocity = [0, 0, 0];
        } else {
            // Initialize yaw/pitch from current direction
            const dir = this._normalize(this._sub(this.target, this.position));
            this.yaw = Math.atan2(dir[0], dir[2]);
            this.pitch = Math.asin(dir[1]);
        }
    }

    resetPath(fractalType) {
        this._generatePath(fractalType);
    }

    getState() {
        return {
            position: this.position,
            target: this.target,
            up: this.up,
            fov: this.fov
        };
    }

    // ─── Vector math helpers ────────────────────────────────

    _sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

    _cross(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
    }

    _normalize(v) {
        const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        if (len < 1e-8) return [0, 0, 1];
        return [v[0] / len, v[1] / len, v[2] / len];
    }
}
