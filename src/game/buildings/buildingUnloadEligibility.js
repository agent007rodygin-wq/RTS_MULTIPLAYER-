export function isStatueBuilding(info) {
    return info?.category === 'Статуи' || /статуя/i.test(info?.name || '');
}

export function isBuildingStorable(info) {
    return ['Подарки', 'Буквы'].includes(info?.category) || isStatueBuilding(info);
}

/** Existing inventory stores a count, so active work/damage cannot be discarded. */
export function getBuildingUnloadBlockReason(building, info, now = Date.now()) {
    if (!building || !isBuildingStorable(info)) return 'Сгружать можно только подарки, буквы и статуи.';
    if (building.isConstructing || building.isUpgrading || building.isDestroying ||
        ['working','producing','ready'].includes(building.workState) || building.isProducing ||
        ['constructionEndTime','upgradeEndTime','productionEndTime','workEndTime','destructionExpiresAt'].some(key => Number(building[key]) > now))
        return 'Дождитесь завершения работы, строительства или разрушения.';
    const hp = Number(building.hp ?? info.stats?.durability);
    const maxHp = Number(building.maxHp ?? info.stats?.durability);
    if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || hp <= 0 || hp < maxHp) return 'Сначала полностью почините объект.';
    return null;
}
