import { getGardenBedBaseStage, getNextGardenBedStage } from './gardenBedLogic';

export const GARDEN_SKILL_COSTS = { master: 100000, help: 250000, defense: 100000 } as const;
export type GardenSkill = keyof typeof GARDEN_SKILL_COSTS;
export type GardenAction = 'start' | 'prepare' | 'help' | 'collect' | 'steal';
export const FINAL_GARDEN_STAGES = new Set([73,80,87,94,107,112,249,259,285,295,318,323,405,409,627,635]);

// The chances previously used to enter each super branch now apply at the final harvest.
const SUPER_BRANCHES: Record<number, readonly [number, number]> = {
    73: [77, .20], 87: [89, .013], 107: [109, .013], 249: [251, .013],
    285: [286, .013], 318: [320, .013], 405: [401, .20], 627: [628, .45],
};

export function isSupportedGarden(id: number) {
    return getGardenBedBaseStage(id) !== null &&
        (FINAL_GARDEN_STAGES.has(id) || getNextGardenBedStage(id) !== null || id === 79);
}

export function finalHarvestStage(id: number, roll: number): number | null {
    const branch = SUPER_BRANCHES[id];
    return branch && roll < branch[1] ? branch[0] : null;
}
