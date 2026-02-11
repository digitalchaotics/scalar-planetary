#version 300 es
precision highp float;

in vec2 vUv;

// ─── Uniforms ───────────────────────────────────────────────
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamTarget;
uniform vec3 uCamUp;
uniform float uFov;

// Fractal params
uniform int uFractalType;    // 0=Mandelbulb 1=Mandelbox 2=Julia4D 3=Menger 4=Sierpinski
uniform float uPower;        // Mandelbulb power
uniform int uIterations;     // Fractal iteration count
uniform float uBailout;      // Escape radius
uniform float uFoldScale;    // Mandelbox scale
uniform vec4 uJuliaC;        // Julia constant (4D quaternion)
uniform float uMorphT;       // Morph interpolation [0,1]

// Rendering
uniform int uMaxSteps;       // Ray march max steps
uniform float uMaxDist;      // Ray march max distance
uniform float uEpsilon;      // Surface hit threshold
uniform float uAoStrength;   // Ambient occlusion
uniform float uShadowSoft;   // Shadow penumbra softness
uniform float uGlowIntensity;

// Colors
uniform int uColorMode;      // 0=orbit trap  1=iteration  2=distance
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uColorShift;

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragGlow;

// ─── Constants ──────────────────────────────────────────────
const float PI = 3.14159265359;

// ─── Utility ────────────────────────────────────────────────
mat3 lookAt(vec3 ro, vec3 ta, vec3 up) {
    vec3 f = normalize(ta - ro);
    vec3 r = normalize(cross(f, up));
    vec3 u = cross(r, f);
    return mat3(r, u, f);
}

// ─── Fractal Distance Estimators ────────────────────────────

// ---------- Mandelbulb ----------
vec2 deMandelbulb(vec3 p) {
    vec3 z = p;
    float dr = 1.0;
    float r = 0.0;
    float trap = 1e10;
    int i;
    for (i = 0; i < 128; i++) {
        if (i >= uIterations) break;
        r = length(z);
        if (r > uBailout) break;

        float theta = acos(z.z / r);
        float phi = atan(z.y, z.x);
        dr = pow(r, uPower - 1.0) * uPower * dr + 1.0;

        float zr = pow(r, uPower);
        theta *= uPower;
        phi *= uPower;

        z = zr * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta));
        z += p;

        trap = min(trap, length(z));
    }
    return vec2(0.5 * log(r) * r / dr, trap);
}

// ---------- Mandelbox ----------
void boxFold(inout vec3 z) {
    z = clamp(z, -1.0, 1.0) * 2.0 - z;
}

void sphereFold(inout vec3 z, inout float dz) {
    float r2 = dot(z, z);
    float minR2 = 0.25;
    float fixedR2 = 1.0;
    if (r2 < minR2) {
        float temp = fixedR2 / minR2;
        z *= temp;
        dz *= temp;
    } else if (r2 < fixedR2) {
        float temp = fixedR2 / r2;
        z *= temp;
        dz *= temp;
    }
}

vec2 deMandelbox(vec3 p) {
    vec3 z = p;
    float dz = 1.0;
    float trap = 1e10;
    float absFoldScale = abs(uFoldScale);
    int i;
    for (i = 0; i < 128; i++) {
        if (i >= uIterations) break;
        boxFold(z);
        sphereFold(z, dz);
        z = uFoldScale * z + p;
        dz = absFoldScale * dz + 1.0;
        trap = min(trap, length(z));
        if (dot(z, z) > 1000.0) break; // Bailout to prevent divergence
    }
    float de = length(z) / max(abs(dz), 1e-6);
    return vec2(max(de, 0.0), trap); // Clamp to prevent negative DE
}

// ---------- 4D Quaternion Julia ----------
vec2 deJulia4D(vec3 p) {
    vec4 z = vec4(p, 0.0);
    vec4 c = uJuliaC;
    float dz = 1.0;
    float trap = 1e10;
    int i;
    for (i = 0; i < 128; i++) {
        if (i >= uIterations) break;
        // Quaternion square: q^2
        dz = 2.0 * length(z) * dz;
        vec4 zSq;
        zSq.x = z.x*z.x - z.y*z.y - z.z*z.z - z.w*z.w;
        zSq.y = 2.0*z.x*z.y;
        zSq.z = 2.0*z.x*z.z;
        zSq.w = 2.0*z.x*z.w;
        z = zSq + c;
        trap = min(trap, length(z));
        if (dot(z, z) > uBailout * uBailout) break;
    }
    float r = length(z);
    return vec2(0.5 * r * log(r) / dz, trap);
}

// ---------- Menger Sponge ----------
vec2 deMenger(vec3 p) {
    float d = max(max(abs(p.x), abs(p.y)), abs(p.z)) - 1.0; // initial cube
    float s = 1.0;
    float trap = 1e10;
    int i;
    for (i = 0; i < 64; i++) {
        if (i >= uIterations) break;
        vec3 a = mod(p * s, 2.0) - 1.0;
        s *= 3.0;
        vec3 r = abs(1.0 - 3.0 * abs(a));
        trap = min(trap, length(a));

        float da = max(r.x, r.y);
        float db = max(r.y, r.z);
        float dc = max(r.x, r.z);
        float c = (min(da, min(db, dc)) - 1.0) / s;
        d = max(d, c);
    }
    return vec2(d, trap);
}

