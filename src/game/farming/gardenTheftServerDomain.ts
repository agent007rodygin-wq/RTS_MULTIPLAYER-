import { buildings } from '../../../data/buildings';
export { getGardenBedBaseStage, getNextGardenBedStage } from './gardenBedLogic';
export { GARDEN_SKILL_COSTS, FINAL_GARDEN_STAGES, isSupportedGarden, finalHarvestStage } from './gardenTheft';
export { calculateBuildingBaseGoldYield, calculateNextCropBuildingId, getWatchtowerTaxLimit, isProductiveBuilding, isWatchtowerId } from '../economy/productionCollectLogic';
export { getEffectiveBuildingWorkTimeSeconds } from '../research/scienceResearchLogic';

const definitions = new Map(buildings.map(building => [building.id, building]));
export const gardenDefinition = (id: number) => definitions.get(id);
