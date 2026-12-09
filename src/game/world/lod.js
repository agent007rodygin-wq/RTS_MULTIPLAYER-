// Default three-tier Level-of-Detail rules for the world renderer.
// The distant animation setting can opt out of the sprite and production overlay limits.
//
// CLOSE  (zoom >= 0.9):  full fidelity — animated sprites, animated spinner,
//                        animated coin, timer text, HP bars, hover extras.
// MEDIUM (0.55..0.9):    static sprite frames, static spinner dot, static
//                        coin, timer text kept (>= 0.75 as before), cheap
//                        overlays only.
// FAR    (zoom < 0.55):  sprites only, no overlays (matches the existing
//                        < 0.55 gates), no tiny unreadable text.
//
// Default gameplay zoom is 1.0, so CLOSE behavior is unchanged for players.
// Passing a frozen timestamp (0) to the animated draw helpers renders frame 0
// — the "static image" path — without duplicating the draw code.

export const LOD_CLOSE_MIN_ZOOM = 0.9;
export const LOD_FAR_MAX_ZOOM = 0.55;

export function getEffectiveZoom(zoom) {
    if (typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0) {
        // If devicePixelRatio is < 1 (user zoomed out browser with Ctrl + Wheel),
        // scale zoom down accordingly so LOD adapts to the actual visual tile size on screen.
        return zoom * Math.min(1, window.devicePixelRatio);
    }
    return zoom;
}

export function lodTierFor(zoom) {
    const z = getEffectiveZoom(zoom);
    if (z >= LOD_CLOSE_MIN_ZOOM) return 'close';
    if (z >= LOD_FAR_MAX_ZOOM) return 'medium';
    return 'far';
}

export const LOD = {
    tier: lodTierFor,
    getEffectiveZoom,
    allowAnimations: (zoom, allowDistant = false) => allowDistant || lodTierFor(zoom) === 'close',
    allowSpinner: (zoom, allowDistant = false) => allowDistant || lodTierFor(zoom) !== 'far',
    allowSpinnerAnimated: (zoom) => lodTierFor(zoom) === 'close',
    allowTimerText: (zoom, allowDistant = false) => allowDistant || getEffectiveZoom(zoom) >= 0.75,
    allowCoinAnimated: (zoom) => lodTierFor(zoom) === 'close',
};