// ---------- Sierpinski Tetrahedron ----------
vec2 deSierpinski(vec3 p) {
    float scale = 2.0;
    vec3 a1 = vec3( 1.0,  1.0,  1.0);
    vec3 a2 = vec3(-1.0, -1.0,  1.0);
    vec3 a3 = vec3( 1.0, -1.0, -1.0);
    vec3 a4 = vec3(-1.0,  1.0, -1.0);
    float trap = 1e10;
    int i;
    for (i = 0; i < 64; i++) {
        if (i >= uIterations) break;
        vec3 c = a1;
        float dist = length(p - a1);
        float d2 = length(p - a2);
        if (d2 < dist) { dist = d2; c = a2; }
        d2 = length(p - a3);
        if (d2 < dist) { dist = d2; c = a3; }
        d2 = length(p - a4);
        if (d2 < dist) { c = a4; }
        p = scale * p - c * (scale - 1.0);
        trap = min(trap, length(p));
    }
    return vec2(length(p) * pow(scale, -float(min(i, uIterations))), trap);
}

// ─── Unified SDF ────────────────────────────────────────────
vec2 mapDE(vec3 p) {
    if (uFractalType == 0) return deMandelbulb(p);
    if (uFractalType == 1) return deMandelbox(p);
    if (uFractalType == 2) return deJulia4D(p);
    if (uFractalType == 3) return deMenger(p);
    if (uFractalType == 4) return deSierpinski(p);
    return deMandelbulb(p);
}

float mapDist(vec3 p) {
    return mapDE(p).x;
}

// ─── Normal via central differences ─────────────────────────
vec3 calcNormal(vec3 p) {
    vec2 e = vec2(uEpsilon * 2.0, 0.0);
    return normalize(vec3(
        mapDist(p + e.xyy) - mapDist(p - e.xyy),
        mapDist(p + e.yxy) - mapDist(p - e.yxy),
        mapDist(p + e.yyx) - mapDist(p - e.yyx)
    ));
}

// ─── Ambient Occlusion ──────────────────────────────────────
float calcAO(vec3 p, vec3 n) {
    float occ = 0.0;
    float sca = 1.0;
    for (int i = 0; i < 5; i++) {
        float h = 0.01 + 0.12 * float(i);
        float d = mapDist(p + h * n);
        occ += (h - d) * sca;
        sca *= 0.95;
    }
    return clamp(1.0 - uAoStrength * occ, 0.0, 1.0);
}

// ─── Soft Shadow ────────────────────────────────────────────
float calcSoftShadow(vec3 ro, vec3 rd, float tmin, float tmax) {
    float res = 1.0;
    float t = tmin;
    for (int i = 0; i < 64; i++) {
        float h = mapDist(ro + rd * t);
        res = min(res, uShadowSoft * h / t);
        t += clamp(h, 0.002, 0.1);
        if (res < 0.001 || t > tmax) break;
    }
    return clamp(res, 0.0, 1.0);
}

// ─── Color Palette ──────────────────────────────────────────
vec3 palette(float t) {
    t = fract(t + uColorShift * uTime * 0.01);
    // Cosine palette
    vec3 a = uColor1;
    vec3 b = uColor2;
    vec3 c = uColor3;
    vec3 d = vec3(0.0, 0.33, 0.67);
    return a + b * cos(6.28318 * (c * t + d));
}

vec3 getColor(float trap, float iterRatio, float dist) {
    if (uColorMode == 0) {
        return palette(trap * 0.5);
    } else if (uColorMode == 1) {
        return palette(iterRatio);
    } else {
        return palette(dist * 2.0);
    }
}

// ─── Main Ray March ─────────────────────────────────────────
void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;

    // Camera
    mat3 cam = lookAt(uCamPos, uCamTarget, uCamUp);
    vec3 rd = cam * normalize(vec3(uv, tan(uFov * 0.5 * PI / 180.0)));
    vec3 ro = uCamPos;

    // March
    float t = 0.0;
    float glow = 0.0;
    vec2 hit = vec2(0.0);
    bool didHit = false;
    int stepsTaken = 0;

    for (int i = 0; i < 512; i++) {
        if (i >= uMaxSteps) break;
        vec3 p = ro + rd * t;
        hit = mapDE(p);
        float d = hit.x;

        // Glow accumulation — bright near surface
        glow += exp(-d * 20.0) * 0.015;

        if (d < uEpsilon) {
            didHit = true;
            break;
        }
        if (t > uMaxDist) break;

        t += d * 0.8; // Slight under-step for stability
        stepsTaken = i;
    }

    vec3 col = vec3(0.0);
    float depth = uMaxDist;

    if (didHit) {
        vec3 p = ro + rd * t;
        vec3 n = calcNormal(p);
        depth = t;

        // Lighting
        vec3 lightDir = normalize(vec3(0.8, 0.8, -0.6));
        float diff = max(dot(n, lightDir), 0.0);
        float spec = pow(max(dot(reflect(-lightDir, n), -rd), 0.0), 32.0);

        // AO + Shadow
        float ao = calcAO(p, n);
        float sha = calcSoftShadow(p + n * uEpsilon * 3.0, lightDir, 0.01, 5.0);

        // Color
        float iterRatio = float(stepsTaken) / float(uMaxSteps);
        vec3 matCol = getColor(hit.y, iterRatio, t);

        // Combine
        vec3 ambient = matCol * 0.15;
        col = ambient + matCol * diff * sha * 0.8 + vec3(1.0, 0.95, 0.9) * spec * sha * 0.3;
        col *= ao;

        // Distance fog
        float fog = exp(-t * 0.15);
        col = mix(vec3(0.01, 0.01, 0.02), col, fog);
    } else {
        // Background — very dark with subtle gradient
        col = vec3(0.005, 0.005, 0.015) + 0.01 * rd.y;
    }

    fragColor = vec4(col, depth);

    // Glow output
    vec3 glowCol = palette(glow * 2.0) * glow * uGlowIntensity;
    fragGlow = vec4(glowCol, 1.0);
}
