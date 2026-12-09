// Orientation is stored in the building ID, using the existing building record.
export const AIRPORT_IDS = [7980051, 7980052, 7980053, 7980054] as const;
const pivots = [
    [577, 380.766], [577, 326.766], [577, 312.766], [577, 325.766],
] as const;

export function airportFootprint(id: number | string | undefined) {
    const turn = AIRPORT_IDS.findIndex(candidate => candidate === Number(id));
    if (turn < 0) return undefined;
    const [pivotX, pivotY] = pivots[turn];
    return {turn, width: turn % 2 ? 5 : 12, height: turn % 2 ? 12 : 5, pivotX, pivotY,
        tileWidth: 135.76450198781714};
}
