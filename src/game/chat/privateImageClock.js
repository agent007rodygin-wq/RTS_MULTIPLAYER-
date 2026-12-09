// Countdowns only refresh while an image was active in the last render. If its
// expiry crossed before effects run, schedule an immediate paint of the notice.
export function getPrivateImageRefreshDelay(expirations, renderedAt, now) {
    let next = Infinity;
    for (const end of expirations) {
        if (Number.isFinite(end) && end >= renderedAt) next = Math.min(next, end);
    }
    return next === Infinity ? null : Math.max(1, Math.min(3000, next - now + 1));
}
