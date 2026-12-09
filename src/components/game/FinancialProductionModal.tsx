import React, { memo, useState, useEffect, useMemo } from 'react';
import type { Building, KotofeySettings, TrollSettings, PlacedBuilding } from '../../../types';
import { items as allItemsData } from '../../../data/items';
import {
    getFinancialCollectCooldownStatus,
    getFinancialProductionPriority,
    isBuildingReadyForCollection,
    isBuildingProductionIdle,
    isFinancialIntelligenceProduction,
    calculateBuildingBaseGoldYield,
    checkHasProductionObelisk,
} from '../../game/economy/productionCollectLogic';
import { isGardenBed } from '../../game/farming/gardenBedLogic';
import { getEffectiveBuildingWorkTimeSeconds } from '../../game/research/scienceResearchLogic';
import { isKotofeyMonster, isHealerMonster } from '../../game/monsters/kotofeyLogic';
import { isTrollMonster } from '../../game/monsters/trollLogic';
import { getCustomMonsterScaledStats } from '../../game/monsters/statueBonusLogic';
import { KotofeyControlsPanel } from './KotofeyControlsPanel';
import { TrollControlsPanel } from './TrollControlsPanel';

export interface FinancialProductionModalProps {
    isOpen: boolean;
    onClose: () => void;
    placedBuildings: PlacedBuilding[];
    buildingData: Building[];
    inventory: Record<number, number>;
    maxPopulation: number;
    currentPopulation: number;
    playerGold: number;
    hasEgyptianObelisk: boolean;
    lastFinancialCollectTime: number;
    hasProductionObelisk?: boolean;
    playerResearches?: string[] | Set<string> | Record<string, any>;
    onCollectAll: () => void;
    onCollectSingle: (building: PlacedBuilding) => void;
    onStartSingle: (building: PlacedBuilding, info: Building) => void;
    onFocusBuilding?: (building: PlacedBuilding) => void;
    coinImageUrl?: string;
    playCloseSound?: () => void;
    initialTab?: TabType;
    onSetMonsterWalkBridges?: (monsterId: string, enabled: boolean) => void;
    onSetMonsterMode?: (monsterId: string, mode: 'stand' | 'patrol' | 'guard') => void;
    onSetAllMonstersMode?: (mode: 'stand' | 'patrol') => void;
    onUpdateKotofeySettings?: (monsterId: string, patch: Partial<KotofeySettings>) => void;
    onUpdateTrollSettings?: (monsterId: string, patch: Partial<TrollSettings>) => void;
    onOpenMonstersShop?: () => void;
    userUid?: string;
}

export type TabType = 'ready' | 'idle' | 'interactive' | 'all' | 'monsters';
type StatusFilter = 'all' | 'ready' | 'working' | 'idle';
const productionNameOrder = new Intl.Collator('ru', { numeric: true });

