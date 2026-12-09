import { WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES, ZONES_X, ZONES_Y, ZONE_SIZE } from '../../world.js';

// Arcade machine timer constants:
// Appears once every 20 minutes for a duration of 10 minutes. Exactly 1 on the whole map.
export const ARCADE_CYCLE_MS = 20 * 60 * 1000; // 20 minutes total cycle
export const ARCADE_ACTIVE_MS = 10 * 60 * 1000; // 10 minutes active window

export interface ArcadeMachineState {
    cycleIndex: number;
    isActive: boolean;
    remainingActiveMs: number;
    nextSpawnInMs: number;
    x: number;
    y: number;
    sectorX: number;
    sectorY: number;
    approxX: number;
    approxY: number;
}

export interface TetrisModeConfig {
    id: 'single' | 'duel' | 'trio' | 'squad' | 'pentagon';
    name: string;
    description: string;
    playersCount: number;
    rewardGold: number;
    icon: string;
}

export const TETRIS_MODES: TetrisModeConfig[] = [
    {
        id: 'single',
        name: 'Одиночная игра',
        description: 'Классический тетрис в одиночку. Награда за завершение игры.',
        playersCount: 1,
        rewardGold: 200,
        icon: '👤'
    },
    {
        id: 'duel',
        name: 'Турнир 1 на 1',
        description: 'Битва двух игроков. Кто наберёт больше очков — забирает приз!',
        playersCount: 2,
        rewardGold: 300,
        icon: '⚔️'
    },
    {
        id: 'trio',
        name: 'Турнир на 3 игрока',
        description: 'Состязание троих мастеров тетриса. Выигрывает лучший счёт!',
        playersCount: 3,
        rewardGold: 400,
        icon: '👥'
    },
    {
        id: 'squad',
        name: 'Турнир на 4 игрока',
        description: 'Напряжённый турнир четырёх игроков за крупную награду!',
        playersCount: 4,
        rewardGold: 500,
        icon: '🔥'
    },
    {
        id: 'pentagon',
        name: 'Турнир на 5 игроков',
        description: 'Гранд-турнир на 5 игроков. Чемпион получает максимальный куш!',
        playersCount: 5,
        rewardGold: 600,
        icon: '👑'
    }
];

/**
 * Deterministic PRNG based on linear congruential generator for a specific cycle.
 * Guarantees every client across the world sees the exact same arcade position.
 */
function getPseudoRandom(seed: number) {
    let s = (Math.abs(seed) * 9301 + 49297) % 233280;
    return () => {
        s = (s * 9301 + 49297) % 233280;
        return s / 233280;
    };
}

/**
 * Calculates current arcade machine active status, timer and deterministic map location.
 */
export function getArcadeMachineState(now: number = Date.now()): ArcadeMachineState {
    const cycleIndex = Math.floor(now / ARCADE_CYCLE_MS);
    const cycleElapsed = now - (cycleIndex * ARCADE_CYCLE_MS);
    const isActive = cycleElapsed < ARCADE_ACTIVE_MS;
    const remainingActiveMs = isActive ? (ARCADE_ACTIVE_MS - cycleElapsed) : 0;
    const nextSpawnInMs = isActive ? 0 : (ARCADE_CYCLE_MS - cycleElapsed);

    const rnd = getPseudoRandom(cycleIndex * 179 + 31);

    // Pick sector across 5x5 grid (zones 0..4 in X and Y)
    const sectorCol = Math.floor(rnd() * ZONES_X);
    const sectorRow = Math.floor(rnd() * ZONES_Y);

    // Place inside sector (leaving margins from sector edges)
    const margin = 25;
    const localX = margin + Math.floor(rnd() * (ZONE_SIZE - margin * 2));
    const localY = margin + Math.floor(rnd() * (ZONE_SIZE - margin * 2));

    const x = sectorCol * ZONE_SIZE + localX;
    const y = sectorRow * ZONE_SIZE + localY;

    // Approximate teleport target in the sector vicinity, shifted by 16..35 tiles
    // so players don't land right on top of the machine, but in the search area
    const dirSignX = rnd() > 0.5 ? 1 : -1;
    const dirSignY = rnd() > 0.5 ? 1 : -1;
    const offsetTilesX = dirSignX * (16 + Math.floor(rnd() * 18));
    const offsetTilesY = dirSignY * (16 + Math.floor(rnd() * 18));

    const approxX = Math.max(5, Math.min(WORLD_WIDTH_TILES - 6, x + offsetTilesX));
    const approxY = Math.max(5, Math.min(WORLD_HEIGHT_TILES - 6, y + offsetTilesY));

    return {
        cycleIndex,
        isActive,
        remainingActiveMs,
        nextSpawnInMs,
        x,
        y,
        sectorX: sectorCol + 1,
        sectorY: sectorRow + 1,
        approxX,
        approxY
    };
}

