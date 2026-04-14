# TRIBE Use Case Library

Last updated: 2026-04-14

This document tracks the active client-facing Cortex example library after the media expansion pass.

The implemented source of truth is:

- [expanded-example-library.json](/Users/marinjursic/Desktop/cortex/cortex-next/data/expanded-example-library.json)
- [example-library.ts](/Users/marinjursic/Desktop/cortex/cortex-next/lib/example-library.ts)
- [client-expanded-library.json](/Users/marinjursic/Desktop/cortex/cortex-fastapi/app/fixture_catalogs/client-expanded-library.json)

## 1. Active Library Shape

The active curated library now contains 150 examples before any recorded fixtures are appended:

- 50 `text` examples
- 50 `audio` examples
- 50 `video` examples

The library still spans the same ten use-case families:

1. Urgency and immediate threat
2. Reassurance and emotional safety
3. Inspiration and forward momentum
4. Friction, discomfort, and social threat
5. Clarity, teaching, and comprehension
6. Story pacing and suspense
7. Grief, sadness, and reflection
8. Joy, celebration, and shared energy
9. Calm, boredom, and low-arousal baseline
10. Public-interest persuasion and civic responsibility

## 2. Curation Rules

The expanded library follows five hard rules:

- every text example must have unique text content
- every audio example must map to a unique source asset
- every video example must map to a unique source asset
- repeated media families are not allowed inside a modality
- every media example must be 30 seconds or shorter

The selection standard for audio and video is intentionally narrow:

- the clip should be understandable without additional narration
- the emotional or situational signal should be obvious within a few seconds
- the clip should be useful for client demos, not just academically interesting
- the clip should be short enough to keep library browsing and eventual capture workflows fast

## 3. Research Inputs

The media pool was expanded from public, stable sources that are easy to audit:

- NASA Historical Sounds for short, high-signal mission audio
- Wikimedia Commons for short public audio clips
- Wikimedia Commons for short public-domain or openly licensed videos

The full asset audit is checked in at:

- [MEDIA_SOURCE_AUDIT.md](/Users/marinjursic/Desktop/cortex/cortex-next/MEDIA_SOURCE_AUDIT.md)

That audit records the chosen asset ids, durations, labels, and source URLs for all 100 media entries.

The expansion also included a concept-level cleanup pass. The current library intentionally avoids repeated families such as:

- multiple Apollo or Mercury mission clips in audio
- multiple shuttle-launch clips in audio
- repeated clapping, doorbell, heartbeat, lullaby, or repeated-animal variants in audio
- repeated fireworks, train-arrival, storm, waterfall, funeral, cat, or festival variants in video

## 4. Local Media Workflow

The frontend library is backed by the JSON dataset, while the backend catalog exists to prefetch the same media locally for fixture capture work.

The backend catalog lives at:

- [client-expanded-library.json](/Users/marinjursic/Desktop/cortex/cortex-fastapi/app/fixture_catalogs/client-expanded-library.json)

The local download target is:

- `cortex-fastapi/app/fixture_inputs/media/downloads/audio/`
- `cortex-fastapi/app/fixture_inputs/media/downloads/video/`

Prefetch command:

```bash
cd cortex-fastapi
python3 scripts/prefetch_fixture_catalog_assets.py
python3 scripts/verify_fixture_catalog.py
```

Current verification status for that catalog:

- all 50 audio assets are present locally
- all 50 video assets are present locally
- no catalog media file is missing
- no catalog media file is zero bytes

One-shot GPU capture command:

```bash
cd cortex-fastapi
python scripts/capture_fixture_batch.py app/fixture_catalogs/client-expanded-library.json
python scripts/verify_fixture_catalog.py --require-recorded
```

The batch capture is resumable by default. If the droplet run is interrupted, rerun the same command and completed fixtures will be skipped.

## 5. Capture and Replay Behavior

The modal still combines two sources of examples:

- curated entries from the checked-in 150-item library
- recorded fixtures discovered from the backend

Overlap is resolved by asset identity:

- if a recorded fixture matches the same underlying media asset as a curated entry, the curated entry is marked `captured`
- the recorded fixture does not appear as a duplicate visible card
- replay submission uses the real captured fixture id under the hood

This keeps the browsing library unique while allowing already-captured fixtures to take over execution.

## 6. Validation

The frontend package includes an audit command:

```bash
cd cortex-next
npm run audit:examples
```

It validates:

- total example count
- counts by modality
- counts by use-case group
- duplicate text identities
- duplicate media identities
- repeated media-family conflicts for known problem clusters
- media duration violations

The command exits non-zero if duplicate text, duplicate media, repeated media-family conflicts, or over-limit media durations are found.
