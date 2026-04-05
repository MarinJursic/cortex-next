# cortex-next

Frontend repository for the Cortex interactive sentiment engine.

This app renders the white-stage, brain-first interface for the project. A user enters a short phrase, the frontend creates an analysis session on the Python backend, opens a WebSocket stream, visualizes frame-by-frame cortical activity on a 3D brain, and reveals summary metrics when the decode cycle completes.

The current implementation is intentionally close to the public Meta TRIBE v2 demo structure: it uses public hemisphere GLB assets, raw `three` scene management, an inflated-surface morph, and streamed activation overlays mapped back onto the `fsaverage5` surface.

## Repository relationship

This repo is the UI half of a two-repository setup:

- frontend: `cortex-next`
- backend: `cortex-python` / local app name `cortex-fastapi`

The frontend is designed to run against the FastAPI session and streaming API exposed by the backend repo.

## What the app does

- renders a large centered cortical brain on a full-bleed white grid background
- shows a minimal bottom prompt composer with seeded example prompts
- submits the phrase to the backend over HTTP
- connects directly to the backend stream over WebSocket
- animates cortical activation across both hemispheres while frames arrive
- shifts the brain left and reveals a metrics panel when the stream completes
- handles idle, connecting, preparing, streaming, complete, and error states

## Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS v4
- Framer Motion
- raw `three` + `GLTFLoader`
- `three-subdivide` for the smoother display shell
- Zustand for client state
- Zod for runtime payload validation

## Product flow

1. The user lands on the hero scene and sees the idle brain rotation.
2. The prompt composer submits text to `POST /api/v1/sessions`.
3. The backend returns a `session_id`, `expires_at`, and `ws_url`.
4. The browser opens the returned WebSocket URL directly.
5. Stream events update the Zustand store and drive both the scene and the UI copy.
6. `analysis.frame` events recolor the cortical overlay in real time.
7. `analysis.summary` populates the right-side score panel.
8. `analysis.done` leaves the scene in the resolved state until reset.

## Brain renderer

The current brain renderer lives in [`components/brain/brain-scene.tsx`](./components/brain/brain-scene.tsx).

Important implementation details:

- the renderer uses raw `three`, not React Three Fiber, to stay close to the public TRIBE v2 demo structure
- left and right hemisphere meshes are loaded independently from [`public/tribev2-assets/`](./public/tribev2-assets)
- both pial and inflated surfaces are loaded so the scene can morph toward an inflated view during analysis
- the visible shell is smoothed with Loop subdivision for a higher-fidelity display mesh
- activation is not painted arbitrarily onto that shell
- activation is mapped from the original `fsaverage5` indexing through [`data/fsaverage5-vertex-lookup.json`](./data/fsaverage5-vertex-lookup.json), then projected onto the displayed surface

This separation matters. The display mesh is higher fidelity, but the activation mapping still tracks the sampled cortical topology used by the backend.

## Data and assets

Runtime data:

- [`data/fsaverage5-vertex-lookup.json`](./data/fsaverage5-vertex-lookup.json): lookup table that maps visible mesh vertices back to sampled `fsaverage5` indices
- [`data/fsaverage5-surface.json`](./data/fsaverage5-surface.json): generated surface export retained for asset work and verification
- [`data/fsaverage5-sampled.json`](./data/fsaverage5-sampled.json): earlier sampled export retained for tooling

Runtime mesh assets:

- [`public/tribev2-assets/brain-left-hemisphere-1b9f386f.glb`](./public/tribev2-assets/brain-left-hemisphere-1b9f386f.glb)
- [`public/tribev2-assets/brain-left-hemisphere-inflated-23f77205.glb`](./public/tribev2-assets/brain-left-hemisphere-inflated-23f77205.glb)
- [`public/tribev2-assets/brain-right-hemisphere-f0dea562.glb`](./public/tribev2-assets/brain-right-hemisphere-f0dea562.glb)
- [`public/tribev2-assets/brain-right-hemisphere-inflated-1ded8aca.glb`](./public/tribev2-assets/brain-right-hemisphere-inflated-1ded8aca.glb)

