// Terrain is painted first. Boats and scenery then share the same depth order.
// Bridge occlusion is handled by the boat sprite's bridge mask, not a global
// bridge layer that would incorrectly cover nearby buildings and mortars.
export function boatDrawThreshold(groundLayer, entityDepth) {
    if (groundLayer < 2) return -Infinity;
    return entityDepth;
}
