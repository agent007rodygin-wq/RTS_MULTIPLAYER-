export type GraphicsQualityPreset = 'low' | 'medium' | 'ultra' | 'custom';
export type MapTimersMode = 'minimal' | 'capped' | 'full';
export type RenderScaleValue = 0.5 | 0.75 | 1;

export interface GraphicsSettings {
    preset: GraphicsQualityPreset;
    animationsEnabled: boolean;
    distantAnimationsEnabled: boolean;
    distantBoatAnimationsEnabled: boolean;
    shadowsEnabled: boolean;
    uiBlurEnabled: boolean;
    effectsEnabled: boolean;
    reducedTextures: boolean;
    mapTimersMode: MapTimersMode;
    nameplatesEnabled: boolean;
    showForeignProductionCoins: boolean;
    showForeignProductionAnimations: boolean;
    showForeignWorkTimers: boolean;
    showForeignResidents: boolean;
    renderScale: RenderScaleValue;
}

export type GraphicsBooleanSettingKey =
    | 'animationsEnabled'
    | 'distantAnimationsEnabled'
    | 'distantBoatAnimationsEnabled'
    | 'shadowsEnabled'
    | 'uiBlurEnabled'
    | 'effectsEnabled'
    | 'reducedTextures'
    | 'nameplatesEnabled'
    | 'showForeignProductionCoins'
    | 'showForeignProductionAnimations'
    | 'showForeignWorkTimers'
    | 'showForeignResidents';

const PRESET_CONFIGS: Record<Exclude<GraphicsQualityPreset, 'custom'>, Omit<GraphicsSettings, 'preset'>> = {
    low: {
        animationsEnabled: false,
        distantAnimationsEnabled: false,
        distantBoatAnimationsEnabled: false,
        shadowsEnabled: false,
        uiBlurEnabled: false,
        effectsEnabled: false,
        reducedTextures: true,
        mapTimersMode: 'minimal',
        nameplatesEnabled: false,
        showForeignProductionCoins: true,
        showForeignProductionAnimations: false,
        showForeignWorkTimers: false,
        showForeignResidents: false,
        renderScale: 0.5,
    },
    medium: {
        animationsEnabled: true,
        distantAnimationsEnabled: false,
        distantBoatAnimationsEnabled: false,
        shadowsEnabled: false,
        uiBlurEnabled: false,
        effectsEnabled: true,
        reducedTextures: true,
        mapTimersMode: 'capped',
        nameplatesEnabled: true,
        showForeignProductionCoins: true,
        showForeignProductionAnimations: true,
        showForeignWorkTimers: true,
        showForeignResidents: true,
        renderScale: 1,
    },
    ultra: {
        animationsEnabled: true,
        distantAnimationsEnabled: false,
        distantBoatAnimationsEnabled: false,
        shadowsEnabled: true,
        uiBlurEnabled: true,
        effectsEnabled: true,
        reducedTextures: false,
        mapTimersMode: 'full',
        nameplatesEnabled: true,
        showForeignProductionCoins: true,
        showForeignProductionAnimations: true,
        showForeignWorkTimers: true,
        showForeignResidents: true,
        renderScale: 1,
    },
};

export const DEFAULT_GRAPHICS_PRESET: Exclude<GraphicsQualityPreset, 'custom'> = 'medium';

export function isLowSpecOrTabletDevice(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileOrTablet = /iPad|iPhone|iPod|Android|Tablet|Mobile/i.test(ua) ||
        (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1 && typeof window !== 'undefined' && window.innerWidth <= 1366);
    const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
    const mem = Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8);
    return isMobileOrTablet || (cores > 0 && cores <= 4) || (mem > 0 && mem <= 4);
}

export function getAutoDefaultGraphicsPreset(): Exclude<GraphicsQualityPreset, 'custom'> {
    return isLowSpecOrTabletDevice() ? 'low' : DEFAULT_GRAPHICS_PRESET;
}

export function getGraphicsPresetSettings(preset: Exclude<GraphicsQualityPreset, 'custom'>): GraphicsSettings {
    const base = PRESET_CONFIGS[preset] ?? PRESET_CONFIGS[DEFAULT_GRAPHICS_PRESET];
    return { preset, ...base };
}

