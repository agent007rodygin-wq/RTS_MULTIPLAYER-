/**
 * Detects whether a building record's `data` JSON still holds a 100%-healthy
 * snapshot (`hp === maxHp`) from an older progression stage (`data.buildingId`)
 * after top-level `buildingId` already advanced (e.g. via server `batch-collect`).
 *
 * When a partial `updateDoc` reads a stale metadata cache entry and re-saves old
 * `data.json`, top-level `buildingId` stays on the higher stage while `hp` and
 * `maxHp` remain equal to the previous stage's full durability, making an
 * undamaged upgraded building/pond/bed appear injured.
 *
 * Preserves legitimate damage (`hp < maxHp`) and pending destruction states.
 */
export function hasStaleStageHealthSnapshot(record, extraData, terminalState) {
    if (!record || !extraData || typeof extraData !== 'object') return false;

    const topBuildingId = Number(record.buildingId);
    const dataBuildingId = Number(extraData.buildingId);
    if (!Number.isFinite(topBuildingId) || topBuildingId <= 0) return false;
    if (!Number.isFinite(dataBuildingId) || dataBuildingId <= 0) return false;
    if (dataBuildingId === topBuildingId) return false;

    const hp = extraData.hp;
    const maxHp = extraData.maxHp;
    if (typeof hp !== 'number' || typeof maxHp !== 'number') return false;
    if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0 || hp !== maxHp) {
        return false;
    }

    const source = terminalState || extraData;
    const isTerminal = Boolean(
        record.isDestroying ||
        source.isDestroying ||
        record.destructionEndTime ||
        source.destructionEndTime ||
        Number(record.pendingDamage) > 0 ||
        Number(source.pendingDamage) > 0
    );
    return !isTerminal;
}

/**
 * Strips stale previous-stage `hp`/`maxHp` from raw `data.json` so subsequent
 * partial updates do not keep re-persisting the old stage's health snapshot.
 */
export function sanitizeStaleStageHealthInRawJson(record, rawJson, terminalState) {
    if (!hasStaleStageHealthSnapshot(record, rawJson, terminalState)) {
        return rawJson;
    }
    const nextRaw = { ...rawJson, buildingId: String(record.buildingId) };
    delete nextRaw.hp;
    delete nextRaw.maxHp;
    return nextRaw;
}
