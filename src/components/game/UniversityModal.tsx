import React, { useEffect, useMemo, useState } from 'react';
import { Lock, CheckCircle2, Sparkles, X, ArrowUpCircle, ShoppingBag } from 'lucide-react';
import {
    UNIVERSITY_ERAS,
    UNIVERSITY_RESOURCES,
    UNIVERSITY_TECHS,
    UniversityEraId,
    UniversityTechDef,
    hasUniversityTech,
} from '../../game/research/universityData';

export interface UniversityModalProps {
    isOpen: boolean;
    onClose: () => void;
    playerEra: UniversityEraId;
    learnedTechs: string[];
    playerGold: number;
    inventory: Record<number, number>;
    lastScienceCollectAt: number;
    onCollectScience: () => Promise<boolean> | boolean;
    onBuyResourcePack: (resourceId: number) => Promise<boolean> | boolean;
    onLearnTech: (techId: string) => Promise<boolean> | boolean;
    onAdvanceEra: (targetEra: UniversityEraId) => Promise<boolean> | boolean;
}

const COLLECT_COOLDOWN_MS = 30 * 60 * 1000;

export const UniversityModal: React.FC<UniversityModalProps> = ({
    isOpen,
    onClose,
    playerEra,
    learnedTechs,
    playerGold,
    inventory,
    lastScienceCollectAt,
    onCollectScience,
    onBuyResourcePack,
    onLearnTech,
    onAdvanceEra,
}) => {
    const [selectedTechId, setSelectedTechId] = useState<string | null>(null);
    const [showSupplyShop, setShowSupplyShop] = useState(false);
    const [busyAction, setBusyAction] = useState<string | null>(null);
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => {
        if (!isOpen) return;
        setNowMs(Date.now());
        const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) {
            setSelectedTechId(null);
            setShowSupplyShop(false);
        }
    }, [isOpen]);

    const resourceById = useMemo(() => {
        const map = new Map<number, (typeof UNIVERSITY_RESOURCES)[number]>();
        for (const r of UNIVERSITY_RESOURCES) map.set(r.id, r);
        return map;
    }, []);

    const selectedTech = useMemo(
        () => UNIVERSITY_TECHS.find((t) => t.id === selectedTechId) ?? null,
        [selectedTechId],
    );

    if (!isOpen) return null;

    const collectRemainingMs = Math.max(0, (lastScienceCollectAt || 0) + COLLECT_COOLDOWN_MS - nowMs);
    const canCollectNow = collectRemainingMs === 0;
    const formatCooldown = (ms: number) => {
        const totalSec = Math.ceil(ms / 1000);
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const currentEraDef = UNIVERSITY_ERAS.find((e) => e.era === playerEra) ?? UNIVERSITY_ERAS[0];
    const nextEraDef = UNIVERSITY_ERAS.find((e) => e.era === (playerEra + 1)) ?? null;

    const canAdvanceNextEra = (() => {
        if (!nextEraDef) return false;
        if (playerGold < nextEraDef.advanceGoldCost) return false;
        for (const reqId of nextEraDef.requiredTechIds) {
            if (!hasUniversityTech(reqId, learnedTechs)) return false;
        }
        for (const [resIdStr, amt] of Object.entries(nextEraDef.advanceResources)) {
            if ((inventory[Number(resIdStr)] || 0) < amt) return false;
        }
        return true;
    })();

    const canLearnTech = (tech: UniversityTechDef) => {
        if (tech.era > playerEra) return false;
        if (hasUniversityTech(tech.id, learnedTechs)) return false;
        if (tech.requiredTechId && !hasUniversityTech(tech.requiredTechId, learnedTechs)) return false;
        if (playerGold < tech.costGold) return false;
        for (const [resIdStr, amt] of Object.entries(tech.costResources)) {
            if ((inventory[Number(resIdStr)] || 0) < amt) return false;
        }
        return true;
    };

    const handleRun = async (key: string, fn: () => Promise<boolean> | boolean) => {
        if (busyAction) return;
        setBusyAction(key);
        try {
            await fn();
        } finally {
            setBusyAction(null);
        }
    };

    return (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md">
            <div className="relative w-full max-w-6xl bg-gradient-to-b from-slate-900 via-[#121728] to-slate-950 text-white rounded-2xl border border-amber-500/35 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
                {/* Header */}
                <div className="relative px-4 sm:px-6 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60">
                    <div className="flex items-center gap-3">
                        <img
                            src={currentEraDef.imageUrl}
                            alt={currentEraDef.title}
                            className="w-12 h-12 rounded-xl object-contain bg-slate-900/80 border border-amber-400/35 p-1 shrink-0"
                        />
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-lg sm:text-xl font-black text-amber-200">
                                    Университет — Эпоха {currentEraDef.roman}: {currentEraDef.title}
                                </h2>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35">
                                    Изучено: {learnedTechs.length} / {UNIVERSITY_TECHS.length}
                                </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-0.5">{currentEraDef.subtitle}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => handleRun('collect', onCollectScience)}
                            disabled={!canCollectNow || busyAction !== null}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                                canCollectNow
                                    ? 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-400/60 text-white cursor-pointer shadow-lg shadow-emerald-900/40'
                                    : 'bg-slate-800/80 border-white/10 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            {canCollectNow ? 'Собрать науку' : `Лекция: ${formatCooldown(collectRemainingMs)}`}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowSupplyShop((v) => !v)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                                showSupplyShop
                                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                                    : 'bg-slate-800/80 hover:bg-slate-700/80 border-white/15 text-slate-200'
                            }`}
                        >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Закупка ресурсов
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition cursor-pointer"
                            title="Закрыть"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* 8 Science Resources Strip */}
                <div className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-slate-900/70 flex items-center gap-2 overflow-x-auto">
                    <div className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-xs font-bold text-amber-200">
                        🪙 {playerGold.toLocaleString('ru-RU')}
                    </div>
                    {UNIVERSITY_RESOURCES.map((res) => {
                        const count = inventory[res.id] || 0;
                        return (
                            <div
                                key={res.id}
                                className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/75 border border-white/10 text-xs"
                                title={res.name}
                            >
                                <img src={res.imageUrl} alt={res.name} className="w-4 h-4 object-contain" />
                                <span className="text-slate-300 font-medium">{res.shortName}:</span>
                                <span className="font-bold text-white">{count}</span>
                            </div>
                        );
                    })}
                </div>

                {/* Optional Compact Resource Purchase Bar */}
                {showSupplyShop && (
                    <div className="px-4 sm:px-6 py-2.5 border-b border-amber-400/20 bg-amber-950/20 flex items-center gap-2 overflow-x-auto">
                        <span className="text-[11px] font-bold text-amber-200 shrink-0 mr-1">Поставка за монеты:</span>
                        {UNIVERSITY_RESOURCES.map((res) => {
                            const affordable = playerGold >= res.packGoldCost;
                            return (
                                <button
                                    key={res.id}
                                    type="button"
                                    disabled={!affordable || busyAction !== null}
                                    onClick={() => handleRun(`buy-${res.id}`, () => onBuyResourcePack(res.id))}
                                    className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                                        affordable
                                            ? 'bg-slate-900/90 hover:bg-slate-800 border-amber-400/40 text-white cursor-pointer'
                                            : 'bg-slate-900/40 border-white/5 text-slate-500 cursor-not-allowed'
                                    }`}
                                >
                                    <img src={res.imageUrl} alt={res.name} className="w-4 h-4 object-contain" />
                                    <span>+{res.packAmount} {res.shortName}</span>
                                    <span className="text-amber-300">({res.packGoldCost.toLocaleString('ru-RU')})</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Main 4-Era Tech Tree Grid */}
                <div className="relative flex-1 min-h-0 overflow-auto p-4 sm:p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                        {UNIVERSITY_ERAS.map((eraDef) => {
                            const isEraUnlocked = eraDef.era <= playerEra;
                            const isCurrentEra = eraDef.era === playerEra;
                            const isNextEra = eraDef.era === playerEra + 1;
                            const eraTechs = UNIVERSITY_TECHS.filter((t) => t.era === eraDef.era);

                            return (
                                <div
                                    key={eraDef.era}
                                    className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 transition-all ${
                                        isEraUnlocked
                                            ? isCurrentEra
                                                ? 'bg-slate-800/55 border-amber-400/45 shadow-lg shadow-amber-950/30'
                                                : 'bg-slate-800/35 border-emerald-500/30'
                                            : 'bg-slate-950/75 border-white/10 opacity-65 saturate-50'
                                    }`}
                                >
                                    {/* Era Header */}
                                    <div className="flex items-center gap-2.5 pb-2 border-b border-white/10">
                                        <div className="relative w-11 h-11 rounded-xl bg-slate-900/90 border border-white/15 p-1 shrink-0 flex items-center justify-center">
                                            <img
                                                src={eraDef.imageUrl}
                                                alt={eraDef.title}
                                                className={`w-full h-full object-contain ${!isEraUnlocked ? 'grayscale opacity-50' : ''}`}
                                            />
                                            {!isEraUnlocked && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-black/45 rounded-xl">
                                                    <Lock className="w-4 h-4 text-slate-300" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5">
                                                <span className={`text-xs font-black uppercase tracking-wide ${
                                                    isEraUnlocked ? 'text-amber-300' : 'text-slate-400'
                                                }`}>
                                                    Эпоха {eraDef.roman}
                                                </span>
                                                {isCurrentEra && (
                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                                                        Текущая
                                                    </span>
                                                )}
                                                {!isEraUnlocked && <Lock className="w-3 h-3 text-slate-400" />}
                                            </div>
                                            <div className="text-sm font-bold text-white truncate">{eraDef.title}</div>
                                        </div>
                                    </div>

                                    {/* Era Tech Cards */}
                                    <div className="flex flex-col gap-2">
                                        {eraTechs.map((tech) => {
                                            const isLearned = hasUniversityTech(tech.id, learnedTechs);
                                            const isSelected = selectedTechId === tech.id;
                                            const prereqMet = !tech.requiredTechId || hasUniversityTech(tech.requiredTechId, learnedTechs);
                                            const isLockedByEra = !isEraUnlocked;

                                            // Visual states per user request:
                                            // - Locked era / locked prereq: gray + lock
                                            // - Current unlocked era, unlearned: muted gray; lights up when clicked/selected!
                                            // - Learned: bright emerald/gold
                                            let cardClass = '';
                                            if (isLearned) {
                                                cardClass = 'bg-emerald-950/60 border-emerald-400/60 text-white shadow-sm';
                                            } else if (isLockedByEra || !prereqMet) {
                                                cardClass = isSelected
                                                    ? 'bg-slate-800/85 border-slate-400/60 text-slate-200 ring-1 ring-slate-300/40'
                                                    : 'bg-slate-900/75 border-white/10 text-slate-500';
                                            } else if (isSelected) {
                                                cardClass = 'bg-amber-950/55 border-amber-400/80 text-white shadow-md shadow-amber-500/15 ring-1 ring-amber-300/60';
                                            } else {
                                                cardClass = 'bg-slate-900/65 hover:bg-slate-800/70 border-white/15 text-slate-300 opacity-75 hover:opacity-100';
                                            }

                                            return (
                                                <button
                                                    key={tech.id}
                                                    type="button"
                                                    onClick={() => setSelectedTechId((prev) => (prev === tech.id ? null : tech.id))}
                                                    className={`w-full text-left rounded-xl border px-3 py-2 transition-all cursor-pointer flex items-center gap-2.5 ${cardClass}`}
                                                >
                                                    <span className={`text-lg shrink-0 ${!isLearned && !isSelected ? 'grayscale-[60%]' : ''}`}>
                                                        {tech.icon}
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-bold truncate">{tech.title}</div>
                                                        <div className="text-[10px] opacity-80 truncate">{tech.shortEffect}</div>
                                                    </div>
                                                    {isLearned ? (
                                                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                                    ) : isLockedByEra || !prereqMet ? (
                                                        <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                    ) : null}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Advance to this next era button */}
                                    {isNextEra && (
                                        <div className="mt-auto pt-2 border-t border-white/10">
                                            <div className="text-[10px] text-slate-300 mb-1.5">
                                                Для перехода: 🪙 {eraDef.advanceGoldCost.toLocaleString('ru-RU')}
                                                {Object.entries(eraDef.advanceResources).map(([rId, amt]) => {
                                                    const r = resourceById.get(Number(rId));
                                                    return r ? ` · ${r.shortName} ${amt}` : '';
                                                }).join('')}
                                            </div>
                                            <button
                                                type="button"
                                                disabled={!canAdvanceNextEra || busyAction !== null}
                                                onClick={() => handleRun(`era-${eraDef.era}`, () => onAdvanceEra(eraDef.era))}
                                                className={`w-full py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 border transition ${
                                                    canAdvanceNextEra
                                                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 border-amber-300 cursor-pointer shadow-lg'
                                                        : 'bg-slate-900/70 text-slate-500 border-white/10 cursor-not-allowed'
                                                }`}
                                            >
                                                <ArrowUpCircle className="w-4 h-4" />
                                                Открыть Эпоху {eraDef.roman}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Compact Floating Detail Card (not fullscreen, dims tech back on close) */}
                    {selectedTech && (
                        <div className="mt-4 rounded-2xl border border-amber-400/50 bg-slate-900/95 p-4 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                                <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-2xl shrink-0">
                                    {selectedTech.icon}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-sm sm:text-base font-black text-amber-200">{selectedTech.title}</h3>
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-200 font-semibold">
                                            Эпоха {selectedTech.era}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-300 mt-0.5">{selectedTech.description}</p>
                                    <div className="text-[11px] text-emerald-300 font-semibold mt-1">
                                        Бонус: {selectedTech.shortEffect}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                                        <span className={`px-2 py-0.5 rounded-md border ${playerGold >= selectedTech.costGold ? 'bg-slate-950/70 border-amber-400/30 text-amber-200' : 'bg-red-950/50 border-red-500/40 text-red-300'}`}>
                                            🪙 {selectedTech.costGold.toLocaleString('ru-RU')}
                                        </span>
                                        {Object.entries(selectedTech.costResources).map(([rId, amt]) => {
                                            const r = resourceById.get(Number(rId));
                                            if (!r) return null;
                                            const have = inventory[r.id] || 0;
                                            const ok = have >= amt;
                                            return (
                                                <span
                                                    key={r.id}
                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${ok ? 'bg-slate-950/70 border-white/15 text-slate-200' : 'bg-red-950/50 border-red-500/40 text-red-300'}`}
                                                >
                                                    <img src={r.imageUrl} alt={r.name} className="w-3.5 h-3.5 object-contain" />
                                                    {r.shortName}: {have}/{amt}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                {hasUniversityTech(selectedTech.id, learnedTechs) ? (
                                    <span className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                                        <CheckCircle2 className="w-4 h-4" />
                                        Изучено
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={!canLearnTech(selectedTech) || busyAction !== null}
                                        onClick={() => handleRun(`learn-${selectedTech.id}`, () => onLearnTech(selectedTech.id))}
                                        className={`px-4 py-2 rounded-xl text-xs font-black border transition ${
                                            canLearnTech(selectedTech)
                                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 cursor-pointer shadow-lg'
                                                : 'bg-slate-800 text-slate-400 border-white/10 cursor-not-allowed'
                                        }`}
                                    >
                                        {selectedTech.era > playerEra
                                            ? `Нужна Эпоха ${selectedTech.era}`
                                            : selectedTech.requiredTechId && !hasUniversityTech(selectedTech.requiredTechId, learnedTechs)
                                                ? 'Требуется пред. наука'
                                                : 'Изучить'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setSelectedTechId(null)}
                                    className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                                    title="Свернуть описание"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
