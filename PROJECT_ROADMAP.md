# Cortex Project Roadmap

Last updated: 2026-04-12

This document replaces the older scattered planning notes and gives one current view of what Cortex is, what is already working, what is still missing, and how to evolve it into a stronger product.

Scope covered here:

- `cortex-next` frontend
- `cortex-fastapi` backend
- multimodal expansion
- interpretation / LLM layer
- local development on Apple Silicon

Detailed execution work for TRIBE-native input, recorded fixture replay, and later optional interpretation now lives in `MULTIMODAL_IMPLEMENTATION_PLAN.md`.
The concrete fixture families and scenario examples live in `TRIBE_USE_CASE_LIBRARY.md`.

## 1. Current State

### Frontend

The frontend already delivers:

- a polished Next.js brain interface
- streamed frame playback over WebSocket
- parcel hover inspection
- split-brain interaction
- score panel / recommendations / top-region readout
- a local replay path is now replacing the older synthetic mock mode

Key implementation evidence:

- text input starts from `components/ui/prompt-composer.tsx`
- the client opens a live session in `lib/analysis-stream.ts`
- the scene is rendered in `components/brain/brain-scene.tsx`
- the app-level orchestration sits in `components/cortex-app.tsx`

### Backend

The backend already delivers:

- `POST /api/v1/sessions`
- `WS /api/v1/stream/{session_id}`
- `recorded` and `tribe` providers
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

### TRIBE v2 Reality Check

Official upstream TRIBE v2 is broader than the current product shell, but narrower than a general multimodal platform.

What the official TRIBE v2 sources confirm:

- native public inference inputs are `text`, `audio`, and `video`
- the public high-level API accepts exactly one of `text_path`, `audio_path`, or `video_path`
- text is not tokenized directly into events in the public helper; the helper converts text to speech and then transcribes it back into timed word events
- audio and video are chunked and standardized in the preprocessing path before prediction
- predictions live on the fsaverage5 cortical mesh for an average subject

What the official public API does not expose:

- no `image_path` entrypoint for still images
- no documented Apple-Silicon / MPS support path
- no automatic MPS device selection

What that means for Cortex:

- audio and video support can be added as native TRIBE-backed product modes
- image support cannot be marketed as native TRIBE input with the current public API
- still images need an adapter layer such as a vision-model evidence stage or a frame-to-video wrapper
- the current backend only exercises the text path because `analysis_service.py` calls `model.get_events_dataframe(text_path=...)`

## 2. What Is Already Strong

These are the parts that are already product-quality enough to keep building on:

- the 3D brain is a genuine differentiator, not decorative filler
- the WebSocket streaming model is the right architecture for frame-based cortical playback
- recorded replay is the intended local fallback once fixtures exist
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
- no mapping yet from TRIBE-native inputs (`text`, `audio`, `video`) into the current session API
- no still-image adapter even though still images are a likely core product input

### 3.3 Backend / inference gaps

- the production docs still assume CUDA hosting
- Apple Silicon local inference is not documented or benchmarked
- there is no explicit multimodal provider abstraction yet
- there is no queueing / job orchestration layer for heavier media inputs
- there is no persistent artifact store for uploads, derived frames, transcripts, or cached summaries
- `tribe_device = "auto"` in your backend currently means CPU on a Mac, because upstream TRIBE only auto-selects `cuda` or `cpu`
- there is no public TRIBE still-image inference path to plug into directly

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
- use `deepseek` as the primary hosted translation backend for this project
- keep `deterministic` as a fallback and local-LLM as an optional future offline mode
- return both:
  - `evidence`
  - `audience_readout`

### Recommended DeepSeek setup

Your current backend is already close to the right integration shape:

- it already supports `interpretation_provider = "deepseek"`
- it already uses DeepSeek through an OpenAI-compatible chat-completions client
- the current default model id is `deepseek-chat`

Recommended usage:

- `deepseek-chat` as the default UI translation model for stable JSON outputs
- `deepseek-reasoner` only for offline evaluation, heavier explanation generation, or internal comparison tests
- if your DeepSeek account exposes V3.2 under a different alias, map `CORTEX_DEEPSEEK_MODEL` to that API model id without changing the rest of the backend flow
- keep the LLM strictly downstream of structured cortical evidence so it translates rather than invents

### Recommended frontend change

The panel should lead with:

- `How it may feel`
- `Why`
- `What to test next`

The low-level TRIBE metrics should move into a secondary details section.

### Current Workflow vs Upgraded Workflow

