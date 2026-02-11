/**
 * renderer.js — WebGL 2.0 ray marching renderer
 * Two-pass pipeline: ray march to FBO → post-process to screen
 */
export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        const gl = canvas.getContext('webgl2', {
            antialias: false,
            alpha: false,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance'
        });
        if (!gl) throw new Error('WebGL 2.0 not supported');
        this.gl = gl;

        // Check for required extensions
        const extColorFloat = gl.getExtension('EXT_color_buffer_float');
        if (!extColorFloat) console.warn('EXT_color_buffer_float not available — glow may not work');

        this.programs = {};
        this.uniforms = {};
        this.fbo = null;
        this.textures = {};
        this.renderScale = 1.0;
        this.ready = false;

        // Adaptive quality
        this.frameTimeHistory = [];
        this.targetFPS = 30;
    }

    async init() {
        await this._loadShaders();
        this._createFBO();
        this.ready = true;
    }

    async _loadShaders() {
        const gl = this.gl;

        // Load shader sources
        const [vertSrc, fragMarchSrc, fragPostSrc] = await Promise.all([
            fetch('js/shaders/fullscreen.vert.glsl').then(r => r.text()),
            fetch('js/shaders/raymarch.frag.glsl').then(r => r.text()),
            fetch('js/shaders/post.frag.glsl').then(r => r.text())
        ]);

        // Ray march program
        this.programs.march = this._createProgram(vertSrc, fragMarchSrc);
        this.uniforms.march = this._getUniformLocations(this.programs.march, [
            'uResolution', 'uTime', 'uCamPos', 'uCamTarget', 'uCamUp', 'uFov',
            'uFractalType', 'uPower', 'uIterations', 'uBailout', 'uFoldScale',
            'uJuliaC', 'uMorphT',
            'uMaxSteps', 'uMaxDist', 'uEpsilon', 'uAoStrength', 'uShadowSoft',
            'uGlowIntensity',
            'uColorMode', 'uColor1', 'uColor2', 'uColor3', 'uColorShift'
        ]);

        // Post-processing program
        this.programs.post = this._createProgram(vertSrc, fragPostSrc);
        this.uniforms.post = this._getUniformLocations(this.programs.post, [
            'uColorTex', 'uGlowTex', 'uResolution', 'uTime',
            'uBloomThreshold', 'uBloomIntensity', 'uVignette',
            'uChromaticAberration', 'uFilmGrain'
        ]);
    }

    _createProgram(vertSrc, fragSrc) {
        const gl = this.gl;
        const vs = this._compileShader(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compileShader(gl.FRAGMENT_SHADER, fragSrc);

        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);

        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            const log = gl.getProgramInfoLog(prog);
            gl.deleteProgram(prog);
            throw new Error('Program link error: ' + log);
        }

        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return prog;
    }

    _compileShader(type, src) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const log = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            const typeName = type === gl.VERTEX_SHADER ? 'Vertex' : 'Fragment';
            throw new Error(`${typeName} shader compile error:\n${log}`);
        }
        return shader;
    }

    _getUniformLocations(program, names) {
        const gl = this.gl;
        const locs = {};
        for (const name of names) {
            locs[name] = gl.getUniformLocation(program, name);
        }
        return locs;
    }

    _createFBO() {
        const gl = this.gl;
        const w = Math.floor(this.canvas.width * this.renderScale);
        const h = Math.floor(this.canvas.height * this.renderScale);

        // Clean up old FBO
        if (this.fbo) {
            gl.deleteFramebuffer(this.fbo);
            gl.deleteTexture(this.textures.color);
            gl.deleteTexture(this.textures.glow);
            gl.deleteRenderbuffer(this.textures.depth);
        }

        this.fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);

        // Color texture (RGBA16F for HDR)
        this.textures.color = this._createFBOTexture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures.color, 0);

        // Glow texture
        this.textures.glow = this._createFBOTexture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.textures.glow, 0);

        // Depth renderbuffer
        this.textures.depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.textures.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.textures.depth);

        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);

        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) {
            console.error('Framebuffer incomplete:', status);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.fboWidth = w;
        this.fboHeight = h;
    }

    _createFBOTexture(w, h, internalFormat, format, type) {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
    }

    resize(w, h) {
        this.canvas.width = w;
        this.canvas.height = h;
        if (this.ready) {
            this._createFBO();
        }
    }

    /**
     * Render one frame.
     * @param {object} params - All rendering parameters
     * @param {object} camera - Camera state { position, target, up, fov }
     * @param {number} time - Current time in seconds
     * @param {number} dt - Delta time in seconds
     */
    render(params, camera, time, dt) {
        if (!this.ready) return;
        const gl = this.gl;

        // Adaptive quality
        this._updateAdaptiveQuality(dt);

        // ── Pass 1: Ray march into FBO ──
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, this.fboWidth, this.fboHeight);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        gl.useProgram(this.programs.march);
        const mu = this.uniforms.march;

        gl.uniform2f(mu.uResolution, this.fboWidth, this.fboHeight);
        gl.uniform1f(mu.uTime, time);
        gl.uniform3fv(mu.uCamPos, camera.position);
        gl.uniform3fv(mu.uCamTarget, camera.target);
        gl.uniform3fv(mu.uCamUp, camera.up);
        gl.uniform1f(mu.uFov, params.fov);

        gl.uniform1i(mu.uFractalType, params.fractalType);
        gl.uniform1f(mu.uPower, params.power);
        gl.uniform1i(mu.uIterations, params.iterations);
        gl.uniform1f(mu.uBailout, params.bailout);
        gl.uniform1f(mu.uFoldScale, params.foldScale);
        gl.uniform4fv(mu.uJuliaC, params.juliaC);
        gl.uniform1f(mu.uMorphT, params.morphT || 0.0);

        gl.uniform1i(mu.uMaxSteps, params.maxSteps);
        gl.uniform1f(mu.uMaxDist, params.maxDist);
        gl.uniform1f(mu.uEpsilon, params.epsilon);
        gl.uniform1f(mu.uAoStrength, params.aoStrength);
        gl.uniform1f(mu.uShadowSoft, params.shadowSoft);
        gl.uniform1f(mu.uGlowIntensity, params.glowIntensity);

        gl.uniform1i(mu.uColorMode, params.colorMode);
        gl.uniform3fv(mu.uColor1, params.color1);
        gl.uniform3fv(mu.uColor2, params.color2);
        gl.uniform3fv(mu.uColor3, params.color3);
        gl.uniform1f(mu.uColorShift, params.colorShift);

        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // ── Pass 2: Post-process to screen ──
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(this.programs.post);
        const pu = this.uniforms.post;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.color);
        gl.uniform1i(pu.uColorTex, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.textures.glow);
        gl.uniform1i(pu.uGlowTex, 1);

        gl.uniform2f(pu.uResolution, this.canvas.width, this.canvas.height);
        gl.uniform1f(pu.uTime, time);
        gl.uniform1f(pu.uBloomThreshold, params.bloomThreshold);
        gl.uniform1f(pu.uBloomIntensity, params.bloomIntensity);
        gl.uniform1f(pu.uVignette, params.vignette);
        gl.uniform1f(pu.uChromaticAberration, params.chromaticAberration);
        gl.uniform1f(pu.uFilmGrain, params.filmGrain);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    _updateAdaptiveQuality(dt) {
        this.frameTimeHistory.push(dt);
        if (this.frameTimeHistory.length > 30) this.frameTimeHistory.shift();

        const avgDt = this.frameTimeHistory.reduce((a, b) => a + b, 0) / this.frameTimeHistory.length;
        const avgFPS = 1.0 / avgDt;

        if (avgFPS < this.targetFPS * 0.8 && this.renderScale > 0.4) {
            this.renderScale = Math.max(0.4, this.renderScale - 0.02);
            this._createFBO();
        } else if (avgFPS > this.targetFPS * 1.5 && this.renderScale < 1.0) {
            this.renderScale = Math.min(1.0, this.renderScale + 0.01);
            this._createFBO();
        }
    }

    getRenderScale() {
        return this.renderScale;
    }
}
