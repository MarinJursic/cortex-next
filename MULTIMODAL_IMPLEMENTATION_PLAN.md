# Cortex TRIBE Implementation Plan

Last updated: 2026-04-12

This document narrows the implementation plan to what public TRIBE v2 actually supports and what is practical for Cortex right now.

Current scope:

1. support native TRIBE `text`, `audio`, and `video`
2. replace synthetic mock mode with recorded real outputs captured once from the GPU droplet and replayed locally
3. keep deterministic numeric outputs first-class
4. treat the LLM layer as optional later-stage translation, not as the current priority

Detailed fixture families and example scenarios live in `TRIBE_USE_CASE_LIBRARY.md`.

## 1. Research Findings

### 1.1 What public TRIBE v2 supports

Official public TRIBE v2 sources confirm:

- the public inference wrapper accepts exactly one of `text_path`, `audio_path`, or `video_path`
- TRIBE v2 is documented as a model for `video`, `audio`, and `text`
- text is converted to speech and then transcribed to obtain timed word events
- `device="auto"` resolves to `cuda` when available and otherwise `cpu`

Important product boundary:

- there is no public `image_path` entrypoint for still-image inference in the released high-level API

Practical conclusion:

- `text`, `audio`, and `video` are in scope
- `image` is out of scope for the current implementation plan
- if image is ever revisited, it should be treated as a separate product path, not silently mixed into TRIBE claims

### 1.2 What the current codebase does today

Frontend reality:

- `components/ui/prompt-composer.tsx` is text-only
- `lib/api.ts` sends `{ text }`
- replay plumbing is now moving toward recorded real fixtures instead of synthetic local generation

Backend reality:

- `app/models/schemas.py` defines `SessionCreateRequest` as text-only
- `app/services/analysis_service.py` is the provider boundary for live TRIBE and recorded replay
- the live TRIBE path writes `prompt.txt` and calls `model.get_events_dataframe(text_path=...)`
- `app/core/config.py` is moving toward `provider = "tribe" | "recorded"`
- `app/services/scoring_service.py` already produces deterministic numeric outputs before any optional LLM rewrite

### 1.3 What this means for Cortex

The right near-term product split is:

- live native TRIBE modes: `text`, `audio`, `video`
- local replay mode: recorded real outputs
- no synthetic mock mode in the final product path

That keeps the product aligned with real TRIBE capabilities and gets rid of fake local outputs once recorded fixtures exist.

## 2. Product Decisions

### 2.1 Supported modes

Ship these modes:

- `text`
- `audio`
- `video`
- `recorded_replay`

Do not build image into this implementation plan.

### 2.2 Synthetic mock mode should be removed

The current synthetic mock path is useful only as a temporary developer convenience.
It is not TRIBE-backed, it does not preserve real modality behavior, and it creates avoidable confusion.

Target decision:

- stop using synthetic mock mode for demos and normal local product work
- replace it with recorded replay from real droplet-generated outputs
- once replay mode is stable, remove the synthetic mock path from the app surface and backend config

### 2.3 Keep numeric outputs first-class

You are right that users should still see numbers.
The product should not swing too far into vague prose.

Keep these as first-class outputs:

- stable dimension scores
- top regions
- region intensity values
- timing windows
- provider / source mode
- confidence or reliability band

Good product shape:

1. headline
2. numeric summary cards
3. strongest regions and timing
4. optional narrative / explanation

### 2.4 LLM interpretation is optional for now

The LLM layer is useful, but it is not the first thing to build.

The stronger order is:

1. build real local replay from saved droplet outputs
2. stabilize deterministic evidence and numeric summary contracts
3. optionally add LLM translation later as a re-runnable second pass

That is operationally better because:

- you can regenerate LLM copy later from saved evidence
- you do not need the droplet online to iterate on interpretation
- you avoid mixing two sources of change at once while the evidence layer is still evolving

## 3. Target Architecture

### 3.1 Frontend

Extend the frontend from text-only to a TRIBE-native input surface:

- text input
- audio upload
- video upload
- fixture replay gallery

Do not add image upload in this phase.

Recommended UI modes:

- `Live analysis`
- `Recorded replay`

### 3.2 Backend

Reduce the backend target provider model to:

- `tribe`
- `recorded`

Transition note:

- `recorded` is the intended local non-live path
- synthetic mock should stay out of the normal product surface

### 3.3 Shared request model

Move to one request object for all supported modes:

```json
{
  "mode": "live",
  "modality": "text",
  "text": "Unlock your potential.",
  "asset_id": null,
  "fixture_id": null,
  "metadata": {}
}
```

