/**
 * app.js — Main application entry point
 * Orchestrates renderer, camera, UI, and recording
 */
import { Renderer } from './renderer.js';
import { Camera } from './camera.js';
import { UI } from './ui.js';
import { getDefaultParams, PRESETS, lerpParams } from './presets.js';

class App {
    constructor() {
        this.canvas = document.getElementById('fractal-canvas');
        this.renderer = new Renderer(this.canvas);
        this.camera = new Camera();
        this.params = getDefaultParams();
        this.params._autopilot = true;

        // Transition state (for smooth preset changes)
        this.transitioning = false;
        this.transitionFrom = null;
        this.transitionTo = null;
        this.transitionT = 0;
        this.transitionDuration = 2.0;

        // Recording
        this.mediaRecorder = null;
        this.recordedChunks = [];

        // Timing
        this.lastTime = 0;
        this.frameCount = 0;
        this.fpsAccum = 0;
        this.displayFPS = 0;

        // Loading screen
        this.loading = document.getElementById('loading');
    }

    async start() {
        // Resize canvas to window
        this._resize();
        window.addEventListener('resize', () => this._resize());

        // Init renderer
        try {
            await this.renderer.init();
        } catch (err) {
            this.loading.innerHTML = `
                <div class="loading-text" style="color: #ff4466;">
                    WebGL Error: ${err.message}
                </div>
            `;
            console.error(err);
            return;
        }

        // Hide loading
        this.loading.classList.add('hidden');

        // Init camera controls
        this.camera.setupControls(this.canvas);

        // Init UI
        this.ui = new UI(this.params, {
            onParamChange: (key, value) => this._onParamChange(key, value),
            onPresetChange: (key) => this._loadPreset(key),
            onAutopilotToggle: (enabled) => {
                this.params._autopilot = enabled;
                this.camera.setAutopilot(enabled, this.params.fractalType);
            },
            onResetPath: () => {
                this.camera.resetPath(this.params.fractalType);
            },
            onRecord: (recording) => this._toggleRecording(recording),
        });

        // Start render loop
        requestAnimationFrame((t) => this._loop(t));
    }

    _resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.floor(window.innerWidth * dpr);
        const h = Math.floor(window.innerHeight * dpr);
        this.canvas.style.width = window.innerWidth + 'px';
        this.canvas.style.height = window.innerHeight + 'px';
        this.renderer.resize(w, h);
    }

    _loop(timestamp) {
        requestAnimationFrame((t) => this._loop(t));

        const time = timestamp / 1000;
        const dt = Math.min(time - this.lastTime, 0.1);
        this.lastTime = time;

        // FPS counter
        this.frameCount++;
        this.fpsAccum += dt;
        if (this.fpsAccum >= 0.5) {
            this.displayFPS = Math.round(this.frameCount / this.fpsAccum);
            if (this.ui) {
                this.ui.updateFPS(this.displayFPS);
                this.ui.updateRenderScale(this.renderer.getRenderScale());
            }
            this.frameCount = 0;
            this.fpsAccum = 0;
        }

        // Handle preset transition
        if (this.transitioning) {
            this.transitionT += dt / this.transitionDuration;
            if (this.transitionT >= 1.0) {
                this.transitionT = 1.0;
                this.transitioning = false;
                this.params = { ...this.transitionTo, _autopilot: this.params._autopilot };
                if (this.ui) this.ui.syncFromParams(this.params);
            } else {
                const eased = this._easeInOutCubic(this.transitionT);
                const lerped = lerpParams(this.transitionFrom, this.transitionTo, eased);
                Object.assign(this.params, lerped);
            }
        }

        // Update camera
        this.camera.speed = this.params.cameraSpeed || 0.3;
        this.camera.fov = this.params.fov;
        this.camera.update(dt, this.params.fractalType);

        // Get camera state
        const camState = this.camera.getState();

        // Render
        this.renderer.render(this.params, camState, time, dt);
    }

    _onParamChange(key, value) {
        if (key === 'fractalType') {
            // When fractal type changes, regenerate camera path
            this.camera.resetPath(value);
        }
    }

    _loadPreset(key) {
        const preset = PRESETS[key];
        if (!preset) return;

        this.transitionFrom = { ...this.params };
        this.transitionTo = { ...preset };
        this.transitionT = 0;
        this.transitioning = true;

        // Reset camera path for new fractal type
        this.camera.resetPath(preset.fractalType);
    }

    _easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    // ─── Recording ──────────────────────────────────────────

    _toggleRecording(start) {
        if (start) {
            this._startRecording();
        } else {
            this._stopRecording();
        }
    }

    _startRecording() {
        this.recordedChunks = [];
        const stream = this.canvas.captureStream(30);

        try {
            this.mediaRecorder = new MediaRecorder(stream, {
                mimeType: 'video/webm;codecs=vp9',
                videoBitsPerSecond: 8000000,
            });
        } catch (e) {
            // Fallback
            this.mediaRecorder = new MediaRecorder(stream, {
                mimeType: 'video/webm',
                videoBitsPerSecond: 5000000,
            });
        }

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                this.recordedChunks.push(e.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `fractal-flythrough-${Date.now()}.webm`;
            a.click();
            URL.revokeObjectURL(url);
        };

        this.mediaRecorder.start(100); // Collect data every 100ms
    }

    _stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
    }
}

// ─── Bootstrap ──────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
    const app = new App();
    app.start();
});
