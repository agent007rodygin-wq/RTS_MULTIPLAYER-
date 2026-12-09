// The exported walk frames travel 120 × 60 pixels toward the shared idle pose.
// The midpoint of the idle boots is the ground anchor on the sprite canvas.
export function getSantaSpriteOrigin(tileX, tileY, halfTileWidth, halfTileHeight, scale, direction, progress) {
    const x = tileX - 215 * scale;
    const y = tileY - 241 * scale;
    if (!direction) return { x, y };

    const remaining = 1 - progress;
    return {
        x: x - (direction.dx - direction.dy) * (halfTileWidth - 120 * scale) * remaining,
        y: y - (direction.dx + direction.dy) * (halfTileHeight - 60 * scale) * remaining,
    };
}
