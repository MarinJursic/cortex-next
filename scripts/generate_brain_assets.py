from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from nilearn import datasets, surface
from sklearn.cluster import KMeans

REGIONS = ["frontal", "temporal", "parietal", "occipital", "motor", "limbic"]
POINTS_PER_HEMISPHERE = 2048


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate sampled fsaverage5 brain assets.")
    parser.add_argument(
        "--frontend-output",
        type=Path,
        required=True,
        help="Path to the frontend JSON asset output.",
    )
    parser.add_argument(
        "--backend-output",
        type=Path,
        help="Optional path to the backend JSON indices output.",
    )
    args = parser.parse_args()

    fsaverage = datasets.fetch_surf_fsaverage(mesh="fsaverage5")
    left = build_hemisphere_assets(fsaverage["pial_left"], fsaverage["infl_left"])
    right = build_hemisphere_assets(fsaverage["pial_right"], fsaverage["infl_right"])

    left_pial = left["pial"]
    right_pial = right["pial"]
    left_inflated = left["inflated"]
    right_inflated = right["inflated"]

    stacked = np.vstack([left_pial, right_pial, left_inflated, right_inflated])
    center = stacked.mean(axis=0, dtype=np.float64)
    shifted = stacked - center
    scale = float(np.abs(shifted).max())

    frontend_payload = {
        "sourceMesh": "fsaverage5",
        "pointsPerHemisphere": POINTS_PER_HEMISPHERE,
        "regions": REGIONS,
        "regionCounts": left["region_counts"],
        "left": {
            "pial": np.round((left_pial - center) / scale, 6).reshape(-1).tolist(),
            "inflated": np.round((left_inflated - center) / scale, 6).reshape(-1).tolist(),
        },
        "right": {
            "pial": np.round((right_pial - center) / scale, 6).reshape(-1).tolist(),
            "inflated": np.round((right_inflated - center) / scale, 6).reshape(-1).tolist(),
        },
    }
    write_json(args.frontend_output, frontend_payload)

    if args.backend_output is not None:
        backend_payload = {
            "sourceMesh": "fsaverage5",
            "pointsPerHemisphere": POINTS_PER_HEMISPHERE,
            "regions": REGIONS,
            "regionCounts": left["region_counts"],
            "left": {"indices": left["indices"].tolist()},
            "right": {"indices": right["indices"].tolist()},
        }
        write_json(args.backend_output, backend_payload)


def build_hemisphere_assets(pial_path: str, infl_path: str) -> dict[str, np.ndarray | list[int]]:
    pial_coords, _faces = surface.load_surf_mesh(pial_path)
    infl_coords, _infl_faces = surface.load_surf_mesh(infl_path)

    kmeans = KMeans(n_clusters=len(REGIONS), random_state=7, n_init=20)
    labels = kmeans.fit_predict(pial_coords)
    centroids = kmeans.cluster_centers_
    cluster_for_region = assign_clusters_to_regions(centroids)
    counts = [len(chunk) for chunk in np.array_split(np.arange(POINTS_PER_HEMISPHERE), len(REGIONS))]

    ordered_indices: list[int] = []
    for region, target_count in zip(REGIONS, counts, strict=True):
        cluster_index = cluster_for_region[region]
        region_indices = np.flatnonzero(labels == cluster_index)
        if len(region_indices) < target_count:
            raise RuntimeError(
                f"Cluster for region {region!r} only contains {len(region_indices)} points, "
                f"but {target_count} are required."
            )
        ordered = sort_cluster_indices(region_indices, pial_coords)
        sampled = evenly_sample(ordered, target_count)
        ordered_indices.extend(sampled.tolist())

    ordered_indices_array = np.asarray(ordered_indices, dtype=np.int32)
    return {
        "indices": ordered_indices_array,
        "pial": pial_coords[ordered_indices_array],
        "inflated": infl_coords[ordered_indices_array],
        "region_counts": counts,
    }


def assign_clusters_to_regions(centroids: np.ndarray) -> dict[str, int]:
    remaining = set(range(len(centroids)))
    mapping: dict[str, int] = {}

    frontal = max(remaining, key=lambda index: float(centroids[index, 1]))
    mapping["frontal"] = frontal
    remaining.remove(frontal)

    occipital = min(remaining, key=lambda index: float(centroids[index, 1]))
    mapping["occipital"] = occipital
    remaining.remove(occipital)

    temporal = min(remaining, key=lambda index: float(centroids[index, 2]))
    mapping["temporal"] = temporal
    remaining.remove(temporal)

    parietal = max(remaining, key=lambda index: float(centroids[index, 2]))
    mapping["parietal"] = parietal
    remaining.remove(parietal)

    limbic = min(remaining, key=lambda index: float(abs(centroids[index, 0])))
    mapping["limbic"] = limbic
    remaining.remove(limbic)

    mapping["motor"] = remaining.pop()
    return mapping


def sort_cluster_indices(indices: np.ndarray, coords: np.ndarray) -> np.ndarray:
    subset = coords[indices]
    order = np.lexsort((subset[:, 2], subset[:, 1], subset[:, 0]))
    return indices[order]


def evenly_sample(indices: np.ndarray, count: int) -> np.ndarray:
    positions = np.linspace(0, len(indices) - 1, count, dtype=int)
    return indices[positions]


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
