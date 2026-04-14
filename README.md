# Cortex Frontend

`cortex-next` is the interactive Next.js client for Cortex. It renders the 3D brain, starts analysis sessions, consumes the streamed cortical frames, and turns the backend summary into a product UI.

This repo is only half of the system. The companion backend lives in `../cortex-fastapi`.

## What This App Does

At a high level, the frontend:

1. lets the user browse and launch recorded examples from the local fixture library
2. creates a backend analysis session
3. opens a WebSocket to the backend stream
4. applies streamed cortical activity to the left and right hemisphere meshes
5. renders hover inspection, split-brain viewing, and top-region callouts
6. shows the final summary, recommendations, and technical evidence once the stream completes

## Tech Stack

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Framer Motion
- Zustand
- Three.js
- `three-mesh-bvh`
- `three-subdivide`

## Repo Structure

Important frontend entrypoints:

- `app/page.tsx`
  - mounts the application shell
- `components/cortex-app.tsx`
  - top-level client orchestrator for phase changes, prompts, loader state, split state, callouts, and panel visibility
- `components/brain/brain-scene.tsx`
  - native Three.js scene and animation runtime
- `components/ui/*`
  - prompt, feedback, hover tooltip, split switch, legend, and score panel
- `lib/api.ts`
  - HTTP calls to create sessions, load the brain guide, and list recorded fixtures
- `lib/analysis-stream.ts`
  - WebSocket orchestration for live analysis and recorded replay
- `lib/store.ts`
  - central Zustand state for phase, latest frame, summary, hover state, and errors
- `lib/schemas.ts`
  - runtime Zod validation for backend responses and stream events

## End-To-End Flow

### 1. App shell and local UI state

`app/page.tsx` renders `CortexApp`.

`CortexApp` is the real UI controller. It owns:

- prompt submission
- loader progress and dismissal
- result-panel visibility
- split-brain toggle state
- region-label toggle state
- callout list state

It reads long-lived analysis state from Zustand and keeps transient UI choreography local.

### 2. Prompt submission

The input UI is `components/ui/prompt-composer.tsx`.

When the user submits:

1. the current stream is disconnected if one exists
2. Zustand is reset into a `connecting` phase
3. `openAnalysisStream(request, handlers)` is called

The composer now runs from the recorded example library only.

Recorded entries are loaded from `GET /api/v1/fixtures`, including local text previews and backend-served local media preview URLs, and submitted through the normal session + WebSocket contract with `mode="replay"` and `fixture_id`.

### 3. Session creation and stream startup

The frontend does not connect blindly to a socket first.

It performs:

1. `POST /api/v1/sessions` through `lib/api.ts`
2. receives `{ session_id, ws_url, expires_at }`
3. opens a WebSocket to `ws_url`

`lib/analysis-stream.ts` is responsible for:

- open timeout handling
- idle timeout handling
- parsing every incoming event through Zod
- forwarding valid events into the store
- surfacing stream errors cleanly

Recorded fixture discovery is a first-class runtime dependency here:

- `fetchFixtures()` loads `/api/v1/fixtures` so the UI can render the local example browser from recorded bundles only

### 4. Store updates

`lib/store.ts` is the single source of truth for streamed analysis state.

It tracks:

- `phase`
- `statusText`
- `provider`
- `sessionId`
- `currentPrompt`
- `latestFrame`
- `summary`
- `errorMessage`
- `hoverInfo`

Incoming events update the store by type:

- `session.accepted`
- `analysis.preparing_events`
- `analysis.started`
- `analysis.frame`
- `analysis.summary`
- `analysis.error`
- `analysis.done`

This keeps the UI declarative while avoiding large prop chains.

## The 3D Brain Scene

The center of the frontend is `components/brain/brain-scene.tsx`.

This file runs an imperative Three.js scene inside React. It does not rely on React Three Fiber. That is intentional: the scene has a lot of frame-by-frame mesh, color, hover, and split-state work, and the project keeps that work close to the renderer.

### Scene setup

The scene boot sequence:

1. creates a `WebGLRenderer`, `Scene`, `PerspectiveCamera`, and `OrbitControls`
2. loads left and right hemisphere GLB assets
3. applies subdivision for the display shell
4. builds color buffers and parcel lookup data
5. loads hover guide / parcel mapping data from local JSON assets

### Surface mapping

The backend sends sampled left/right activity arrays, not a full arbitrary mesh payload.

The frontend maps those arrays onto the display shell using:

- `fsaverage5`-aligned lookup data
- per-hemisphere sample-to-vertex mappings
- parcel labels and copy from the local hover guide

### Animation and split behavior

The brain scene is responsible for:

- closed idle pose
- streamed activation coloring
- split-brain hinge motion
- panel-aware scaling and framing
- hover highlighting
- top-region callout placement

The split-brain effect is not a camera trick. Each hemisphere is moved through its own hinge group so the medial surfaces can be exposed.

### Hover and callouts

Hover interaction is accelerated with `three-mesh-bvh`, which replaces default face raycasting with BVH-accelerated queries. That keeps parcel hover usable on the dense cortex mesh.

When inspection is enabled, the scene:

- resolves the hovered parcel
- emits hover info to the tooltip
- projects the top regions into screen space
- positions the callout cards on outer rails

The current callout system is layout-aware enough to keep the top cards separated and away from the center brain view better than the earlier fixed-position implementation.

## Result UI

Once the backend emits `analysis.summary`, `CortexApp` waits briefly, then reveals the result panel.

`components/ui/score-panel.tsx` renders:

- the headline
- narrative summary
- audience-facing insight cards
- recommendations
- a collapsible technical evidence section
- top brain regions behind the response

The panel is intentionally split between:

- a product-facing top section
- a more technical evidence section below

## Brain Guide and Parcel Metadata

The frontend loads parcel metadata from the backend through `GET /api/v1/brain/guide`.

That payload defines:

- parcel ids
- canonical parcel labels
- display names
- system ids and system labels
- role labels and role descriptions
- left/right vertex-to-parcel assignments

This is what lets the client show parcel-level copy instead of anonymous left/right heat.

## Environment Variables

Main frontend variables:

- `NEXT_PUBLIC_API_BASE_URL`
  - backend base URL used for session creation and brain-guide loading

Example local env:

```env
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

Profile examples also live in:

- `profiles/local-backend.env.example`
- `profiles/remote-do.env.example`

## Local Development

### Frontend only

```bash
cd cortex-next
npm install
npm run dev
```

### Full local project via the root launcher

From the workspace root:

```bash
./start-both.sh local-recorded
./start-both.sh local-tribe-cpu
./start-both.sh local-tribe-mps
./start-both.sh remote-do
```

The launcher starts the frontend locally in every case and switches the backend target/profile for you.

## Scripts

- `npm run dev`
- `npm run build`
- `npm run start`
- `npm run lint`

## Important Current Limitations

The current product surface is intentionally replay-first.

That means:

- the UI currently submits recorded replay sessions only
- the local example browser depends on `GET /api/v1/fixtures`
- live audio/video upload is still a separate future track and is not exposed in this interface

## Relationship To The Backend

The frontend assumes the backend will provide:

- `POST /api/v1/sessions`
- `GET /api/v1/brain/guide`
- `WS /api/v1/stream/{session_id}`

The backend is responsible for:

- provider selection (`tribe` or `recorded`)
- timed-event preparation
- frame generation
- summary generation
- optional DeepSeek/OpenAI refinement

The frontend is responsible for:

- turning those events into a fluid interactive visualization
- managing the session lifecycle in the browser
- presenting both the audience summary and the technical evidence
