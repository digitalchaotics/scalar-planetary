# Scalar Planetary

Real-time GPU-rendered flythroughs of 3D and 4D fractals, running entirely in the browser via WebGL 2.0 ray marching.

![WebGL 2.0](https://img.shields.io/badge/WebGL-2.0-blue)
![No Dependencies](https://img.shields.io/badge/dependencies-none-green)
![License](https://img.shields.io/badge/license-MIT-purple)

## Features

- **5 Fractal Types**: Mandelbulb, Mandelbox, 4D Quaternion Julia, Menger Sponge, Sierpinski Tetrahedron
- **Autopilot Camera**: Catmull-Rom spline paths with gentle banking, tuned per fractal
- **Manual Flight**: WASD + mouse look with pointer lock
- **Rich Rendering**: Ambient occlusion, soft shadows, volumetric glow, cosine color palettes
- **Post-Processing**: Bloom, ACES tone mapping, vignette, chromatic aberration, film grain
- **Adaptive Quality**: Auto-scales resolution to maintain smooth framerates
- **Video Recording**: Capture flythrough as WebM directly from the browser
- **Preset System**: One-click presets with smooth 2-second cinematic transitions

## Quick Start

```bash
# Serve with any static HTTP server
npx -y http-server . -p 8080 --cors -c-1
```

Then open [http://localhost:8080](http://localhost:8080) in Chrome or Edge.

## Controls

| Key | Action |
|-----|--------|
| `Tab` | Toggle control panel |
| `H` | Toggle help overlay |
| `W A S D` | Move (manual mode) |
| `Space / Shift` | Up / Down |
| `Mouse` | Look around (click canvas to lock) |

> Disable **Autopilot** in the Camera section for manual flight.

## Architecture

```
index.html              # App shell
style.css               # Dark glassmorphism theme
js/
  app.js                # Main orchestrator & render loop
  renderer.js           # WebGL 2.0 two-pass pipeline
  camera.js             # Spline autopilot + manual controls
  ui.js                 # Dynamic control panel
  presets.js            # 5 tuned presets + lerp transitions
  shaders/
    fullscreen.vert.glsl  # Full-screen triangle
    raymarch.frag.glsl    # Fractal SDFs + lighting + glow
    post.frag.glsl        # Bloom, tone mapping, vignette
```

## Tech Stack

- **Vanilla JS** — no frameworks, no build step, no dependencies
- **WebGL 2.0** — HDR floating-point framebuffers, MRT for glow pass
- **GLSL ES 3.0** — sphere-tracing ray marcher with 5 fractal distance estimators

## License

MIT
