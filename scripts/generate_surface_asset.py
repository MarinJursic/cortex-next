from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from nilearn import datasets, surface


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate full fsaverage5 surface assets for the frontend.")
    parser.add_argument(
        "--sample-indices",
        type=Path,
        required=True,
        help="Path to the sampled-index JSON shared with the backend.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Path to the frontend JSON asset output.",
    )
    args = parser.parse_args()

    sample_data = json.loads(args.sample_indices.read_text(encoding="utf-8"))
    fsaverage = datasets.fetch_surf_fsaverage(mesh="fsaverage5")

    left = build_hemisphere_payload(
        pial_path=fsaverage["pial_left"],
        inflated_path=fsaverage["infl_left"],
        sample_indices=np.asarray(sample_data["left"]["indices"], dtype=np.int32),
    )
    right = build_hemisphere_payload(
        pial_path=fsaverage["pial_right"],
        inflated_path=fsaverage["infl_right"],
        sample_indices=np.asarray(sample_data["right"]["indices"], dtype=np.int32),
    )

    stacked = np.vstack(
        [
            left["pial_coords"],
            right["pial_coords"],
            left["inflated_coords"],
            right["inflated_coords"],
        ]
    )
    center = stacked.mean(axis=0, dtype=np.float64)
    shifted = stacked - center
    scale = float(np.abs(shifted).max())

    payload = {
        "sourceMesh": "fsaverage5",
        "verticesPerHemisphere": int(left["pial_coords"].shape[0]),
        "facesPerHemisphere": int(left["faces"].shape[0]),
        "pointsPerHemisphere": int(sample_data["pointsPerHemisphere"]),
        "regions": sample_data["regions"],
        "regionCounts": sample_data["regionCounts"],
        "left": serialize_hemisphere(left, center, scale),
        "right": serialize_hemisphere(right, center, scale),
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")


def build_hemisphere_payload(
    pial_path: str,
    inflated_path: str,
    sample_indices: np.ndarray,
) -> dict[str, np.ndarray]:
    pial_coords, faces = surface.load_surf_mesh(pial_path)
    inflated_coords, _ = surface.load_surf_mesh(inflated_path)
    vertex_to_sample = compute_vertex_to_sample_lookup(pial_coords, sample_indices)

    return {
        "pial_coords": pial_coords.astype(np.float32),
        "inflated_coords": inflated_coords.astype(np.float32),
        "faces": faces.astype(np.int32),
        "sample_indices": sample_indices.astype(np.int32),
        "vertex_to_sample": vertex_to_sample.astype(np.int32),
    }


def compute_vertex_to_sample_lookup(coords: np.ndarray, sample_indices: np.ndarray) -> np.ndarray:
    sample_coords = coords[sample_indices]
    lookup = np.empty(coords.shape[0], dtype=np.int32)

    batch_size = 256
    for start in range(0, coords.shape[0], batch_size):
        stop = min(start + batch_size, coords.shape[0])
        batch = coords[start:stop, None, :] - sample_coords[None, :, :]
        distances = np.einsum("bij,bij->bi", batch, batch, optimize=True)
        lookup[start:stop] = np.argmin(distances, axis=1)

    return lookup


def serialize_hemisphere(payload: dict[str, np.ndarray], center: np.ndarray, scale: float) -> dict[str, list[int] | list[float]]:
    pial = np.round((payload["pial_coords"] - center) / scale, 6)
    inflated = np.round((payload["inflated_coords"] - center) / scale, 6)

    return {
        "pial": pial.reshape(-1).tolist(),
        "inflated": inflated.reshape(-1).tolist(),
        "faces": payload["faces"].reshape(-1).tolist(),
        "sampleIndices": payload["sample_indices"].tolist(),
        "vertexToSample": payload["vertex_to_sample"].tolist(),
    }


if __name__ == "__main__":
    main()
