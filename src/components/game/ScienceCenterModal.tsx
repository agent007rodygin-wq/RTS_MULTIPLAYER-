import React, { useState } from 'react';
import {
    SCIENCE_RESEARCH_DEFINITIONS,
    ScienceResearchDef,
    hasScienceResearch,
    RoadWorkerMode,
} from '../../game/research/scienceResearchLogic';

export interface ScienceCenterModalProps {
    isOpen: boolean;
    onClose: () => void;
    playerGold: number;
    playerRubies: number;
    researches: string[];
    onUnlockResearch: (researchId: string) => Promise<boolean> | boolean;
    coinImageUrl?: string;
    roadWorkerMode?: RoadWorkerMode;
    onSelectRoadWorkerMode?: (mode: RoadWorkerMode) => void;
}

export const ScienceCenterModal: React.FC<ScienceCenterModalProps> = ({
    isOpen,
    onClose,
    playerGold,
    playerRubies,
    researches,
    onUnlockResearch,
    coinImageUrl = '/buildings/ресурсы/Ресурсы/Монеты/999.webp',
    roadWorkerMode = 'free',
    onSelectRoadWorkerMode,
}) => {
    const [processingId, setProcessingId] = useState<string | null>(null);

    if (!isOpen) return null;

    const hasBaseArrow = hasScienceResearch('road_worker_arrow', researches);
    const hasRightArrow = hasScienceResearch('road_worker_dir_right', researches);
    const hasLeftArrow = hasScienceResearch('road_worker_dir_left', researches);
    const hasStraightArrow = hasScienceResearch('road_worker_dir_straight', researches);

    const handleUnlock = async (def: ScienceResearchDef) => {
        if (processingId) return;
        if (def.requiredResearchId && !hasScienceResearch(def.requiredResearchId, researches)) return;
        if (playerGold < def.costGold) return;
        setProcessingId(def.id);
        try {
            await onUnlockResearch(def.id);
        } finally {
            setProcessingId(null);
        }
    };

    const getEffectDescription = (def: ScienceResearchDef) => {
        switch (def.id) {
            case 'nuclear_bomb_speed':
                return '⚡ Эффект: время созревания бомб -5%';
            case 'road_worker_arrow':
                return '⚡ Эффект: запускает стрелу автосбора монет и урожая вдоль дорог';
            case 'road_worker_dir_right':
                return '⚡ Эффект: сборщик летит строго вправо вдоль дороги, собирая ряд';
            case 'road_worker_dir_left':
                return '⚡ Эффект: сборщик летит строго влево вдоль дороги, собирая ряд';
            case 'road_worker_dir_straight':
                return '⚡ Эффект: сборщик летит строго прямо по текущей линии дороги';
            case 'garden_brush_harvest':
                return '⚡ Эффект: открывает кнопку и режим быстрого сбора кистью';
            default:
                return '⚡ Постоянный эффект';
        }
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
            <div className="relative w-full max-w-2xl bg-gradient-to-b from-slate-900 via-slate-900/95 to-slate-950 text-white rounded-3xl border border-cyan-500/40 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-32 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

                {/* Header */}
                <div className="relative p-5 sm:p-6 pb-4 border-b border-white/10 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-500 p-0.5 shadow-lg shadow-cyan-500/30 flex items-center justify-center flex-shrink-0">
                            <div className="w-full h-full bg-slate-900/80 rounded-[14px] flex items-center justify-center text-3xl">
                                🔬
                            </div>
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-sky-200 to-blue-400">
                                    Научный центр
                                </h2>
                                <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    Лаборатория
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                                Исследования и инновационные технологии для развития вашего города
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer flex-shrink-0"
                        title="Закрыть"
                    >
                        ✕
                    </button>
                </div>

                {/* Balance bar */}
                <div className="bg-slate-950/60 px-6 py-2.5 border-b border-white/5 flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-400 font-medium">Ваш баланс:</span>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1.5 font-bold text-amber-300">
                            <img src={coinImageUrl} alt="Золото" className="w-4 h-4 object-contain inline-block" />
                            <span>{playerGold.toLocaleString('ru-RU')}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold text-cyan-300">
                            <span>💎</span>
                            <span>{playerRubies.toLocaleString('ru-RU')}</span>
                        </div>
                    </div>
                </div>

                {/* Researches List */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
                    {/* Active Arrow Control Panel (if road worker arrow is learned) */}
                    {hasBaseArrow && onSelectRoadWorkerMode && (
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-950/40 via-slate-900/90 to-slate-950 border border-cyan-500/40 shadow-xl">
                            <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="text-xl">🏹</span>
                                    <div>
                                        <h3 className="font-extrabold text-sm sm:text-base text-cyan-200">
                                            Активное умение дорожной стрелы
                                        </h3>
                                        <p className="text-[11px] text-slate-300">
                                            Выберите, как будет лететь стрела при клике на сбор урожая или монет:
                                        </p>
                                    </div>
                                </div>
                                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                                    Автосборщик
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                                {/* Mode: Free */}
                                <button
                                    onClick={() => onSelectRoadWorkerMode('free')}
                                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                        roadWorkerMode === 'free'
                                            ? 'bg-cyan-600/30 border-cyan-400 text-white shadow-md shadow-cyan-500/20 ring-1 ring-cyan-400/50'
                                            : 'bg-slate-900/80 border-white/10 hover:border-cyan-500/40 text-slate-300'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-lg">🔄</span>
                                        {roadWorkerMode === 'free' && (
                                            <span className="text-[9px] font-bold bg-cyan-500/30 text-cyan-200 px-1.5 py-0.2 rounded">✓</span>
                                        )}
                                    </div>
                                    <span className="text-xs font-bold leading-tight">Свободный</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5">По всем дорогам</span>
                                </button>

                                {/* Mode: Right */}
                                <button
                                    onClick={() => hasRightArrow && onSelectRoadWorkerMode('right')}
                                    disabled={!hasRightArrow}
                                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                                        !hasRightArrow
                                            ? 'bg-slate-950/60 border-white/5 opacity-50 cursor-not-allowed text-slate-500'
                                            : roadWorkerMode === 'right'
                                                ? 'bg-emerald-600/30 border-emerald-400 text-white shadow-md shadow-emerald-500/20 ring-1 ring-emerald-400/50 cursor-pointer'
                                                : 'bg-slate-900/80 border-white/10 hover:border-emerald-500/40 text-slate-300 cursor-pointer'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-lg">➡️</span>
                                        {roadWorkerMode === 'right' ? (
                                            <span className="text-[9px] font-bold bg-emerald-500/30 text-emerald-200 px-1.5 py-0.2 rounded">✓</span>
                                        ) : !hasRightArrow ? (
                                            <span className="text-[9px] text-slate-500">🔒</span>
                                        ) : null}
                                    </div>
                                    <span className="text-xs font-bold leading-tight">Вправо</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5">Вдоль ряда направо</span>
                                </button>

                                {/* Mode: Left */}
                                <button
                                    onClick={() => hasLeftArrow && onSelectRoadWorkerMode('left')}
                                    disabled={!hasLeftArrow}
                                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                                        !hasLeftArrow
                                            ? 'bg-slate-950/60 border-white/5 opacity-50 cursor-not-allowed text-slate-500'
                                            : roadWorkerMode === 'left'
                                                ? 'bg-emerald-600/30 border-emerald-400 text-white shadow-md shadow-emerald-500/20 ring-1 ring-emerald-400/50 cursor-pointer'
                                                : 'bg-slate-900/80 border-white/10 hover:border-emerald-500/40 text-slate-300 cursor-pointer'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-lg">⬅️</span>
                                        {roadWorkerMode === 'left' ? (
                                            <span className="text-[9px] font-bold bg-emerald-500/30 text-emerald-200 px-1.5 py-0.2 rounded">✓</span>
                                        ) : !hasLeftArrow ? (
                                            <span className="text-[9px] text-slate-500">🔒</span>
                                        ) : null}
                                    </div>
                                    <span className="text-xs font-bold leading-tight">Влево</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5">Вдоль ряда налево</span>
                                </button>

                                {/* Mode: Straight */}
                                <button
                                    onClick={() => hasStraightArrow && onSelectRoadWorkerMode('straight')}
                                    disabled={!hasStraightArrow}
                                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                                        !hasStraightArrow
                                            ? 'bg-slate-950/60 border-white/5 opacity-50 cursor-not-allowed text-slate-500'
                                            : roadWorkerMode === 'straight'
                                                ? 'bg-cyan-600/30 border-cyan-400 text-white shadow-md shadow-cyan-500/20 ring-1 ring-cyan-400/50 cursor-pointer'
                                                : 'bg-slate-900/80 border-white/10 hover:border-cyan-500/40 text-slate-300 cursor-pointer'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-lg">↕️</span>
                                        {roadWorkerMode === 'straight' ? (
                                            <span className="text-[9px] font-bold bg-cyan-500/30 text-cyan-200 px-1.5 py-0.2 rounded">✓</span>
                                        ) : !hasStraightArrow ? (
                                            <span className="text-[9px] text-slate-500">🔒</span>
                                        ) : null}
                                    </div>
                                    <span className="text-xs font-bold leading-tight">По прямой</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5">Без поворотов</span>
                                </button>

                                {/* Mode: Off */}
                                <button
                                    onClick={() => onSelectRoadWorkerMode('off')}
                                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                        roadWorkerMode === 'off'
                                            ? 'bg-amber-600/30 border-amber-400 text-white shadow-md shadow-amber-500/20 ring-1 ring-amber-400/50'
                                            : 'bg-slate-900/80 border-white/10 hover:border-amber-500/40 text-slate-300'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-lg">⏸️</span>
                                        {roadWorkerMode === 'off' && (
                                            <span className="text-[9px] font-bold bg-amber-500/30 text-amber-200 px-1.5 py-0.2 rounded">✓</span>
                                        )}
                                    </div>
                                    <span className="text-xs font-bold leading-tight">Выключить</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5">Ручной сбор</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {SCIENCE_RESEARCH_DEFINITIONS.map(def => {
                        const isLearned = hasScienceResearch(def.id, researches);
                        const isPrereqMet = !def.requiredResearchId || hasScienceResearch(def.requiredResearchId, researches);
                        const canAfford = playerGold >= def.costGold;
                        const isProcessing = processingId === def.id;

                        return (
                            <div
                                key={def.id}
                                className={`relative p-5 rounded-2xl border transition-all ${
                                    isLearned
                                        ? 'bg-gradient-to-br from-emerald-950/30 via-slate-900/60 to-slate-900/80 border-emerald-500/40 shadow-lg shadow-emerald-950/20'
                                        : isPrereqMet && canAfford
                                            ? 'bg-gradient-to-br from-slate-900/90 to-slate-950 border-cyan-500/30 hover:border-cyan-400/60 shadow-lg'
                                            : 'bg-slate-900/60 border-white/10 opacity-75'
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-start gap-4">
                                        <div className="w-12 h-12 rounded-xl bg-slate-800/90 border border-white/10 flex items-center justify-center text-2xl flex-shrink-0 shadow-inner">
                                            {def.icon}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="font-black text-base sm:text-lg text-white">
                                                    {def.title}
                                                </h3>
                                                {def.badgeText && (
                                                    <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                                        {def.badgeText}
                                                    </span>
                                                )}
                                                {isLearned && (
                                                    <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                                        ✓ Изучено
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                                                {def.description}
                                            </p>
                                            {def.requiredResearchId && !isPrereqMet && (
                                                <div className="mt-2 text-[11px] font-semibold text-rose-300/90 flex items-center gap-1">
                                                    <span>🔒 Требуется изучить:</span>
                                                    <span className="underline">{def.requiredResearchTitle || def.requiredResearchId}</span>
                                                </div>
                                            )}
                                            <div className="mt-2.5 flex items-center gap-3 text-[11px] text-cyan-300/80">
                                                <span>{getEffectDescription(def)}</span>
                                                <span>•</span>
                                                <span>Действует навсегда</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action button */}
                                    <div className="flex items-center sm:flex-col sm:items-end justify-between sm:justify-center gap-2 flex-shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
                                        {isLearned ? (
                                            <div className="px-4 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-extrabold text-xs flex items-center gap-1.5 shadow-sm">
                                                <span>✅</span>
                                                <span>Изучено</span>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex items-center gap-1.5 text-sm font-black text-amber-300">
                                                    <img src={coinImageUrl} alt="Золото" className="w-4 h-4 object-contain inline-block" />
                                                    <span>{def.costGold.toLocaleString('ru-RU')}</span>
                                                </div>

                                                <button
                                                    onClick={() => handleUnlock(def)}
                                                    disabled={!isPrereqMet || !canAfford || isProcessing}
                                                    className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md flex items-center gap-1.5 whitespace-nowrap ${
                                                        isPrereqMet && canAfford && !isProcessing
                                                            ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-600/30 border border-cyan-400/40 cursor-pointer active:scale-95'
                                                            : 'bg-slate-800 text-slate-500 border border-white/5 cursor-not-allowed opacity-60'
                                                    }`}
                                                >
                                                    {isProcessing ? (
                                                        <span>Изучение...</span>
                                                    ) : !isPrereqMet ? (
                                                        <span>Заблокировано</span>
                                                    ) : !canAfford ? (
                                                        <span>Не хватает монет</span>
                                                    ) : (
                                                        <span>Изучить</span>
                                                    )}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="p-4 sm:p-5 bg-slate-950/80 border-t border-white/10 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">
                        Изученные технологии применяются сразу ко всем вашим постройкам.
                    </span>
                    <button
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-all cursor-pointer flex-shrink-0"
                    >
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    );
};
