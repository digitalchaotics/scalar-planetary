#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uColorTex;
uniform sampler2D uGlowTex;
uniform vec2 uResolution;
uniform float uTime;

// Post-FX params
uniform float uBloomThreshold;
uniform float uBloomIntensity;
uniform float uVignette;
uniform float uChromaticAberration;
uniform float uFilmGrain;

out vec4 fragColor;

// ─── Bloom (fast 2-pass approximation) ──────────────────────
vec3 sampleBloom(vec2 uv) {
    vec2 texel = 1.0 / uResolution;
    vec3 col = vec3(0.0);

    // 13-tap Gaussian-ish kernel
    float weights[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
    
    vec3 center = texture(uGlowTex, uv).rgb;
    col += center * weights[0];
    
    for (int i = 1; i < 5; i++) {
        vec2 off = vec2(float(i)) * texel * 3.0;
        col += texture(uGlowTex, uv + vec2(off.x, 0.0)).rgb * weights[i];
        col += texture(uGlowTex, uv - vec2(off.x, 0.0)).rgb * weights[i];
        col += texture(uGlowTex, uv + vec2(0.0, off.y)).rgb * weights[i];
        col += texture(uGlowTex, uv - vec2(0.0, off.y)).rgb * weights[i];
    }
    
    return col;
}

// ─── ACES Tone Mapping ─────────────────────────────────────
vec3 ACESFilm(vec3 x) {
    float a = 2.51;
    float b = 0.03;
    float c = 2.43;
    float d = 0.59;
    float e = 0.14;
    return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0);
}

// ─── Film Grain ─────────────────────────────────────────────
float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

void main() {
    vec2 uv = vUv;
    
    // Chromatic aberration
    vec2 caDir = (uv - 0.5) * uChromaticAberration * 0.003;
    float r = texture(uColorTex, uv + caDir).r;
    float g = texture(uColorTex, uv).g;
    float b = texture(uColorTex, uv - caDir).b;
    vec3 col = vec3(r, g, b);
    
    // Add bloom
    vec3 bloom = sampleBloom(uv);
    // Threshold the bloom
    bloom = max(bloom - uBloomThreshold, 0.0);
    col += bloom * uBloomIntensity;
    
    // Also add glow from the glow pass
    vec3 glowDirect = texture(uGlowTex, uv).rgb;
    col += glowDirect * 0.5;
    
    // Tone mapping
    col = ACESFilm(col);
    
    // Gamma correction
    col = pow(col, vec3(1.0 / 2.2));
    
    // Vignette
    vec2 vigUv = uv - 0.5;
    float vig = 1.0 - dot(vigUv, vigUv) * uVignette * 2.0;
    col *= vig;
    
    // Film grain
    float grain = hash(uv * uResolution + fract(uTime) * 1000.0);
    col += (grain - 0.5) * uFilmGrain * 0.05;
    
    fragColor = vec4(col, 1.0);
}
