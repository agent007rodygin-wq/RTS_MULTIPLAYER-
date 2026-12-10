export type HotkeyActionId =
    | 'teleportCity'
    | 'openMap'
    | 'openInventory'
    | 'openBlackMarket'
    | 'openBonus'
    | 'openSpin'
    | 'openProfile'
    | 'openSettings'
    | 'openMail'
    | 'toggleBrushHarvest';

export type HotkeyBindings = Record<HotkeyActionId, string>;

export const DEFAULT_HOTKEY_BINDINGS: HotkeyBindings = {
    teleportCity: 'T',
    openMap: 'M',
    openInventory: 'I',
    openBlackMarket: 'K',
    openBonus: 'B',
    openSpin: 'S',
    openProfile: 'X',
    openSettings: 'N',
    openMail: 'L',
    toggleBrushHarvest: 'H',
};

export interface HotkeyActionMeta {
    id: HotkeyActionId;
    labelRu: string;
    labelEn: string;
}

export const HOTKEY_ACTION_META: HotkeyActionMeta[] = [
    { id: 'teleportCity', labelRu: 'Телепорт к городу', labelEn: 'Teleport to City' },
    { id: 'openMap', labelRu: 'Открыть карту', labelEn: 'Open Map' },
    { id: 'openInventory', labelRu: 'Открыть инвентарь', labelEn: 'Open Inventory' },
    { id: 'openBlackMarket', labelRu: 'Магазин (Чёрный рынок)', labelEn: 'Shop (Black Market)' },
    { id: 'openBonus', labelRu: 'Бонус (Награда дня)', labelEn: 'Daily Bonus' },
    { id: 'openSpin', labelRu: 'Spin (Колесо фортуны)', labelEn: 'Spin (Lucky Wheel)' },
    { id: 'openProfile', labelRu: 'Личный кабинет', labelEn: 'Profile' },
    { id: 'openSettings', labelRu: 'Личный кабинет → Настройки', labelEn: 'Profile → Settings' },
    { id: 'openMail', labelRu: 'Личный кабинет → Почта', labelEn: 'Profile → Mail' },
    { id: 'toggleBrushHarvest', labelRu: 'Режим «Сбор кистью»', labelEn: 'Brush Harvest Mode' },
];

const HOTKEYS_STORAGE_KEY = 'basingse_custom_hotkeys';

export function normalizeHotkeyChar(raw: string): string {
    const trimmed = String(raw || '').trim().toUpperCase();
    if (/^[A-Z0-9]$/.test(trimmed)) return trimmed;
    if (/^KEY([A-Z])$/.test(trimmed)) return trimmed.slice(3);
    if (/^DIGIT([0-9])$/.test(trimmed)) return trimmed.slice(5);
    return '';
}

export function eventToHotkeyKey(event: KeyboardEvent): string {
    if (event.code && /^Key([A-Z])$/.test(event.code)) {
        return event.code.slice(3);
    }
    if (event.code && /^Digit([0-9])$/.test(event.code)) {
        return event.code.slice(5);
    }
    return normalizeHotkeyChar(event.key);
}

export function loadCustomHotkeys(): HotkeyBindings {
    const result: HotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };
    try {
        const raw = localStorage.getItem(HOTKEYS_STORAGE_KEY);
        if (!raw) return result;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return result;
        for (const key of Object.keys(DEFAULT_HOTKEY_BINDINGS) as HotkeyActionId[]) {
            const norm = normalizeHotkeyChar(parsed[key]);
            if (norm) result[key] = norm;
        }
    } catch {}
    return result;
}

export function saveCustomHotkeys(bindings: HotkeyBindings): void {
    try {
        localStorage.setItem(HOTKEYS_STORAGE_KEY, JSON.stringify(bindings));
    } catch {}
}
