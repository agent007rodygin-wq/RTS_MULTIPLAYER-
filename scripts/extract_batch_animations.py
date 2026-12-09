#!/usr/bin/env python3
"""Slice Gnomograd factory/batch animation spritesheets into game frame assets.

Source of truth: gnomograd.com client assets /game/assets/anim/<id>.json + .webp
(fetched via the translate.goog mirror; raws kept outside the repo). Manifest
labels {work: <start>, wait: <start>} split the frame grid into the working and
idle loops; a manifest without labels is a single stateless loop (flat folder).

Group members with byte-identical sheets share one output folder named after
the head id, matching the public/animation/<factory>/<folder> layout consumed
by App.tsx group defs. Stale frames beyond the new counts are removed.

Run: python3 -I scripts/extract_batch_animations.py <spritesheet_dir>
"""
import hashlib
import json
import os
import sys

from PIL import Image

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_ROOT = os.path.join(REPO_ROOT, "public", "animation")
WEBP_QUALITY = 85

JOBS = {
    # Military facility: id 13, single stateless loop -> flat folder (no states)
    "military_factory": {
        "mode": "flat",
        "groups": [{"members": [13], "head": 13}],
    },
    # Petard factory: site series 307 + 619-639 (5-level groups)
    "petard_factory": {
        "mode": "states",
        "groups": [
            {"members": [307], "head": 307},
            {"members": list(range(619, 624)), "head": 619},
            {"members": list(range(624, 629)), "head": 624},
            {"members": list(range(629, 634)), "head": 629},
            {"members": list(range(634, 639)), "head": 634},
            {"members": [639], "head": 639},
        ],
    },
    # Sawmill: site anims exist only for these ids (393-399 missing on site)
    "sawmill": {
        "mode": "states",
        "groups": [{"members": [i], "head": i} for i in [55, 56, 391, 392, 453, 454, 468, 470, 471]],
    },
    # Enhanced lily pond: 577-597, our game folders 577/582/587/592/597
    "lily_pond": {
        "mode": "states",
        "groups": [
            {"members": list(range(577, 582)), "head": 577},
            {"members": list(range(582, 587)), "head": 582},
            {"members": list(range(587, 592)), "head": 587},
            {"members": list(range(592, 597)), "head": 592},
            {"members": [597], "head": 597},
        ],
    },
    # Coin factory: per-id sheets (cells differ per level)
    "coin_factory": {
        "mode": "states",
        "groups": [{"members": [i], "head": i} for i in list(range(430, 446)) + [469]],
    },
    # Monster academy: our upper-level ids 69966..70966 map to site ids 699..709
    "monster_academy": {
        "mode": "states",
        "groups": [
            {"members": list(range(689, 694)), "head": 689},
            {"members": list(range(694, 699)), "head": 694},
            {"members": list(range(699, 704)), "head": 699},
            {"members": list(range(704, 709)), "head": 704},
            {"members": [709], "head": 709},
        ],
    },
    # Mine: site splits our 668-677 group into 668 and 673 looks
    "mine": {
        "mode": "states",
        "groups": [
            {"members": list(range(668, 673)), "head": 668},
            {"members": list(range(673, 678)), "head": 673},
            {"members": list(range(678, 683)), "head": 678},
            {"members": list(range(683, 688)), "head": 683},
            {"members": [688], "head": 688},
        ],
    },
}


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as fh:
        h.update(fh.read())
    return h.hexdigest()


def label_ranges(spec):
    """Return {label: (start, end)} frame ranges from manifest labels."""
    frames_n = spec["frames"]
    labels = spec.get("labels") or {}
    if not labels:
        return {}
    starts = sorted(labels.values())
    ranges = {}
    for name, start in labels.items():
        end = next((s for s in starts if s > start), frames_n)
        ranges[name] = (start, end)
    return ranges


def clear_dir(path):
    if os.path.isdir(path):
        for f in os.listdir(path):
            if f.endswith(".webp"):
                os.remove(os.path.join(path, f))


def process_group(factory, mode, group, src_dir):
    head = group["head"]
    json_path = os.path.join(src_dir, f"anim_{head}.json")
    sheet_path = os.path.join(src_dir, f"anim_{head}.webp")
    with open(json_path, encoding="utf-8") as fh:
        spec = json.load(fh)
    frames_n, cols = spec["frames"], spec["cols"]
    cell_w, cell_h, fps = spec["w"], spec["h"], spec["fps"]

    sheet_md5 = md5(sheet_path)
    differing = [m for m in group["members"] if m != head and md5(os.path.join(src_dir, f"anim_{m}.webp")) != sheet_md5]

    sheet = Image.open(sheet_path).convert("RGBA")
    rows = (frames_n + cols - 1) // cols
    if sheet.size != (cols * cell_w, rows * cell_h):
        raise SystemExit(f"{head}: sheet {sheet.size} != grid {cols}x{cell_w} x {rows}")

    ranges = label_ranges(spec)
    out_base = os.path.join(OUT_ROOT, factory, str(head))
    os.makedirs(out_base, exist_ok=True)

    if mode == "flat" or not ranges:
        out_dir = out_base if mode == "flat" else os.path.join(out_base, "loop")
        clear_dir(out_dir) if mode == "flat" else os.makedirs(out_dir, exist_ok=True)
        for n in range(frames_n):
            col, row = n % cols, n // cols
            cell = sheet.crop((col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h))
            cell.save(os.path.join(out_dir, f"{n + 1}.webp"), "WEBP", quality=WEBP_QUALITY, method=4)
        return {"head": head, "frames": frames_n, "fps": fps, "cell": f"{cell_w}x{cell_h}",
                "members": group["members"], "differing": differing, "layout": "flat"}

    work = ranges.get("work", (0, frames_n))
    wait = ranges.get("wait", (frames_n, frames_n))
    working_dir = os.path.join(out_base, "working")
    idle_dir = os.path.join(out_base, "idle")
    for d in (working_dir, idle_dir):
        os.makedirs(d, exist_ok=True)
        clear_dir(d)

    def save_range(rng, target_dir):
        for n, fi in enumerate(range(rng[0], rng[1])):
            col, row = fi % cols, fi // cols
            cell = sheet.crop((col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h))
            cell.save(os.path.join(target_dir, f"{n + 1}.webp"), "WEBP", quality=WEBP_QUALITY, method=4)

    save_range(work, working_dir)
    save_range(wait, idle_dir)
    return {"head": head, "workingFrames": work[1] - work[0], "idleFrames": wait[1] - wait[0],
            "fps": fps, "cell": f"{cell_w}x{cell_h}", "members": group["members"],
            "differing": differing, "layout": "states"}


def main(src_dir):
    manifest = {}
    for factory, job in JOBS.items():
        manifest[factory] = []
        for group in job["groups"]:
            info = process_group(factory, job["mode"], group, src_dir)
            manifest[factory].append(info)
            diff_note = "" if not info["differing"] else f"  DIFFERING: {info['differing']}"
            if info["layout"] == "flat":
                print(f"{factory}/{info['head']}: flat {info['frames']} frames @ {info['fps']}fps "
                      f"cell={info['cell']} members={info['members']}{diff_note}")
            else:
                print(f"{factory}/{info['head']}: work={info['workingFrames']} idle={info['idleFrames']} "
                      f"@ {info['fps']}fps cell={info['cell']} members={info['members']}{diff_note}")
    out_manifest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "batch_anim_manifest.json")
    with open(out_manifest, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False)
    print(f"manifest -> {out_manifest}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