Supported combinations:

- `mode=live`, `modality=text`, `text=...`
- `mode=live`, `modality=audio`, `asset_id=...`
- `mode=live`, `modality=video`, `asset_id=...`
- `mode=replay`, `fixture_id=...`

### 3.4 Shared evidence model

Every provider should produce the same internal evidence object before scoring.

Suggested fields:

- `provider`
- `modality`
- `frames`
- `raw_predictions`
- `segment_windows`
- `timed_word_count`
- `input_metadata`
- `confidence`
- `limitations`

## 4. Implementation Track A: Request And Upload Contract

### 4.1 Backend schema changes

Replace the current text-only request in `app/models/schemas.py` with a modality-aware request contract.

Recommended additions:

- `mode: Literal["live", "replay"]`
- `modality: Literal["text", "audio", "video"] | None`
- `text: str | None`
- `asset_id: str | None`
- `fixture_id: str | None`
- `metadata: dict[str, Any]`

### 4.2 Asset flow

For media inputs:

1. upload asset first
2. create session using the resulting `asset_id`
3. open the same WebSocket stream contract

Suggested backend routes:

- `POST /api/v1/assets`
- `POST /api/v1/sessions`
- `GET /api/v1/fixtures`

### 4.3 Frontend submission flow

Recommended frontend flow:

1. user chooses `text`, `audio`, or `video`
2. user enters text or uploads a file
3. frontend uploads the asset when needed
4. frontend creates the session
5. frontend opens the WebSocket stream

## 5. Implementation Track B: Native TRIBE Modes

### 5.1 Text

Text already works and should be refactored into the new request model.

Required work:

- move from `generate_result(text: str)` to `generate_result(request: AnalysisRequest)`
- keep `text_path` for the real TRIBE call
- preserve request metadata in the stored session result

### 5.2 Audio

Add native audio support by:

- accepting uploaded audio assets
- validating duration and file type
- passing `audio_path` into `model.get_events_dataframe(...)`
- preserving transcript and timing metadata

Recommended first constraints:

- short clips only
- strict duration cap
- supported extensions only

### 5.3 Video

Add native video support by:

- accepting uploaded video assets
- validating duration, size, and file type
- passing `video_path` into `model.get_events_dataframe(...)`

Recommended first constraints:

- short clips only
- strict file-size cap
- only one or two supported video formats in v1

Product-value preprocessing that should still be captured:

- transcript extraction
- thumbnail extraction
- key moment or shot markers

## 6. Implementation Track C: Recorded Replay Library

This is the highest-priority operational addition if you want to stop paying for a GPU droplet full-time.

### 6.1 Goal

Run a fixed scenario library through the real droplet once, save the outputs locally, and replay them through the same app contracts.

### 6.2 What to capture

For each recorded fixture, save:

- original input asset or prompt
- exact request payload
- exact stream event sequence
- final summary payload
- optional raw predictions
- provenance metadata

Recommended on-disk shape:

```text
fixtures/
  manifest.json
  text/
    headline-clarity-01/
      input.txt
      request.json
      stream-events.jsonl
      summary.json
      metadata.json
  audio/
    voiceover-calm-01/
      input.wav
      request.json
      stream-events.jsonl
      summary.json
      metadata.json
  video/
    ugc-hook-01/
      input.mp4
      request.json
      stream-events.jsonl
      summary.json
      metadata.json
```

`metadata.json` should include:

- `fixture_id`
- `modality`
- `use_case`
- `checkpoint`
- `generated_at`
- `asset_sha256`
- `source_host`
- `notes`

### 6.3 New provider: `recorded`

Add a backend provider that:

- loads a fixture from disk
- replays the captured event stream with realistic timing
- returns the stored summary and evidence metadata

This should become the normal local demo mode.

### 6.4 Why backend replay is the right design

Backend replay preserves:

- the HTTP session contract
- the WebSocket contract
- the frontend store behavior
- the same event timing semantics

That makes it a much better local substitute than synthetic mock mode.

### 6.5 Fixture capture pipeline

Build two scripts:

1. `capture_fixture.py`
- runs one input through the live `tribe` provider
- saves the result bundle

2. `capture_fixture_batch.py`
- runs the whole curated fixture manifest
- writes bundles to an export directory

Recommended workflow:

1. define the fixture manifest locally
2. run capture against the GPU droplet
3. download the captured bundles
4. commit lightweight fixture payloads and metadata
5. delete the droplet when no longer needed

### 6.6 Keep replay as the only non-live mode

Once `recorded` works end-to-end:

