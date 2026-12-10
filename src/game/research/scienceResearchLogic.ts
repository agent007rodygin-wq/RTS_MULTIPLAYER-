/**
 * Science Center Research System
 */

export const SCIENCE_CENTER_BUILDING_IDS = new Set<number>([
    7980002, // Научный центр 1
    7980015, // Научный центр 2
    7980016, // Научный центр 3
]);

export function isScienceCenterBuilding(buildingId: number | string | null | undefined): boolean {
    if (!buildingId) return false;
    return SCIENCE_CENTER_BUILDING_IDS.has(Number(buildingId));
}

// Atomic bomb bed IDs: 600, 617..627, 636
export const ATOMIC_BOMB_BED_IDS = new Set<number>([
    600, 617, 618, 636, 620, 621, 622, 623, 624, 625, 626, 627,
]);

// Super atomic bomb bed IDs: 628..635
export const SUPER_ATOMIC_BOMB_BED_IDS = new Set<number>([
    628, 629, 630, 631, 632, 633, 634, 635,
]);

export function isAtomicBombBuilding(
    buildingId: number | string | null | undefined,
    buildingName?: string
): boolean {
    if (buildingId) {
        const bid = Number(buildingId);
        if (ATOMIC_BOMB_BED_IDS.has(bid) || SUPER_ATOMIC_BOMB_BED_IDS.has(bid)) {
            return true;
        }
    }
    if (buildingName) {
        const lower = buildingName.toLowerCase();
        if (lower.includes('атомная бомба') || lower.includes('супер атомная бомба') || lower.includes('суператомная бомба')) {
            return true;
        }
    }
    return false;
}

export type RoadWorkerMode = 'free' | 'right' | 'left' | 'straight' | 'off';

export interface ScienceResearchDef {
    id: string;
    title: string;
    description: string;
    category: 'military' | 'economy' | 'production';
    costGold: number;
    costRubies?: number;
    icon: string;
    badgeText?: string;
    requiredResearchId?: string;
    requiredResearchTitle?: string;
    subGroup?: string;
}

export const SCIENCE_RESEARCH_DEFINITIONS: ScienceResearchDef[] = [
    {
        id: 'nuclear_bomb_speed',
        title: 'Ускорение ядерной бомбы',
        description: 'Атомная бомба и супер атомная бомба работают на 5% быстрее (время созревания сокращено на 5%).',
        category: 'military',
        costGold: 1000000,
        icon: '☢️',
        badgeText: 'Скорость +5%',
    },
    {
        id: 'road_worker_arrow',
        title: 'Дорожный сборщик',
        description: 'При сборе монет или урожая со здания у дороги запускает стрелу-сборщика, которая бежит по дороге и автоматически собирает готовую продукцию с соседних построек.',
        category: 'economy',
        costGold: 100000,
        icon: '🏹',
        badgeText: 'Автосбор',
        subGroup: 'road_worker',
    },
    {
        id: 'road_worker_dir_right',
        title: 'Стрела: Только вправо',
        description: 'Умение дорожной стрелы: стрела движется строго вправо вдоль ряда дороги, собирая все здания в одном ряду в правом направлении.',
        category: 'economy',
        costGold: 75000,
        icon: '➡️',
        badgeText: 'Умение ➡️',
        requiredResearchId: 'road_worker_arrow',
        requiredResearchTitle: 'Дорожный сборщик',
        subGroup: 'road_worker',
    },
    {
        id: 'road_worker_dir_left',
        title: 'Стрела: Только влево',
        description: 'Умение дорожной стрелы: стрела движется строго влево вдоль ряда дороги, собирая все здания в одном ряду в левом направлении.',
        category: 'economy',
        costGold: 75000,
        icon: '⬅️',
        badgeText: 'Умение ⬅️',
        requiredResearchId: 'road_worker_arrow',
        requiredResearchTitle: 'Дорожный сборщик',
        subGroup: 'road_worker',
    },
    {
        id: 'road_worker_dir_straight',
        title: 'Стрела: По прямой линии',
        description: 'Умение дорожной стрелы: стрела движется строго по прямой линии дороги, не сворачивая на перекрёстках и собирая урожай вдоль улицы.',
        category: 'economy',
        costGold: 75000,
        icon: '↕️',
        badgeText: 'Умение ↕️',
        requiredResearchId: 'road_worker_arrow',
        requiredResearchTitle: 'Дорожный сборщик',
        subGroup: 'road_worker',
    },
    {
        id: 'garden_area_harvest',
        title: 'Массовый сбор 3×3',
        description: 'При сборе готовой грядки автоматически собирает все созревшие грядки в квадрате 3×3 вокруг неё.',
        category: 'economy',
        costGold: 250000,
        icon: '🌾',
        badgeText: 'Область 3×3',
        subGroup: 'garden_fast',
    },
    {
        id: 'garden_auto_replant',
        title: 'Авто-посев грядок',
        description: 'После сбора урожая грядка автоматически запускается на новый цикл созревания, если хватает свободных рабочих.',
        category: 'economy',
        costGold: 500000,
        icon: '🌱',
        badgeText: 'Авто-посев',
        requiredResearchId: 'garden_area_harvest',
        requiredResearchTitle: 'Массовый сбор 3×3',
        subGroup: 'garden_fast',
    },
    {
        id: 'garden_brush_harvest',
        title: 'Сбор кистью',
        description: 'Открывает кнопку «Сбор кистью» (и горячую клавишу), позволяющую собирать урожай, монеты и ресурсы проведением курсора по грядкам и зданиям.',
        category: 'economy',
        costGold: 350000,
        icon: '🖌️',
        badgeText: 'Сбор кистью',
        subGroup: 'garden_fast',
    },
];

