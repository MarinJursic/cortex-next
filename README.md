# Cortex Frontend

This represents the Cortex Web Application, a highly interactive Next.js application that leverages React, Tailwind CSS, Zustand, and a high-performance WebGL 3D brain viewer using Three.js.

## Tech Stack
- **Framework:** Next.js (App Router)
- **State Management:** Zustand
- **3D Rendering:** Three.js with specific geometric parsing utilities.
- **Styling:** Tailwind CSS & Framer Motion
- **Optimization:** `three-mesh-bvh` for highly optimized raycasting

## Architecture Overview

There are multiple key systems communicating together to produce the final output. The general request flow operates like this:

1. **User Interaction:** The user inputs text into the `PromptComposer` at the bottom of the screen.
2. **Analysis Stream Activation:** Submitting text engages the API layer utilizing Server-Sent Events (SSE) to talk to the Python Backend.
3. **Data Routing (Zustand):** The returned chunks of FsAverage cortical regions are placed directly into a central Zustand `cortexStore` to prevent cascading render cycles.
4. **WebGL Data Ingestion:** `<BrainScene>` (acting within `cortex-app.tsx`) receives the exact vertex activation fractions and smoothly morphs the FsAverage (Freesurfer) base `.glb` mesh to represent biological load.

## 3D Brain Viewer Integration (`brain-scene.tsx`)
The centerpiece of the application is a deeply integrated Three.js component that controls all visualization and camera logistics natively to prevent React framework overhead. 
- **Hemisphere Segregation:** The rendering splits the LH and RH hemisphere geometries and allows for an exploding "split" capability to view medial surfaces along the midline. 
- **BVH Optimization:** Raycasting the dense biological folds of the FsAverage geometry is notoriously slow. Native `three`.js requires $O(N)$ operations for face intersection. Cortex injects Bounding Volume Hierarchy (`three-mesh-bvh`), slicing computation time exponentially to $O(\log N)$ by building discrete spatial boundaries across all vertices on WebGL load and exclusively searching for the nearest camera face.
- **Micro-Optimization:** To bypass React DOM locking natively, the tooltips explicitly overwrite inline positional CSS styles to update screen projections during hovering state sequences without propagating through virtual DOM state variables.

## Scripts
- **Start Development server:** `npm run dev`
- **Prod Build:** `npm run build && npm start`
- **Lint Check:** `npm run lint`
