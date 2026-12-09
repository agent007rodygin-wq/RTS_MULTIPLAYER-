/**
 * Add the derived zone key to a PocketBase write payload.
 * dropped_items stores zoneId only inside its JSON data; the other map
 * collections have a top-level zoneId column as well.
 */
export function addZoneWriteFields(collectionName, result, docData, zoneSize) {
    if (!['buildings', 'map_resources', 'dropped_items'].includes(collectionName)) return result;

    const x = Number(result.x !== undefined ? result.x : docData?.x);
    const y = Number(result.y !== undefined ? result.y : docData?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return result;

    const zoneId = `${Math.floor(x / zoneSize)}_${Math.floor(y / zoneSize)}`;
    result.data ||= {};
    result.data.zoneId = zoneId;
    if (collectionName === 'dropped_items') delete result.zoneId;
    else result.zoneId = zoneId;
    return result;
}