export function getUnlockedRoadWorkerModes(
    researches: string[] | Set<string> | Record<string, any> | null | undefined
): RoadWorkerMode[] {
    const set = normalizeResearchesSet(researches);
    if (!set.has('road_worker_arrow')) return [];
    const modes: RoadWorkerMode[] = ['free'];
    if (set.has('road_worker_dir_right')) modes.push('right');
    if (set.has('road_worker_dir_left')) modes.push('left');
    if (set.has('road_worker_dir_straight')) modes.push('straight');
    modes.push('off');
    return modes;
}

/**
 * Normalizes researches list/set/record into a Set<string> of research IDs.
 */
export function normalizeResearchesSet(
    researches: string[] | Set<string> | Record<string, any> | null | undefined
): Set<string> {
    const set = new Set<string>();
    if (!researches) return set;
    if (researches instanceof Set) {
        researches.forEach(id => set.add(id));
    } else if (Array.isArray(researches)) {
        researches.forEach(id => {
            if (typeof id === 'string') set.add(id);
        });
    } else if (typeof researches === 'object') {
        Object.entries(researches).forEach(([key, val]) => {
            if (val) set.add(key);
        });
    }
    return set;
}

/**
 * Checks whether a given research is unlocked.
 */
export function hasScienceResearch(
    researchId: string,
    researches: string[] | Set<string> | Record<string, any> | null | undefined
): boolean {
    return normalizeResearchesSet(researches).has(researchId);
}

/**
 * Returns effective work time in seconds for a building, taking into account player researches
 * and production boost perks (such as Ancient Obelisk - speeds up production of all buildings by 5%).
 */
export function getEffectiveBuildingWorkTimeSeconds(
    buildingId: number | string | null | undefined,
    baseWorkTimeSeconds: number | undefined,
    researches: string[] | Set<string> | Record<string, any> | null | undefined,
    buildingName?: string,
    hasProductionObelisk?: boolean | number
): number {
    const base = Number(baseWorkTimeSeconds) || 0;
    if (base <= 0) return 0;

    let multiplier = 1.0;
    if (isAtomicBombBuilding(buildingId, buildingName) && hasScienceResearch('nuclear_bomb_speed', researches)) {
        multiplier *= 0.95; // 5% faster: 800s -> 760s, 900s -> 855s
    }

    if (hasProductionObelisk) {
        const count = typeof hasProductionObelisk === 'number' ? hasProductionObelisk : 1;
        if (count > 0) {
            multiplier *= Math.pow(0.95, count);
        }
    }

    // Royal household production privilege: one percent faster.
    // The caller passes a negative count only for the royal multiplier.
    if (typeof hasProductionObelisk === 'number' && hasProductionObelisk < 0) {
        multiplier *= 0.99;
    }

    return Math.max(1, Math.round(base * multiplier));
}