function resolveMatchingPreset(settings: Omit<GraphicsSettings, 'preset'>): GraphicsQualityPreset {
    for (const key of ['low', 'medium', 'ultra'] as const) {
        const cfg = PRESET_CONFIGS[key];
        if (
            cfg.animationsEnabled === settings.animationsEnabled &&
            cfg.distantAnimationsEnabled === settings.distantAnimationsEnabled &&
            cfg.distantBoatAnimationsEnabled === settings.distantBoatAnimationsEnabled &&
            cfg.shadowsEnabled === settings.shadowsEnabled &&
            cfg.uiBlurEnabled === settings.uiBlurEnabled &&
            cfg.effectsEnabled === settings.effectsEnabled &&
            cfg.reducedTextures === settings.reducedTextures &&
            cfg.mapTimersMode === settings.mapTimersMode &&
            cfg.nameplatesEnabled === settings.nameplatesEnabled &&
            cfg.showForeignProductionCoins === settings.showForeignProductionCoins &&
            cfg.showForeignProductionAnimations === settings.showForeignProductionAnimations &&
            cfg.showForeignWorkTimers === settings.showForeignWorkTimers &&
            cfg.showForeignResidents === settings.showForeignResidents &&
            cfg.renderScale === settings.renderScale
        ) {
            return key;
        }
    }
    return 'custom';
}

export function normalizeGraphicsSettings(raw: unknown): GraphicsSettings {
    const autoPreset = getAutoDefaultGraphicsPreset();
    const defaults = PRESET_CONFIGS[autoPreset];
    if (!raw || typeof raw !== 'object') {
        return { preset: autoPreset, ...defaults };
    }
    const obj = raw as Record<string, unknown>;
    const mappedPreset = obj.preset === 'high' ? 'medium' : obj.preset;
    // Settings are saved as custom as soon as the player overrides a preset.
    // Refresh previously saved Weak PC defaults without touching custom profiles.
    if (mappedPreset === 'low') return getGraphicsPresetSettings('low');
    const hasValidPreset = mappedPreset === 'medium' || mappedPreset === 'ultra';
    if (hasValidPreset) {
        const hasOverrides =
            typeof obj.animationsEnabled === 'boolean' ||
            typeof obj.distantAnimationsEnabled === 'boolean' ||
            typeof obj.distantBoatAnimationsEnabled === 'boolean' ||
            typeof obj.shadowsEnabled === 'boolean' ||
            typeof obj.uiBlurEnabled === 'boolean' ||
            typeof obj.effectsEnabled === 'boolean' ||
            typeof obj.reducedTextures === 'boolean' ||
            typeof obj.nameplatesEnabled === 'boolean' ||
            typeof obj.showForeignProductionCoins === 'boolean' ||
            typeof obj.showForeignProductionAnimations === 'boolean' ||
            typeof obj.showForeignWorkTimers === 'boolean' ||
            typeof obj.showForeignResidents === 'boolean' ||
            obj.renderScale === 0.5 || obj.renderScale === 0.75 || obj.renderScale === 1 ||
            obj.mapTimersMode === 'minimal' || obj.mapTimersMode === 'capped' || obj.mapTimersMode === 'full';
        if (!hasOverrides) {
            return getGraphicsPresetSettings(mappedPreset);
        }
    }

    const base = hasValidPreset ? PRESET_CONFIGS[mappedPreset] : defaults;

    const normalizedCore: Omit<GraphicsSettings, 'preset'> = {
        animationsEnabled: typeof obj.animationsEnabled === 'boolean' ? obj.animationsEnabled : base.animationsEnabled,
        distantAnimationsEnabled: typeof obj.distantAnimationsEnabled === 'boolean'
            ? obj.distantAnimationsEnabled
            : base.distantAnimationsEnabled,
        distantBoatAnimationsEnabled: typeof obj.distantBoatAnimationsEnabled === 'boolean'
            ? obj.distantBoatAnimationsEnabled
            : base.distantBoatAnimationsEnabled,
        shadowsEnabled: typeof obj.shadowsEnabled === 'boolean' ? obj.shadowsEnabled : base.shadowsEnabled,
        uiBlurEnabled: typeof obj.uiBlurEnabled === 'boolean' ? obj.uiBlurEnabled : base.uiBlurEnabled,
        effectsEnabled: typeof obj.effectsEnabled === 'boolean' ? obj.effectsEnabled : base.effectsEnabled,
        reducedTextures: typeof obj.reducedTextures === 'boolean' ? obj.reducedTextures : base.reducedTextures,
        mapTimersMode: (obj.mapTimersMode === 'minimal' || obj.mapTimersMode === 'capped' || obj.mapTimersMode === 'full')
            ? obj.mapTimersMode
            : base.mapTimersMode,
        nameplatesEnabled: typeof obj.nameplatesEnabled === 'boolean' ? obj.nameplatesEnabled : base.nameplatesEnabled,
        showForeignProductionCoins: typeof obj.showForeignProductionCoins === 'boolean' ? obj.showForeignProductionCoins : base.showForeignProductionCoins,
        showForeignProductionAnimations: typeof obj.showForeignProductionAnimations === 'boolean' ? obj.showForeignProductionAnimations : base.showForeignProductionAnimations,
        showForeignWorkTimers: typeof obj.showForeignWorkTimers === 'boolean' ? obj.showForeignWorkTimers : base.showForeignWorkTimers,
        showForeignResidents: typeof obj.showForeignResidents === 'boolean' ? obj.showForeignResidents : base.showForeignResidents,
        renderScale: obj.renderScale === 0.5 || obj.renderScale === 0.75 || obj.renderScale === 1 ? obj.renderScale : base.renderScale,
    };

    return {
        preset: resolveMatchingPreset(normalizedCore),
        ...normalizedCore,
    };
}

