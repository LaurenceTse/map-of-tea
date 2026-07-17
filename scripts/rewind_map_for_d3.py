"""Rewind GeoJSON polygon rings for D3's spherical winding convention."""

from __future__ import annotations

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "public/data/china-provinces.json"


def signed_area(ring: list[list[float]]) -> float:
    return sum(
        ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1]
        for index in range(len(ring) - 1)
    ) / 2


def rewind_polygon(rings: list[list[list[float]]]) -> None:
    for index, ring in enumerate(rings):
        should_be_clockwise = index == 0
        is_clockwise = signed_area(ring) < 0
        if is_clockwise != should_be_clockwise:
            ring.reverse()


def main() -> None:
    data = json.loads(TARGET.read_text(encoding="utf-8"))
    for feature in data["features"]:
        geometry = feature["geometry"]
        if geometry["type"] == "Polygon":
            rewind_polygon(geometry["coordinates"])
        elif geometry["type"] == "MultiPolygon":
            for polygon in geometry["coordinates"]:
                rewind_polygon(polygon)
    TARGET.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"rewound {len(data['features'])} features for D3")


if __name__ == "__main__":
    main()