export const FinancialProductionModal: React.FC<FinancialProductionModalProps> = memo(({
    isOpen,
    onClose,
    placedBuildings,
    buildingData,
    inventory,
    maxPopulation,
    currentPopulation,
    playerGold,
    hasEgyptianObelisk,
    lastFinancialCollectTime,
    hasProductionObelisk: hasProductionObeliskProp,
    playerResearches,
    onCollectAll,
    onCollectSingle,
    onStartSingle,
    onFocusBuilding,
    coinImageUrl = '/Gui/Front/значек монет/Image-2.webp',
    playCloseSound,
    initialTab,
    onSetMonsterMode,
    onSetMonsterWalkBridges,
    onSetAllMonstersMode,
    onUpdateKotofeySettings,
    onUpdateTrollSettings,
    onOpenMonstersShop,
    userUid
}) => {
    const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'ready');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [productionCategory, setProductionCategory] = useState<'all' | 'gardens' | 'other'>('all');
    const [, setTick] = useState(0);

    const hasProductionObelisk = useMemo(() => {
        if (hasProductionObeliskProp !== undefined) return hasProductionObeliskProp;
        return checkHasProductionObelisk(placedBuildings, b => !userUid || b.ownerId === userUid || b.ownerId === '0' || b.ownerId === 'local');
    }, [hasProductionObeliskProp, placedBuildings, userUid]);

    // Sync initialTab when modal opens or initialTab changes
    useEffect(() => {
        if (isOpen && initialTab) {
            setActiveTab(initialTab);
        }
    }, [isOpen, initialTab]);

    // Live 1-second interval to update remaining times and cooldowns
    useEffect(() => {
        if (!isOpen) return;
        const interval = setInterval(() => setTick(t => t + 1), 1000);
        return () => clearInterval(interval);
    }, [isOpen]);

    // Handle ESC key to close
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (playCloseSound) playCloseSound();
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, playCloseSound]);

    // Map building IDs to definitions
    const buildingMap = useMemo(() => {
        const map = new Map<number, Building>();
        buildingData.forEach(b => map.set(b.id, b));
        return map;
    }, [buildingData]);

    // Map item IDs to definitions for image and name resolution
    const itemMap = useMemo(() => {
        const map = new Map<number, (typeof allItemsData)[0]>();
        allItemsData.forEach(item => map.set(item.id, item));
        return map;
    }, []);

    const now = Date.now();
    const freePopulation = Math.max(0, maxPopulation - currentPopulation);

    // Cooldown status for Financial Intelligence 1-click collection
    const cooldownStatus = getFinancialCollectCooldownStatus(lastFinancialCollectTime, hasEgyptianObelisk, now);

    const cooldownMinutes = Math.floor(cooldownStatus.remainingMs / 60000);
    const cooldownSeconds = Math.floor((cooldownStatus.remainingMs % 60000) / 1000);
    const cooldownFormatted = `${cooldownMinutes}:${cooldownSeconds.toString().padStart(2, '0')}`;

    // Filter productive buildings belonging to the user
    const productiveBuildings = useMemo(() => {
        return placedBuildings.filter(b => {
            const info = buildingMap.get(Number(b.buildingId));
            return isFinancialIntelligenceProduction(info) && !b.isConstructing;
        });
    }, [placedBuildings, buildingMap]);

    const categoryBuildings = useMemo(() => productiveBuildings.filter(building => {
        if (productionCategory === 'all') return true;
        const id = Number(building.buildingId);
        const garden = isGardenBed(id) || buildingMap.get(id)?.category === 'Грядки';
        return productionCategory === 'gardens' ? garden : !garden;
    }), [productiveBuildings, productionCategory, buildingMap]);

    const rankedBuildings = useMemo(() => {
        if (!isOpen) return [];
        return categoryBuildings.map(building => {
            const info = buildingMap.get(Number(building.buildingId))!;
            const claimed = building.gardenHarvestPhase === 'claimed';
            const hasWorkers = freePopulation >= (claimed ? 1 : info.stats.takesPopulation || 0);
            const hasMaterials = claimed || (info.stats.consumes || [])
                .every(item => (inventory[item.id] || 0) >= (item.amount || 0));
            const idle = isBuildingProductionIdle(building, info);
            const rank = getFinancialProductionPriority({
                ready: isBuildingReadyForCollection(building, now), idle, hasWorkers, hasMaterials,
            });
            return { building, rank, name: info.name };
        }).sort((a, b) => a.rank - b.rank || productionNameOrder.compare(a.name, b.name) ||
            a.building.y - b.building.y || a.building.x - b.building.x)
            .map(entry => entry.building);
    }, [isOpen, categoryBuildings, buildingMap, freePopulation, inventory, now]);

    // The collect-all summary always covers every production.
    const readyBuildings = useMemo(() => {
        return productiveBuildings.filter(b => isBuildingReadyForCollection(b, now));
    }, [productiveBuildings, now]);

    const visibleReadyBuildings = rankedBuildings.filter(b => isBuildingReadyForCollection(b, now));

    const idleBuildings = useMemo(() => {
        return rankedBuildings.filter(b => {
            const info = buildingMap.get(Number(b.buildingId));
            return isBuildingProductionIdle(b, info);
        });
    }, [rankedBuildings, buildingMap]);

    const interactiveBuildings = useMemo(() => {
        return rankedBuildings.filter(b => {
            const info = buildingMap.get(Number(b.buildingId));
            return Boolean(info?.stats?.consumes && info.stats.consumes.length > 0);
        });
    }, [rankedBuildings, buildingMap]);

    // Total estimated ready gold
    const totalReadyGold = useMemo(() => {
        return readyBuildings.reduce((sum, b) => {
            const info = buildingMap.get(Number(b.buildingId));
            return sum + calculateBuildingBaseGoldYield(Number(b.buildingId), info);
        }, 0);
    }, [readyBuildings, buildingMap]);

    // Count of ready resource drops
    const totalReadyItemsCount = useMemo(() => {
        return readyBuildings.reduce((sum, b) => {
            const info = buildingMap.get(Number(b.buildingId));
            const producesCount = info?.stats?.produces?.reduce((acc, p) => acc + (p.amount || 0), 0) || 0;
            return sum + producesCount;
        }, 0);
    }, [readyBuildings, buildingMap]);

    // Filter player-owned monsters
    const playerMonsters = useMemo(() => {
        return placedBuildings.filter(b => {
            if (userUid && b.ownerId && b.ownerId !== userUid) return false;
            if (b.isDestroying || (b.hp !== undefined && b.hp <= 0)) return false;
            const info = buildingMap.get(Number(b.buildingId));
            return Boolean(info?.stats?.isMonster || info?.category === 'Монстры');
        });
    }, [placedBuildings, userUid, buildingMap]);

    if (!isOpen) return null;

    const handleClose = () => {
        if (playCloseSound) playCloseSound();
        onClose();
    };

    const handleFocus = (building: PlacedBuilding) => {
        if (onFocusBuilding) {
            onFocusBuilding(building);
        }
        handleClose();
    };

    // Filtered list for "All" tab
    const filteredAllBuildings = rankedBuildings.filter(b => {
        const info = buildingMap.get(Number(b.buildingId));
        const name = (info?.name || '').toLowerCase();
        if (searchQuery && !name.includes(searchQuery.toLowerCase())) {
            return false;
        }
        if (statusFilter === 'ready') return isBuildingReadyForCollection(b, now);
        if (statusFilter === 'idle') return isBuildingProductionIdle(b, info);
        if (statusFilter === 'working') {
            return b.workState === 'working' && Boolean(b.workEndTime && now < b.workEndTime);
        }
        return true;
    });

    const canCollectAll = readyBuildings.length > 0 && cooldownStatus.isReady;

    return (
        <div
            className="absolute inset-0 bg-black/80 flex items-center justify-center z-[60] p-2 sm:p-4 animate-fade-in"
            onClick={handleClose}
        >
            <div
                className="game-info-window bg-gradient-to-b from-gray-900 via-slate-950 to-black border-2 border-amber-500/50 rounded-2xl shadow-[0_0_50px_rgba(245,158,11,0.25)] max-w-4xl w-full flex flex-col max-h-[92vh] overflow-hidden text-white animate-scale-up"
                onClick={e => e.stopPropagation()}
            >
                {/* Modal Header */}
                <div className="flex justify-between items-center px-4 sm:px-6 py-3.5 border-b border-amber-500/30 bg-gradient-to-r from-amber-950/40 via-gray-900 to-slate-900">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-2xl shadow-inner">
                            🏭
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg sm:text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-200 to-amber-400">
                                    Управление производствами
                                </h2>
                                <span className="text-[10px] uppercase tracking-wider font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full">
                                    Финансовая разведка
                                </span>
                            </div>
                            <p className="text-xs text-amber-300/80">
                                Единый диспетчерский пункт: сбор доходов, распределение рабочих и поставка сырья
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={handleClose}
                        className="w-9 h-9 rounded-full bg-gray-800 hover:bg-rose-600/80 border border-white/10 hover:border-rose-500 flex items-center justify-center text-gray-300 hover:text-white transition-all duration-200"
                        title="Закрыть (Esc)"
                    >
                        ✕
                    </button>
                </div>

                {/* Obelisk & Cooldown Status Banner */}
                <div className="bg-gradient-to-r from-gray-950 via-slate-900 to-gray-950 px-4 sm:px-6 py-2.5 border-b border-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                        {hasEgyptianObelisk ? (
                            <div className="flex items-center gap-1.5 bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 px-2.5 py-1 rounded-lg font-bold shadow-sm">
                                <span className="text-base">✨</span>
                                <span>Египетский обелиск: Экспресс-сбор без кулдауна (0 сек)</span>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <span className="text-gray-300">Перезарядка сбора (30 мин):</span>
                                {cooldownStatus.isReady ? (
                                    <span className="font-bold text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded border border-emerald-500/40">
                                        ✅ Готово к сбору
                                    </span>
                                ) : (
                                    <span className="font-mono font-bold text-amber-300 bg-black/60 px-2 py-0.5 rounded border border-amber-500/30">
                                        ⏳ {cooldownFormatted}
                                    </span>
                                )}
                                <span className="text-[11px] text-gray-400 hidden sm:inline">
                                    (Египетский обелиск снимает ожидание)
                                </span>
                            </div>
                        )}
                        {hasProductionObelisk && (
                            <div className="flex items-center gap-1.5 bg-amber-950/70 text-amber-300 border border-amber-500/40 px-2.5 py-1 rounded-lg font-bold shadow-sm">
                                <span className="text-base">⚡</span>
                                <span>Обелиск: Ускорение производств -5%</span>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                        <span className="text-gray-400">Свободно рабочих:</span>
                        <span className={`font-mono font-bold px-2 py-0.5 rounded border ${freePopulation > 0 ? 'bg-sky-950/60 text-sky-300 border-sky-500/40' : 'bg-rose-950/60 text-rose-300 border-rose-500/40'}`}>
                            👥 {freePopulation} / {maxPopulation}
                        </span>
                    </div>
                </div>

                {/* Master 1-Click Collect Action Banner */}
                <div className="bg-gradient-to-r from-amber-950/30 via-yellow-950/20 to-amber-950/30 px-4 sm:px-6 py-3 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="text-2xl">💰</div>
                        <div>
                            <div className="text-xs text-gray-300">
                                Готово к сбору на базе:{' '}
                                <span className="font-bold text-white">{readyBuildings.length} производств</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm font-extrabold text-yellow-300">
                                <span>+{totalReadyGold.toLocaleString()}</span>
                                <img src={coinImageUrl} className="w-4 h-4 object-contain inline" alt="coin" />
                                {totalReadyItemsCount > 0 && (
                                    <span className="text-xs text-amber-200 font-medium">
                                        + {totalReadyItemsCount} ресурсов
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={onCollectAll}
                        disabled={!canCollectAll}
                        className={`py-2 px-5 rounded-xl font-black text-sm flex items-center gap-2 shadow-lg transition-all transform active:scale-95 ${
                            canCollectAll
                                ? 'bg-gradient-to-r from-yellow-500 via-amber-400 to-yellow-500 hover:from-yellow-400 hover:to-amber-300 text-black shadow-amber-500/20 border border-yellow-300'
                                : 'bg-gray-800 text-gray-500 border border-gray-700/50 cursor-not-allowed opacity-70'
                        }`}
                        title={
                            readyBuildings.length === 0
                                ? 'Нет готовых доходов'
                                : !cooldownStatus.isReady
                                ? `Перезарядка сбора: еще ${cooldownFormatted}`
                                : 'Собрать весь готовый доход и урожай базы в 1 клик'
                        }
                    >
                        <span>⚡</span>
                        <span>
                            {readyBuildings.length === 0
                                ? 'Нет готовых доходов'
                                : !cooldownStatus.isReady
                                ? `Сбор через ${cooldownFormatted}`
                                : `Собрать весь готовый доход (${readyBuildings.length})`}
                        </span>
                    </button>
                </div>

                {/* Tabs Switcher */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 p-2 sm:p-3 bg-gray-950/70 border-b border-gray-800 text-xs font-bold">
                    <button
                        type="button"
                        onClick={() => setActiveTab('ready')}
                        className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                            activeTab === 'ready'
                                ? 'bg-gradient-to-r from-yellow-500 to-amber-600 text-black shadow'
                                : 'bg-gray-900/80 text-gray-300 hover:text-white hover:bg-gray-800'
                        }`}
                    >
                        <span>🌾 Готовы</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            activeTab === 'ready' ? 'bg-black/30 text-black' : 'bg-amber-500/20 text-amber-400'
                        }`}>
                            {readyBuildings.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('idle')}
                        className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                            activeTab === 'idle'
                                ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow'
                                : 'bg-gray-900/80 text-gray-300 hover:text-white hover:bg-gray-800'
                        }`}
                    >
                        <span>👥 Рабочие</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            activeTab === 'idle' ? 'bg-black/30 text-white' : 'bg-sky-500/20 text-sky-400'
                        }`}>
                            {idleBuildings.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('interactive')}
                        className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                            activeTab === 'interactive'
                                ? 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow'
                                : 'bg-gray-900/80 text-gray-300 hover:text-white hover:bg-gray-800'
                        }`}
                    >
                        <span>📦 Требуют материалы</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            activeTab === 'interactive' ? 'bg-black/30 text-white' : 'bg-purple-500/20 text-purple-400'
                        }`}>
                            {interactiveBuildings.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('all')}
                        className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                            activeTab === 'all'
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow'
                                : 'bg-gray-900/80 text-gray-300 hover:text-white hover:bg-gray-800'
                        }`}
                    >
                        <span>📋 Все</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            activeTab === 'all' ? 'bg-black/30 text-white' : 'bg-emerald-500/20 text-emerald-400'
                        }`}>
                            {productiveBuildings.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('monsters')}
                        className={`py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                            activeTab === 'monsters'
                                ? 'bg-gradient-to-r from-rose-600 via-purple-600 to-indigo-600 text-white shadow ring-1 ring-purple-400/50'
                                : 'bg-gray-900/80 text-gray-300 hover:text-white hover:bg-gray-800'
                        }`}
                    >
                        <span>👾 Монстры</span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                            activeTab === 'monsters' ? 'bg-black/30 text-white' : 'bg-purple-500/20 text-purple-300'
                        }`}>
                            {playerMonsters.length}
                        </span>
                    </button>
                </div>

                {activeTab !== 'monsters' && (
                    <div className="flex flex-wrap gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
                        {([
                            ['all', 'Все'],
                            ['gardens', 'Грядки'],
                            ['other', 'Другие производства'],
                        ] as const).map(([category, label]) => (
                            <button key={category} type="button" aria-pressed={productionCategory === category}
                                onClick={() => setProductionCategory(category)}
                                className={`rounded-lg border px-3 py-1 text-xs font-semibold ${productionCategory === category
                                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                                    : 'border-white/10 text-slate-300 hover:bg-white/10'}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                )}

                {/* Tab Content Area */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 custom-scrollbar">
                    {/* TAB 1: READY TO COLLECT */}
                    {activeTab === 'ready' && (
                        <div>
                            {visibleReadyBuildings.length === 0 ? (
                                <div className="text-center py-12 px-4">
                                    <div className="text-4xl mb-2">🎉</div>
                                    <div className="text-base font-bold text-gray-200">Все готовые доходы уже собраны!</div>
                                    <div className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
                                        Ваши предприятия и грядки работают или ожидают рабочих. Проверьте вкладки «Требуют рабочих» и «Требуют материалы».
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {visibleReadyBuildings.map(b => {
                                        const info = buildingMap.get(Number(b.buildingId));
                                        if (!info) return null;
                                        const goldYield = calculateBuildingBaseGoldYield(Number(b.buildingId), info);

                                        return (
                                            <div
                                                key={b.id}
                                                className="bg-gray-900/90 border border-yellow-500/30 hover:border-yellow-500/60 rounded-xl p-3 flex items-center justify-between gap-3 transition-colors shadow-sm"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-12 h-12 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                                        {info.imageUrl ? (
                                                            <img
                                                                src={info.imageUrl}
                                                                alt={info.name}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <span className="text-xl">🌾</span>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm text-yellow-200 truncate">
                                                            {info.name}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 flex items-center gap-2">
                                                            <span>Сектор: {Math.floor(b.x / 64)}, {Math.floor(b.y / 64)}</span>
                                                            <span>•</span>
                                                            <span>(x: {b.x}, y: {b.y})</span>
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-1">
                                                            {goldYield > 0 && (
                                                                <span className="text-xs font-extrabold text-yellow-300 flex items-center gap-0.5">
                                                                    <span>+{goldYield}</span>
                                                                    <img src={coinImageUrl} className="w-3.5 h-3.5 object-contain" alt="coin" />
                                                                </span>
                                                            )}
                                                            {info.stats.produces?.map(p => (
                                                                <span
                                                                    key={p.id}
                                                                    className="text-[11px] font-bold text-emerald-300 bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-500/30"
                                                                >
                                                                    +{p.amount} {p.name}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-1.5 flex-shrink-0">
                                                    <button
                                                        onClick={() => onCollectSingle(b)}
                                                        className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 text-black font-extrabold text-xs py-1.5 px-3 rounded-lg shadow transition-all transform active:scale-95"
                                                    >
                                                        Собрать
                                                    </button>
                                                    {onFocusBuilding && (
                                                        <button
                                                            onClick={() => handleFocus(b)}
                                                            className="text-[11px] text-gray-400 hover:text-white bg-gray-800/80 hover:bg-gray-700 py-1 px-2 rounded text-center transition-colors"
                                                            title="Перейти к зданию на карте"
                                                        >
                                                            📍 Показать
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 2: IDLE REQUIRING WORKERS */}
                    {activeTab === 'idle' && (
                        <div>
                            {idleBuildings.length === 0 ? (
                                <div className="text-center py-12 px-4">
                                    <div className="text-4xl mb-2">🏭</div>
                                    <div className="text-base font-bold text-gray-200">Все предприятия укомплектованы!</div>
                                    <div className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
                                        Нет простаивающих производств. Все здания работают на полную мощность.
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {idleBuildings.map(b => {
                                        const info = buildingMap.get(Number(b.buildingId));
                                        if (!info) return null;

                                        const popCost = b.gardenHarvestPhase === 'claimed' ? 1 : info.stats.takesPopulation || 0;
                                        const hasEnoughPop = freePopulation >= popCost;
                                        const hasMaterials = b.gardenHarvestPhase === 'claimed' || (info.stats.consumes || [])
                                            .every(item => (inventory[item.id] || 0) >= (item.amount || 0));
                                        const canStart = hasEnoughPop && hasMaterials;
                                        const workSeconds = getEffectiveBuildingWorkTimeSeconds(
                                            info.id,
                                            info.stats.workTimeSeconds,
                                            playerResearches,
                                            info.name,
                                            hasProductionObelisk
                                        );
                                        const minutes = Math.floor(workSeconds / 60);
                                        const seconds = workSeconds % 60;
                                        const durationStr = minutes > 0 ? `${minutes}м ${seconds}с` : `${seconds}с`;

                                        return (
                                            <div
                                                key={b.id}
                                                className="bg-gray-900/90 border border-sky-500/30 hover:border-sky-500/60 rounded-xl p-3 flex items-center justify-between gap-3 transition-colors shadow-sm"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-12 h-12 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                                        {info.imageUrl ? (
                                                            <img
                                                                src={info.imageUrl}
                                                                alt={info.name}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <span className="text-xl">⚙️</span>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm text-sky-200 truncate">
                                                            {info.name}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 flex items-center gap-2">
                                                            <span>👥 {popCost} рабочих</span>
                                                            <span>•</span>
                                                            <span>⏱️ {durationStr}</span>
                                                        </div>
                                                        {info.stats.consumes && info.stats.consumes.length > 0 && (
                                                            <div className="text-[10px] text-amber-300 mt-0.5 truncate">
                                                                Требует: {info.stats.consumes.map(c => `${c.name} x${c.amount}`).join(', ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-1.5 flex-shrink-0">
                                                    <button
                                                        onClick={() => onStartSingle(b, info)}
                                                        disabled={!canStart}
                                                        className={`text-xs font-bold py-1.5 px-3 rounded-lg shadow transition-all transform active:scale-95 ${
                                                            canStart
                                                                ? 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white'
                                                                : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                                                        }`}
                                                        title={canStart ? 'Направить рабочих и запустить' : !hasMaterials ? 'Не хватает материалов' : `Не хватает ${popCost - freePopulation} рабочих`}
                                                    >
                                                        {canStart ? 'Направить' : !hasMaterials ? 'Нет материалов' : 'Мало людей'}
                                                    </button>
                                                    {onFocusBuilding && (
                                                        <button
                                                            onClick={() => handleFocus(b)}
                                                            className="text-[11px] text-gray-400 hover:text-white bg-gray-800/80 hover:bg-gray-700 py-1 px-2 rounded text-center transition-colors"
                                                        >
                                                            📍 Показать
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 3: CONSUMES RAW INGREDIENTS */}
                    {activeTab === 'interactive' && (
                        <div>
                            <p className="mb-3 text-sm text-slate-300">Материалы расходуются при запуске. В карточке указано, сколько есть на складе и сколько потребуется.</p>
                            {interactiveBuildings.length === 0 ? (
                                <div className="text-center py-12 px-4">
                                    <div className="text-4xl mb-2">📦</div>
                                    <div className="text-base font-bold text-gray-200">Нет зданий, требующих сырья</div>
                                    <div className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
                                        Здесь отображаются предприятия с особым рецептом (например, требующие канистру с бензином, пшеницу или древесину).
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {interactiveBuildings.map(b => {
                                        const info = buildingMap.get(Number(b.buildingId));
                                        if (!info) return null;

                                        const isReady = isBuildingReadyForCollection(b, now);
                                        const isWorking = b.workState === 'working' && Boolean(b.workEndTime && now < b.workEndTime);
                                        const isIdle = isBuildingProductionIdle(b, info);

                                        // Remaining time if working
                                        const remainingMs = Math.max(0, (b.workEndTime || 0) - now);
                                        const remMinutes = Math.floor(remainingMs / 60000);
                                        const remSeconds = Math.floor((remainingMs % 60000) / 1000);
                                        const remFormatted = `${remMinutes}:${remSeconds.toString().padStart(2, '0')}`;

                                        // Ingredients check
                                        const consumes = info.stats.consumes || [];
                                        let hasAllIngredients = true;
                                        const missingIngredients: string[] = [];

                                        consumes.forEach(c => {
                                            const available = inventory[c.id] || 0;
                                            const required = c.amount || 1;
                                            if (available < required) {
                                                hasAllIngredients = false;
                                                missingIngredients.push(`${c.name} (${available}/${required})`);
                                            }
                                        });

                                        const popCost = b.gardenHarvestPhase === 'claimed' ? 1 : info.stats.takesPopulation || 0;
                                        const hasEnoughPop = freePopulation >= popCost;
                                        const canStart = isIdle && (b.gardenHarvestPhase === 'claimed' || hasAllIngredients) && hasEnoughPop;

                                        return (
                                            <div
                                                key={b.id}
                                                className="bg-gray-900/90 border border-purple-500/30 hover:border-purple-500/60 rounded-xl p-3 flex flex-col justify-between gap-2.5 transition-colors shadow-sm"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-12 h-12 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                                            {info.imageUrl ? (
                                                                <img
                                                                    src={info.imageUrl}
                                                                    alt={info.name}
                                                                    className="w-full h-full object-contain p-1"
                                                                />
                                                            ) : (
                                                                <span className="text-xl">⚗️</span>
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-bold text-sm text-purple-200 truncate">
                                                                {info.name}
                                                            </div>
                                                            <div className="text-[11px] text-gray-400">
                                                                (X: {b.x}, Y: {b.y}) • Рабочих: {popCost}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="text-right flex-shrink-0">
                                                        {isReady ? (
                                                            <span className="bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                                                                Готово к сбору
                                                            </span>
                                                        ) : isWorking ? (
                                                            <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                                                                В работе ({remFormatted})
                                                            </span>
                                                        ) : (
                                                            <span className="bg-gray-800 text-gray-400 border border-gray-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                                Простой
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Consumed items ingredients list */}
                                                <div className="bg-black/40 p-2 rounded-lg border border-white/5 space-y-1">
                                                    <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                                                        Требуемое сырьё:
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {consumes.map(c => {
                                                            const available = inventory[c.id] || 0;
                                                            const required = c.amount || 1;
                                                            const isEnough = available >= required;
                                                            const itemDef = itemMap.get(c.id);

                                                            return (
                                                                <div
                                                                    key={c.id}
                                                                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-xs border ${
                                                                        isEnough
                                                                            ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30'
                                                                            : 'bg-rose-950/40 text-rose-300 border-rose-500/30'
                                                                    }`}
                                                                >
                                                                    {itemDef?.imageUrl && (
                                                                        <img
                                                                            src={itemDef.imageUrl}
                                                                            className="w-3.5 h-3.5 object-contain"
                                                                            alt={c.name}
                                                                        />
                                                                    )}
                                                                    <span>{c.name}:</span>
                                                                    <span className="font-mono font-bold">
                                                                        {available}/{required}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>

                                                {/* Action Bar */}
                                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
                                                    {onFocusBuilding && (
                                                        <button
                                                            onClick={() => handleFocus(b)}
                                                            className="text-[11px] text-gray-400 hover:text-white bg-gray-800/80 hover:bg-gray-700 py-1 px-2.5 rounded transition-colors"
                                                        >
                                                            📍 Показать на карте
                                                        </button>
                                                    )}

                                                    {isReady ? (
                                                        <button
                                                            onClick={() => onCollectSingle(b)}
                                                            className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 text-black font-extrabold text-xs py-1.5 px-3 rounded-lg shadow transition-all ml-auto"
                                                        >
                                                            Собрать
                                                        </button>
                                                    ) : isWorking ? (
                                                        <span className="text-xs text-amber-300 font-mono ml-auto">
                                                            ⏱️ Завершится через {remFormatted}
                                                        </span>
                                                    ) : (
                                                        <button
                                                            onClick={() => onStartSingle(b, info)}
                                                            disabled={!canStart}
                                                            className={`text-xs font-bold py-1.5 px-3 rounded-lg shadow transition-all ml-auto ${
                                                                canStart
                                                                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white'
                                                                    : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                                                            }`}
                                                            title={
                                                                !hasAllIngredients
                                                                    ? `Не хватает: ${missingIngredients.join(', ')}`
                                                                    : !hasEnoughPop
                                                                    ? 'Недостаточно свободных рабочих'
                                                                    : 'Загрузить сырьё и запустить производство'
                                                            }
                                                        >
                                                            {!hasAllIngredients
                                                                ? 'Нет материалов'
                                                                : !hasEnoughPop
                                                                ? 'Мало людей'
                                                                : 'Загрузить и запустить'}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 4: ALL PRODUCTIONS MASTER LIST */}
                    {activeTab === 'all' && (
                        <div className="space-y-3">
                            {/* Search & filter toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-900/60 p-2 rounded-xl border border-white/5 text-xs">
                                <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                                    <span className="text-gray-400">🔍</span>
                                    <input
                                        type="text"
                                        placeholder="Поиск по названию здания..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="w-full bg-black/50 border border-gray-700 rounded-lg px-2.5 py-1 text-white placeholder-gray-500 text-xs focus:outline-none focus:border-amber-500"
                                    />
                                </div>

                                <div className="flex items-center gap-1">
                                    {(['all', 'ready', 'working', 'idle'] as StatusFilter[]).map(st => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => setStatusFilter(st)}
                                            className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                                                statusFilter === st
                                                    ? 'bg-amber-500 text-black'
                                                    : 'bg-gray-800 text-gray-400 hover:text-white'
                                            }`}
                                        >
                                            {st === 'all' && 'Все'}
                                            {st === 'ready' && 'Готовы'}
                                            {st === 'working' && 'В работе'}
                                            {st === 'idle' && 'Простой'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {filteredAllBuildings.length === 0 ? (
                                <div className="text-center py-10 px-4 text-gray-400 text-xs">
                                    Ничего не найдено по заданным параметрам.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                    {filteredAllBuildings.map(b => {
                                        const info = buildingMap.get(Number(b.buildingId));
                                        if (!info) return null;

                                        const isReady = isBuildingReadyForCollection(b, now);
                                        const isWorking = b.workState === 'working' && Boolean(b.workEndTime && now < b.workEndTime);
                                        const isIdle = isBuildingProductionIdle(b, info);

                                        const remainingMs = Math.max(0, (b.workEndTime || 0) - now);
                                        const remMinutes = Math.floor(remainingMs / 60000);
                                        const remSeconds = Math.floor((remainingMs % 60000) / 1000);
                                        const remFormatted = `${remMinutes}:${remSeconds.toString().padStart(2, '0')}`;

                                        const popCost = b.gardenHarvestPhase === 'claimed' ? 1 : info.stats.takesPopulation || 0;
                                        const hasEnoughPop = freePopulation >= popCost;
                                        const hasMaterials = b.gardenHarvestPhase === 'claimed' || (info.stats.consumes || [])
                                            .every(item => (inventory[item.id] || 0) >= (item.amount || 0));
                                        const canStart = hasEnoughPop && hasMaterials;

                                        return (
                                            <div
                                                key={b.id}
                                                className="bg-gray-900/90 border border-gray-800 hover:border-gray-700 rounded-xl p-3 flex items-center justify-between gap-3 transition-colors shadow-sm"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-12 h-12 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                                        {info.imageUrl ? (
                                                            <img
                                                                src={info.imageUrl}
                                                                alt={info.name}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <span className="text-xl">🏭</span>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm text-gray-200 truncate">
                                                            {info.name}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400">
                                                            (X: {b.x}, Y: {b.y}) • Сектор: {Math.floor(b.x / 64)}, {Math.floor(b.y / 64)}
                                                        </div>
                                                        <div className="mt-1">
                                                            {isReady ? (
                                                                <span className="text-[10px] font-extrabold text-yellow-300 bg-yellow-950/60 px-2 py-0.5 rounded border border-yellow-500/40">
                                                                    Готово к сбору
                                                                </span>
                                                            ) : isWorking ? (
                                                                <span className="text-[10px] font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-500/30">
                                                                    В работе ({remFormatted})
                                                                </span>
                                                            ) : (
                                                                <span className="text-[10px] text-gray-400 bg-gray-800 px-2 py-0.5 rounded">
                                                                    Простаивает
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-1.5 flex-shrink-0">
                                                    {isReady ? (
                                                        <button
                                                            onClick={() => onCollectSingle(b)}
                                                            className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 text-black font-extrabold text-xs py-1.5 px-3 rounded-lg shadow transition-all"
                                                        >
                                                            Собрать
                                                        </button>
                                                    ) : isIdle ? (
                                                        <button
                                                            onClick={() => onStartSingle(b, info)}
                                                            disabled={!canStart}
                                                            className={`text-xs font-bold py-1.5 px-3 rounded-lg shadow transition-all ${
                                                                canStart
                                                                    ? 'bg-sky-600 hover:bg-sky-500 text-white'
                                                                    : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                                                            }`}
                                                        >
                                                            Запустить
                                                        </button>
                                                    ) : null}

                                                    {onFocusBuilding && (
                                                        <button
                                                            onClick={() => handleFocus(b)}
                                                            className="text-[11px] text-gray-400 hover:text-white bg-gray-800/80 hover:bg-gray-700 py-1 px-2 rounded text-center transition-colors"
                                                        >
                                                            📍 Показать
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 5: MONSTERS DISPATCHER */}
                    {activeTab === 'monsters' && (
                        <div className="space-y-3">
                            {/* Command Banner */}
                            <div className="bg-gradient-to-r from-purple-950/70 via-slate-900 to-indigo-950/70 border border-purple-500/30 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                                <div className="flex items-center gap-3">
                                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-800 to-indigo-900 border border-purple-400/40 flex items-center justify-center text-2xl shadow-inner flex-shrink-0">
                                        👾
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-extrabold text-sm sm:text-base text-purple-200">
                                                Диспетчер боевых монстров
                                            </h3>
                                            <span className="text-[11px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-full">
                                                {playerMonsters.length} под управлением
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-300 mt-0.5">
                                            Управление поведением: удерживайте позицию для защиты базы или отправляйте монстров патрулировать район и уничтожать постройки врагов.
                                        </p>
                                    </div>
                                </div>

                                {playerMonsters.length > 0 && onSetAllMonstersMode && (
                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        <button
                                            type="button"
                                            onClick={() => onSetAllMonstersMode('stand')}
                                            className="flex-1 sm:flex-none py-1.5 px-3.5 rounded-xl bg-sky-950/80 hover:bg-sky-900 text-sky-200 border border-sky-500/40 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow transition-all active:scale-95"
                                            title="Приказать всем монстрам стоять на месте"
                                        >
                                            <span>🛑</span>
                                            <span>Всем: Стоять</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onSetAllMonstersMode('patrol')}
                                            className="flex-1 sm:flex-none py-1.5 px-3.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white border border-rose-400 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all active:scale-95"
                                            title="Приказать всем монстрам патрулировать и атаковать постройки"
                                        >
                                            <span>⚔️</span>
                                            <span>Всем: В патруль</span>
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Monsters List */}
                            {playerMonsters.length === 0 ? (
                                <div className="text-center py-12 px-4 bg-gray-900/60 rounded-2xl border border-gray-800/80">
                                    <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-purple-900/50 to-indigo-950/70 border border-purple-500/30 flex items-center justify-center text-3xl shadow-lg">
                                        👾
                                    </div>
                                    <h4 className="text-base font-extrabold text-purple-200">У вас пока нет боевых монстров</h4>
                                    <p className="text-xs text-gray-300 mt-2 max-w-md mx-auto leading-relaxed">
                                        Вы можете призвать или создать монстров (например, Бабу Ягу, Колобка, Доброго Санту, Горыныча или Избушку-убийцу) в магазине строительства во вкладке «Монстры» или в Академии монстров.
                                    </p>
                                    <p className="text-[11px] text-amber-300/90 mt-2 max-w-md mx-auto">
                                        После призыва монстр появится на карте под вашим командованием: вы сможете приказывать ему стоять на месте для охраны или патрулировать район и атаковать вражеские постройки.
                                    </p>
                                    {onOpenMonstersShop && (
                                        <button
                                            type="button"
                                            onClick={onOpenMonstersShop}
                                            className="mt-4 py-2.5 px-5 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-purple-600/30 border border-purple-400/40 transition-all active:scale-95 inline-flex items-center gap-2"
                                        >
                                            <span>🛍️</span>
                                            <span>Открыть вкладку «Монстры» в магазине</span>
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {playerMonsters.map(monster => {
                                        const info = buildingMap.get(Number(monster.buildingId));
                                        if (!info) return null;
                                        const monsterDocId = String(monster.id);
                                        const isPatrol = monster.monsterMode === 'patrol';
                                        const isStand = !isPatrol; // default is stand
                                        const maxDurability = monster.maxHp || (info.stats.durability ?? 100);
                                        const currentHp = monster.hp !== undefined ? monster.hp : maxDurability;
                                        const hpPercent = Math.max(0, Math.min(100, Math.round((currentHp / maxDurability) * 100)));
                                        const isHealer = isHealerMonster(info.id);
                                        const isTroll = isTrollMonster(info.id);
                                        const isKotofey = isHealer;
                                        const scaledStats = getCustomMonsterScaledStats({
                                            buildingId: info.id,
                                            ownerId: monster.ownerId,
                                            buildings: placedBuildings,
                                        });
                                        const damageValue = isTroll
                                            ? String(scaledStats.damageToBuilding)
                                            : (info.stats.damage || '4');
                                        const repairValue = (info.id === 70009 || info.id === 70010)
                                            ? String(scaledStats.baseRepair)
                                            : (info.stats.repair || '300');
                                        const hatesCategory = info.stats.hates || 'Вражеские постройки';
                                        const lovesCategory = info.stats.loves || 'Подарки';

                                        return (
                                            <div
                                                key={monster.id}
                                                className={`rounded-2xl p-3.5 border transition-all duration-200 relative overflow-hidden shadow-md flex flex-col justify-between gap-3 ${
                                                    isPatrol
                                                        ? isKotofey
                                                            ? 'bg-gradient-to-br from-emerald-950/45 via-gray-900/95 to-teal-950/40 border-emerald-500/50 shadow-emerald-950/30'
                                                            : 'bg-gradient-to-br from-rose-950/40 via-gray-900/95 to-purple-950/40 border-rose-500/50 shadow-rose-950/30'
                                                        : 'bg-gradient-to-br from-sky-950/30 via-gray-900/95 to-slate-900 border-sky-500/40 shadow-sky-950/20'
                                                }`}
                                            >
                                                {/* Header row */}
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className={`w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden border relative ${
                                                            isPatrol
                                                                ? isKotofey
                                                                    ? 'bg-emerald-950/60 border-emerald-500/50 shadow-inner'
                                                                    : 'bg-rose-950/60 border-rose-500/50 shadow-inner'
                                                                : 'bg-sky-950/60 border-sky-500/40 shadow-inner'
                                                        }`}>
                                                            {info.imageUrl ? (
                                                                <img
                                                                    src={info.imageUrl}
                                                                    alt={info.name}
                                                                    className="w-full h-full object-contain p-1"
                                                                />
                                                            ) : (
                                                                <span className="text-2xl">👾</span>
                                                            )}
                                                        </div>

                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <h4 className="font-extrabold text-sm text-white truncate">
                                                                    {info.name}
                                                                </h4>
                                                                {info.englishName && (
                                                                    <span className="text-[10px] text-gray-400 hidden sm:inline">
                                                                        ({info.englishName})
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-[11px] text-gray-300 flex items-center gap-2 mt-0.5">
                                                                <span>📍 ({monster.x}, {monster.y})</span>
                                                                <span>•</span>
                                                                {isKotofey ? (
                                                                    <span>🔧 Ремонт: <b className="text-emerald-300">+{repairValue}{scaledStats.defenderLevel > 0 && (info.id === 70009 || info.id === 70010) ? ` (Защитник ур.${scaledStats.defenderLevel})` : ''}</b></span>
                                                                ) : (
                                                                    <span>💥 Урон: <b className="text-amber-300">{damageValue}{isTroll ? ` (монстрам ${scaledStats.damageToMonster}${scaledStats.warriorLevel > 0 ? `, Воитель ур.${scaledStats.warriorLevel}` : ''})` : ''}</b></span>
                                                                )}
                                                            </div>
                                                            <div className="text-[10px] text-gray-400 truncate mt-0.5">
                                                                {isKotofey ? (
                                                                    <>🎁 Любит: <span className="text-pink-300">{lovesCategory} (x2)</span></>
                                                                ) : (
                                                                    <>🎯 Приоритет: <span className="text-rose-300">{hatesCategory}</span></>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Status Badge */}
                                                    <div className="flex-shrink-0">
                                                        {isPatrol ? (
                                                            isKotofey ? (
                                                                <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-950/90 to-teal-900/90 text-emerald-200 border border-emerald-500/50 text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm animate-pulse">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                                                    💚 В патруле
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-red-950/90 to-rose-900/90 text-rose-200 border border-rose-500/50 text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm animate-pulse">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
                                                                    ⚔️ В патруле
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 bg-sky-950/90 text-sky-200 border border-sky-500/50 text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">
                                                                🛑 На месте
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Health bar */}
                                                <div className="space-y-1">
                                                    <div className="flex items-center justify-between text-[11px]">
                                                        <span className="text-gray-400">Прочность (HP):</span>
                                                        <span className="font-mono font-bold text-gray-200">
                                                            {currentHp} / {maxDurability} ({hpPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="w-full bg-black/60 rounded-full h-2 overflow-hidden border border-white/10">
                                                        <div
                                                            className={`h-full transition-all duration-300 ${
                                                                hpPercent > 50
                                                                    ? 'bg-gradient-to-r from-emerald-500 to-green-400'
                                                                    : hpPercent > 25
                                                                    ? 'bg-gradient-to-r from-yellow-500 to-amber-400'
                                                                    : 'bg-gradient-to-r from-red-600 to-rose-500'
                                                            }`}
                                                            style={{ width: `${hpPercent}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Action Buttons */}
                                                <div className="flex items-center gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => onSetMonsterMode && onSetMonsterMode(monsterDocId, 'stand')}
                                                        className={`flex-1 py-1.5 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow ${
                                                            isStand
                                                                ? 'bg-sky-600 hover:bg-sky-500 text-white border-2 border-sky-300 shadow-sky-500/30 font-black'
                                                                : 'bg-gray-800/90 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700/60'
                                                        }`}
                                                        title="Монстр стоит на месте и удерживает позицию"
                                                    >
                                                        <span>🛑</span>
                                                        <span>Стоять на месте</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => onSetMonsterMode && onSetMonsterMode(monsterDocId, 'patrol')}
                                                        className={`flex-1 py-1.5 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow ${
                                                            isPatrol
                                                                ? isKotofey
                                                                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-2 border-emerald-300 shadow-emerald-600/30 font-black'
                                                                    : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white border-2 border-rose-300 shadow-red-600/30 font-black'
                                                                : 'bg-gray-800/90 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700/60'
                                                        }`}
                                                        title={isKotofey ? 'Котофей патрулирует и ремонтирует постройки' : 'Монстр патрулирует район и атакует чужие постройки'}
                                                    >
                                                        <span>{isKotofey ? '💚' : '⚔️'}</span>
                                                        <span>Патрулировать</span>
                                                    </button>

                                                    {onFocusBuilding && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleFocus(monster)}
                                                            className="py-1.5 px-2.5 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700/60 text-xs font-bold transition-colors"
                                                            title="Перейти к монстру на карте"
                                                        >
                                                            📍
                                                        </button>
                                                    )}
                                                </div>

                                                {onSetMonsterWalkBridges && (
                                                    <label className="flex items-center gap-2 text-sm text-gray-200">
                                                        <input type="checkbox" checked={monster.monsterWalkBridges === true}
                                                            onChange={event => onSetMonsterWalkBridges(monsterDocId, event.currentTarget.checked)} />
                                                        Ходит по мостам
                                                    </label>
                                                )}
                                                {isKotofey && onUpdateKotofeySettings && (
                                                    <KotofeyControlsPanel
                                                        compact
                                                        buildingId={info.id}
                                                        settings={monster.kotofeySettings}
                                                        onChange={(patch) => onUpdateKotofeySettings(monsterDocId, patch)}
                                                    />
                                                )}
                                                {isTroll && onUpdateTrollSettings && (
                                                    <TrollControlsPanel
                                                        compact
                                                        monsterMode={monster.monsterMode || 'stand'}
                                                        trollSettings={monster.trollSettings}
                                                        onSetMode={(mode) => onSetMonsterMode && onSetMonsterMode(monsterDocId, mode)}
                                                        onChange={(patch) => onUpdateTrollSettings(monsterDocId, patch)}
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer notes */}
                <div className="px-4 sm:px-6 py-2.5 bg-gray-950 border-t border-gray-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
                    <div className="flex items-center gap-1.5">
                        <span>💡</span>
                        <span>
                            Сбор в 1 клик охватывает все созревшие культуры и готовую продукцию по всей вашей территории.
                        </span>
                    </div>
                    {hasEgyptianObelisk ? (
                        <span className="text-emerald-400 font-bold">
                            ✨ Эффект обелиска активен: кулдаун отсутствует
                        </span>
                    ) : (
                        <span className="text-amber-400 font-bold">
                            Кулдаун экспресс-сбора: 30 минут
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
});
