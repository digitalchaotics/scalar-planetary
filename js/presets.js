/**
 * presets.js — Built-in fractal presets
 * Each preset stores all parameters needed for a beautiful render
 */
export const FRACTAL_NAMES = [
    'Mandelbulb',
    'Mandelbox',
    'Julia 4D',
    'Menger Sponge',
    'Sierpinski'
];

export const PRESETS = {
    mandelbulb: {
        name: 'Mandelbulb',
        fractalType: 0,
        power: 8.0,
        iterations: 12,
        bailout: 2.0,
        foldScale: 2.0,
        juliaC: [-0.4, 0.6, 0.2, -0.1],
        maxSteps: 200,
        maxDist: 20.0,
        epsilon: 0.0005,
        aoStrength: 1.5,
        shadowSoft: 8.0,
        glowIntensity: 0.6,
        fov: 60,
        colorMode: 0,
        color1: [0.5, 0.5, 0.5],
        color2: [0.5, 0.5, 0.5],
        color3: [1.0, 1.0, 1.0],
        colorShift: 0.5,
        bloomThreshold: 0.3,
        bloomIntensity: 0.8,
        vignette: 0.6,
        chromaticAberration: 0.5,
        filmGrain: 0.3,
        cameraSpeed: 0.3,
    },

    mandelbox: {
        name: 'Mandelbox',
        fractalType: 1,
        power: 8.0,
        iterations: 12,
        bailout: 10.0,
        foldScale: -1.5,
        juliaC: [-0.4, 0.6, 0.2, -0.1],
        maxSteps: 200,
        maxDist: 30.0,
        epsilon: 0.001,
        aoStrength: 2.0,
        shadowSoft: 6.0,
        glowIntensity: 0.4,
        fov: 55,
        colorMode: 1,
        color1: [0.5, 0.5, 0.5],
        color2: [0.5, 0.5, 0.3],
        color3: [1.0, 0.7, 0.4],
        colorShift: 0.2,
        bloomThreshold: 0.4,
        bloomIntensity: 0.6,
        vignette: 0.7,
        chromaticAberration: 0.3,
        filmGrain: 0.2,
        cameraSpeed: 0.2,
    },

    julia4d: {
        name: 'Julia 4D',
        fractalType: 2,
        power: 8.0,
        iterations: 10,
        bailout: 4.0,
        foldScale: 2.0,
        juliaC: [-0.2, 0.6, -0.2, 0.2],
        maxSteps: 180,
        maxDist: 15.0,
        epsilon: 0.0005,
        aoStrength: 1.8,
        shadowSoft: 10.0,
        glowIntensity: 0.8,
        fov: 65,
        colorMode: 0,
        color1: [0.5, 0.5, 0.5],
        color2: [0.5, 0.5, 0.5],
        color3: [2.0, 1.0, 0.0],
        colorShift: 1.0,
        bloomThreshold: 0.25,
        bloomIntensity: 1.0,
        vignette: 0.5,
        chromaticAberration: 0.8,
        filmGrain: 0.2,
        cameraSpeed: 0.35,
    },

    menger: {
        name: 'Menger Sponge',
        fractalType: 3,
        power: 8.0,
        iterations: 5,
        bailout: 2.0,
        foldScale: 3.0,
        juliaC: [-0.4, 0.6, 0.2, -0.1],
        maxSteps: 150,
        maxDist: 20.0,
        epsilon: 0.0002,
        aoStrength: 2.5,
        shadowSoft: 12.0,
        glowIntensity: 0.3,
        fov: 50,
        colorMode: 2,
        color1: [0.5, 0.5, 0.5],
        color2: [0.3, 0.4, 0.5],
        color3: [0.8, 0.9, 1.0],
        colorShift: 0.1,
        bloomThreshold: 0.5,
        bloomIntensity: 0.4,
        vignette: 0.8,
        chromaticAberration: 0.2,
        filmGrain: 0.1,
        cameraSpeed: 0.2,
    },

    sierpinski: {
        name: 'Sierpinski',
        fractalType: 4,
        power: 8.0,
        iterations: 12,
        bailout: 2.0,
        foldScale: 2.0,
        juliaC: [-0.4, 0.6, 0.2, -0.1],
        maxSteps: 180,
        maxDist: 25.0,
        epsilon: 0.0003,
        aoStrength: 1.8,
        shadowSoft: 8.0,
        glowIntensity: 0.5,
        fov: 58,
        colorMode: 1,
        color1: [0.5, 0.5, 0.5],
        color2: [0.5, 0.5, 0.5],
        color3: [1.0, 1.0, 0.5],
        colorShift: 0.7,
        bloomThreshold: 0.35,
        bloomIntensity: 0.7,
        vignette: 0.5,
        chromaticAberration: 0.4,
        filmGrain: 0.3,
        cameraSpeed: 0.3,
    },
};

export const PRESET_KEYS = Object.keys(PRESETS);

/**
 * Get a default params object from the first preset
 */
export function getDefaultParams() {
    return { ...PRESETS.mandelbulb };
}

/**
 * Smoothly lerp between two parameter sets
 */
export function lerpParams(a, b, t) {
    const result = {};
    for (const key of Object.keys(b)) {
        const av = a[key];
        const bv = b[key];
        if (typeof bv === 'number') {
            result[key] = av + (bv - av) * t;
        } else if (Array.isArray(bv)) {
            result[key] = bv.map((v, i) => av[i] + (v - av[i]) * t);
        } else {
            // Strings, ints that shouldn't lerp — snap at midpoint
            result[key] = t < 0.5 ? av : bv;
        }
    }
    return result;
}
