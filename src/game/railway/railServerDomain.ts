import { buildings } from '../../../data/buildings';
export { planRailTrip } from './railRoute.js';
export { arriveAtRailStop } from './railTrip.js';
export const RAILWAY_TILE_MS = 750;
export { buildRailTiles, fixedRailPorts } from './railWorld.js';

const catalog = new Map(buildings
    .filter(({ category, stats }) => category === 'Заводы' && stats.workTimeSeconds && stats.produces?.length)
    .map(({ id, name, stats }) => [id, {
        name,
        produces: stats.produces,
        sometimesProduces: stats.sometimesProduces ?? [],
        consumes: stats.consumes ?? [],
        durationMs: (stats.workTimeSeconds ?? 0) * 1000,
    }]));

export function findRailwayProduction(buildingId: number) {
    return catalog.get(buildingId);
}

type RailwayRecipe = NonNullable<ReturnType<typeof findRailwayProduction>>;

export function rollRailwayProduction(recipe: RailwayRecipe) {
    const cargo: Record<number, number> = {};
    for (const {id,amount} of recipe.produces ?? []) cargo[id] = (cargo[id] ?? 0) + (amount ?? 0);
    for (const {id,amount,chance} of recipe.sometimesProduces) {
        if (Math.random() * 100 < (chance ?? 0)) cargo[id] = (cargo[id] ?? 0) + (amount || 1);
    }
    return cargo;
}
