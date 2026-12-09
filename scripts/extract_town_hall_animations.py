#!/usr/bin/env python3
"""Slice Gnomograd town hall animation spritesheets into per-frame WebP assets.

Source of truth: gnomograd.com client assets /game/assets/anim/<id>.json + .webp
(fetched via translate.goog mirror on 2026-11-14, stored outside the repo in a
scratch dir). Static reference images: public/buildings/TawnHall/<id>.webp.

For every town hall level id the script:
  1. reads the grid spritesheet manifest (frames, cols, cell w/h, fps),
  2. slices every frame cell,
  3. aligns the static TawnHall image inside the frame cell (coarse-to-fine
     alpha-mask correlation) to find (dx, dy) offsets,
  4. writes public/animation/town_hall/<id>/<n>.webp frames,
  5. emits a manifest JSON consumed to generate townHallAnimations.ts.

Run: python3 -I scripts/extract_town_hall_animations.py <spritesheet_dir>
"""
import json
import os
import sys

from PIL import Image

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWN_HALL_IDS = [
    301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354,
    355, 360, 361, 371, 381, 413, 414, 452, 726, 752,
]
OUT_ROOT = os.path.join(REPO_ROOT, "public", "animation", "town_hall")
STATIC_ROOT = os.path.join(REPO_ROOT, "public", "buildings", "TawnHall")
WEBP_QUALITY = 85


def alpha_mask(im, step):
    """Downsampled alpha channel as list of rows (0..255)."""
    small = im.resize((max(1, im.width // step), max(1, im.height // step)))
    return list(small.getchannel("A").getdata()), small.width, small.height


def mask_diff(a, aw, ah, b, bw, bh, dx, dy):
    """Sum of abs alpha difference of mask b placed into mask a at (dx, dy).

    Pixels outside overlap count as full mismatch so the search prefers
    maximal overlap with aligned building silhouettes.
    """
    total = 0
    for y in range(bh):
        ay = y + dy
        if ay < 0 or ay >= ah:
            # whole row outside -> count it fully
            total += sum(b[y * bw:(y + 1) * bw])
            continue
        row_a = a[ay * aw:(ay + 1) * aw]
        row_b = b[y * bw:(y + 1) * bw]
        for x in range(bw):
            ax = x + dx
            va = row_a[ax] if 0 <= ax < aw else 0
            total += abs(va - row_b[x])
    # rows of a not covered by b (building body missing from frame cell)
    for y in range(ah):
        by = y - dy
        if by < 0 or by >= bh:
            total += sum(a[y * aw:(y + 1) * aw])
    return total


def find_offset(static, frame):
    """Return (dx, dy): position of the static image inside the frame cell."""
    coarse_step = 4
    a, aw, ah = alpha_mask(static, coarse_step)
    b, bw, bh = alpha_mask(frame, coarse_step)
    max_dx = (frame.width - static.width) // coarse_step
    max_dy = (frame.height - static.height) // coarse_step
    best = None
    for ddy in range(0, max_dy + 1):
        for ddx in range(0, max_dx + 1):
            d = mask_diff(a, aw, ah, b, bw, bh, -ddx, -ddy)
            if best is None or d < best[0]:
                best = (d, ddx, ddy)
    _, cdx, cdy = best
    # refine at full resolution around the coarse winner
    fine_best = None
    base_dx, base_dy = cdx * coarse_step, cdy * coarse_step
    fa = list(static.getchannel("A").getdata())
    fb = list(frame.getchannel("A").getdata())
    for ddy in range(max(0, base_dy - coarse_step), min(frame.height - static.height, base_dy + coarse_step) + 1):
        for ddx in range(max(0, base_dx - coarse_step), min(frame.width - static.width, base_dx + coarse_step) + 1):
            d = mask_diff(fa, static.width, static.height, fb, frame.width, frame.height, -ddx, -ddy)
            if fine_best is None or d < fine_best[0]:
                fine_best = (d, ddx, ddy)
    return fine_best[1], fine_best[2]


def main(src_dir):
    manifest = {}
    for th_id in TOWN_HALL_IDS:
        json_path = os.path.join(src_dir, f"anim_{th_id}.json")
        sheet_path = os.path.join(src_dir, f"anim_{th_id}.webp")
        static_path = os.path.join(STATIC_ROOT, f"{th_id}.webp")
        with open(json_path, encoding="utf-8") as fh:
            spec = json.load(fh)
        frames_n, cols = spec["frames"], spec["cols"]
        cell_w, cell_h, fps = spec["w"], spec["h"], spec["fps"]
        sheet = Image.open(sheet_path).convert("RGBA")
        static = Image.open(static_path).convert("RGBA")
        if sheet.size != (cols * cell_w, ((frames_n + cols - 1) // cols) * cell_h):
            raise SystemExit(f"{th_id}: sheet {sheet.size} does not match grid {cols}x{cell_w}")
        first = sheet.crop((0, 0, cell_w, cell_h))
        dx, dy = find_offset(static, first)
        out_dir = os.path.join(OUT_ROOT, str(th_id))
        os.makedirs(out_dir, exist_ok=True)
        for n in range(frames_n):
            col, row = n % cols, n // cols
            frame = sheet.crop((col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h))
            frame.save(os.path.join(out_dir, f"{n + 1}.webp"), "WEBP", quality=WEBP_QUALITY, method=4)
        manifest[str(th_id)] = {
            "frameCount": frames_n,
            "fps": fps,
            "frameWidth": cell_w,
            "frameHeight": cell_h,
            "offsetX": dx,
            "offsetY": dy,
            "staticWidth": static.width,
            "staticHeight": static.height,
        }
        print(f"{th_id}: {frames_n} frames {cell_w}x{cell_h} @ {fps}fps, static {static.width}x{static.height} at dx={dx} dy={dy}")
    out_manifest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "town_hall_anim_manifest.json")
    with open(out_manifest, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False)
    print(f"manifest -> {out_manifest}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
