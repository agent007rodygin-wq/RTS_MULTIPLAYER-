#!/usr/bin/env python3
"""Estimate decoded RGBA pixel cost for a read-only browser asset inventory."""

import json
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote

from PIL import Image


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: analyze-requested-images.py /tmp/asset-urls.json")
    urls = json.loads(Path(sys.argv[1]).read_text())
    root = Path(__file__).resolve().parents[2] / "public"
    groups = defaultdict(lambda: {"count": 0, "pixels": 0, "disk_bytes": 0})
    largest = []
    missing = []
    for url in urls:
        relative = unquote(url).lstrip("/")
        path = root / relative
        if not path.is_file():
            missing.append(url)
            continue
        try:
            with Image.open(path) as image:
                width, height = image.size
        except Exception:
            missing.append(url)
            continue
        pixels = width * height
        category = relative.split("/", 2)
        category = "/".join(category[:2]) if category[0] == "animation" else category[0]
        group = groups[category]
        group["count"] += 1
        group["pixels"] += pixels
        group["disk_bytes"] += path.stat().st_size
        largest.append({"url": url, "width": width, "height": height, "pixels": pixels})
    print(json.dumps({
        "requested": len(urls),
        "found": len(urls) - len(missing),
        "missing": missing[:30],
        "groups": [{"category": name, **data, "rgba_mib": round(data["pixels"] * 4 / 1048576, 2)}
                   for name, data in sorted(groups.items(), key=lambda item: -item[1]["pixels"])],
        "largest": sorted(largest, key=lambda item: -item["pixels"])[:30],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
