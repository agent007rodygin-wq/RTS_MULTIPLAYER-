/** @param {any} building @param {{isMine: boolean, hasThievesDen: boolean, helpSkill: boolean, masterSkill: boolean, supportedGarden: boolean, finalStage: boolean}} options @returns {'prepare' | 'help' | null} */
export function getGardenWorkerAction(building, { isMine, hasThievesDen, helpSkill, masterSkill, supportedGarden, finalStage }) {
    if (!building || isMine || !hasThievesDen || !supportedGarden ||
        building.isConstructing || building.isDestroying || (building.hp ?? 1) <= 0 ||
        building.workState === 'working' || building.workState === 'finished' ||
        building.gardenHarvestPhase === 'resetting') return null;

    return finalStage
        ? (masterSkill ? 'prepare' : null)
        : (helpSkill ? 'help' : null);
}
