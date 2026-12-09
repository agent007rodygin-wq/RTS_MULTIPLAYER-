import { airportFootprint } from '../../game/buildings/airport';
import type { GameLanguage } from './LanguageSelector';
import { buildMenuText, constructionBuildingName, constructionItemName, constructionMonsterDescription } from './buildMenuLanguage';
import React, { memo, useMemo } from 'react';
import { CloseIcon } from '../../../components/IconComponents';
import type { Building } from '../../../types';
import { BuildingType } from '../../../types';
import { canBuyMonsterWithCoins } from '../../game/monsters/coinPurchasableMonsterIds';

export interface BuildConfirmationModalProps {
    language?: GameLanguage;
    isOpen: boolean;
    building: Building | null;
    coords: { x: number; y: number };
    onClose: () => void;
    onBackToMenu: () => void;
    onConfirmBuild: (traceId: string, purchaseOnBlackMarket?: boolean, purchaseWithCoins?: boolean) => void;
    onRotateAirport?: () => void;
    onOpenBlackMarket?: () => void;
    onBuyMissingGold: (amount: number) => void;
    playerGold: number;
    isBuildingActionProcessing: boolean;
    inventory: Record<string | number, number>;
    rubyImageUrl: string;
    coinImageUrl: string;
    populationImageUrl: string;
    recordRuntimeTraceStage?: (category: string, traceId: string, event: string, data?: any) => void;
    getCanonicalItemName: (id: string | number, fallbackName?: string, buildingId?: string | number) => string;
    isTutorialFree?: boolean;
}

const formatBuildDuration = (language: GameLanguage, seconds?: number) => {
    const sec = language === 'en' ? 's' : 'с';
    const min = language === 'en' ? 'm' : 'м';
    const totalSeconds = Math.max(0, Math.floor(seconds || 0));
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = totalSeconds % 60;
    if (minutes <= 0) return `${remainingSeconds}${sec}`;
    if (remainingSeconds === 0) return `${minutes}${min}`;
    return `${minutes}${min} ${remainingSeconds}${sec}`;
};

