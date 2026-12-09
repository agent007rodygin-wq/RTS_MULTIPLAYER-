"""Pack the Blender renders into two lossless WebP atlases (requires Pillow)."""
from pathlib import Path
import sys

from PIL import Image

frames, destination = map(Path, sys.argv[1:])
destination.mkdir(parents=True, exist_ok=True)
width, height, columns = 64, 96, 24
for clip, frame_count in (('idle', 180), ('walk', 60)):
    rows = (4 * frame_count + columns - 1) // columns
    atlas = Image.new('RGBA', (columns * width, rows * height))
    for direction in range(4):
        for frame in range(frame_count):
            index = direction * frame_count + frame
            with Image.open(frames / f'{clip}-{direction}-{frame:03}.png') as sprite:
                assert sprite.size == (width, height)
                atlas.paste(sprite, (index % columns * width, index // columns * height))
    atlas.save(destination / f'{clip}.webp', lossless=True, method=6)
