/**
 * ui.js — Control panel UI
 * Builds and manages the glassmorphism control panel with all parameter controls
 */
import { FRACTAL_NAMES, PRESETS, PRESET_KEYS } from './presets.js';

export class UI {
    constructor(params, callbacks) {
        this.params = params;
        this.callbacks = callbacks; // { onParamChange, onPresetChange, onAutopilotToggle, onResetPath, onRecord }
        this.panel = document.getElementById('controls');
        this.fpsDisplay = document.getElementById('fps');
        this.scaleDisplay = document.getElementById('render-scale');
        this.helpOverlay = document.getElementById('help-overlay');
        this.recording = false;

        this._build();
        this._setupHotkeys();
    }

    _build() {
        this.panel.innerHTML = '';

        // ── Fractal Section ──
        this._addSection('Fractal', [
            this._select('fractalType', 'Type', FRACTAL_NAMES.map((name, i) => ({ label: name, value: i }))),
            this._slider('power', 'Power', 2, 20, 0.1),
            this._slider('iterations', 'Iterations', 1, 30, 1),
            this._slider('bailout', 'Bailout', 1, 200, 0.5),
            this._slider('foldScale', 'Fold Scale', -3, 3, 0.1),
            this._group('Julia C (4D)', [
                this._slider('juliaC_0', 'X', -2, 2, 0.01, this.params.juliaC[0]),
                this._slider('juliaC_1', 'Y', -2, 2, 0.01, this.params.juliaC[1]),
                this._slider('juliaC_2', 'Z', -2, 2, 0.01, this.params.juliaC[2]),
                this._slider('juliaC_3', 'W', -2, 2, 0.01, this.params.juliaC[3]),
            ]),
        ]);

        // ── Camera Section ──
        this._addSection('Camera', [
            this._slider('cameraSpeed', 'Speed', 0.05, 2.0, 0.05),
            this._slider('fov', 'FOV', 20, 120, 1),
            this._toggle('autopilot', 'Autopilot', this.params._autopilot !== false),
            this._button('resetPath', 'Reset Path', () => this.callbacks.onResetPath()),
        ]);

        // ── Rendering Section ──
        this._addSection('Rendering', [
            this._slider('maxSteps', 'Max Steps', 50, 500, 10),
            this._slider('epsilon', 'Precision', 0.0001, 0.01, 0.0001),
            this._slider('aoStrength', 'AO Strength', 0, 5, 0.1),
            this._slider('shadowSoft', 'Shadow Soft', 1, 30, 0.5),
            this._slider('glowIntensity', 'Glow', 0, 3, 0.1),
        ]);

        // ── Colors Section ──
        this._addSection('Colors', [
            this._select('colorMode', 'Mode', [
                { label: 'Orbit Trap', value: 0 },
                { label: 'Iteration', value: 1 },
                { label: 'Distance', value: 2 },
            ]),
            this._slider('colorShift', 'Shift Speed', 0, 3, 0.1),
            this._colorPicker('color1', 'Palette A', this.params.color1),
            this._colorPicker('color2', 'Palette B', this.params.color2),
            this._colorPicker('color3', 'Palette C', this.params.color3),
        ]);

        // ── Post-FX Section ──
        this._addSection('Post-FX', [
            this._slider('bloomThreshold', 'Bloom Threshold', 0, 1, 0.05),
            this._slider('bloomIntensity', 'Bloom Intensity', 0, 3, 0.1),
            this._slider('vignette', 'Vignette', 0, 2, 0.1),
            this._slider('chromaticAberration', 'Chromatic Aberration', 0, 3, 0.1),
            this._slider('filmGrain', 'Film Grain', 0, 2, 0.1),
        ]);

        // ── Presets Section ──
        this._addSection('Presets', [
            ...PRESET_KEYS.map(key =>
                this._button(`preset_${key}`, PRESETS[key].name, () => this.callbacks.onPresetChange(key))
            ),
        ]);

        // ── Record Section ──
        this._addSection('Record', [
            this._button('recordBtn', '⏺ Start Recording', () => this._toggleRecord()),
        ]);
    }

    // ─── UI Element Builders ────────────────────────────────

    _addSection(title, elements) {
        const section = document.createElement('div');
        section.className = 'section';

        const header = document.createElement('div');
        header.className = 'section-header';
        header.innerHTML = `<span>${title}</span><span class="chevron">▾</span>`;

        const body = document.createElement('div');
        body.className = 'section-body';

        header.addEventListener('click', () => {
            section.classList.toggle('collapsed');
        });

        for (const el of elements) {
            if (el) body.appendChild(el);
        }

        section.appendChild(header);
        section.appendChild(body);
        this.panel.appendChild(section);
    }