const BuildConfirmationModalComponent: React.FC<BuildConfirmationModalProps> = ({
    language = 'ru',
    isOpen,
    building,
    coords,
    onClose,
    onBackToMenu,
    onConfirmBuild,
    onRotateAirport,
    onOpenBlackMarket,
    onBuyMissingGold,
    playerGold,
    isBuildingActionProcessing,
    inventory,
    rubyImageUrl,
    coinImageUrl,
    populationImageUrl,
    recordRuntimeTraceStage,
    getCanonicalItemName,
    isTutorialFree = false
}) => {
    const t = (text: string) => buildMenuText(language, text);
    const airport = airportFootprint(building?.id);
    const missingResources = useMemo(() => {
        if (!building?.constructionRequirements?.resources) return [];
        return building.constructionRequirements.resources.filter(req => (Number(inventory[req.id]) || 0) < (req.amount || 0));
    }, [building, inventory]);
    const hasMissingResources = missingResources.length > 0;
    const coinMonsterPrice = canBuyMonsterWithCoins(building?.id) ? Number(building?.price) || 0 : 0;

    const openTimeRef = React.useRef(0);
    React.useEffect(() => {
        if (isOpen) {
            openTimeRef.current = Date.now();
        }
    }, [isOpen]);

    if (!isOpen || !building) return null;

    const missingGold = isTutorialFree || building.rubyPrice
        ? 0
        : Math.max(0, (building.price || 0) - playerGold);

    const handleConfirm = (purchaseOnBlackMarket = false, purchaseWithCoins = false) => {
        if (!building || isBuildingActionProcessing) return;
        if (Date.now() - openTimeRef.current < 400) return;
        const traceId = `build-${Date.now()}-${building.id}-${coords.x}-${coords.y}`;
        recordRuntimeTraceStage?.('build', traceId, 'click', {
            buildingId: building.id,
            x: coords.x,
            y: coords.y,
        });
        onConfirmBuild(traceId, purchaseOnBlackMarket, purchaseWithCoins);
    };

    const handleBackdropClose = () => {
        if (isBuildingActionProcessing) return;
        if (Date.now() - openTimeRef.current < 400) return;
        onClose();
    };

    return (
        <div
            className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in"
            onClick={handleBackdropClose}
                        aria-label={t("Закрыть")}
        >
            <div
                className="w-full max-w-sm max-h-[calc(100vh-20px)] bg-gradient-to-b from-gray-900 via-gray-950 to-black border-2 border-purple-500/50 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.3)] flex flex-col overflow-hidden text-white animate-scale-up"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-3 sm:p-4 border-b border-purple-500/30 bg-purple-950/30 flex justify-between items-center shrink-0">
                    <div className="flex items-center gap-2">
                        <span className="text-xl">🏗️</span>
                        <h2 className="text-lg font-black building-title-shimmer">
                            {constructionBuildingName(language, building)}
                        </h2>
                    </div>
                    <button
                        onClick={handleBackdropClose}
                        disabled={isBuildingActionProcessing}
                        className={`w-8 h-8 rounded-full bg-gray-800 hover:bg-red-600/80 border border-white/10 hover:border-red-500 flex items-center justify-center text-gray-300 hover:text-white transition-all duration-200 ${isBuildingActionProcessing ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                        ✕
                    </button>
                </div>
                <div className="p-3 sm:p-5 overflow-y-auto flex-1 min-h-0" style={{ WebkitOverflowScrolling: 'touch' }}>
                    <div className="w-full h-40 bg-black/50 border border-purple-500/30 rounded-xl mb-4 flex items-center justify-center p-3 shadow-inner">
                        <img src={building.imageUrl} alt={constructionBuildingName(language, building)} className="max-w-full max-h-full object-contain filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]" />
                    </div>
                    {airport && onRotateAirport && (
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <span>{airport.width} × {airport.height} {language === 'en' ? 'tiles' : 'тайлов'}</span>
                            <button type="button" disabled={isBuildingActionProcessing} onClick={onRotateAirport}
                                className="rounded-lg border border-purple-500/50 bg-purple-950 px-3 py-2">
                                {language === 'en' ? 'Rotate 90°' : 'Повернуть на 90°'}
                            </button>
                        </div>
                    )}
                    {building.type === BuildingType.Storage && (
                        <p className="text-xs text-purple-200/80 leading-5 mb-4 bg-purple-950/30 p-2.5 rounded-xl border border-purple-500/20">
                            {t("Хранилище нужно, чтобы хранить накопленные монеты. Чем больше у вас монет, тем больше нужно хранилищ. При взрыве часть монет перейдет к нападающему.")}
                        </p>
                    )}
                    {building.stats?.isMonster && building.description && (
                        <div className="text-xs text-purple-100/90 leading-5 mb-3 bg-purple-950/30 p-2.5 rounded-xl border border-purple-500/20 space-y-1">
                            <p>{language === 'en' ? constructionMonsterDescription(building) : building.description}</p>
                            {language === 'ru' && building.englishDescription && (
                                <p className="text-[11px] text-gray-400 italic">{building.englishDescription}</p>
                            )}
                        </div>
                    )}
                    <div className="bg-gray-900/60 p-3.5 rounded-xl border border-purple-500/20 shadow-md space-y-2 text-xs">
                        <div className="flex justify-between items-center">
                            <span className="text-purple-300/80 font-medium">{t("Прочность:")}</span>
                            <span className="text-white font-bold">{building.stats.durability}</span>
                        </div>
                        {building.stats.damage && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{building.stats.monsterDamage ? t("Постройкам:") : t("Урон:")}</span>
                                <span className="text-red-400 font-bold">
                                    {building.stats.damage}
                                    {building.stats.damageWithStatue ? ` (${language === "en" ? "with a statue: up to" : "со статуей до"} ${building.stats.damageWithStatue})` : ''}
                                </span>
                            </div>
                        )}
                        {building.stats.monsterDamage && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Монстрам:")}</span>
                                <span className="text-orange-400 font-bold">
                                    {building.stats.monsterDamage}
                                    {building.stats.monsterDamageWithStatue ? ` (${language === "en" ? "with a statue: up to" : "со статуей до"} ${building.stats.monsterDamageWithStatue})` : ''}
                                </span>
                            </div>
                        )}
                        {building.stats.hates && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Ненавидит (x2):")}</span>
                                <span className="text-rose-300 font-bold">😡 {t(building.stats.hates)}</span>
                            </div>
                        )}
                        {building.stats.repair && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Чинит постройки:")}</span>
                                <span className="text-emerald-400 font-bold">
                                    +{building.stats.repair}
                                    {building.stats.repairWithStatue ? ` (${language === "en" ? "up to" : "до"} +${building.stats.repairWithStatue})` : ''}
                                    {building.stats.loves ? ` (x2 «${t(building.stats.loves)}»)` : ''}
                                </span>
                            </div>
                        )}
                        {building.stats.loves && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Любит:")}</span>
                                <span className="text-pink-300 font-bold">❤️ {t(building.stats.loves)}</span>
                            </div>
                        )}
                        <div className="flex justify-between items-center">
                            <span className="text-purple-300/80 font-medium">{t("Время строительства:")}</span>
                            <span className="text-white font-bold">{isTutorialFree ? t("0с (Мгновенно)") : formatBuildDuration(language, building.stats.constructionTimeSeconds)}</span>
                        </div>
                        {building.stats.increasesGoldCapacity && (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Вместимость золота:")}</span>
                                <span className="text-yellow-300 font-bold flex items-center gap-1">
                                    <img src={coinImageUrl} alt="Gold" className="w-3.5 h-3.5 object-contain" />
                                    +{building.stats.increasesGoldCapacity.toLocaleString()}
                                </span>
                            </div>
                        )}
                        {building.stats.populationBonus ? (
                            <div className="flex justify-between items-center">
                                <span className="text-purple-300/80 font-medium">{t("Дает населения:")}</span>
                                <span className="text-emerald-400 font-bold">+{building.stats.populationBonus}</span>
                            </div>
                        ) : null}
                        {building.constructionRequirements.resources && building.constructionRequirements.resources.length > 0 && (
                            <div className="mt-2.5 pt-2.5 border-t border-purple-500/20">
                                <div className="text-purple-300/90 mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                                    <span>{t("Требуемые ресурсы:")}</span>
                                    {hasMissingResources && onOpenBlackMarket && (
                                        <button
                                            type="button"
                                            onClick={onOpenBlackMarket}
                                            className="text-[11px] text-yellow-400 hover:text-yellow-300 font-bold underline cursor-pointer"
                                        >
                                            {t("🏴‍☠️ Черный рынок")}
                                        </button>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {building.constructionRequirements.resources.map(req => {
                                        const have = Number(inventory[req.id]) || 0;
                                        const need = req.amount || 0;
                                        const missing = Math.max(0, need - have);
                                        const hasEnough = have >= need;

                                        return (
                                            <span
                                                key={req.id}
                                                onClick={() => {
                                                    if (!hasEnough && onOpenBlackMarket) {
                                                        onOpenBlackMarket();
                                                    }
                                                }}
                                                className={`px-2 py-1 rounded-lg text-[11px] flex flex-wrap items-center gap-1 transition-all ${
                                                    hasEnough
                                                        ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-500/30'
                                                        : 'bg-red-950/60 text-red-200 border border-red-500/50 hover:bg-red-900/70 cursor-pointer shadow-sm'
                                                }`}
                                                title={!hasEnough ? t("Нажмите, чтобы докупить на черном рынке") : undefined}
                                            >
                                                <span>{constructionItemName(language, req.id, getCanonicalItemName(req.id, req.name, building.id))}:</span>
                                                <strong className={hasEnough ? 'text-emerald-300' : 'text-red-300'}>{have}/{need}</strong>
                                                {!hasEnough && (
                                                    <span className="text-[10px] text-amber-300 font-extrabold bg-red-950/90 px-1 py-0.2 rounded border border-red-500/40">
                                                        (-{missing})
                                                    </span>
                                                )}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Quick Button to Black Market if missing resources */}
                    {hasMissingResources && onOpenBlackMarket && (
                        <button
                            type="button"
                            onClick={onOpenBlackMarket}
                            className="mt-3 w-full py-2.5 px-3 rounded-xl text-xs font-black bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 hover:from-amber-500 hover:to-yellow-500 text-black shadow-lg shadow-amber-950/40 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer border border-yellow-400/50"
                        >
                            <span>🏴‍☠️</span>
                            <span>{t("Купить ресурсы на черном рынке")}</span>
                        </button>
                    )}

                    {!!building.blackMarketRubyPrice && !isTutorialFree && (
                        <button
                            type="button"
                            onClick={() => handleConfirm(true)}
                            disabled={isBuildingActionProcessing}
                            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-purple-400/40 bg-purple-800 px-4 py-3 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                        >
                            {t("🏴‍☠️ Черный рынок")} · {building.blackMarketRubyPrice}
                            <img src={rubyImageUrl} alt={language === 'en' ? 'rubies' : 'рубинов'} className="h-5 w-5 object-contain" />
                        </button>
                    )}

                    {coinMonsterPrice > 0 && !isTutorialFree && (
                        <button
                            type="button"
                            onClick={() => handleConfirm(false, true)}
                            disabled={isBuildingActionProcessing || playerGold < coinMonsterPrice}
                            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-800 px-4 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <img src={coinImageUrl} alt={language === 'en' ? 'coins' : 'монет'} className="h-5 w-5 object-contain" />
                            {language === 'en' ? `Buy for ${coinMonsterPrice.toLocaleString()} coins` : `Купить за ${coinMonsterPrice.toLocaleString()} монет`}
                        </button>
                    )}

                    <button
                        onClick={() => {
                            if (missingGold > 0) onBuyMissingGold(missingGold);
                            else handleConfirm();
                        }}
                        disabled={isBuildingActionProcessing}
                        className={`mt-4 w-full text-white font-black py-3 px-4 rounded-xl flex items-center justify-center transition-all shadow-lg text-sm border ${
                            isBuildingActionProcessing
                                ? 'bg-gray-800 border-transparent text-gray-500 cursor-not-allowed opacity-70'
                                : 'bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-950/50 border-emerald-400/30'
                        }`}
                    >
                        {isBuildingActionProcessing ? (
                            t("Строим...")
                        ) : missingGold > 0 ? (
                            language === 'en'
                                ? `Buy missing gold (${missingGold.toLocaleString()})`
                                : `Купить недостающее золото (${missingGold.toLocaleString()})`
                        ) : isTutorialFree ? (
                            <>
                                <img src={coinImageUrl} alt="Gold" className="w-5 h-5 mr-1.5 object-contain" />
                                <span className="text-emerald-400 font-bold">{t("0 (Бесплатно)")}</span>
                                <span className="ml-2">{t("Построить")}</span>
                            </>
                        ) : building.rubyPrice ? (
                            <>
                                <img src={rubyImageUrl} alt="Ruby" className="w-5 h-5 mr-1.5 object-contain" />
                                <span>{building.rubyPrice}</span>
                                {building.constructionRequirements.population ? (
                                    <>
                                        <span className="mx-2">•</span>
                                        <img src={populationImageUrl} alt="Population" className="w-5 h-5 mr-1 object-contain" />
                                        <span>{building.constructionRequirements.population}</span>
                                    </>
                                ) : null}
                                <span className="ml-2">{t("Построить")}</span>
                            </>
                        ) : (
                            <>
                                <img src={coinImageUrl} alt="Gold" className="w-5 h-5 mr-1.5 object-contain" />
                                <span>{building.price?.toLocaleString() || 0}</span>
                                {building.constructionRequirements.population ? (
                                    <>
                                        <span className="mx-2">•</span>
                                        <img src={populationImageUrl} alt="Population" className="w-5 h-5 mr-1 object-contain" />
                                        <span>{building.constructionRequirements.population}</span>
                                    </>
                                ) : null}
                                <span className="ml-2">{t("Построить")}</span>
                            </>
                        )}
                    </button>
                    <button
                        onClick={() => {
                            if (isBuildingActionProcessing) return;
                            if (Date.now() - openTimeRef.current < 400) return;
                            onBackToMenu();
                        }}
                        disabled={isBuildingActionProcessing}
                        className={`mt-2.5 w-full text-gray-300 hover:text-white font-bold py-2 px-4 rounded-xl transition-all text-xs border border-white/10 ${isBuildingActionProcessing ? 'bg-gray-800/70 cursor-not-allowed opacity-50' : 'bg-gray-800 hover:bg-gray-700'}`}
                    >
                        {t("← Назад к выбору")}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const BuildConfirmationModal = memo(BuildConfirmationModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen || prev.language !== next.language) return false;
    if (prev.building?.id !== next.building?.id) return false;
    if (prev.coords.x !== next.coords.x || prev.coords.y !== next.coords.y) return false;
    if (prev.isBuildingActionProcessing !== next.isBuildingActionProcessing) return false;
    if (prev.rubyImageUrl !== next.rubyImageUrl) return false;
    if (prev.coinImageUrl !== next.coinImageUrl) return false;
    if (prev.populationImageUrl !== next.populationImageUrl) return false;
    if (prev.inventory !== next.inventory || prev.playerGold !== next.playerGold) return false;
    if (prev.isTutorialFree !== next.isTutorialFree) return false;
    return true;
});