Asset generation helpers:

- [`scripts/generate_brain_assets.py`](./scripts/generate_brain_assets.py)
- [`scripts/generate_surface_asset.py`](./scripts/generate_surface_asset.py)

Those scripts are not required for normal app startup. They are used when regenerating or checking local surface assets.

## API contract expected by the frontend

HTTP:

- `POST /api/v1/sessions`

Expected response:

```json
{
  "session_id": "uuid",
  "ws_url": "ws://127.0.0.1:8000/api/v1/stream/uuid",
  "expires_at": "2026-04-03T12:34:56Z"
}
```

WebSocket events validated in [`lib/schemas.ts`](./lib/schemas.ts):

- `session.accepted`
- `analysis.preparing_events`
- `analysis.started`
- `analysis.frame`
- `analysis.summary`
- `analysis.error`
- `analysis.done`

The stream client is implemented in [`lib/analysis-stream.ts`](./lib/analysis-stream.ts), and the app state machine lives in [`lib/store.ts`](./lib/store.ts).

## Repository structure

```text
app/                    Next.js App Router entrypoints
components/
  brain/                Three.js scene and cortical renderer
  ui/                   prompt composer, score panel, status UI
data/                   lookup tables and generated brain assets
lib/                    API client, stream client, schemas, Zustand store
public/tribev2-assets/  hemisphere GLBs used at runtime
scripts/                local asset export helpers
```

## Local development

### Prerequisites

- Node.js 20+
- npm
- a reachable `cortex-python` backend, currently live at `http://147.182.145.101:8000`

### Install

```bash
npm install
cp .env.example .env.local
```

### Start

```bash
npm run dev
```

Open `http://localhost:3000`.

The dev config explicitly allows both `localhost` and `127.0.0.1`, which helps avoid dev-origin chunk issues when switching between those hostnames.

## Environment variables

This app only requires one runtime environment variable today.

| Variable | Required | Example | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | yes | `http://147.182.145.101:8000` | Base URL used for session creation and for deriving the returned `ws_url` from the backend |

Next.js only exposes browser-side variables that use the `NEXT_PUBLIC_` prefix. Keep secrets in the backend repo, not here.

## Available scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
```

## Verification

Use these checks before pushing changes:

```bash
npm run lint
npm run build
```

For an end-to-end smoke pass, run the backend locally and submit one of the seeded prompts from the landing page.

## Deployment

Recommended deployment target: Vercel.

Production requirements:

- set `NEXT_PUBLIC_API_BASE_URL` to the public HTTPS API domain served by the backend, for example `https://api.example.com`
- ensure the backend returns a `wss://` stream URL when running behind HTTPS
- keep the frontend and backend origins aligned with backend CORS settings

The frontend itself is static from the perspective of the analysis pipeline. It does not host or proxy TRIBE inference.

## Known limitations

- inference quality depends entirely on the backend provider; the UI just renders what it receives
- the app is now wired to the live TRIBE backend by default; if you change the backend target, keep CORS and the returned `ws_url` aligned
- the score panel presents product-layer cortical proxy metrics, not medical or diagnostic claims
- the repo mirrors the public TRIBE v2 demo structure where practical, but it is not Meta’s source code

## Licensing and usage note

The public TRIBE v2 model card is licensed `CC BY-NC 4.0`. Review that license carefully before using model outputs, assets, or derivative experiences in any commercial setting.

## References

- Meta TRIBE v2 model card: https://huggingface.co/facebook/tribev2
- Meta TRIBE v2 source repository: https://github.com/facebookresearch/tribev2
- Meta public demo: https://aidemos.atmeta.com/tribev2/
- Next.js environment variables: https://nextjs.org/docs/pages/guides/environment-variables
- Next.js deployment docs: https://nextjs.org/docs/app/getting-started/deploying