    _slider(key, label, min, max, step, initialValue) {
        const val = initialValue !== undefined ? initialValue : this.params[key];
        if (val === undefined) return null;

        const row = document.createElement('div');
        row.className = 'control-row';

        const lbl = document.createElement('label');
        lbl.textContent = label;

        const valueSpan = document.createElement('span');
        valueSpan.className = 'value-display';
        valueSpan.textContent = typeof val === 'number' ? (Number.isInteger(step) ? val : val.toFixed(Math.max(1, -Math.floor(Math.log10(step))))) : val;

        const input = document.createElement('input');
        input.type = 'range';
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = val;
        input.id = `ctrl-${key}`;

        input.addEventListener('input', () => {
            const v = parseFloat(input.value);
            valueSpan.textContent = Number.isInteger(step) ? v : v.toFixed(Math.max(1, -Math.floor(Math.log10(step))));

            // Handle juliaC array
            if (key.startsWith('juliaC_')) {
                const idx = parseInt(key.split('_')[1]);
                this.params.juliaC[idx] = v;
            } else if (Number.isInteger(step) || key === 'maxSteps' || key === 'iterations' || key === 'fractalType' || key === 'colorMode') {
                this.params[key] = Math.round(v);
            } else {
                this.params[key] = v;
            }
            this.callbacks.onParamChange(key, this.params[key]);
        });

        row.appendChild(lbl);
        row.appendChild(input);
        row.appendChild(valueSpan);
        return row;
    }

    _select(key, label, options) {
        const row = document.createElement('div');
        row.className = 'control-row';

        const lbl = document.createElement('label');
        lbl.textContent = label;

        const sel = document.createElement('select');
        sel.id = `ctrl-${key}`;

        for (const opt of options) {
            const o = document.createElement('option');
            o.value = opt.value;
            o.textContent = opt.label;
            if (opt.value == this.params[key]) o.selected = true;
            sel.appendChild(o);
        }

        sel.addEventListener('change', () => {
            const v = parseInt(sel.value);
            this.params[key] = v;
            this.callbacks.onParamChange(key, v);
        });

        row.appendChild(lbl);
        row.appendChild(sel);
        return row;
    }

    _toggle(key, label, initial) {
        const row = document.createElement('div');
        row.className = 'control-row toggle-row';

        const lbl = document.createElement('label');
        lbl.textContent = label;

        const toggleWrap = document.createElement('div');
        toggleWrap.className = 'toggle-switch' + (initial ? ' active' : '');
        toggleWrap.innerHTML = '<div class="toggle-knob"></div>';
        toggleWrap.id = `ctrl-${key}`;

        toggleWrap.addEventListener('click', () => {
            const active = toggleWrap.classList.toggle('active');
            if (key === 'autopilot') {
                this.callbacks.onAutopilotToggle(active);
            }
        });

        row.appendChild(lbl);
        row.appendChild(toggleWrap);
        return row;
    }

    _button(id, label, onClick) {
        const btn = document.createElement('button');
        btn.className = 'ctrl-btn';
        btn.id = id;
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        return btn;
    }

    _group(label, elements) {
        const wrap = document.createElement('div');
        wrap.className = 'control-group';
        const lbl = document.createElement('div');
        lbl.className = 'group-label';
        lbl.textContent = label;
        wrap.appendChild(lbl);
        for (const el of elements) {
            if (el) wrap.appendChild(el);
        }
        return wrap;
    }

    _colorPicker(key, label, rgb) {
        const row = document.createElement('div');
        row.className = 'control-row';

        const lbl = document.createElement('label');
        lbl.textContent = label;

        const input = document.createElement('input');
        input.type = 'color';
        input.id = `ctrl-${key}`;
        input.value = this._rgbToHex(rgb);
        input.className = 'color-input';

        input.addEventListener('input', () => {
            const hex = input.value;
            const r = parseInt(hex.substr(1, 2), 16) / 255;
            const g = parseInt(hex.substr(3, 2), 16) / 255;
            const b = parseInt(hex.substr(5, 2), 16) / 255;
            this.params[key] = [r, g, b];
            this.callbacks.onParamChange(key, this.params[key]);
        });

        row.appendChild(lbl);
        row.appendChild(input);
        return row;
    }

    _rgbToHex(rgb) {
        const r = Math.round(rgb[0] * 255).toString(16).padStart(2, '0');
        const g = Math.round(rgb[1] * 255).toString(16).padStart(2, '0');
        const b = Math.round(rgb[2] * 255).toString(16).padStart(2, '0');
        return `#${r}${g}${b}`;
    }

    // ─── Recording ──────────────────────────────────────────

    _toggleRecord() {
        this.recording = !this.recording;
        const btn = document.getElementById('recordBtn');
        if (this.recording) {
            btn.textContent = '⏹ Stop Recording';
            btn.classList.add('recording');
        } else {
            btn.textContent = '⏺ Start Recording';
            btn.classList.remove('recording');
        }
        this.callbacks.onRecord(this.recording);
    }

    // ─── Hotkeys / Help ─────────────────────────────────────

    _setupHotkeys() {
        document.addEventListener('keydown', (e) => {
            if (e.code === 'KeyH') {
                this.helpOverlay.classList.toggle('visible');
            }
            if (e.code === 'Tab') {
                e.preventDefault();
                this.panel.parentElement.classList.toggle('hidden');
            }
        });
    }

    // ─── Update display ─────────────────────────────────────

    updateFPS(fps) {
        this.fpsDisplay.textContent = `${fps} FPS`;
    }

    updateRenderScale(scale) {
        this.scaleDisplay.textContent = `${Math.round(scale * 100)}%`;
    }

    /**
     * Update all UI controls to reflect new params (e.g., after preset load)
     */
    syncFromParams(params) {
        this.params = params;
        this._build();
    }
}
