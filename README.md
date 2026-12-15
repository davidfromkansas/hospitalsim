# Atrium Hospital

A browser-based, fictional hospital digital twin. It opens directly into an active model: explore the whole campus, separate its five levels, or isolate a department. Drag to orbit, scroll or pinch to zoom, and select rooms and agents to inspect them.

## Run locally

Requires Node.js 22.12+.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Deploy the Vite production output (`dist/`) to a static host. The project needs no backend, NVIDIA account, or runtime API credentials.

## How it works

- `src/layout.ts` is the shared model of floors, rooms, corridor doorways, and lift shafts.
- `src/simulation.ts` advances the hospital in fixed 100 ms steps, independent of rendering. Local scheduling and state machines simulate intelligent behavior; the model does not perform live AI inference.
- The service and clinical lifts transport agents between floors. Medication runs, linen collection and replenishment, room turnover, surgical preparation, and admission share resources and affect subsequent tasks.
- `src/architecture.ts` and `src/agents.ts` render original, instanced geometry. Isolating a floor does not stop operations elsewhere.

This is an initial working version, not clinical software. The patient and surgical workflows are illustrative, room navigation is corridor-based, and the upper-floor layout and assets are fictional. The 60 FPS desktop/mobile target is not yet verified on supported hardware.

## Design references

- [NYU Langone Kimmel Pavilion](https://nyulangone.org/locations/kimmel-pavilion): private inpatient rooms with bedside services.
- [Ballinger, David H. Koch Center](https://vdi-hzn.ballinger.com/insights/nyp-dhk-bdc/): perimeter daylight, adjacent prep and recovery, and distinct patient and service circulation.
- [NVIDIA Project Rheo](https://developer.nvidia.com/blog/using-simulation-to-build-robotic-systems-for-hospital-automation/): shared environments for robotic tasks and simulated coordination alongside clinical staff.

The scene uses original geometry and texture art, not licensed third-party models.