export type AnimationPreloadBuilding = {
    buildingId: number;
    x: number;
    y: number;
    workState?: string;
    workEndTime?: number;
};

function axisDistance(a: number, b: number, worldSize: number, wrapped: boolean): number {
    const distance = Math.abs(a - b);
    if (!wrapped || worldSize <= 0) return distance;
    const normalized = distance % worldSize;
    return Math.min(normalized, worldSize - normalized);
}

export function selectNearbyAnimationVariants<T extends AnimationPreloadBuilding>(
    buildings: readonly T[],
    center: { x: number; y: number },
    radius: number,
    worldWidth: number,
    worldHeight: number,
    wrapped: boolean,
): Map<string, T> {
    const nearest = new Map<string, { building: T; distance: number }>();
    for (const building of buildings) {
        const dx = axisDistance(building.x, center.x, worldWidth, wrapped);
        const dy = axisDistance(building.y, center.y, worldHeight, wrapped);
        if (dx > radius || dy > radius) continue;
        const working = building.workState === 'working' && Boolean(building.workEndTime);
        const key = `${building.buildingId}:${working ? 'work' : 'idle'}`;
        const distance = dx * dx + dy * dy;
        if (distance < (nearest.get(key)?.distance ?? Infinity)) nearest.set(key, { building, distance });
    }
    return new Map(Array.from(nearest.entries())
        .sort((a, b) => a[1].distance - b[1].distance)
        .map(([key, value]) => [key, value.building]));
}
