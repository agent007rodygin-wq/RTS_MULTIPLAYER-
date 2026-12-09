// Ground footprints measured in source pixels. The front point is the corner
// that meets the two adjoining tiles, excluding decorative snow and roofs.
type CastleFootprint = readonly [width: number, frontX: number, bottomInset: number];

const iceFootprints: readonly CastleFootprint[] = [
    // The southern base sits closer to the center of the assembled palace.
    [206, 103, 10], [206, 114, 10], [206, 114, 10], [206, 114, 10],
    [206, 116, 1], [206, 116, 1], [206, 116, 1], [206, 115, 1],
    [210, 104, 2], [210, 104, 2], [210, 104, 1], [210, 104, 2],
    [206, 101, 1], [206, 101, 1], [206, 101, 1], [206, 101, 1],
];

const sandFootprints: readonly CastleFootprint[] = [
    [174, 88, 1], [174, 88, 2], [174, 88, 1], [232, 133, 1],
    [158, 82, 1], [176, 84, 1], [176, 84, 1], [226, 118, 1],
    [175, 88, 1], [175, 88, 2], [175, 88, 2], [234, 118, 1],
    [162, 73, 2], [176, 105, 2], [178, 107, 2], [226, 119, 1],
];

export function getCastleSpriteAlignment(buildingId: number | string): CastleFootprint | undefined {
    const id = Number(buildingId);
    if (id % 100 !== 1) return undefined;
    const sprite = Math.floor(id / 100);
    return iceFootprints[sprite - 710] ?? sandFootprints[sprite - 795];
}