| Stage | Current workflow | Upgraded workflow |
| --- | --- | --- |
| Input | text only from the frontend prompt | text, audio, video, and image uploads |
| TRIBE entry | backend writes `prompt.txt` and calls `get_events_dataframe(text_path=...)` | text uses native `text_path`, audio uses native `audio_path`, video uses native `video_path`, image goes through an adapter layer |
| Preprocessing | TRIBE public text helper runs text-to-speech and transcription to create timed events | modality-specific preprocessing normalizes each input into a structured evidence package |
| Evidence generation | TRIBE predictions become cortical arrays, then the backend builds scores and regions | native TRIBE handles text/audio/video while image evidence is fused into the same downstream schema |
| Interpretation | deterministic by default, LLM refinement optional | mandatory DeepSeek V3.2 translation stage after evidence aggregation |
| Comparison | none | side-by-side comparison, deltas, winner-by-dimension, and recommendation changes |
| Storage | ephemeral session only | saved analyses, artifacts, timelines, and comparison history |

Detailed current process:

1. User enters text in the frontend.
2. Backend creates a temporary `.txt` file.
3. TRIBE v2 converts text to speech, transcribes it into timed events, and predicts cortical activity.
4. Cortex scoring logic builds technical scores, regions, and heuristics.
5. Deterministic summary is returned, with optional LLM refinement.
6. Frontend renders a scorecard-first result.

Detailed upgraded process:

1. User submits text, audio, video, or image.
2. Backend normalizes the asset into a modality-aware evidence request.
3. Native TRIBE runs for text, audio, or video; image goes through an image-evidence adapter.
4. Backend aggregates cortical evidence, modality evidence, timing evidence, and confidence signals into one structured object.
5. DeepSeek V3.2 translates that structured evidence into audience language and test guidance.
6. Frontend leads with audience reaction, then exposes cortical evidence as secondary support.
7. Comparison mode shows deltas, winners, and what changed between versions.

## 5. Multimodal Expansion Plan

### 5.1 Image support

#### Goal

Allow a user to upload a still image and get:

- a cortical-style response estimate
- a plain-language emotional / audience interpretation
- a visual explanation of what in the image likely drove the response

#### TRIBE v2 reality

Official TRIBE v2 does not expose a native still-image inference path in its public inference wrapper.
That means image support in Cortex should be treated as an adapter path, not as a direct TRIBE feature.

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

Official TRIBE v2 already accepts `audio_path` in its public inference wrapper, and your backend already contains audio-resampler patching in `cortex-fastapi/app/services/analysis_service.py`.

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
- use native TRIBE audio support rather than building a separate audio-only proxy model first

### 5.3 Video support

#### Goal

Support short ads, product demos, creator clips, and landing-page videos.

#### Why it is a strong fit

Official TRIBE v2 already accepts `video_path` in its public inference wrapper, so video is a product-shell and preprocessing problem more than a missing-core-model problem.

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

Detailed operator steps for switching between local and DigitalOcean runtime profiles live in `cortex-fastapi/TRIBE_RUNTIME_PLAN.md`.

Short answer:

- frontend alone: yes
- frontend + mock backend: yes
- frontend + backend + DeepSeek V3.2 API interpretation: yes
- full live TRIBE provider on an M2 Pro 16GB: possible enough to test, but not documented by upstream and not something to assume will be smooth

### What the codebase says

From the local repos:

- frontend has a mock mode in `cortex-next/lib/analysis-stream.ts`
- backend supports `provider = "mock"` or `provider = "tribe"` in `cortex-fastapi/app/core/config.py`
- backend defaults to `tribe_device = "auto"`
- backend already supports DeepSeek through `interpretation_provider = "deepseek"` and `deepseek_model = "deepseek-chat"`
- deployment docs still explicitly recommend CUDA and a GPU droplet in `cortex-fastapi/deploy/README.md`
- the GPU container is CUDA-only in `cortex-fastapi/Dockerfile.gpu`

From official TRIBE v2 upstream:

- TRIBE v2 requires Python `3.11+`
- upstream depends on `torch>=2.5.1,<2.7` and `torchvision>=0.20,<0.22`
- `TribeModel.from_pretrained(..., device="auto")` resolves to `cuda` when available and otherwise `cpu`
- upstream does not document `mps` as the default or recommended Mac path

### What this means operationally

#### Can you run the product locally on your M2 today?

Yes, if you mean:

- frontend only
- frontend plus mock backend
- frontend plus backend with deterministic or DeepSeek-API interpretation

#### Can you replace the GPU droplet entirely with your M2?

Maybe, but this is the uncertain part.

The limiting factor is not the Next.js frontend.
The limiting factor is whether the full `tribev2` inference stack and its dependencies behave correctly and fast enough on Apple Metal / MPS with only 16GB unified memory.

The most important practical constraint is this:

