# Cortex Project Roadmap

Last updated: 2026-04-10

This document replaces the older scattered planning notes and gives one current view of what Cortex is, what is already working, what is still missing, and how to evolve it into a stronger product.

Scope covered here:

- `cortex-next` frontend
- `cortex-fastapi` backend
- multimodal expansion
- interpretation / LLM layer
- local development on Apple Silicon

## 1. Current State

### Frontend

The frontend already delivers:

- a polished Next.js brain interface
- streamed frame playback over WebSocket
- parcel hover inspection
- split-brain interaction
- score panel / recommendations / top-region readout
- a mock mode that runs without the live backend

Key implementation evidence:

- text input starts from `components/ui/prompt-composer.tsx`
- the client opens a live session in `lib/analysis-stream.ts`
- the scene is rendered in `components/brain/brain-scene.tsx`
- the app-level orchestration sits in `components/cortex-app.tsx`

### Backend

The backend already delivers:

- `POST /api/v1/sessions`
- `WS /api/v1/stream/{session_id}`
- `mock` and `tribe` providers
- deterministic score generation from streamed cortical evidence
- optional LLM-backed refinement of the user-facing interpretation

Key implementation evidence:

- settings and providers: `cortex-fastapi/app/core/config.py`
- session schema is still text-only: `cortex-fastapi/app/models/schemas.py`
- streaming / providers: `cortex-fastapi/app/services/analysis_service.py`
- scoring + interpretation: `cortex-fastapi/app/services/scoring_service.py`

### Important reality

This is not yet a generic multimodal inference platform.

Right now:

- the frontend submits only `text`
- the backend session request accepts only `text`
- the live provider path is still centered on TRIBE text inference
- the current result UI is better than raw neuroscience, but it still presents too much evidence as technical scorecards before fully translating it into audience language

## 2. What Is Already Strong

These are the parts that are already product-quality enough to keep building on:

- the 3D brain is a genuine differentiator, not decorative filler
- the WebSocket streaming model is the right architecture for frame-based cortical playback
- the mock provider gives a usable local fallback for frontend development
- the backend already separates evidence generation from interpretation
- parcel metadata and hover labels are much stronger than a generic “left side / right side” display
- the project is already split into frontend and backend repos, which is the right operational boundary

## 3. What Is Still Missing

### 3.1 Product gaps

- no comparison workflow
- no saved analyses / history / sharing
- no batch workflow for creatives or experiments
- no confidence / reliability indicator
- no explicit “how this may feel to a user” layer as the primary result
- no structured narrative around timing, such as “hooks early” vs “builds late”

### 3.2 Input gaps

- no image upload
- no audio upload
- no video upload
- no multimodal session schema
- no preprocessing pipeline for transcripts, frames, key moments, or visual evidence

### 3.3 Backend / inference gaps

- the production docs still assume CUDA hosting
- Apple Silicon local inference is not documented or benchmarked
- there is no explicit multimodal provider abstraction yet
- there is no queueing / job orchestration layer for heavier media inputs
- there is no persistent artifact store for uploads, derived frames, transcripts, or cached summaries

### 3.4 Interpretation gaps

- the LLM interpretation path exists, but is optional and hidden behind configuration
- the frontend does not surface which interpretation mode ran
- the interpretation output is still organized like a technical scorecard instead of a first-class audience-readout product
- there is no evaluation loop for whether the interpretation is actually useful, faithful, and stable

### 3.5 Docs / maintenance gaps

- docs are fragmented
- the frontend `README.md` and backend `README.md` are partly stale
- older planning notes exist outside the repo and are now superseded

## 4. Mandatory Interpretation Layer

The LLM layer should become a required product layer, but not the evidence source.

Best architecture:

1. TRIBE or another evidence provider produces the raw cortical evidence.
2. The backend aggregates that evidence into a strict structured object.
3. The LLM translates only that structured evidence into user-facing language.
4. The frontend presents the translated readout as the primary result, with the cortical evidence as secondary support.

That is the right balance:

- science stays in the evidence layer
- usefulness lives in the interpretation layer
- the UI becomes understandable to non-experts

### Recommended output structure

Primary result:

