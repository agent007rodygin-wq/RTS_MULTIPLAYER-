const MOTION_FIELDS = new Set(['x', 'y', 'zoneId', 'lastMoveTime', 'direction', 'updated']);

// Only visual movement may bypass the full world reconciliation. Health, attack,
// ownership, timers and construction still use the authoritative merge path.
export function isPureMonsterMotionChange(before, after) {
    if (!before || !after || String(before.id) !== String(after.id) ||
        Number(before.buildingId) !== Number(after.buildingId)) return false;
    if ((before.hp ?? 1) <= 0 || (after.hp ?? 1) <= 0 ||
        before.isDestroying || after.isDestroying ||
        before.isConstructing || after.isConstructing ||
        before.workState === 'working' || after.workState === 'working') return false;
    let moved = false;
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (MOTION_FIELDS.has(key)) {
            if (key !== 'updated' && before[key] !== after[key]) moved = true;
        } else if (before[key] !== after[key]) {
            return false;
        }
    }
    return moved;
}
