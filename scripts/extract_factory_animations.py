#!/usr/bin/env python3
"""Slice Gnomograd factory animation spritesheets into working/idle WebP frames.

Source of truth: gnomograd.com client assets /game/assets/anim/<id>.json + .webp
(fetched via the translate.goog mirror; raws kept outside the repo). The client
manifests carry labels {work: <start>, wait: <start>} that split the frame grid
into the working and idle loops; fps is per manifest.

For every level group the script verifies that all member sheets are identical
(same md5); identical members share one output folder named after the first id,
matching the existing public/animation/<factory>/<folder>/{working,idle} layout
consumed by App.tsx group defs.

Run: python3 -I scripts/extract_factory_animations.py <spritesheet_dir>
"""
import hashlib
import json
import os
import sys

from PIL import Image

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# level groups per the game wiring: members share one folder named after the head id
GROUPS = {
    "steel_rolling_mill": [list(range(853, 858)), list(range(858, 863)),
                            list(range(863, 868)), list(range(868, 873)), [873]],
    "emerald_factory": [list(range(640, 645)), list(range(645, 650)),
                         list(range(650, 655)), list(range(655, 660)), [660]],
}
OUT_ROOT = os.path.join(REPO_ROOT, "public", "animation")
WEBP_QUALITY = 85


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as fh:
        h.update(fh.read())
    return h.hexdigest()


def slice_group(factory, head_id, member_ids, src_dir):
    json_path = os.path.join(src_dir, f"anim_{head_id}.json")
    sheet_path = os.path.join(src_dir, f"anim_{head_id}.webp")
    with open(json_path, encoding="utf-8") as fh:
        spec = json.load(fh)
    frames_n, cols = spec["frames"], spec["cols"]
    cell_w, cell_h, fps = spec["w"], spec["h"], spec["fps"]
    labels = spec.get("labels") or {}
    work_start = labels.get("work", 0)
    wait_start = labels.get("wait", frames_n)

    # verify every group member sheet is byte-identical to the head
    sheet_md5 = md5(sheet_path)
    differing = [mid for mid in member_ids if md5(os.path.join(src_dir, f"anim_{mid}.webp")) != sheet_md5]

    sheet = Image.open(sheet_path).convert("RGBA")
    rows = (frames_n + cols - 1) // cols
    if sheet.size != (cols * cell_w, rows * cell_h):
        raise SystemExit(f"{head_id}: sheet {sheet.size} != grid {cols}x{cell_w} x {rows}")

    out_dir = os.path.join(OUT_ROOT, factory, str(head_id))
    working_dir = os.path.join(out_dir, "working")
    idle_dir = os.path.join(out_dir, "idle")
    for d in (working_dir, idle_dir):
        os.makedirs(d, exist_ok=True)

    def save_cell(frame_idx, path):
        col, row = frame_idx % cols, frame_idx // cols
        cell = sheet.crop((col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h))
        cell.save(path, "WEBP", quality=WEBP_QUALITY, method=4)

    work_frames = list(range(work_start, min(wait_start, frames_n)))
    wait_frames = list(range(wait_start, frames_n))
    for n, fi in enumerate(work_frames):
        save_cell(fi, os.path.join(working_dir, f"{n + 1}.webp"))
    for n, fi in enumerate(wait_frames):
        save_cell(fi, os.path.join(idle_dir, f"{n + 1}.webp"))

    return {
        "headId": head_id,
        "memberIds": member_ids,
        "membersWithDifferentSheets": differing,
        "workingFrames": len(work_frames),
        "idleFrames": len(wait_frames),
        "fps": fps,
        "cell": f"{cell_w}x{cell_h}",
    }


def main(src_dir):
    manifest = {}
    for factory, groups in GROUPS.items():
        manifest[factory] = []
        for member_ids in groups:
            head_id = member_ids[0]
            info = slice_group(factory, head_id, member_ids, src_dir)
            manifest[factory].append(info)
            diff_note = "" if not info["membersWithDifferentSheets"] else f"  DIFFERING MEMBERS: {info['membersWithDifferentSheets']}"
            print(f"{factory}/{head_id}: work={info['workingFrames']} idle={info['idleFrames']} "
                  f"fps={info['fps']} cell={info['cell']} members={member_ids}{diff_note}")
    out_manifest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "factory_anim_manifest.json")
    with open(out_manifest, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False)
    print(f"manifest -> {out_manifest}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