- emotional energy
- clarity / ease of processing
- reward pull
- tension / urgency
- imagery / vividness
- story pull / narrative engagement

Secondary evidence:

- strongest systems
- strongest regions
- hemisphere balance
- timing pattern
- technical metrics

### Recommended backend change

Promote `interpretation_provider` from optional refinement to a first-class stage:

- always generate deterministic evidence
- always run a translation step
- allow `deterministic`, `openai`, `deepseek`, or local-LLM translation backends
- return both:
  - `evidence`
  - `audience_readout`

### Recommended frontend change

The panel should lead with:

- `How it may feel`
- `Why`
- `What to test next`

The low-level TRIBE metrics should move into a secondary details section.

## 5. Multimodal Expansion Plan

### 5.1 Image support

#### Goal

Allow a user to upload a still image and get:

- a cortical-style response estimate
- a plain-language emotional / audience interpretation
- a visual explanation of what in the image likely drove the response

#### Required changes

Frontend:

- file picker / drag-drop input
- image preview
- upload progress
- multimodal session request

Backend:

- session schema must accept image input
- upload storage or signed-upload flow
- preprocessing step to extract:
  - caption / scene summary
  - OCR
  - salient objects
  - color / composition / face / product cues
- evidence fusion layer to convert visual features into a TRIBE-compatible or TRIBE-adjacent evidence representation

Recommended first version:

- use a vision model to turn the image into structured evidence
- translate that evidence into the same shared audience-readout schema used for text
- do not pretend the output is “true image-to-brain TRIBE” unless you actually have a validated visual brain-response model in the loop

### 5.2 Audio support

#### Goal

Support voiceovers, spoken ads, clips, and short audio assets.

#### Why it is a strong fit

The backend already contains audio-resampler patching in `cortex-fastapi/app/services/analysis_service.py`, which suggests the TRIBE path already depends on audio-related preprocessing.

#### Required changes

Frontend:

- audio upload / recording
- waveform preview
- playback controls

Backend:

- transcript extraction
- timing / segmentation
- prosody features:
  - pace
  - pauses
  - emphasis
  - pitch contour
  - energy
- combined evidence model that uses both transcript meaning and delivery style

Best first product version:

- transcript + prosody summary
- cortical evidence summary
- audience readout that combines “what was said” and “how it sounded”

### 5.3 Video support

#### Goal

Support short ads, product demos, creator clips, and landing-page videos.

#### Required changes

Frontend:

- video upload
- thumbnail and duration validation
- progress UI for long-running processing

Backend:

- ffmpeg-based demuxing
- audio extraction
- shot boundary detection
- keyframe sampling
- transcript extraction
- scene/event timeline
- multimodal evidence fusion across text, speech, and visuals

Best first version:

- extract transcript
- extract a handful of keyframes
- classify emotional / persuasive changes across the timeline
- show:
  - strongest moment
  - weakest moment
  - where attention rises / falls

## 6. Make Callouts And Overlays Better

Current direction is good, but there is still follow-up work to do:

- keep top-region callouts on fixed outer rails
- prevent overlap using conservative height estimation or real DOM measurement
- route leader lines cleanly
- collapse to fewer cards on narrow layouts
- ensure hover tooltips stay inside viewport bounds

Recommended next upgrade:

- measure actual callout heights after render
- run one cheap layout pass based on measured DOM sizes
- clamp hover tooltips away from viewport edges and away from the hovered parcel when possible

## 7. Comparison Mode Should Be A Priority

This is probably the highest-value product improvement after multimodal support.

Users usually do not care whether a single phrase scores `58%` vs `64%`.
They care which version is:

- clearer
- more vivid
- more urgent
- more trustworthy
- more motivating

Recommended modes:

- A/B phrase comparison
- headline vs CTA comparison
- image A vs image B
- video cut A vs cut B
- original copy vs rewrite

Recommended outputs:

- delta scorecards
- side-by-side readouts
- “winner for clarity / urgency / imagery / reward pull”
- region / timing difference view

## 8. Local M2 Feasibility

Short answer:

- frontend alone: yes
- frontend + mock backend: yes
- frontend + backend + local LLM interpretation: yes, with the right local model choice
- full live TRIBE provider on an M2 Pro 16GB: possible in principle, but not yet proven by this codebase and not currently the documented path

### What the codebase says

From the local repos:

- frontend has a mock mode in `cortex-next/lib/analysis-stream.ts`
- backend supports `provider = "mock"` or `provider = "tribe"` in `cortex-fastapi/app/core/config.py`
- backend defaults to `tribe_device = "auto"`
- deployment docs still explicitly recommend CUDA and a GPU droplet in `cortex-fastapi/deploy/README.md`
- the GPU container is CUDA-only in `cortex-fastapi/Dockerfile.gpu`

### What this means operationally

#### Can you run the product locally on your M2 today?

Yes, if you mean:

- frontend only
- frontend plus mock backend
- frontend plus backend with deterministic or API-backed interpretation

#### Can you replace the GPU droplet entirely with your M2?

Maybe, but this is the uncertain part.

The limiting factor is not the Next.js frontend.
The limiting factor is whether the full `tribev2` inference stack and its dependencies behave correctly and fast enough on Apple Metal / MPS with only 16GB unified memory.

### Practical recommendation

Treat local M2 support as three separate targets:

1. Local dev mode
- frontend + mock backend
- absolutely feasible now

2. Local interpretation mode
- real frontend/backend shell
- deterministic evidence
- local small/quantized LLM for translation
- feasible on M2 with MLX or Ollama-class tooling

3. Full local TRIBE mode
- live TRIBE provider on-device
- experimental until benchmarked on this exact machine

### Why local LLM translation is realistic on M2

Current official tooling supports Apple Silicon well:

- PyTorch documents an `mps` device for Mac GPUs
- MLX LM is specifically for generating text and fine-tuning LLMs on Apple silicon
- Ollama documents Apple M-series CPU and GPU support on macOS Sonoma or newer

### Why full TRIBE is less certain

This project’s own deployment assumptions still point to CUDA:

- `cortex-fastapi/deploy/README.md` recommends a DigitalOcean NVIDIA GPU Droplet
- `CORTEX_TRIBE_DEVICE=cuda` is the documented production setting
- `Dockerfile.gpu` is built from `nvidia/cuda`

So the right conclusion is:

- local Apple-Silicon dev is realistic
- local Apple-Silicon interpretation is realistic
- full on-device TRIBE replacement is possible enough to justify testing, but not safe enough to promise without benchmarks

### Recommended M2 validation plan

1. Run `cortex-next` + `cortex-fastapi` with `CORTEX_PROVIDER=mock`.
2. Add a documented local profile with `CORTEX_PROVIDER=tribe` and `CORTEX_TRIBE_DEVICE=mps`.
3. Measure:
   - cold start time
   - warm start time
   - first frame latency
   - total session time
   - peak memory use
4. If TRIBE is too slow locally, keep TRIBE remote and move only the interpretation layer local.

## 9. Concrete Improvements Still To Do

### Frontend

- add multimodal upload entry points
- add comparison mode
- add timing scrubber / replay controls
- add saved history / exports
- surface interpretation mode and confidence
- finish overlay layout hardening
- update stale README language about SSE vs WebSocket

### Backend

- expand session schema beyond `text`
- add upload + artifact pipeline
- add media preprocessing jobs
- formalize provider interface for text / image / audio / video
- make the interpretation layer mandatory
- add caching for repeated prompts / assets
- add benchmark profiles for local Apple Silicon and remote CUDA

### Product / UX

- lead with human-readable audience reaction, not raw neural metrics
- add “how it may feel” cards
- add “why” evidence summary
- add “what to test next” rewrite guidance
- add comparison and ranking workflows
- add variant testing for creatives

### Reliability / evaluation

- define truthiness boundaries clearly so the UI does not overclaim
- add regression tests for summaries and evidence-to-readout mapping
- add evaluation prompts and expected interpretations
- add latency benchmarks for each provider mode

## 10. Suggested Execution Order

### Phase 1: Product clarity

- make the interpretation layer mandatory
- redesign the panel around audience reactions first
- add confidence / reliability

### Phase 2: Comparison workflow