- keep only `tribe` and `recorded`
- keep the operator docs aligned to `recorded`
- avoid reintroducing synthetic local generation into the product surface

## 7. Implementation Track D: Output Model

The current output direction is broadly right, but it should stay evidence-first and number-visible.

### 7.1 Deterministic output remains primary

The backend should continue to produce:

- `headline`
- `scores`
- `top_regions`
- `recommendations`
- `timing evidence`
- `provider`

### 7.2 Recommended summary extensions

Extend `AnalysisSummary` carefully rather than replacing it outright.

Suggested additions:

- `confidence_label`
- `confidence_fraction`
- `timing_windows`
- `source_mode`
- `input_modality`

### 7.3 Optional later interpretation layer

Later, when recorded fixtures are in place, add an optional second-pass interpretation stage that:

- takes deterministic evidence as input
- rewrites the narrative only
- can be rerun offline on saved fixture outputs

This is where DeepSeek belongs later.
It should not block the current evidence and replay work.

## 8. UI Changes

### 8.1 Input surface

Replace the current text-only composer with:

- a modality switcher
- text input
- audio upload
- video upload
- a fixture gallery / replay selector

### 8.2 Result hierarchy

Recommended result order:

1. headline
2. numeric score cards
3. strongest regions and timing
4. recommendations
5. optional explanatory narrative

### 8.3 Source transparency

Show the source explicitly:

- `TRIBE text`
- `TRIBE audio`
- `TRIBE video`
- `Recorded replay`

## 9. Use Case Priority

The fixture library should be built around the strongest short-form creative-analysis workflows, not random examples.

The detailed use case selection, fixture families, and five example scenarios for each family are documented in `TRIBE_USE_CASE_LIBRARY.md`.

Priority order for capture:

1. landing page headlines
2. CTA / offer copy
3. short voiceover ads
4. talking-head / UGC hooks
5. short product demo videos

## 10. Suggested Execution Order

### Phase 1: Recorded replay foundation

- define the curated fixture library
- build `recorded` provider
- build capture scripts
- capture the first real fixture set on the GPU droplet

Why first:

- it removes long-term droplet dependence
- it replaces fake local outputs with real ones
- it creates a stable dataset for later product work

### Phase 2: Harden recorded replay

- switch local non-live workflows fully to `recorded`
- keep fixtures, docs, and launcher profiles aligned

Why second:

- it reduces conceptual confusion immediately
- it keeps local testing aligned with real TRIBE outputs

### Phase 3: Native audio support

- add upload flow
- add `audio_path`
- add transcript and timing metadata

Why third:

- audio is natively supported by TRIBE
- it is operationally lighter than video

### Phase 4: Native video support

- add upload flow
- add `video_path`
- add transcript and key-moment metadata

Why fourth:

- video is supported by TRIBE
- but it is the heaviest operational path

### Phase 5: Optional LLM translation

- add an optional deterministic-to-narrative translation layer
- keep numeric outputs visible
- allow reruns against saved fixture data

Why last:

- evidence and replay matter more right now
- the interpretation layer can be regenerated later from saved outputs

## 11. Concrete File-Level Changes

### Frontend

- `components/ui/prompt-composer.tsx`
  - replace text-only input with text/audio/video input surface
- `lib/api.ts`
  - support asset upload and modality-aware session creation
- `lib/schemas.ts`
  - extend session and summary schemas
- `lib/analysis-stream.ts`
  - support recorded replay metadata cleanly
- `components/cortex-app.tsx`
  - manage modality selection and replay selection

### Backend

- `app/models/schemas.py`
  - expand request and summary contracts
- `app/services/analysis_service.py`
  - move to request-based provider interface
  - add `RecordedAnalysisProvider`
  - add native `audio` and `video` handling
  - remove `MockAnalysisProvider` after replay is live
- `app/api/routes/sessions.py`
  - accept modality-aware requests
- add:
  - asset upload route
  - fixture list route
  - capture scripts

## 12. Bottom Line

The correct near-term plan is:

1. keep Cortex aligned to native TRIBE modes only: `text`, `audio`, `video`
2. capture a real local replay library from the GPU droplet
3. delete synthetic mock once replay is stable
4. keep numbers and evidence visible
5. add LLM translation later, not first

That sequence gives you a cleaner product, lower infrastructure cost, and a much more credible local workflow.

## 13. Sources

- TRIBE v2 README: https://huggingface.co/facebook/tribev2/blob/main/README.md
- TRIBE v2 inference wrapper: https://raw.githubusercontent.com/facebookresearch/tribev2/main/tribev2/demo_utils.py