- if you leave `CORTEX_TRIBE_DEVICE=auto`, TRIBE will run on CPU on your Mac
- to even try Apple GPU acceleration, you need to force `CORTEX_TRIBE_DEVICE=mps`
- upstream does not promise this path works end-to-end, so it should be treated as experimental

### Practical recommendation

Treat local M2 support as three separate targets:

1. Local dev mode
- frontend + mock backend
- absolutely feasible now

2. Local interpretation mode
- real frontend/backend shell
- deterministic evidence
- DeepSeek V3.2 API for translation
- fully feasible on M2 because the LLM work stays remote

3. Full local TRIBE mode
- live TRIBE provider on-device
- experimental until benchmarked on this exact machine
- start with short text and short audio before testing video

### Why TRIBE on M2 is plausible but not guaranteed

There is a plausible path because:

- PyTorch documents an `mps` backend for Mac GPUs
- TRIBE accepts a raw torch device string, so `mps` can be passed manually
- your backend already forwards `CORTEX_TRIBE_DEVICE` into `TribeModel.from_pretrained(...)`

But there are still real risks:

- upstream `auto` does not pick `mps`
- TRIBE upstream does not document MPS as a tested configuration
- video is likely the highest-risk mode on 16GB because the pipeline uses larger multimodal feature extraction and chunking

### Why local interpretation is not the bottleneck anymore

Since you plan to use DeepSeek V3.2 API, the interpretation layer does not need local Apple-Silicon inference at all.
If you later want an offline interpretation option, current official tooling supports Apple Silicon well:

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
- hosted DeepSeek interpretation is realistic immediately
- full on-device TRIBE replacement is possible enough to justify testing, but not safe enough to promise without benchmarks

### Recommended M2 validation plan

1. Run `cortex-next` + `cortex-fastapi` with `CORTEX_PROVIDER=mock`.
2. Keep interpretation on DeepSeek V3.2 API and benchmark TRIBE separately from the LLM layer.
3. Add a documented local profile with `CORTEX_PROVIDER=tribe` and `CORTEX_TRIBE_DEVICE=mps`.
4. Start with short text and short audio inputs before trying video.
5. Measure:
   - cold start time
   - warm start time
   - first frame latency
   - total session time
   - peak memory use
6. If TRIBE is too slow locally, keep TRIBE remote and let only the frontend and interpretation layer stay on the laptop.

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
- support native TRIBE `audio_path` and `video_path`
- add an explicit image-adapter path instead of pretending images are native TRIBE input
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
- show whether the evidence came from native TRIBE input or an image adapter path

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

- text: native TRIBE path
- audio: native TRIBE path
- video: native TRIBE path
- image: vision model converts image into structured evidence, not direct “brain truth”

### Translation layer

- mandatory second-stage interpretation that converts structured evidence into audience language
- output should be stable JSON with:
  - `audience_readout`
  - `supporting_evidence`
  - `confidence`
  - `recommended_tests`

### Practical provider choices

- hosted interpretation: DeepSeek V3.2 API as the default product translator
- preferred DeepSeek model ids: `deepseek-chat` for production UI translation, `deepseek-reasoner` for offline evals or deeper analysis
- local interpretation on Apple Silicon: MLX LM or Ollama-class local model runner
- local dev evidence path: keep `mock`
- experimental full local evidence path: benchmark `tribe` with `mps`

### Best first product sequencing

1. Make the LLM translation stage mandatory for text.
2. Put DeepSeek V3.2 behind the mandatory translation stage.
3. Add comparison mode for text.
4. Add native TRIBE audio support.
5. Add image support with a shared output schema.
6. Add native TRIBE video support last, because it requires the heaviest job system.

## 13. Markdown Audit

### Keep

- `README.md`
- `AGENTS.md`
- `MULTIMODAL_IMPLEMENTATION_PLAN.md`
- `TRIBE_USE_CASE_LIBRARY.md`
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

- TRIBE v2 README: https://github.com/facebookresearch/tribev2
- TRIBE v2 model card: https://huggingface.co/facebook/tribev2
- PyTorch MPS backend docs: https://docs.pytorch.org/docs/stable/mps.html
- MLX LM: https://github.com/ml-explore/mlx-lm
- Ollama docs / FAQ: https://docs.ollama.com/faq
- DeepSeek chat completion docs: https://api-docs.deepseek.com/api/create-chat-completion
- DeepSeek model / pricing details: https://api-docs.deepseek.com/quick_start/pricing-details-usd/

## 15. Bottom Line

The project is already a strong text-based cortical demo.

The most important next move is not just “more model.”
It is:

- turn the interpretation layer into a first-class product layer
- add comparison mode
- expand the session model to multimodal inputs
- document a realistic local Apple-Silicon path

That sequence will make Cortex more useful, more understandable, and easier to iterate on than simply adding more raw neuroscience detail.