- side-by-side result mode
- delta readout
- winner-by-dimension output

### Phase 3: Audio and image

- image upload
- audio upload
- transcript / caption / prosody pipeline
- unified evidence schema

### Phase 4: Video

- shot extraction
- transcript timeline
- multimodal evidence fusion
- timing-aware result playback

### Phase 5: Local runtime flexibility

- documented Apple-Silicon mode
- local interpretation backend option
- benchmarked TRIBE feasibility on M2

## 11. Release-Readiness Gaps

Even after the current frontend polish and the roadmap items above, these gaps still stand between the project and a durable production release:

### Platform and product integrity

- no authentication, ownership, or team workspace model
- no saved sessions, export history, or asset library
- no pricing / quota / usage model
- no admin surface for inspecting jobs, failures, or abuse

### Media and job infrastructure

- no upload storage contract for large images, audio, or video
- no background job queue for long-running media preprocessing
- no artifact retention policy for transcripts, keyframes, derived features, or intermediate LLM outputs
- no resumable processing model for larger assets

### Evaluation and trust

- no eval harness for comparing deterministic evidence against translated audience-readouts
- no benchmark suite for latency and memory across `mock`, `tribe`, local-LLM, and remote-LLM modes
- no explicit disclaimer / confidence policy to prevent overclaiming literal emotion measurement
- no quality rubric for multimodal outputs

### Security and operations

- no rate limiting / abuse controls around session creation and streaming
- no secrets / provider failover strategy documented for interpretation backends
- no observability for provider-specific failure modes, GPU pressure, or Apple-Silicon memory pressure
- no upload validation / file-type enforcement / malware scanning story yet

## 12. Recommended First Multimodal + LLM Stack

If the goal is to ship useful image/audio/video support without pretending the science is stronger than it is, the first version should be:

### Evidence layer

- text: existing TRIBE path
- image: vision model converts image into structured evidence, not direct “brain truth”
- audio: transcript + prosody + timing features
- video: transcript + keyframes + scene timing + audio features

### Translation layer

- mandatory second-stage interpretation that converts structured evidence into audience language
- output should be stable JSON with:
  - `audience_readout`
  - `supporting_evidence`
  - `confidence`
  - `recommended_tests`

### Practical provider choices

- hosted interpretation: OpenAI or DeepSeek, because the backend already has that abstraction
- local interpretation on Apple Silicon: MLX LM or Ollama-class local model runner
- local dev evidence path: keep `mock`
- experimental full local evidence path: benchmark `tribe` with `mps`

### Best first product sequencing

1. Make the LLM translation stage mandatory for text.
2. Add comparison mode for text.
3. Add image support with a shared output schema.
4. Add audio support with transcript + prosody.
5. Add video support last, because it requires the heaviest job system.

## 13. Markdown Audit

### Keep

- `README.md`
- `AGENTS.md`
- `cortex-fastapi/README.md`
- `cortex-fastapi/deploy/README.md`

These still have value, even if some content needs refreshing.

### Remove

- `CLAUDE.md`

It is only a one-line alias to `AGENTS.md` and adds no unique project information.

### Superseded by this file

The following older workspace notes are no longer the best source of truth once this roadmap exists:

- `IMPLEMENTATION_PLAN.md`
- `IMPROVEMENT_RESEARCH.md`
- `email-profesor-petar-osterman.md`

## 14. External References Used For Feasibility

- PyTorch MPS backend docs: https://docs.pytorch.org/docs/stable/mps.html
- MLX LM: https://github.com/ml-explore/mlx-lm
- Ollama docs / FAQ: https://docs.ollama.com/faq
- OpenAI models and multimodal capabilities: https://developers.openai.com/api/docs/models
- OpenAI video generation guide: https://developers.openai.com/api/docs/guides/video-generation

## 15. Bottom Line

The project is already a strong text-based cortical demo.

The most important next move is not just “more model.”
It is:

- turn the interpretation layer into a first-class product layer
- add comparison mode
- expand the session model to multimodal inputs
- document a realistic local Apple-Silicon path

That sequence will make Cortex more useful, more understandable, and easier to iterate on than simply adding more raw neuroscience detail.