export function applyGraphicsSettingToggle<K extends Exclude<keyof GraphicsSettings, 'preset'>>(
    current: GraphicsSettings,
    key: K,
    value: GraphicsSettings[K]
): GraphicsSettings {
    const nextCore: Omit<GraphicsSettings, 'preset'> = {
        animationsEnabled: current.animationsEnabled,
        distantAnimationsEnabled: current.distantAnimationsEnabled,
        distantBoatAnimationsEnabled: current.distantBoatAnimationsEnabled,
        shadowsEnabled: current.shadowsEnabled,
        uiBlurEnabled: current.uiBlurEnabled,
        effectsEnabled: current.effectsEnabled,
        reducedTextures: current.reducedTextures,
        mapTimersMode: current.mapTimersMode,
        nameplatesEnabled: current.nameplatesEnabled,
        showForeignProductionCoins: current.showForeignProductionCoins,
        showForeignProductionAnimations: current.showForeignProductionAnimations,
        showForeignWorkTimers: current.showForeignWorkTimers,
        showForeignResidents: current.showForeignResidents,
        renderScale: current.renderScale,
        [key]: value,
    };
    return {
        preset: resolveMatchingPreset(nextCore),
        ...nextCore,
    };
}

export function getGraphicsSettingsStorageKey(owner?: string | null): string {
    return `graphics-settings:${owner || 'guest'}`;
}

export function readCachedGraphicsSettings(owner?: string | null): GraphicsSettings {
    try {
        if (typeof localStorage === 'undefined') return getGraphicsPresetSettings(DEFAULT_GRAPHICS_PRESET);
        const raw = localStorage.getItem(getGraphicsSettingsStorageKey(owner));
        if (!raw) return getGraphicsPresetSettings(DEFAULT_GRAPHICS_PRESET);
        return normalizeGraphicsSettings(JSON.parse(raw));
    } catch {
        return getGraphicsPresetSettings(DEFAULT_GRAPHICS_PRESET);
    }
}

export function writeCachedGraphicsSettings(owner: string | null | undefined, settings: GraphicsSettings): void {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(getGraphicsSettingsStorageKey(owner), JSON.stringify(settings));
    } catch {
        // Ignore storage quota / privacy errors
    }
}

export function applyUiBlurClass(uiBlurEnabled: boolean): void {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('perf-no-blur', !uiBlurEnabled);
}
