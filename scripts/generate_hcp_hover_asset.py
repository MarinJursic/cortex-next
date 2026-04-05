from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import mne
import numpy as np
from neuralset.extractors.neuro import FSAVERAGE_SIZES


def canonical_label(label: str) -> str:
    return re.sub(r"^[LR]_", "", label)


def classify_parcel(
    label: str,
    *,
    auditory: set[str],
    language: set[str],
    attention: set[str],
    association: set[str],
    imagery: set[str],
    action: set[str],
    prefixes: tuple[tuple[str, tuple[str, ...]], ...],
) -> str:
    if label in auditory:
        return "auditory_speech"
    if label in language:
        return "language_semantics"
    if label in attention:
        return "attention_control"
    if label in association:
        return "default_association"
    if label in imagery:
        return "visual_imagery"
    if label in action:
        return "action_motor"
    for system_id, options in prefixes:
        if any(label.startswith(prefix) for prefix in options):
            return system_id
    return "other"


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate fsaverage5 HCP hover lookup asset.")
    parser.add_argument(
        "--output",
        default=Path(__file__).resolve().parents[1] / "data" / "fsaverage5-hcp-hover.json",
        type=Path,
    )
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[2]
    backend_root = root / "cortex-fastapi"
    sys.path.insert(0, str(backend_root))

    from app.services.scoring_service import (  # noqa: WPS433
        ACTION_MOTOR_PARCELS,
        ATTENTION_CONTROL_PARCELS,
        AUDITORY_PARCELS,
        DEFAULT_ASSOCIATION_PARCELS,
        FRIENDLY_PARCEL_NAMES,
        LANGUAGE_PARCELS,
        PARCEL_PREFIXES,
        SYSTEM_DISPLAY,
        SYSTEM_FUNCTIONS,
        VISUAL_IMAGERY_PARCELS,
        describe_parcel_role,
    )

    subjects_dir = Path.home() / "mne_data" / "subjects"
    subjects_dir.mkdir(parents=True, exist_ok=True)

    mne.datasets.fetch_fsaverage(subjects_dir=subjects_dir, verbose=False)
    mne.datasets.fetch_hcp_mmp_parcellation(
        subjects_dir=subjects_dir,
        accept=True,
        combine=False,
        verbose=False,
    )
    labels = mne.read_labels_from_annot(
        "fsaverage",
        "HCPMMP1",
        hemi="both",
        subjects_dir=subjects_dir,
    )

    expected_size = FSAVERAGE_SIZES["fsaverage5"]
    left_lookup = np.zeros(expected_size, dtype=np.uint16)
    right_lookup = np.zeros(expected_size, dtype=np.uint16)
    parcels: list[dict[str, str | int]] = [
        {
            "id": 0,
            "canonical": "unknown",
            "displayName": "unmapped cortex",
            "systemId": "other",
            "systemLabel": "Other cortical areas",
            "systemDescription": "reflect a broader background response across the cortex.",
            "roleLabel": "Cortical response",
            "roleDescription": "This area is part of the broader cortical response pattern rather than one highly specific reading cue.",
        }
    ]
    parcel_ids: dict[str, int] = {}

    for label in labels:
        name = label.name.replace("_ROI", "")
        if name.endswith("-lh"):
            hemi = "left"
            parcel_name = name.removesuffix("-lh")
            vertices = np.asarray(label.vertices, dtype=np.int32)
            vertices = vertices[vertices < expected_size]
            lookup = left_lookup
        elif name.endswith("-rh"):
            hemi = "right"
            parcel_name = name.removesuffix("-rh")
            vertices = np.asarray(label.vertices, dtype=np.int32)
            vertices = vertices[vertices < expected_size]
            lookup = right_lookup
        else:
            continue

        canonical = canonical_label(parcel_name)
        parcel_id = parcel_ids.get(canonical)
        if parcel_id is None:
            system_id = classify_parcel(
                canonical,
                auditory=AUDITORY_PARCELS,
                language=LANGUAGE_PARCELS,
                attention=ATTENTION_CONTROL_PARCELS,
                association=DEFAULT_ASSOCIATION_PARCELS,
                imagery=VISUAL_IMAGERY_PARCELS,
                action=ACTION_MOTOR_PARCELS,
                prefixes=PARCEL_PREFIXES,
            )
            parcel_id = len(parcels)
            parcel_ids[canonical] = parcel_id
            parcels.append(
                {
                    "id": parcel_id,
                    "canonical": canonical,
                    "displayName": FRIENDLY_PARCEL_NAMES.get(canonical, canonical.replace("_", " ")),
                    "systemId": system_id,
                    "systemLabel": SYSTEM_DISPLAY[system_id],
                    "systemDescription": SYSTEM_FUNCTIONS[system_id],
                    "roleLabel": describe_parcel_role(
                        canonical_label=canonical,
                        hemisphere="LH",
                        system_id=system_id,
                    )[0],
                    "roleDescription": describe_parcel_role(
                        canonical_label=canonical,
                        hemisphere="LH",
                        system_id=system_id,
                    )[1],
                }
            )

        lookup[vertices] = parcel_id

    payload = {
        "verticesPerHemisphere": expected_size,
        "parcels": parcels,
        "left": {"vertexToParcelId": left_lookup.tolist()},
        "right": {"vertexToParcelId": right_lookup.tolist()},
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload), encoding="utf-8")
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()
