import { normalizeGraphicsSettings, type GraphicsSettings } from './graphicsSettings';
import { NOTIFICATION_SOUND_EVENT_KEYS, normalizeNotificationSoundId } from '../chat/notificationSoundSettings.js';

export interface AccountGamePreferences {
    updatedAt: number;
    graphicsSettings: GraphicsSettings;
    language: 'ru' | 'en';
    musicEnabled: boolean;
    musicVolume: number;
    gameSoundsVolume: number;
    currentTrackIndex: number;
    chatFontSize: 'small' | 'normal' | 'large' | 'xlarge';
    trafficVisible: boolean;
    snowVisible: boolean;
    solidHudControls: boolean;
    separateMonsters: boolean;
    theftNoticesEnabled: boolean;
    ownBombNoticesEnabled: boolean;
    muteBuildingDamage: boolean;
    showZoneDebugButton: boolean;
    perfOverlayEnabled: boolean;
    chatSoundPreferences: { general: boolean; loot: boolean; private: boolean };
    notificationSoundSelections: Record<string, string>;
}

const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
const volume = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;

export function normalizeAccountGamePreferences(raw: unknown, fallback: AccountGamePreferences): AccountGamePreferences {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
    const value = raw as Record<string, unknown>;
    const sounds = value.chatSoundPreferences && typeof value.chatSoundPreferences === 'object'
        ? value.chatSoundPreferences as Record<string, unknown> : {};
    const rawSelections = value.notificationSoundSelections && typeof value.notificationSoundSelections === 'object'
        && !Array.isArray(value.notificationSoundSelections)
        ? value.notificationSoundSelections as Record<string, unknown> : {};
    const selections = Object.fromEntries(NOTIFICATION_SOUND_EVENT_KEYS.map(key => [
        key, normalizeNotificationSoundId(rawSelections[key], fallback.notificationSoundSelections[key]),
    ]));
    return {
        updatedAt: typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) && value.updatedAt > 0
            ? value.updatedAt : 0,
        graphicsSettings: value.graphicsSettings ? normalizeGraphicsSettings(value.graphicsSettings) : fallback.graphicsSettings,
        language: value.language === 'en' ? 'en' : value.language === 'ru' ? 'ru' : fallback.language,
        musicEnabled: bool(value.musicEnabled, fallback.musicEnabled),
        musicVolume: volume(value.musicVolume, fallback.musicVolume),
        gameSoundsVolume: volume(value.gameSoundsVolume, fallback.gameSoundsVolume),
        currentTrackIndex: typeof value.currentTrackIndex === 'number' && Number.isInteger(value.currentTrackIndex)
            && value.currentTrackIndex >= 0 ? value.currentTrackIndex : fallback.currentTrackIndex,
        chatFontSize: ['small','normal','large','xlarge'].includes(String(value.chatFontSize))
            ? value.chatFontSize as AccountGamePreferences['chatFontSize'] : fallback.chatFontSize,
        trafficVisible: bool(value.trafficVisible, fallback.trafficVisible),
        snowVisible: bool(value.snowVisible, fallback.snowVisible),
        solidHudControls: bool(value.solidHudControls, fallback.solidHudControls),
        separateMonsters: bool(value.separateMonsters, fallback.separateMonsters),
        theftNoticesEnabled: bool(value.theftNoticesEnabled, fallback.theftNoticesEnabled),
        ownBombNoticesEnabled: bool(value.ownBombNoticesEnabled, fallback.ownBombNoticesEnabled),
        muteBuildingDamage: bool(value.muteBuildingDamage, fallback.muteBuildingDamage),
        showZoneDebugButton: bool(value.showZoneDebugButton, fallback.showZoneDebugButton),
        perfOverlayEnabled: bool(value.perfOverlayEnabled, fallback.perfOverlayEnabled),
        chatSoundPreferences: {
            general: bool(sounds.general, fallback.chatSoundPreferences.general),
            loot: bool(sounds.loot, fallback.chatSoundPreferences.loot),
            private: bool(sounds.private, fallback.chatSoundPreferences.private),
        },
        notificationSoundSelections: selections,
    };
}

export function getAccountGamePreferencesStorageKey(owner: string): string {
    return `account-game-preferences:${owner}`;
}

export function readCachedAccountGamePreferences(owner: string, fallback: AccountGamePreferences): AccountGamePreferences | null {
    try {
        const raw = localStorage.getItem(getAccountGamePreferencesStorageKey(owner));
        return raw ? normalizeAccountGamePreferences(JSON.parse(raw), fallback) : null;
    } catch { return null; }
}

export function writeCachedAccountGamePreferences(owner: string, value: AccountGamePreferences): void {
    try { localStorage.setItem(getAccountGamePreferencesStorageKey(owner), JSON.stringify(value)); }
    catch { /* The in-memory setting remains usable if browser storage is unavailable. */ }
}

export function chooseAccountGamePreferences(
    server: AccountGamePreferences | null,
    local: AccountGamePreferences | null,
): AccountGamePreferences | null {
    if (!server) return local;
    if (!local) return server;
    return local.updatedAt > server.updatedAt ? local : server;
}