export interface TetrisLeaderboardEntry {
    rank: number;
    name: string;
    score: number;
    lines: number;
    date: string;
    isCurrentPlayer?: boolean;
}

const DEFAULT_LEADERBOARD: Omit<TetrisLeaderboardEntry, 'rank'>[] = [
    { name: 'Барундубра', score: 14850, lines: 42, date: '12.11' },
    { name: 'Мастер Кирки', score: 11400, lines: 35, date: '13.11' },
    { name: 'Старейшина Гном', score: 9600, lines: 29, date: '13.11' },
    { name: 'Быстрый Палец', score: 8200, lines: 26, date: '14.11' },
    { name: 'Железный Дворф', score: 7100, lines: 22, date: '14.11' },
    { name: 'Камнелом', score: 6300, lines: 19, date: '14.11' },
    { name: 'Златоискатель', score: 5400, lines: 17, date: '15.11' },
    { name: 'Гном-Инженер', score: 4800, lines: 15, date: '15.11' },
    { name: 'Хранитель Руды', score: 4100, lines: 13, date: '15.11' },
    { name: 'Ученик Тетриса', score: 3200, lines: 10, date: '15.11' }
];

const LEADERBOARD_STORAGE_KEY = 'basingse_tetris_top10';

export function getTetrisLeaderboard(currentPlayerName?: string): TetrisLeaderboardEntry[] {
    try {
        const raw = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
        let entries: Omit<TetrisLeaderboardEntry, 'rank'>[] = raw ? JSON.parse(raw) : DEFAULT_LEADERBOARD;
        if (!Array.isArray(entries) || entries.length === 0) {
            entries = DEFAULT_LEADERBOARD;
        }

        // Sort descending by score
        entries.sort((a, b) => (b.score || 0) - (a.score || 0));

        // Take top 10 and assign ranks
        return entries.slice(0, 10).map((item, idx) => ({
            ...item,
            rank: idx + 1,
            isCurrentPlayer: Boolean(currentPlayerName && item.name === currentPlayerName)
        }));
    } catch {
        return DEFAULT_LEADERBOARD.map((item, idx) => ({ ...item, rank: idx + 1 }));
    }
}

export function saveTetrisScore(
    playerName: string,
    score: number,
    lines: number
): { isNewRecord: boolean; rank: number } {
    if (!score || score <= 0) return { isNewRecord: false, rank: -1 };

    try {
        const currentList = getTetrisLeaderboard();
        const dateStr = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });

        const newEntry = {
            name: playerName || 'Житель',
            score,
            lines,
            date: dateStr
        };

        const combined = [...currentList.map(({ rank, isCurrentPlayer, ...rest }) => rest), newEntry];
        combined.sort((a, b) => b.score - a.score);

        const top10 = combined.slice(0, 10);
        localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(top10));

        const userRank = top10.findIndex(e => e.name === newEntry.name && e.score === newEntry.score) + 1;
        return {
            isNewRecord: userRank > 0,
            rank: userRank > 0 ? userRank : -1
        };
    } catch {
        return { isNewRecord: false, rank: -1 };
    }
}
