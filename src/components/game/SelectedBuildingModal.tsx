import { BuildingSign } from './BuildingSign';
import { FINAL_GARDEN_STAGES, GARDEN_SKILL_COSTS, isSupportedGarden, type GardenSkill } from '../../game/farming/gardenTheft';
import type { TaxiWorld } from '../../game/taxi/taxiService';
import { constructionBuildingName, constructionItemName } from './buildMenuLanguage';
import { selectedBuildingDescription, useBuildingDetailLanguage } from './buildingDetailLanguage';
import { getBuildingUnloadBlockReason, isBuildingStorable } from '../../game/buildings/buildingUnloadEligibility.js';
import { remainingAccelerationCost } from '../../game/buildings/accelerationCost';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { BuildingType, type Building, type KotofeySettings, type TrollSettings, type PlacedBuilding, type Item } from '../../../types';
import {
    CloseIcon,
    DefenseIcon,
    TradeIcon,
    RepairIcon,
    ShieldIcon,
    MoveIcon,
    SellIcon
} from '../../../components/IconComponents';
import { PROTECTION_OPTIONS } from '../../game/ui/actionOptions';
import { isGeneralMarketBuilding, isMilitaryMarketBuilding } from '../../game/market/marketLogic';
import { generateDestructionInfo } from '../../../data/destructionWeapons';
import {
    FINANCIAL_INTELLIGENCE_IDS,
    EGYPTIAN_OBELISK_IDS,
    getFinancialCollectCooldownStatus,
    getWatchtowerTaxLimit,
    isBuildingReadyForCollection,
    checkHasProductionObelisk,
} from '../../game/economy/productionCollectLogic';
import { TaxiDepotModal } from './TaxiDepotModal';
import { BusStationModal } from './BusStationModal';
import { RailwayFleetPanel } from './RailwayFleetPanel';
import { FishingShipyardPanel } from './FishingShipyardPanel';
import { TownHallModal } from './TownHallModal';
import { getNextGardenBedStage, isGardenBedMaxStage, BONE_MEAL_ITEM_ID } from '../../game/farming/gardenBedLogic';
import { isKotofeyMonster, isHealerMonster, isMonsterAcademyBuilding } from '../../game/monsters/kotofeyLogic';
import { getGardenWorkerAction } from '../../game/farming/gardenWorkerAction.js';
import { DRAGON_FOREMAN_ID } from '../../game/monsters/monsterIds.js';
import { isTrollMonster } from '../../game/monsters/trollLogic';
import { getCustomMonsterScaledStats } from '../../game/monsters/statueBonusLogic';
import { KotofeyControlsPanel } from './KotofeyControlsPanel';
import { TrollControlsPanel } from './TrollControlsPanel';
import {
    isScienceCenterBuilding,
    isAtomicBombBuilding,
    getEffectiveBuildingWorkTimeSeconds,
    hasScienceResearch,
} from '../../game/research/scienceResearchLogic';
import { isUniversityBuilding, SIEGE_WORKSHOP_BUILDING_ID } from '../../game/research/universityData';
import { isMountainBuilding } from '../../game/buildings/mountainAutotile';
import { isRiverBuilding } from '../../game/buildings/riverAutotile';
import { resolveResourceImageUrl } from '../../game/assets/resourceQuality';

const BLD_UI_ASSETS = '/Gui/GUI_player_building/assets';

const WATCHTOWER_ID = 801;
export const WATCHTOWER_IDS = [801, 214, 215, 216];
export const isWatchtowerId = (id: number | string | undefined | null) => id != null && WATCHTOWER_IDS.includes(Number(id));
const MOUNTAIN_ID = 50005;
const RIVER_ID = 50004;
const AUCTION_ID = 311;
const TREBUCHET_ID = 703;
const MORTAR_ID = 704;
const STONE_BLOCK_ID = 10006;
const TREBUCHET_ANIM_DURATION = 2350;
const CANNON_IDS = [700, 701, 703, 365, 366, 367, 368, 369, 370, 382, 383, 384, 385];
const PROTECTED_TOWER_ID = 702;
const CASINO_IDS = [328, 329];
const TOWN_HALL_IDS = [301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 360, 361, 371, 381, 413, 414, 452, 726, 752];
const BANDIT_CASTLE_IDS = new Set([200, 201, 202, 203]);
const DIRECT_INTERACTION_FACTORIES = [304, 305, 306];
const MOUNTAIN_MOVE_COST = 10;
const MOVE_ENERGY_COST = 5;
const DETONATOR_ID = 10017;
const SUPER_DETONATOR_ID = 10045;

const isBanditCastleBuildingId = (buildingId: number) => BANDIT_CASTLE_IDS.has(Number(buildingId));

export const calculateRepairCost = (building: PlacedBuilding, info: Building, discountMultiplier: number = 1): number => {
    const currentHp = building.hp ?? info.stats.durability;
    const maxHp = building.maxHp ?? info.stats.durability;
    const missingHp = maxHp - currentHp;
    if (missingHp <= 0) return 0;

    const basePrice = info.price || (info.rubyPrice ? info.rubyPrice * 10000 : 100);
    let cost = Math.ceil((missingHp / maxHp) * basePrice * 0.5);
    cost = Math.max(cost, missingHp);

    if (discountMultiplier < 1) {
        cost = Math.max(1, Math.ceil(cost * discountMultiplier));
    }

    return cost;
};

const ProductionStatus: React.FC<{ endTime?: number }> = ({ endTime }) => {
    const { t } = useBuildingDetailLanguage();
    const [, setTick] = useState(0);

    useEffect(() => {
        if (!endTime || endTime <= Date.now()) return;
        const timer = window.setInterval(() => {
            setTick(tick => tick + 1);
            if (Date.now() >= endTime) window.clearInterval(timer);
        }, 1000);
        return () => window.clearInterval(timer);
    }, [endTime]);

    const secondsLeft = Math.max(0, Math.ceil(((endTime || 0) - Date.now()) / 1000));
    const seconds = String(secondsLeft % 60).padStart(2, '0');
    const minutes = Math.floor(secondsLeft / 60);
    const time = minutes >= 60
        ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}`
        : `${minutes}:${seconds}`;

    return (
        <ul className="space-y-0.5 pl-4 text-xs list-disc">
            <li className="font-semibold text-yellow-300">{t("Идет производство...")}</li>
            {Boolean(endTime) && (
                <li className="text-gray-300">
                    {t("Осталось")} <span className="font-mono font-bold tabular-nums text-white">{time}</span>
                </li>
            )}
        </ul>
    );
};

interface ConstructionTimerProps {
    endTime: number;
    cost: number;
    durationSeconds: number;
    onSpeedUp: () => void;
    isMyBuilding: boolean;
    rubyImageUrl: string;
}

const ConstructionTimer: React.FC<ConstructionTimerProps> = ({
    endTime,
    cost,
    durationSeconds,
    onSpeedUp,
    isMyBuilding,
    rubyImageUrl
}) => {
    const { t } = useBuildingDetailLanguage();
    const [, setTick] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => setTick(t => t + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    const now = Date.now();
    const timeLeft = Math.max(0, endTime - now);
    const currentCost = remainingAccelerationCost(cost, durationSeconds, endTime, now);
    const minutes = Math.floor(timeLeft / 60000);
    const seconds = Math.floor((timeLeft % 60000) / 1000);
    const timeString = `${minutes}:${seconds.toString().padStart(2, '0')}`;

    if (timeLeft <= 0) return null;

    return (
        <div className="mt-2 p-2 bg-gray-900/40 rounded border border-blue-500/20">
            <div className="flex items-center space-x-2 mb-1">
                <span className="text-white font-mono font-bold text-lg">{t("Время:") + " "}{timeString}</span>
                <div className="flex items-center bg-gray-800 px-2 py-0.5 rounded text-pink-400 font-bold border border-pink-500/30">
                    <img src={rubyImageUrl} className="w-4 h-4 mr-1 object-contain" alt="ruby" />
                    {currentCost}
                </div>
            </div>
            {isMyBuilding && (
                <button
                    onClick={onSpeedUp}
                    className="text-sm sm:text-base font-bold text-purple-200 hover:text-white underline hover:no-underline transition-colors text-left"
                >

                    {t("Построить мгновенно или ускорить за рубины")}
                </button>
            )}
        </div>
    );
};

export interface SelectedBuildingModalProps {
    selectedBuilding: {
        building: PlacedBuilding;
        info: Building;
    } | null;
    onClose: () => void;
    buildingData: Building[];
    itemData: Item[];
    inventory: Record<number, number>;
    playerGold: number;
    playerRubies: number;
    playerEnergy: number;
    playerLevel: number;
    placedBuildings: PlacedBuilding[];
    hasThievesDen?: boolean;
    allUsers: Record<string, any>;
    maxPopulation: number;
    currentPopulation: number;
    coinImageUrl: string;
    rubyImageUrl: string;
    builderIconUrl: string;
    populationImageUrl: string;
    isMyBuilding: (building: PlacedBuilding) => boolean;
    canRepairBuilding: (building: PlacedBuilding) => boolean;
    getCanonicalItemName: (itemId: string | number, fallbackName?: string, buildingId?: string | number) => string;
    handleSpeedUp: () => void;
    handleStartProduction: () => void;
    handleCollectProduction: () => void;
    handleSetTax: (rate: number) => void;
    handleWithdrawBank: () => void;
    handleBuyRuby: (amount: number) => void;
    handleSellRuby?: (amount: number) => void;
    onOpenMarketForRubies?: () => void;
    onOpenTownHallOrders?: () => void;
    townHallAvailableOrdersCount?: number;
    onOpenAquarium?: (buildingId: string) => void;
    onTeleportToBoat?: (x: number, y: number) => void;
    onWatchTrain?: (tripId: string, x: number, y: number) => void;
    handleOpenCasinoModal: (building: PlacedBuilding) => void;
    handleOpenCasinoBankModal: (building: PlacedBuilding) => void;
    handleUpgrade: () => void;
    setShowMonsterAcademyModal: (show: boolean) => void;
    onOpenScienceCenterModal?: () => void;
    onOpenUniversityModal?: () => void;
    onCraftTrebuchetFromWorkshop?: () => void;
    playerResearches?: string[];
    handleToggleActive: () => void;
    handleRepair: () => void;
    handleMoveClick: () => void;
    handleSell: () => Promise<void> | void;
    taxiOwner?: string;
    taxiWorld?: TaxiWorld;
    chargeTaxiDepot?: (buildingId: string, price: number) => Promise<boolean>;
    handleUnload?: () => void;
    isUnloadProcessing?: boolean;
    handleStealProduction: () => void;
    gardenTheftSkills: Partial<Record<GardenSkill, boolean>>;
    onBuyGardenSkill: (skill: GardenSkill) => Promise<void>;
    onSendGardenWorkers: (action: 'help' | 'prepare', building: PlacedBuilding) => void;
    handleExplode: (option: any, quantity: number, detonatorId: 10017 | 10045 | null) => Promise<void>;
    handleDefuse?: () => void;
    currentUserId?: string;
    handleApplyProtection: (cost: number, duration: number) => void;
    handleRemoveProtection?: () => void;
    onOpenMarket: (type: 'general' | 'military') => void;
    onSelectPlayer: (playerId: string) => void;
    handleUseBoneMeal?: (building?: PlacedBuilding) => void;
    handleChargeTrebuchet?: (building?: PlacedBuilding) => void;
    onStartTrebuchetAttack?: (building: PlacedBuilding) => void;
    onStartTrebuchetMove?: (building: PlacedBuilding) => void;
    onShowMortarRange?: (building: PlacedBuilding) => void;
    onOpenClanStockExchange?: () => void;
    isMortarActive?: boolean;
    onUseItem?: (itemId: number) => void;
    onCollectAllReadyIncome?: () => void;
    onOpenFinancialProductionModal?: () => void;
    onOpenFinancialMonsterControl?: () => void;
    onSetMonsterWalkBridges?: (monsterId: string, enabled: boolean) => void;
    onSetMonsterMode?: (monsterId: string, mode: 'stand' | 'patrol' | 'guard') => void;
    onUpdateKotofeySettings?: (monsterId: string, patch: Partial<KotofeySettings>) => void;
    onUpdateTrollSettings?: (monsterId: string, patch: Partial<TrollSettings>) => void;
    lastFinancialCollectTime?: number;
    hasEgyptianObelisk?: boolean;
    hasProductionObelisk?: boolean;
    isQueen?: boolean;
    onRoyalProtect?: (buildingId: string) => void;
}

export const SelectedBuildingModalComponent: React.FC<SelectedBuildingModalProps> = ({
    selectedBuilding,
    onClose,
    buildingData,
    itemData,
    inventory,
    playerGold,
    playerRubies,
    playerEnergy,
    playerLevel,
    placedBuildings,
    hasThievesDen: hasThievesDenProp,
    allUsers,
    maxPopulation,
    currentPopulation,
    coinImageUrl,
    rubyImageUrl,
    builderIconUrl,
    populationImageUrl,
    isMyBuilding,
    canRepairBuilding,
    getCanonicalItemName,
    handleSpeedUp,
    handleStartProduction,
    handleCollectProduction,
    handleSetTax,
    handleWithdrawBank,
    handleBuyRuby,
    handleSellRuby,
    onOpenMarketForRubies,
    onOpenTownHallOrders,
    townHallAvailableOrdersCount,
    onOpenAquarium,
    onTeleportToBoat,
    onWatchTrain,
    handleOpenCasinoModal,
    handleOpenCasinoBankModal,
    handleUpgrade,
    setShowMonsterAcademyModal,
    onOpenScienceCenterModal,
    onOpenUniversityModal,
    onCraftTrebuchetFromWorkshop,
    playerResearches = [],
    handleToggleActive,
    handleRepair,
    handleMoveClick,
    handleSell,
    chargeTaxiDepot,
    taxiOwner,
    taxiWorld,
    handleUnload,
    isUnloadProcessing = false,
    handleStealProduction,
    gardenTheftSkills,
    onBuyGardenSkill,
    onSendGardenWorkers,
    handleExplode,
    handleDefuse,
    currentUserId,
    handleApplyProtection,
    handleRemoveProtection,
    onOpenMarket,
    onSelectPlayer,
    handleUseBoneMeal,
    handleChargeTrebuchet,
    onStartTrebuchetAttack,
    onStartTrebuchetMove,
    onShowMortarRange,
    onOpenClanStockExchange,
    isMortarActive = false,
    onUseItem,
    onCollectAllReadyIncome,
    onOpenFinancialProductionModal,
    onOpenFinancialMonsterControl,
    onSetMonsterMode,
    onSetMonsterWalkBridges,
    onUpdateKotofeySettings,
    onUpdateTrollSettings,
    lastFinancialCollectTime = 0,
    hasEgyptianObelisk = false,
    hasProductionObelisk: hasProductionObeliskProp,
    isQueen = false,
    onRoyalProtect
}) => {
    const { language, t } = useBuildingDetailLanguage();
    const hasProductionObelisk = hasProductionObeliskProp ?? checkHasProductionObelisk(placedBuildings, isMyBuilding);
    const [taxRateDraft, setTaxRateDraft] = useState<number | null>(null);
    const [showExplosionMenu, setShowExplosionMenu] = useState(false);
    const [isSelling, setIsSelling] = useState(false);
    const [explosionPending, setExplosionPending] = useState(false);
    const explosionPendingRef = useRef(false);
    const [selectedExplosionOption, setSelectedExplosionOption] = useState<number | null>(null);
    const [explosionQuantity, setExplosionQuantity] = useState<number>(1);
    const [detonatorId, setDetonatorId] = useState<10017 | 10045 | null>(null);
    const [showProtectionMenu, setShowProtectionMenu] = useState(false);
    const [buyRubyAmount, setBuyRubyAmount] = useState(1);
    const [sellRubyAmount, setSellRubyAmount] = useState(1);
    const [pendingGardenSkill, setPendingGardenSkill] = useState<GardenSkill | null>(null);
    const [auctionMode, setAuctionMode] = useState<'buy' | 'sell'>('buy');
    const [, setTrebuchetTimerTick] = useState(0);
    const [, setProductionTimerTick] = useState(0);

    // Reset sub-menus when selected building changes
    useEffect(() => {
        setShowExplosionMenu(false);
        setShowProtectionMenu(false);
        setSelectedExplosionOption(null);
        setExplosionQuantity(1);
        setTaxRateDraft(null);
        setDetonatorId(null);
        setBuyRubyAmount(1);
    }, [selectedBuilding?.building.id]);

    // Live update interval for trebuchet charging countdown & animation
    useEffect(() => {
        if (!selectedBuilding) return;
        const b = placedBuildings.find(pb => String(pb.id) === String(selectedBuilding.building.id)) || selectedBuilding.building;
        if (Number(selectedBuilding.info.id) !== TREBUCHET_ID) return;
        const now = Date.now();
        const isCharging = Boolean(b.trebuchetChargingUntil && now < b.trebuchetChargingUntil);
        const isAnim = Boolean(b.trebuchetAnimStart && now >= b.trebuchetAnimStart && now < b.trebuchetAnimStart + TREBUCHET_ANIM_DURATION);
        const isFiring = Boolean(b.trebuchetFireAt && now < b.trebuchetFireAt);
        const isLaunchAnim = Boolean(b.trebuchetLaunchAnimStart && now >= b.trebuchetLaunchAnimStart && now < b.trebuchetLaunchAnimStart + 2500);
        const isMoving = Boolean(b.trebuchetMoveUntil && now < b.trebuchetMoveUntil);
        if (!isCharging && !isAnim && !isFiring && !isLaunchAnim && !isMoving) return;

        const interval = setInterval(() => setTrebuchetTimerTick(t => t + 1), 200);
        return () => clearInterval(interval);
    }, [selectedBuilding, placedBuildings]);

    const selectedId = selectedBuilding?.building.id;
    const liveBuilding = (selectedId != null && placedBuildings.find(b => String(b.id) === String(selectedId))) || selectedBuilding?.building;
    const productionDeadline = liveBuilding?.workState === 'working' ? liveBuilding.workEndTime : undefined;
    useEffect(() => {
        if (!productionDeadline) return;
        const remaining = productionDeadline - Date.now();
        if (remaining <= 0) return;
        const timer = window.setTimeout(() => setProductionTimerTick(tick => tick + 1), remaining + 10);
        return () => window.clearTimeout(timer);
    }, [productionDeadline]);
    const gardenDeadline = liveBuilding && isSupportedGarden(Number(liveBuilding.buildingId)) ? liveBuilding.workEndTime : undefined;
    const liveHasThievesDen = playerLevel >= 2 && (
        hasThievesDenProp !== undefined ? hasThievesDenProp : (
            Boolean(gardenTheftSkills?.master || gardenTheftSkills?.help) ||
            placedBuildings.some(b =>
                Number(b.buildingId) === 6000 && isMyBuilding(b) && !b.isConstructing && !b.isDestroying && (b.hp ?? 1) > 0)
        )
    );
    const gardenWorkerActionCandidate = getGardenWorkerAction(liveBuilding, {
        isMine: liveBuilding ? isMyBuilding(liveBuilding) : true,
        hasThievesDen: liveHasThievesDen,
        helpSkill: Boolean(gardenTheftSkills?.help),
        masterSkill: Boolean(gardenTheftSkills?.master),
        supportedGarden: Boolean(liveBuilding && isSupportedGarden(Number(liveBuilding.buildingId))),
        finalStage: Boolean(liveBuilding && FINAL_GARDEN_STAGES.has(Number(liveBuilding.buildingId))),
    });
    const [stableGardenWorkerAction, setStableGardenWorkerAction] = useState<{ buildingId: string; action: 'help' | 'prepare' | null }>({ buildingId: '', action: null });
    useEffect(() => {
        if (!liveBuilding) return;
        const buildingId = String(liveBuilding.id);
        const next: { buildingId: string; action: 'help' | 'prepare' | null } = { buildingId, action: gardenWorkerActionCandidate };
        const timer = setTimeout(() => {
            setStableGardenWorkerAction(next);
        }, 350);
        return () => clearTimeout(timer);
    }, [liveBuilding?.id, gardenWorkerActionCandidate]);
    useEffect(() => {
        if (!gardenDeadline) return;
        const delay = gardenDeadline - Date.now();
        if (delay <= 0) return;
        const timer = setTimeout(() => setTrebuchetTimerTick(t => t + 1), delay + 10);
        return () => clearTimeout(timer);
    }, [gardenDeadline]);

    if (!selectedBuilding || !liveBuilding) return null;

    const building = liveBuilding;
    const { info } = selectedBuilding;
    const isMine = isMyBuilding(building);
    const isPoliceStation = [308, 309].includes(Number(info.id));
    const isPrison = Number(info.id) === 310;
    const isLawFacility = isPoliceStation || isPrison;
    const lawFacilityActive = building.isActive !== false;
    const gardenId = Number(building.buildingId);
    const gardenFinal = FINAL_GARDEN_STAGES.has(gardenId);
    const garden = isSupportedGarden(gardenId);
    const productionReady = isBuildingReadyForCollection(building);
    const productionWorkers = building.gardenHarvestPhase === 'claimed' ? 1 : info.stats.takesPopulation;
    const gardenIdle = !building.workState || building.workState === 'idle';
    const hasThievesDen = liveHasThievesDen;
    const foreignGarden = !isMine && hasThievesDen && isSupportedGarden(gardenId) &&
        !building.isConstructing && !building.isDestroying && (building.hp ?? 1) > 0;
    const canStealGarden = foreignGarden && isGardenBedMaxStage(gardenId) &&
        building.gardenHarvestPhase !== 'resetting' &&
        (gardenFinal || building.workState !== 'working' || isBuildingReadyForCollection(building, Date.now()));
    const gardenWorkerAction = stableGardenWorkerAction.buildingId === String(building.id)
        ? stableGardenWorkerAction.action
        : null;
    const isSystemOrNeutral = !building.ownerId || building.ownerId === "-1" || building.ownerId === "0" || building.ownerId === "monster" || building.ownerName === "Система";
    const isTerrainBuilding = isMountainBuilding(building.buildingId) || isRiverBuilding(building.buildingId) || Number(building.buildingId) === MOUNTAIN_ID || Number(building.buildingId) === RIVER_ID;
    const isMoveableTerrain = isTerrainBuilding;
    const isStolenTerrain = isTerrainBuilding && !isMine && !isSystemOrNeutral;
    const showSellButton = isMine && (!isTerrainBuilding || isRiverBuilding(building.buildingId));
    const repairCost = calculateRepairCost(building, info, isMortarActive ? 0.7 : 1);

    const destructionInfo = generateDestructionInfo({
        ...info,
        ...building,
        stats: { ...info.stats }
    });

    const selOption = selectedExplosionOption !== null ? destructionInfo[selectedExplosionOption] ?? null : null;
    const hasItems = selOption !== null && (inventory[selOption.resourceId] || 0) >= explosionQuantity;
    const hasGold = selOption !== null && playerGold >= selOption.goldCost * explosionQuantity;
    const hasEnergy = selOption !== null && playerEnergy >= selOption.energyCost * explosionQuantity;
    const hasDetonator = detonatorId === null || (inventory[detonatorId] || 0) > 0;
    const canExplode = hasItems && hasGold && hasEnergy && hasDetonator;
    const explosionRequirements = selOption ? [
        !hasDetonator && t("Нет этого предмета в инвентаре."),
        !hasEnergy && t("Не хватает энергии: {0}.", selOption.energyCost * explosionQuantity - playerEnergy),
        !hasGold && t("Не хватает монет: {0}.", selOption.goldCost * explosionQuantity - playerGold),
        !hasItems && t("Не хватает предметов «{0}»: {1} шт.", t(selOption.weaponName),
            explosionQuantity - (inventory[selOption.resourceId] || 0)),
    ].filter(Boolean) : [t("Выберите предмет для взрыва.")];
    const charge = building.destructionCharge;
    const chargeItem = charge && charge.startedAt === building.destructionStartedAt
        ? itemData.find(item => item.id === charge.resourceId) : undefined;
    const detonatorCount = inventory[DETONATOR_ID] || 0;
    const superDetonatorCount = inventory[SUPER_DETONATOR_ID] || 0;

    const timeMultiplier = detonatorId === SUPER_DETONATOR_ID ? 0.5 : detonatorId === DETONATOR_ID ? 0.75 : 1;

    const isUnderConstruction = Boolean(building.isConstructing && (!building.constructionEndTime || building.constructionEndTime > Date.now()));
    const isTownHall = TOWN_HALL_IDS.includes(Number(info.id)) || info.type === BuildingType.TownHall;
    const isAuction = Number(info.id) === AUCTION_ID;
    const isOwnAuction = isAuction && isMine;
    const isFinancialIntelligence = FINANCIAL_INTELLIGENCE_IDS.includes(Number(info.id));
    const isEgyptianObelisk = EGYPTIAN_OBELISK_IDS.includes(Number(info.id));
    const isMonster = Boolean(info.stats?.isMonster || info.category === 'Монстры');

    const playerMonstersCount = (isFinancialIntelligence && isMine)
        ? placedBuildings.filter(b => isMyBuilding(b) && !b.isDestroying && (b.hp === undefined || b.hp > 0) && Boolean(buildingData.find(d => d.id === b.buildingId)?.stats.isMonster || buildingData.find(d => d.id === b.buildingId)?.category === 'Монстры')).length
        : 0;

    const readyBuildingsCount = (isFinancialIntelligence && isMine)
        ? placedBuildings.filter(b => isMyBuilding(b) && isBuildingReadyForCollection(b, Date.now())).length
        : 0;

    const financialCooldown = (isFinancialIntelligence && isMine)
        ? getFinancialCollectCooldownStatus(lastFinancialCollectTime, hasEgyptianObelisk, Date.now())
        : { isReady: false, remainingMs: 0, hasObeliskPerk: false, cooldownMs: 0 };

    const cooldownMinutes = Math.floor(financialCooldown.remainingMs / 60000);
    const cooldownSeconds = Math.floor((financialCooldown.remainingMs % 60000) / 1000);
    const financialCooldownFormatted = `${cooldownMinutes}:${cooldownSeconds.toString().padStart(2, '0')}`;

    const isTrebuchet = Number(info.id) === TREBUCHET_ID;
    const isMortar = Number(info.id) === MORTAR_ID;
    const now = Date.now();
    const isProtected = (building.shieldHp || 0) > 0 || (Boolean(building.protectionEndTime) && Number(building.protectionEndTime) > now);
    const isInitiator = Boolean(currentUserId && building.initiatorId && String(building.initiatorId) === String(currentUserId));
    const isTrebuchetMoving = Boolean(building.trebuchetMoveUntil && now < building.trebuchetMoveUntil);
    const trebuchetMovingSecondsLeft = isTrebuchetMoving
        ? Math.max(0.1, ((building.trebuchetMoveUntil! - now) / 1000)).toFixed(1)
        : '0';
    const isTrebuchetCharging = !isTrebuchetMoving && Boolean(building.trebuchetChargingUntil && now < building.trebuchetChargingUntil);
    const trebuchetSecondsLeft = isTrebuchetCharging
        ? Math.max(1, Math.ceil((building.trebuchetChargingUntil! - now) / 1000))
        : 0;
    const isTrebuchetAnimPlaying = !isTrebuchetMoving && Boolean(
        building.trebuchetAnimStart &&
        now >= building.trebuchetAnimStart &&
        now < building.trebuchetAnimStart + TREBUCHET_ANIM_DURATION
    );
    const isTrebuchetFiring = !isTrebuchetMoving && Boolean(building.trebuchetFireAt && now < building.trebuchetFireAt);
    const trebuchetFiringSecondsLeft = isTrebuchetFiring
        ? Math.max(0.1, ((building.trebuchetFireAt! - now) / 1000)).toFixed(1)
        : '0';
    const isTrebuchetLaunchAnim = !isTrebuchetMoving && Boolean(
        building.trebuchetLaunchAnimStart &&
        now >= building.trebuchetLaunchAnimStart &&
        now < building.trebuchetLaunchAnimStart + 2500
    );
    const isTrebuchetLoaded = Boolean(
        !isTrebuchetMoving && !isTrebuchetFiring && !isTrebuchetLaunchAnim && (
            building.trebuchetLoaded ||
            (building.trebuchetAnimStart && now >= building.trebuchetAnimStart + TREBUCHET_ANIM_DURATION)
        )
    );

    const handleClose = () => {
        setShowExplosionMenu(false);
        setShowProtectionMenu(false);
        onClose();
    };

    const isTaxiDepot = Number(info.id) === 7980020;

    if (Number(info.id) === 7980021 && !showExplosionMenu && !showProtectionMenu) {
        return <BusStationModal
            key={String(building.id)} building={building} info={info} onClose={handleClose}
            playerGold={playerGold} playerLevel={playerLevel} inventory={inventory}
            coinImageUrl={coinImageUrl} rubyImageUrl={rubyImageUrl} populationImageUrl={populationImageUrl}
            isMine={isMine} canRepair={canRepairBuilding(building) && repairCost > 0}
            repairCost={repairCost} handleStartProduction={handleStartProduction}
            handleCollectProduction={handleCollectProduction} handleRepair={handleRepair}
            handleMoveClick={handleMoveClick} handleSell={handleSell}
            taxiOwner={taxiOwner} handleExplode={handleExplode} handleDefuse={handleDefuse}
            handleApplyProtection={handleApplyProtection} onOpenExplosionMenu={() => {
                setShowExplosionMenu(true); setSelectedExplosionOption(null); setExplosionQuantity(1);
            }} onOpenProtectionMenu={() => setShowProtectionMenu(true)} />;
    }

    if (isTaxiDepot && !showExplosionMenu && !showProtectionMenu) {
        return (
            <TaxiDepotModal
                key={String(building.id)}
                chargeTaxiDepot={chargeTaxiDepot}
                taxiOwner={taxiOwner}
                taxiWorld={taxiWorld}
                building={building}
                info={info}
                onClose={handleClose}
                playerGold={playerGold}
                playerLevel={playerLevel}
                inventory={inventory}
                coinImageUrl={coinImageUrl}
                rubyImageUrl={rubyImageUrl}
                populationImageUrl={populationImageUrl}
                isMine={isMine}
                canRepair={canRepairBuilding(building) && repairCost > 0}
                repairCost={repairCost}
                handleStartProduction={handleStartProduction}
                handleCollectProduction={handleCollectProduction}
                handleRepair={handleRepair}
                handleMoveClick={handleMoveClick}
                handleSell={handleSell}
                handleExplode={handleExplode}
                handleDefuse={handleDefuse}
                handleApplyProtection={handleApplyProtection}
                handleUpgrade={handleUpgrade}
                onOpenExplosionMenu={() => { setShowExplosionMenu(true); setSelectedExplosionOption(null); setExplosionQuantity(1); }}
                onOpenProtectionMenu={() => setShowProtectionMenu(true)}
                getCanonicalItemName={getCanonicalItemName}
            />
        );
    }

    const isOwnTownHall = isTownHall && isMine;

    if (isOwnTownHall && !showExplosionMenu && !showProtectionMenu) {
        return (
            <TownHallModal
                building={building}
                info={info}
                onClose={handleClose}
                playerGold={playerGold}
                playerEnergy={playerEnergy}
                playerLevel={playerLevel}
                currentPopulation={currentPopulation}
                maxPopulation={maxPopulation}
                inventory={inventory}
                coinImageUrl={coinImageUrl}
                rubyImageUrl={rubyImageUrl}
                playerRubies={playerRubies}
                populationImageUrl={populationImageUrl}
                canRepair={canRepairBuilding(building) && repairCost > 0}
                repairCost={repairCost}
                handleRepair={handleRepair}
                handleMoveClick={handleMoveClick}
                handleSell={handleSell}
                handleUpgrade={handleUpgrade}
                handleSpeedUp={handleSpeedUp}
                handleDefuse={handleDefuse}
                onOpenExplosionMenu={() => { setShowExplosionMenu(true); setSelectedExplosionOption(null); setExplosionQuantity(1); }}
                onOpenProtectionMenu={() => setShowProtectionMenu(true)}
                onOpenTownHallOrders={onOpenTownHallOrders}
                townHallAvailableOrdersCount={townHallAvailableOrdersCount}
                buildingData={buildingData}
                isMortarActive={isMortarActive}
            />
        );
    }

    return (
        <div data-modal-appearance={isFinancialIntelligence ? 'finance' : info.category === 'Грядки' ? 'gardens' : info.category === 'Жилые' ? 'housing' : info.category === 'Дороги и стены' ? 'roads' : info.category === 'Бизнес' ? 'business' : info.category === 'Заводы' ? 'production' : 'other'} className={`absolute inset-0 bg-black/78 backdrop-blur-sm flex ${isOwnAuction ? 'items-start sm:items-center pt-16 sm:pt-14' : 'items-center'} justify-center z-40 p-2 sm:p-4 animate-fade-in`} onClick={handleClose}>
            <div
                className={`game-info-window relative w-full max-w-[468px] flex flex-col text-white ${isOwnAuction ? 'max-h-[90vh]' : 'max-h-[95vh]'} animate-scale-up drop-shadow-[0_18px_45px_rgba(0,0,0,0.9)]`}
                style={{ fontFamily: '"Philosopher", Georgia, serif' }}
                onClick={e => e.stopPropagation()}
                aria-busy={isUnloadProcessing}
                onClickCapture={event => { if (isUnloadProcessing) { event.preventDefault(); event.stopPropagation(); } }}
            >
                {/* Continuous magical purple fog & runes background tucked strictly inside the metal frame */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute z-0 overflow-hidden"
                    style={{
                        left: '16px',
                        right: '16px',
                        top: '72px',
                        bottom: '22px',
                        backgroundImage: `url('${BLD_UI_ASSETS}/window_bg_runes.webp')`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        boxShadow: 'inset 0 0 36px rgba(0,0,0,0.55)',
                    }}
                />

                {/* 3-slice Top Header Frame */}
                <div className="relative w-full shrink-0 select-none z-10">
                    <img
                        src={`${BLD_UI_ASSETS}/frame_top.webp?v=2`}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-auto block pointer-events-none"
                    />
                    <div
                        className="absolute flex items-center justify-center text-center pointer-events-none px-1.5"
                        style={{ left: '22%', right: '22%', top: '37%', height: '23%' }}
                    >
                        <h2
                            className="text-base sm:text-[18px] font-bold tracking-[0.02em] truncate leading-none"
                            style={{
                                fontFamily: '"Philosopher", Georgia, serif',
                                backgroundImage: 'linear-gradient(180deg, #fff3c9 0%, #e7bd6d 55%, #b88232 100%)',
                                WebkitBackgroundClip: 'text',
                                backgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                                color: '#f3d082',
                                filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.95))',
                            }}
                        >
                            {constructionBuildingName(language, info)}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label={t("Закрыть")}
                        title={t("Закрыть")}
                        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-all duration-150 hover:bg-red-600/45 hover:ring-2 hover:ring-red-400/95 hover:shadow-[0_0_16px_rgba(239,68,68,0.95)] active:scale-90"
                        style={{ left: '95.57%', top: '43.96%', width: '7.4%', aspectRatio: '1 / 1' }}
                    />
                </div>

                {/* 3-slice Middle Stretchable Body */}
                <div
                    className="relative flex-1 min-h-0 flex flex-col overflow-hidden -mt-[1px] -mb-[1px] z-10"
                    style={{
                        backgroundImage: `url('${BLD_UI_ASSETS}/frame_mid.webp?v=2')`,
                        backgroundRepeat: 'repeat-y',
                        backgroundSize: '100% auto',
                    }}
                >
                {!showExplosionMenu && !showProtectionMenu ? (
                    <div
                        className="px-7 sm:px-8 pt-0 pb-4 overflow-y-auto flex-1 [scrollbar-width:thin] [scrollbar-color:rgba(168,85,247,0.55)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-purple-500/45 hover:[&::-webkit-scrollbar-thumb]:bg-purple-400/70"
                        style={{ overscrollBehavior: 'contain' }}
                    >
                        {Number(info.id) === 300 && <BuildingSign key={String(building.id)} buildingId={String(building.id)} />}
                        {Number(info.id) === 7980000 && isMine && !building.isConstructing && !building.isDestroying && (
                            <RailwayFleetPanel key={String(building.id)} stationId={String(building.id)} stationArt={info.imageUrl || ''} gold={playerGold} onWatchTrain={onWatchTrain}
                                destinations={placedBuildings.flatMap(candidate => {
                                    if (candidate.ownerId !== building.ownerId || candidate.isConstructing || candidate.isDestroying) return [];
                                    const definition = buildingData.find(entry => Number(entry.id) === Number(candidate.buildingId));
                                    if (!definition || !(['Бизнес','Грядки','Заводы'] as string[]).includes(definition.category) ||
                                        !definition.stats.workTimeSeconds || !(definition.stats.produces?.length || definition.stats.sometimesProduces?.length || definition.stats.workYieldGold || definition.stats.givesCoins)) return [];
                                    return [{id:String(candidate.id),name:`${definition.name} (${candidate.x}, ${candidate.y})`,
                                        category:(isSupportedGarden(Number(candidate.buildingId)) ? 'Грядки' : definition.category) as 'Бизнес' | 'Грядки' | 'Заводы',
                                        canManual:definition.category === 'Заводы' && Boolean(definition.stats.produces?.length),
                                        canProcess:Boolean(definition.stats.consumes?.length),
                                        ingredients:(definition.stats.consumes || []).map(item => ({id:Number(item.id),name:item.name || String(item.id)}))}];
                                })} />
                        )}
                        {Number(info.id) === 7980008 && isMine && !building.isConstructing && !building.isDestroying && (building.hp ?? 1) > 0 && onOpenAquarium && (
                            <button type="button" className="mx-auto block w-fit rounded bg-cyan-800 px-3 py-2 text-white"
                                onClick={() => onOpenAquarium(String(building.id))}>Открыть океанариум</button>
                        )}
                        {Number(info.id) === 7980003 && isMine && !building.isConstructing && !building.isDestroying && (
                            <FishingShipyardPanel key={String(building.id)} shipyardId={String(building.id)} artwork={info.imageUrl || ''} balance={playerGold}
                                shipyardPosition={{x:building.x,y:building.y}}
                                onShowBoat={(x,y)=>{onClose();onTeleportToBoat?.(x,y);}} />
                        )}
                        {isLawFacility && isMine && !isUnderConstruction && (
                            <div className="mb-4 rounded-xl border border-blue-500/30 bg-gray-900/70 p-3">
                                <div className="mb-2 flex items-center justify-between gap-3">
                                    <h3 className="font-bold text-blue-200">{isPoliceStation ? t("Полиция") : t("Тюрьма")}</h3>
                                    <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${lawFacilityActive ? 'border-emerald-500/40 bg-emerald-950/70 text-emerald-300' : 'border-amber-500/40 bg-amber-950/70 text-amber-300'}`}>
                                        {lawFacilityActive ? t("🟢 На дежурстве") : t("🌴 В отпуске")}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleToggleActive}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-sm font-bold text-white transition-colors ${lawFacilityActive ? 'border-amber-400/40 bg-amber-800 hover:bg-amber-700' : 'border-emerald-400/40 bg-emerald-700 hover:bg-emerald-600'}`}
                                >
                                    {lawFacilityActive ? t("Отправить в отпуск") : t("Вернуть на службу")}
                                </button>
                                <p className="mt-2 text-xs text-gray-400">
                                    {isPoliceStation ? t("В отпуске участок не ловит воров.") : t("В отпуске пойманных преступников не отправляют в эту тюрьму.")}
                                </p>
                            </div>
                        )}
                        {/* Exploding / Destruction Status Banner */}
                        {building.isDestroying && (
                            <div className="bg-gradient-to-br from-red-950/80 via-rose-950/60 to-black p-3.5 rounded-xl border border-red-500/50 mb-4 shadow-[0_0_20px_rgba(239,68,68,0.3)]">
                                <div className="flex items-center justify-between mb-1.5">
                                    <h4 className="text-red-300 font-extrabold text-sm flex items-center gap-1.5 animate-pulse">
                                        <span>💣</span> {" " + t("Здание заминировано / атаковано!")}
                                    </h4>
                                    {building.destructionEndTime && (
                                        <span className="text-yellow-300 font-mono text-xs font-bold px-2 py-0.5 rounded bg-black/50 border border-yellow-500/30">
                                            ⏱️ {Math.max(0, Math.ceil((building.destructionEndTime - Date.now()) / 1000))} {" " + t("сек")}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-300 mb-2.5">

                                    {t("Кто атакует:") + " "}<span className="font-bold text-yellow-300">
                                        {building.initiatorId ? (
                                            allUsers[building.initiatorId]?.name || (isInitiator ? t("Вы") : t("Игрок"))
                                        ) : (building.ownerId === "monster" || building.ownerId === "-1" ? t("Игроки") : t("Монстры"))}
                                    </span>
                                </p>
                                {handleDefuse && (
                                    <button
                                        onClick={handleDefuse}
                                        disabled={!isInitiator && playerRubies < 1}
                                        className="w-full bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 active:from-emerald-700 active:to-teal-700 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-black py-2.5 px-3 rounded-xl text-xs shadow-md border border-emerald-400/50 transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                                    >
                                        <span>{t("✂️ Разминировать постройку")}</span>
                                        {isInitiator ? (
                                            <span className="text-[10px] bg-emerald-950/90 text-emerald-300 font-bold px-2 py-0.5 rounded-md border border-emerald-500/30">

                                                {t("Бесплатно (вы сапёр)")}
                                            </span>
                                        ) : (
                                            <span className="text-[10px] bg-emerald-950/90 text-pink-300 font-bold px-2 py-0.5 rounded-md border border-emerald-500/30 flex items-center gap-1">
                                                1 <img src={rubyImageUrl} className="w-3.5 h-3.5 object-contain inline" alt="ruby" />
                                            </span>
                                        )}
                                    </button>
                                )}
                            </div>
                        )}
                        {/* Casino Under Construction Banner */}
                        {CASINO_IDS.includes(info.id) && isUnderConstruction && (
                            <div className="bg-gradient-to-br from-yellow-950/40 via-gray-900 to-black p-4 rounded-xl border border-yellow-500/40 mb-4 shadow-lg">
                                <h3 className="text-lg font-bold text-yellow-400 mb-2 text-center">{t("Идет строительство")}</h3>
                                <p className="text-yellow-200 text-sm text-center mb-3">{t("Казино будет доступно после завершения строительства")}</p>
                                <ConstructionTimer
                                    endTime={building.constructionEndTime}
                                    cost={info.stats.accelerationCost || 0}
                                    durationSeconds={info.stats.constructionTimeSeconds || 0}
                                    onSpeedUp={handleSpeedUp}
                                    isMyBuilding={isMine}
                                    rubyImageUrl={rubyImageUrl}
                                />
                            </div>
                        )}

                        {info.stats.workTimeSeconds && info.category !== "Защита" && !isBanditCastleBuildingId(info.id) && isMine && !isUnderConstruction && !(DIRECT_INTERACTION_FACTORIES.includes(info.id) && !garden) && (
                            <div className="mb-3 rounded-lg border border-purple-500/30 bg-gray-900/60 px-3 py-2">
                                <h3 className="mb-1 text-sm font-bold text-purple-300">{t("Производство")}</h3>

                                {/* For direct interaction factories (like lilies/mushrooms), only show menu during production */}
                                {DIRECT_INTERACTION_FACTORIES.includes(info.id) && !garden ? (
                                    building.workState === 'working' && (
                                        <ProductionStatus endTime={building.workEndTime} />
                                    )
                                ) : (
                                    <>
                                        {(!building.workState || building.workState === 'idle') && (
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                                {productionWorkers && (
                                                    <div className={`px-2 py-0.5 rounded-md text-xs font-bold flex items-center ${maxPopulation - currentPopulation >= productionWorkers ? 'text-green-400 bg-green-950/50 border border-green-500/30' : 'text-red-400 bg-red-950/50 border border-red-500/30'}`}>
                                                        <img src={populationImageUrl} className="w-4 h-4 mr-1" alt="pop" />
                                                        {productionWorkers} {" " + t("чел.")}
                                                    </div>
                                                )}
                                                {info.stats.consumes?.map(req => {
                                                    const owned = (inventory[req.id] || 0);
                                                    const has = owned >= (req.amount || 0);
                                                    return (
                                                        <div key={req.id} className={`px-2 py-0.5 rounded-md text-xs font-bold flex items-center ${has ? 'text-green-400 bg-green-950/50 border border-green-500/30' : 'text-red-400 bg-red-950/50 border border-red-500/30'}`}>
                                                            <span>{constructionItemName(language, req.id, getCanonicalItemName(req.id, req.name, building.id))}: {owned}/{req.amount}</span>
                                                        </div>
                                                    );
                                                })}
                                                {(() => {
                                                    const effWorkSec = gardenFinal ? (building.gardenHarvestPhase === 'claimed' ? 1 : 5) : getEffectiveBuildingWorkTimeSeconds(info.id, info.stats.workTimeSeconds, playerResearches, info.name, hasProductionObelisk);
                                                    const isSpedUp = !gardenFinal && effWorkSec < (info.stats.workTimeSeconds || 0);
                                                    return (
                                                        <button onClick={handleStartProduction} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-indigo-500">
                                                            <span>{t("Начать работу (")}{Math.floor(effWorkSec / 60)}{t("м") + " "}{String(effWorkSec % 60).padStart(2, '0')}{t("с)")}</span>
                                                            {isSpedUp && (
                                                                <span className="bg-amber-400 text-black text-[10px] font-black px-1.5 py-0.5 rounded shadow">⚡ -5%</span>
                                                            )}
                                                        </button>
                                                    );
                                                })()}
                                            </div>
                                        )}

                                        {building.workState === 'working' && !productionReady && (
                                            <div className="space-y-1.5">
                                                <ProductionStatus endTime={building.workEndTime} />
                                                {productionWorkers && (
                                                    <div className="flex items-center gap-1 text-xs text-cyan-200">
                                                        <img src={populationImageUrl} className="w-4 h-4" alt="" />
                                                        <span>Занято рабочих: {productionWorkers}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {productionReady && (
                                            <div className="text-center py-2">
                                                <button onClick={handleCollectProduction} className="w-full bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-400 hover:to-amber-500 text-black font-black py-2.5 rounded-xl shadow-lg transition-all flex items-center justify-center">
                                                    <img src={coinImageUrl} className="w-5 h-5 mr-2" alt="coin" />

                                                    {t("Собрать урожай")}
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}

                        {/* Bone Meal Fertilizer for Garden Beds */}
                        {isMine && !isUnderConstruction && getNextGardenBedStage(Number(info.id)) !== null && (
                            <div className="bg-gray-900/60 p-4 rounded-xl border border-emerald-500/40 mb-4 shadow-md">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-base font-black text-emerald-300 flex items-center gap-2">
                                        <img src="/items/bone_meal.webp" className="w-5 h-5 object-contain" alt={t("Мука")} />
                                        <span>{t("Удобрение грядки")}</span>
                                    </h3>
                                    <span className="text-xs bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-full font-bold">

                                        {t("В наличии:") + " "}{inventory[BONE_MEAL_ITEM_ID] || 0} {" " + t("шт.")}
                                    </span>
                                </div>
                                <button
                                    onClick={() => handleUseBoneMeal?.(building)}
                                    className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.01]"
                                >
                                    <img src="/items/bone_meal.webp" className="w-5 h-5 object-contain" alt="" />
                                    <span>{t("Удобрить костяной мукой (1 шт.)")}</span>
                                </button>
                                <p className="text-[11px] text-gray-400 text-center mt-1.5">

                                    {t("Пропускает таймер и мгновенно выращивает грядку на следующий уровень!")}
                                </p>
                            </div>
                        )}

                        {/* Trebuchet Charging Menu */}
                        {isTrebuchet && isMine && !isUnderConstruction && (
                            <div className="bg-gray-900/60 p-4 rounded-xl border border-amber-500/40 mb-4 shadow-md">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-base font-black text-amber-300 flex items-center gap-2">
                                        <img src="/buildings/ресурсы/Ресурсы/Каменные блоки/10006.webp" className="w-5 h-5 object-contain" alt="" />
                                        <span>{t("Зарядка требушета")}</span>
                                    </h3>
                                    <span className="text-xs bg-amber-950/80 border border-amber-500/40 text-amber-300 px-2 py-0.5 rounded-full font-bold">

                                        {t("В наличии:") + " "}{inventory[STONE_BLOCK_ID] || 0} {" " + t("шт.")}
                                    </span>
                                </div>

                                {isTrebuchetMoving ? (
                                    <div className="text-center py-2.5 px-3 bg-amber-950/60 border border-amber-500/50 rounded-xl">
                                        <div className="flex items-center justify-center gap-2 text-amber-300 font-extrabold text-sm">
                                            <span className="animate-bounce">🚜</span>
                                            <span>{t("Требушет в пути...")}</span>
                                        </div>
                                        <p className="text-xs text-gray-300 mt-1">

                                            {t("Назначение: клетка") + " "}<span className="font-mono font-bold text-white">({building.trebuchetMoveTargetX}, {building.trebuchetMoveTargetY})</span>
                                        </p>
                                        <p className="text-xs text-amber-200 mt-0.5">{t("Осталось:") + " "}<span className="font-extrabold text-white">{trebuchetMovingSecondsLeft} {" " + t("сек.")}</span></p>
                                        <div className="w-full bg-gray-800 h-2 rounded-full mt-2 overflow-hidden px-0.5">
                                            <div
                                                className="bg-gradient-to-r from-amber-500 to-yellow-400 h-1.5 rounded-full transition-all duration-200"
                                                style={{ width: `${Math.min(100, Math.max(0, (((building.trebuchetMoveDuration || 1) - (building.trebuchetMoveUntil! - now)) / (building.trebuchetMoveDuration || 1)) * 100))}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : isTrebuchetCharging ? (
                                    <div className="text-center py-2.5 px-3 bg-black/40 rounded-xl border border-amber-500/30">
                                        <p className="text-amber-400 font-bold animate-pulse text-sm">{t("Идет зарядка требушета...")}</p>
                                        <p className="text-xs text-gray-300 mt-1">{t("Осталось:") + " "}<span className="font-extrabold text-white">{trebuchetSecondsLeft} {" " + t("сек.")}</span></p>
                                        <div className="w-full bg-gray-800 h-2 rounded-full mt-2 overflow-hidden px-0.5">
                                            <div
                                                className="bg-gradient-to-r from-amber-500 to-yellow-400 h-1.5 rounded-full transition-all duration-200"
                                                style={{ width: `${Math.min(100, Math.max(0, ((5000 - (building.trebuchetChargingUntil! - now)) / 5000) * 100))}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : isTrebuchetAnimPlaying ? (
                                    <div className="text-center py-2.5 px-3 bg-black/40 rounded-xl border border-amber-500/30">
                                        <p className="text-yellow-400 font-bold animate-pulse text-sm">{t("Взведение механизма...")}</p>
                                        <p className="text-xs text-gray-400 mt-1">{t("Активация снаряда")}</p>
                                    </div>
                                ) : isTrebuchetFiring ? (
                                    <div className="text-center py-2.5 px-3 bg-red-950/60 border border-red-500/50 rounded-xl">
                                        <div className="flex items-center justify-center gap-2 text-red-300 font-black text-sm animate-pulse">
                                            <span>{t("🎯 Прицеливание орудия...")}</span>
                                        </div>
                                        <p className="text-xs text-gray-200 mt-1">

                                            {t("Выстрел через:") + " "}<span className="font-extrabold text-amber-400">{trebuchetFiringSecondsLeft} {" " + t("сек.")}</span>
                                        </p>
                                        <div className="w-full bg-gray-800 h-2 rounded-full mt-2 overflow-hidden px-0.5">
                                            <div
                                                className="bg-gradient-to-r from-red-600 via-orange-500 to-yellow-400 h-1.5 rounded-full transition-all duration-200"
                                                style={{ width: `${Math.min(100, Math.max(0, ((10000 - (building.trebuchetFireAt! - now)) / 10000) * 100))}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : isTrebuchetLaunchAnim ? (
                                    <div className="text-center py-2.5 px-3 bg-red-950/60 border border-red-500/50 rounded-xl">
                                        <p className="text-red-400 font-extrabold animate-bounce text-sm">{t("🔥 Выстрел!")}</p>
                                        <p className="text-xs text-gray-300 mt-1">{t("Запуск снаряда по цели")}</p>
                                    </div>
                                ) : isTrebuchetLoaded ? (
                                    <div className="text-center py-2.5 px-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl">
                                        <div className="flex items-center justify-center gap-2 text-emerald-300 font-black text-sm">
                                            <img
                                                src={building.trebuchetFacing === 'left' || building.trebuchetFacing === 'up_left'
                                                    ? "/buildings/защита/требушет _двигаеться/в перед или в верх только в лево/trebuchet_loaded_left.webp"
                                                    : building.trebuchetFacing === 'down_left'
                                                    ? "/buildings/защита/требушет _двигаеться/в низ в лево/trebuchet_rear_loaded_left.webp"
                                                    : building.trebuchetFacing === 'down_right'
                                                    ? "/buildings/защита/требушет _двигаеться/в низ в право/trebuchet_rear_loaded_right.webp"
                                                    : "/buildings/защита/требушет _двигаеться/в перед или в верх в право/trebuchet_loaded_transparent.webp"}
                                                className="w-6 h-6 object-contain"
                                                alt=""
                                            />
                                            <span>{t("Требушет заряжен")}</span>
                                        </div>
                                        <p className="text-[11px] text-gray-400 mt-1">{t("Каменный блок заряжен. Орудие готово к бою!")}</p>
                                        <button
                                            onClick={() => {
                                                onClose();
                                                onStartTrebuchetAttack?.(building);
                                            }}
                                            className="w-full mt-3 py-2.5 px-3 bg-gradient-to-r from-red-600 via-orange-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] border border-red-400/50 cursor-pointer active:scale-95"
                                        >
                                            <span className="text-base">🎯</span>
                                            <span>{t("Атаковать!")}</span>
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <button
                                            onClick={() => {
                                                handleChargeTrebuchet?.(building);
                                                onClose();
                                            }}
                                            disabled={(inventory[STONE_BLOCK_ID] || 0) < 1}
                                            className="w-full py-2.5 px-3 bg-gradient-to-r from-amber-600 via-orange-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 disabled:border-transparent disabled:cursor-not-allowed text-white font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.01]"
                                        >
                                            <img src="/buildings/ресурсы/Ресурсы/Каменные блоки/10006.webp" className="w-5 h-5 object-contain" alt="" />
                                            <span>{t("Зарядить требушет (1 каменный блок)")}</span>
                                        </button>
                                        <p className="text-[11px] text-gray-400 text-center mt-1.5">

                                            {t("Заряжает орудие 1 каменным блоком. Зарядка длится 5 секунд.")}
                                        </p>
                                    </>
                                )}

                                {!isTrebuchetMoving && !isTrebuchetCharging && !isTrebuchetFiring && !isTrebuchetLaunchAnim && (
                                    <button
                                        onClick={() => {
                                            onClose();
                                            onStartTrebuchetMove?.(building);
                                        }}
                                        className="w-full mt-3 py-2.5 px-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 hover:from-emerald-500 hover:to-cyan-600 text-white font-extrabold text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.01] border border-emerald-400/40 cursor-pointer active:scale-95"
                                    >
                                        <span className="text-base">🚜</span>
                                        <span>{t("Передвижение")}</span>
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Mortar Combat Controls */}
                        {isMortar && isMine && (
                            <div className="bg-gray-900/60 p-4 rounded-xl border border-blue-500/30 mb-4 space-y-3 shadow-md">
                                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xl">💣</span>
                                        <div>
                                            <h3 className="text-sm font-black text-blue-300">{t("Мортира на платформе")}</h3>
                                            <span className="text-[11px] text-gray-400">{t("Авто-огонь по монстрам (радиус 8 клеток)")}</span>
                                        </div>
                                    </div>
                                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${building.isActive !== false ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40' : 'bg-red-950/80 text-red-300 border-red-500/40'}`}>
                                        {building.isActive !== false ? t("🟢 Огонь активен") : t("🔴 Стрельба отключена")}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <button
                                        onClick={handleToggleActive}
                                        className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${building.isActive !== false ? 'bg-gradient-to-r from-red-700 to-rose-700 hover:from-red-600 hover:to-rose-600 text-white border border-red-500/30' : 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white border border-emerald-400/30'}`}
                                    >
                                        <span>{building.isActive !== false ? t("🛑 Выключить стрельбу") : t("⚡ Включить стрельбу")}</span>
                                    </button>

                                    <button
                                        onClick={() => {
                                            onClose();
                                            onShowMortarRange?.(building);
                                        }}
                                        className="py-2.5 px-3 rounded-xl font-bold text-xs bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white border border-blue-400/30 flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                                    >
                                        <span>{t("🎯 Посмотреть радиус")}</span>
                                    </button>
                                </div>

                                <p className="text-[11px] text-gray-400 text-center">

                                    {t("Мортира реагирует только на монстров. При обнаружении врага в радиусе 8 клеток производит выстрел навесным снарядом.")}
                                </p>
                            </div>
                        )}

                        {/* Watchtower Tax Settings & Stock Market */}
                        {isWatchtowerId(info.id) && (
                            <div className="bg-gray-900/60 p-4 rounded-xl border border-purple-500/30 mb-4 space-y-3 shadow-md">
                                {isMine && (
                                    <>
                                        <h3 className="text-lg font-black text-purple-300 mb-1">{t("Налог сектора")}</h3>
                                        <p className="text-sm text-gray-400 mb-2">{t("Установите налог (0-")}{getWatchtowerTaxLimit(info.id)}{t("%) для этого сектора.")}</p>
                                        <div className="flex items-center space-x-2">
                                            <input
                                                type="range"
                                                min="0"
                                                max={getWatchtowerTaxLimit(info.id)}
                                                value={taxRateDraft ?? (building.taxRate || 0)}
                                                onChange={(e) => setTaxRateDraft(parseInt(e.target.value, 10))}
                                                onMouseUp={(e) => {
                                                    const nextRate = parseInt((e.target as HTMLInputElement).value, 10);
                                                    if (!Number.isNaN(nextRate)) handleSetTax(nextRate);
                                                }}
                                                onTouchEnd={(e) => {
                                                    const nextRate = parseInt((e.target as HTMLInputElement).value, 10);
                                                    if (!Number.isNaN(nextRate)) handleSetTax(nextRate);
                                                }}
                                                onKeyUp={(e) => {
                                                    const nextRate = parseInt((e.target as HTMLInputElement).value, 10);
                                                    if (!Number.isNaN(nextRate)) handleSetTax(nextRate);
                                                }}
                                                className="w-full accent-purple-500"
                                            />
                                            <span className="font-extrabold text-white w-12 text-right">{taxRateDraft ?? (building.taxRate || 0)}%</span>
                                        </div>
                                    </>
                                )}

                                {onOpenClanStockExchange && (
                                    <button
                                        onClick={onOpenClanStockExchange}
                                        className="w-full py-2.5 px-4 bg-gradient-to-r from-purple-600 via-pink-600 to-amber-600 hover:from-purple-500 hover:to-amber-500 text-white font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.01]"
                                    >
                                        <span className="text-lg">📈</span>
                                        <span>{t("Биржа акций")}</span>
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Clan Castle Bank */}
                        {BANDIT_CASTLE_IDS.has(Number(info.id)) && isMine && (
                            <div className="bg-gradient-to-br from-yellow-950/40 via-gray-900 to-black p-4 rounded-xl border border-yellow-500/40 mb-4 text-center shadow-lg">
                                <h3 className="text-lg font-black text-yellow-400 mb-1">{t("Банк клана")}</h3>
                                <p className="text-sm text-gray-400 mb-3">{t("Накопленная прибыль с налога.")}</p>
                                <div className="text-2xl font-black text-white mb-3 flex items-center justify-center">
                                    <img src={coinImageUrl} className="w-6 h-6 mr-2 object-contain" alt="coin" />
                                    {(building.bank || 0).toLocaleString()}
                                </div>
                                <button
                                    onClick={handleWithdrawBank}
                                    disabled={(building.bank || 0) <= 0}
                                    className="w-full bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-black py-2.5 rounded-xl shadow-md transition-all disabled:from-gray-700 disabled:to-gray-800 disabled:text-gray-400 disabled:cursor-not-allowed"
                                >

                                    {t("Забрать прибыль")}
                                </button>
                            </div>
                        )}

                        <div className="mb-2.5 px-7 sm:px-9 -mt-1 space-y-1 text-center">
                            <p className="w-full text-pretty text-sm sm:text-[15px] font-bold text-amber-100/95 leading-snug">{selectedBuildingDescription(language, info)}</p>
                            {info.englishDescription && (
                                <p className="text-xs text-purple-200/70 italic">{info.englishDescription}</p>
                            )}
                        </div>

                        <div
                            className={`text-[15px] sm:text-[16.5px] font-bold space-y-0.5 text-purple-100/95 text-center ${(!isTerrainBuilding && (info.stats.durability || building.hp !== undefined)) ? 'mb-2 px-7 py-2.5' : 'mb-1.5'}`}
                            style={(!isTerrainBuilding && (info.stats.durability || building.hp !== undefined)) ? {
                                backgroundImage: `url('${BLD_UI_ASSETS}/panel_stats.webp?v=2')`,
                                backgroundRepeat: 'no-repeat',
                                backgroundSize: '100% 100%',
                            } : undefined}
                        >
                            {!isTerrainBuilding && (
                                <p>{t("Прочность:") + " "}<span className="font-bold text-white">{info.stats.durability}</span></p>
                            )}
                            {building.hp !== undefined && !isTerrainBuilding && (
                                (() => {
                                    const maxHp = building.maxHp ?? info.stats.durability;
                                    const currentHp = Math.max(0, Math.min(building.hp ?? maxHp, maxHp));
                                    const shieldMaxHp = Math.max(0, building.shieldMaxHp || 0);
                                    const shieldHp = Math.max(0, Math.min(building.shieldHp || 0, shieldMaxHp || Number.MAX_SAFE_INTEGER));
                                    const displayHp = currentHp;
                                    return (
                                        <>
                                            {shieldMaxHp > 0 && (
                                                <p>{t("Броня щита:") + " "}<span className={`${shieldHp < shieldMaxHp ? 'text-yellow-400' : 'text-cyan-300'} font-bold`}>{shieldHp} / {shieldMaxHp}</span></p>
                                            )}
                                            <p>{t("Здоровье:") + " "}<span className={`${displayHp < maxHp ? 'text-red-400' : 'text-green-400'} font-bold`}>{displayHp} / {maxHp}</span></p>
                                            {building.isDestroying && (building.pendingDamage || 0) > 0 && (
                                                <p className="text-orange-300 text-[11px]">
                                                    {t("💣 {0}: −", chargeItem ? constructionItemName(language, chargeItem.id, chargeItem.name) : t("Заряд"))}{building.pendingDamage} {" " + t("к здоровью при взрыве")}
                                                    {building.destructionEndTime ? t(" (через {0} мин)", Math.max(0, Math.ceil((building.destructionEndTime - Date.now()) / 60000))) : ''}
                                                </p>
                                            )}
                                        </>
                                    );
                                })()
                            )}
                        </div>

                        <div className="text-[14.5px] sm:text-[15.5px] font-bold space-y-1.5 text-purple-100/95 text-center">
                            {info.stats.populationBonus && <p>{t("Дает населения:") + " "}<span className="font-bold text-white">{info.stats.populationBonus}</span></p>}
                            {(() => {
                                const scaled = getCustomMonsterScaledStats({
                                    buildingId: info.id,
                                    ownerId: building.ownerId,
                                    buildings: placedBuildings,
                                });
                                if (isTrollMonster(info.id)) {
                                    return (
                                        <>
                                            <p>

                                                {t("Урон постройкам:") + " "}<span className="font-bold text-red-400">{scaled.damageToBuilding}</span>
                                                <span className="text-xs text-red-300/80 ml-1">({scaled.lovedDamageToBuilding} {" " + t("по «")}{t(info.stats.hates || "Грядки")}»)</span>
                                                <span className="text-xs text-gray-400 ml-1">
                                                    {scaled.warriorLevel > 0 ? t("(Статуя Воителя ур.{0})", scaled.warriorLevel) : t("(без статуи)")}
                                                </span>
                                            </p>
                                            <p>

                                                {t("Урон монстрам:") + " "}<span className="font-bold text-orange-400">{scaled.damageToMonster}</span>
                                            </p>
                                        </>
                                    );
                                }
                                return info.stats.damage ? <p>{t("Урон:") + " "}<span className="font-bold text-red-400">{info.stats.damage}</span></p> : null;
                            })()}
                            {info.stats.hates && (
                                <p>{t("Ненавидит:") + " "}<span className="font-bold text-rose-300">😡 {t(info.stats.hates)}</span> <span className="text-xs text-gray-500">{t("(наносит двойной урон и не отвлекается)")}</span></p>
                            )}
                            {info.stats.repair && (() => {
                                const scaled = getCustomMonsterScaledStats({
                                    buildingId: info.id,
                                    ownerId: building.ownerId,
                                    buildings: placedBuildings,
                                });
                                const baseVal = (info.id === 70009 || info.id === 70010) ? scaled.baseRepair : Number(info.stats.repair);
                                const lovedVal = baseVal * 2;
                                return (
                                    <p>

                                        {t("Чинит постройки:") + " "}<span className="font-bold text-emerald-400">+{baseVal}</span>
                                        {info.stats.loves && (
                                            <span className="text-xs text-emerald-300/80 ml-1">(+{lovedVal} {" " + t("для «")}{t(info.stats.loves)}»)</span>
                                        )}
                                        {(info.id === 70009 || info.id === 70010) && (
                                            <span className="text-xs text-gray-400 ml-1">
                                                {scaled.defenderLevel > 0 ? t("(Статуя Защитника ур.{0})", scaled.defenderLevel) : t("(без статуи)")}
                                            </span>
                                        )}
                                    </p>
                                );
                            })()}
                            {info.stats.loves && (
                                <p>{t("Любит:") + " "}<span className="font-bold text-pink-300">🎁 {t(info.stats.loves)}</span> <span className="text-xs text-gray-500">{t("(чинит с удвоенной силой и не отвлекается)")}</span></p>
                            )}
                            {(Boolean(info.stats.workTimeSeconds) || Boolean(info.stats.produces?.length) || Boolean(info.stats.sometimesProduces?.length) || Boolean(info.stats.workYieldGold)) && (() => {
                                const cycleSec = Number(info.stats.workTimeSeconds || 0);
                                const formatCycle = (sec: number) => {
                                    if (!sec || sec <= 0) return '';
                                    const d = Math.floor(sec / 86400);
                                    const h = Math.floor((sec % 86400) / 3600);
                                    const m = Math.floor((sec % 3600) / 60);
                                    const s = Math.floor(sec % 60);
                                    const parts: string[] = [];
                                    if (d > 0) parts.push(`${d} д`);
                                    if (h > 0) parts.push(`${h} ч`);
                                    if (m > 0) parts.push(`${m} мин`);
                                    if (s > 0 && d === 0) parts.push(`${s} сек`);
                                    return parts.join(' ');
                                };
                                return (
                                    <div
                                        className="my-2 px-6 py-4 space-y-2 text-[13.5px] sm:text-[14.5px] font-bold"
                                        style={{
                                            backgroundImage: `url('${BLD_UI_ASSETS}/panel_prod.webp?v=2')`,
                                            backgroundRepeat: 'no-repeat',
                                            backgroundSize: '100% 100%',
                                        }}
                                    >
                                        {cycleSec > 0 && (
                                            <div className="flex items-center justify-center gap-1.5 text-amber-100">
                                                <svg className="w-4 h-4 text-amber-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                                    <circle cx="12" cy="12" r="9" />
                                                    <path d="M12 7v5l3 2" />
                                                </svg>
                                                <span className="text-amber-200">{t("Время работы:")}</span>
                                                <span className="font-bold text-white">{formatCycle(cycleSec)}</span>
                                            </div>
                                        )}
                                        <div className="text-center text-amber-200 font-bold tracking-wide text-[13.5px] sm:text-[14.5px]">{t("Вырабатывает за цикл:")}</div>
                                        <div className="flex flex-wrap justify-center gap-1.5">
                                            {Number(info.stats.workYieldGold || 0) > 0 && (
                                                <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-black/45 px-2.5 py-0.5 font-bold text-amber-200">
                                                    <img src={coinImageUrl} className="w-4 h-4 shrink-0 object-contain" alt="coin" />
                                                    <span>+{Number(info.stats.workYieldGold).toLocaleString()} {t("монет")}</span>
                                                </span>
                                            )}
                                            {info.stats.produces?.map((item) => {
                                                const iconUrl = resolveResourceImageUrl(itemData.find(i => Number(i.id) === Number(item.id))?.imageUrl);
                                                return (
                                                    <span
                                                        key={`prod-${item.id}`}
                                                        className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-black/45 px-2.5 py-0.5 font-bold text-emerald-100"
                                                    >
                                                        {iconUrl ? <img src={iconUrl} className="w-4 h-4 shrink-0 object-contain" alt="" /> : '📦'}
                                                        <span>{constructionItemName(language, item.id, item.name)} × {item.amount}</span>
                                                    </span>
                                                );
                                            })}
                                            {info.stats.sometimesProduces?.map((item) => {
                                                const iconUrl = resolveResourceImageUrl(itemData.find(i => Number(i.id) === Number(item.id))?.imageUrl);
                                                return (
                                                    <span
                                                        key={`sprod-${item.id}`}
                                                        className="inline-flex items-center gap-1.5 rounded-md border border-purple-400/40 bg-black/45 px-2.5 py-0.5 font-bold text-purple-100"
                                                    >
                                                        {iconUrl ? <img src={iconUrl} className="w-4 h-4 shrink-0 object-contain" alt="" /> : '✨'}
                                                        <span>{constructionItemName(language, item.id, item.name)} × {item.amount ?? 1} ({item.chance}%)</span>
                                                    </span>
                                                );
                                            })}
                                        </div>
                                        {Boolean(info.stats.consumes?.length) && (
                                            <div className="pt-1 flex flex-wrap justify-center items-center gap-1.5 text-[13px] sm:text-[13.5px] text-amber-100">
                                                <span>{t("Требует для запуска:")}</span>
                                                {info.stats.consumes?.map((item) => {
                                                    const iconUrl = resolveResourceImageUrl(itemData.find(i => Number(i.id) === Number(item.id))?.imageUrl);
                                                    return (
                                                        <span key={`cons-${item.id}`} className="inline-flex items-center gap-1 rounded border border-white/20 bg-black/45 px-2 py-0.5 text-slate-100 font-bold">
                                                            {iconUrl && <img src={iconUrl} className="w-4 h-4 shrink-0 object-contain" alt="" />}
                                                            <span>{constructionItemName(language, item.id, item.name)} × {item.amount}</span>
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                            {info.stats.givesCoins && !isBanditCastleBuildingId(info.id) && <p>{t("Дает монет:") + " "}<span className="font-bold text-white">{info.stats.givesCoins}</span></p>}
                            {info.stats.increasesGoldCapacity && (
                                <p className="flex items-center">

                                    {t("Хранит:")}
                                    <img src={coinImageUrl} className="w-4 h-4 mx-1 object-contain" alt="coin" />
                                    <span className="font-bold text-white">{info.stats.increasesGoldCapacity.toLocaleString()} {" " + t("монет")}</span>
                                </p>
                            )}

                            {info.upgradesTo && (
                                (() => {
                                    const nextInfo = buildingData.find(b => b.id === info.upgradesTo);
                                    return (
                                        <>
                                            {nextInfo?.stats?.damage ? (
                                                <p className="text-yellow-400 mt-1 flex items-center">

                                                    {t("Урон следующего уровня:") + " "}<span className="font-bold text-red-400 ml-1">{nextInfo.stats.damage}</span>
                                                    {info.stats?.damage && (
                                                        <span className="text-emerald-400 text-xs ml-1 font-semibold">
                                                            (+{Number(nextInfo.stats.damage) - Number(info.stats.damage)})
                                                        </span>
                                                    )}
                                                </p>
                                            ) : null}
                                            {nextInfo?.stats?.increasesGoldCapacity ? (
                                                <p className="text-yellow-400 mt-1 flex items-center">

                                                    {t("Если улучшить:")}
                                                    <img src={coinImageUrl} className="w-4 h-4 mx-1 object-contain" alt="coin" />
                                                    <span>{nextInfo.stats.increasesGoldCapacity.toLocaleString()} {" " + t("монет")}</span>
                                                </p>
                                            ) : null}
                                            {Boolean(nextInfo?.constructionRequirements.resources?.length) && (
                                                <div className="mt-2 flex flex-wrap justify-center items-center gap-1.5 text-xs text-center">
                                                    <span className="font-semibold text-gray-300">{t("Для улучшения")}</span>
                                                    {nextInfo?.constructionRequirements.resources?.map(resource => {
                                                        const owned = Number(inventory[resource.id]) || 0;
                                                        const enough = owned >= resource.amount;
                                                        return (
                                                            <span key={resource.id} className={`rounded-md border px-2 py-0.5 font-bold ${enough ? 'border-green-500/30 bg-green-950/50 text-green-400' : 'border-red-500/30 bg-red-950/50 text-red-400'}`}>
                                                                {constructionItemName(language, resource.id, resource.name)}: {owned}/{resource.amount}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </>
                                    );
                                })()
                            )}

                            {isUnderConstruction && (
                                <ConstructionTimer
                                    endTime={building.constructionEndTime}
                                    cost={info.stats.accelerationCost || 0}
                                    durationSeconds={info.stats.constructionTimeSeconds || 0}
                                    onSpeedUp={handleSpeedUp}
                                    isMyBuilding={isMine}
                                    rubyImageUrl={rubyImageUrl}
                                />
                            )}
                        </div>

                        {info.id === AUCTION_ID && isMine && (
                            <div className="mt-4 p-3.5 bg-gray-900/80 rounded-xl border border-yellow-500/40 shadow-inner">
                                <div className="flex items-center justify-between mb-2.5 border-b border-gray-700/60 pb-2">
                                    <h4 className="text-yellow-400 font-extrabold text-sm flex items-center gap-1.5">
                                        <span>🏛️</span> {" " + t("Торговля рубинами")}
                                    </h4>
                                    <span className="text-[11px] text-gray-400 font-medium">
                                        {auctionMode === 'buy' ? '1 💎 = 10 000 🪙' : '1 💎 = 7 777 🪙'}
                                    </span>
                                </div>

                                {/* Live user balance */}
                                <div className="flex items-center justify-between bg-black/50 px-3 py-1.5 rounded-lg border border-purple-500/20 mb-3 text-xs">
                                    <span className="text-gray-400 font-medium">{t("Ваш баланс:")}</span>
                                    <div className="flex items-center gap-3 font-extrabold">
                                        <span className="text-yellow-300 flex items-center gap-1">
                                            <span>{playerGold.toLocaleString()}</span>
                                            <img src={coinImageUrl} className="w-3.5 h-3.5 object-contain" alt="coin" />
                                        </span>
                                        <span className="text-purple-300 flex items-center gap-1">
                                            <span>{playerRubies.toLocaleString()}</span>
                                            <img src={rubyImageUrl} className="w-3.5 h-3.5 object-contain" alt="ruby" />
                                        </span>
                                    </div>
                                </div>

                                {/* Tab switcher: Купить / Продать */}
                                <div className="grid grid-cols-2 gap-1.5 mb-3 bg-gray-800/90 p-1 rounded-md">
                                    <button
                                        type="button"
                                        onClick={() => setAuctionMode('buy')}
                                        className={`py-1 text-xs font-bold rounded transition-all active:scale-95 ${auctionMode === 'buy' ? 'bg-purple-600 text-white shadow' : 'text-gray-400 hover:text-white'}`}
                                    >

                                        {t("Купить рубины")}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAuctionMode('sell')}
                                        className={`py-1 text-xs font-bold rounded transition-all active:scale-95 ${auctionMode === 'sell' ? 'bg-amber-600 text-white shadow' : 'text-gray-400 hover:text-white'}`}
                                    >

                                        {t("Продать рубины")}
                                    </button>
                                </div>

                                {auctionMode === 'buy' ? (
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between bg-black/40 p-2 rounded-lg border border-gray-700/50">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-gray-400">{t("Кол-во:")}</span>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max={Math.max(1000, Math.floor(playerGold / 10000))}
                                                    value={buyRubyAmount}
                                                    onChange={e => setBuyRubyAmount(Math.max(1, parseInt(e.target.value) || 0))}
                                                    className="w-20 bg-gray-800 text-white text-center rounded border border-gray-600 p-1 text-xs font-bold"
                                                />
                                                <div className="flex items-center gap-1">
                                                    <img src={rubyImageUrl} className="w-4 h-4 object-contain" alt="ruby" />
                                                    <span className="text-xs text-purple-300 font-bold">+{buyRubyAmount}</span>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[10px] text-gray-400">{t("К оплате:")}</div>
                                                <div className="flex items-center justify-end gap-1 text-xs text-yellow-300 font-extrabold">
                                                    <span>{(buyRubyAmount * 10000).toLocaleString()}</span>
                                                    <img src={coinImageUrl} className="w-3.5 h-3.5 object-contain" alt="coin" />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Quick amount buttons */}
                                        <div className="flex gap-1 justify-between">
                                            {[1, 5, 10, 50].map(val => (
                                                <button
                                                    key={val}
                                                    type="button"
                                                    onClick={() => setBuyRubyAmount(val)}
                                                    className="flex-1 bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-300 py-1 rounded text-[11px] font-medium border border-gray-700 transition-all"
                                                >
                                                    +{val}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setBuyRubyAmount(Math.max(1, Math.floor(playerGold / 10000)))}
                                                className="flex-1 bg-gray-800 hover:bg-gray-700 active:scale-95 text-yellow-400 py-1 rounded text-[11px] font-bold border border-gray-700 transition-all"
                                            >

                                                {t("Макс")}
                                            </button>
                                        </div>

                                        <button
                                            onClick={() => handleBuyRuby(buyRubyAmount)}
                                            disabled={playerGold < (buyRubyAmount * 10000)}
                                            className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 active:from-purple-700 active:to-indigo-700 disabled:from-gray-700 disabled:to-gray-800 disabled:cursor-not-allowed text-white font-extrabold py-2.5 rounded-xl text-xs transition-all duration-150 transform active:scale-95 shadow-lg active:shadow-inner flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <img src={rubyImageUrl} className="w-4 h-4 object-contain" alt="ruby" />
                                            <span>{t("Купить за") + " "}{(buyRubyAmount * 10000).toLocaleString()} {" " + t("монет")}</span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between bg-black/40 p-2 rounded-lg border border-gray-700/50">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-gray-400">{t("Кол-во:")}</span>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max={Math.max(1, playerRubies)}
                                                    value={sellRubyAmount}
                                                    onChange={e => setSellRubyAmount(Math.max(1, parseInt(e.target.value) || 0))}
                                                    className="w-20 bg-gray-800 text-white text-center rounded border border-gray-600 p-1 text-xs font-bold"
                                                />
                                                <div className="flex items-center gap-1">
                                                    <img src={rubyImageUrl} className="w-4 h-4 object-contain" alt="ruby" />
                                                    <span className="text-xs text-gray-300 font-medium">{t("из") + " "}{playerRubies}</span>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-[10px] text-gray-400">{t("Получите:")}</div>
                                                <div className="flex items-center justify-end gap-1 text-xs text-yellow-300 font-extrabold">
                                                    <span>+{(sellRubyAmount * 7777).toLocaleString()}</span>
                                                    <img src={coinImageUrl} className="w-3.5 h-3.5 object-contain" alt="coin" />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Quick amount buttons */}
                                        <div className="flex gap-1 justify-between">
                                            {[1, 5, 10, 50].map(val => (
                                                <button
                                                    key={val}
                                                    type="button"
                                                    onClick={() => setSellRubyAmount(Math.min(playerRubies, val))}
                                                    className="flex-1 bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-300 py-1 rounded text-[11px] font-medium border border-gray-700 transition-all"
                                                >
                                                    {val}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setSellRubyAmount(Math.max(1, playerRubies))}
                                                className="flex-1 bg-gray-800 hover:bg-gray-700 active:scale-95 text-amber-400 py-1 rounded text-[11px] font-bold border border-gray-700 transition-all"
                                            >

                                                {t("Все")}
                                            </button>
                                        </div>

                                        <button
                                            onClick={() => handleSellRuby && handleSellRuby(sellRubyAmount)}
                                            disabled={playerRubies < sellRubyAmount || sellRubyAmount <= 0}
                                            className="w-full bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-600 hover:from-amber-500 hover:to-yellow-500 active:from-amber-700 active:to-yellow-700 disabled:from-gray-700 disabled:to-gray-800 disabled:cursor-not-allowed text-white font-extrabold py-2.5 rounded-xl text-xs transition-all duration-150 transform active:scale-95 shadow-lg active:shadow-inner flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <img src={coinImageUrl} className="w-4 h-4 object-contain" alt="coin" />
                                            <span>{t("Продать за") + " "}{(sellRubyAmount * 7777).toLocaleString()} {" " + t("монет")}</span>
                                        </button>
                                    </div>
                                )}

                                {/* Shortcut to list rubies on player-to-player market */}
                                {onOpenMarketForRubies && (
                                    <div className="mt-3 pt-2.5 border-t border-gray-700/60">
                                        <button
                                            type="button"
                                            onClick={onOpenMarketForRubies}
                                            className="w-full bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white font-bold py-1.5 px-3 rounded text-xs flex items-center justify-center gap-1.5 transition-all shadow-md"
                                        >
                                            <span>{t("🏷️ Выставить рубины на рынок игрокам")}</span>
                                        </button>
                                        <p className="text-[10px] text-gray-400 text-center mt-1">

                                            {t("Продажа другим игрокам по свободной цене (на бирже рынка)")}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        {info.id === AUCTION_ID && !isMine && (
                            <div className="mt-4 p-3.5 bg-gray-900/80 rounded-xl border border-gray-700/60 text-center shadow-inner">
                                <div className="flex items-center justify-center gap-1.5 text-yellow-500 font-bold text-xs mb-1">
                                    <span>🔒</span>
                                    <span>{t("Торговля рубинами недоступна")}</span>
                                </div>
                                <p className="text-[11px] text-gray-400">

                                    {t("Покупка и продажа рубинов доступна только в вашем личном аукционе.")}
                                </p>
                            </div>
                        )}

                        {CASINO_IDS.includes(info.id) && (
                            <div className="mt-4 p-3.5 bg-gradient-to-r from-purple-950/70 via-gray-900/90 to-yellow-950/60 rounded-lg border border-yellow-500/50 shadow-lg space-y-2.5">
                                <div className="text-center">
                                    <h4 className="text-yellow-400 font-extrabold text-sm flex items-center justify-center gap-1.5">
                                        <span>🎰</span> {" " + t("Казино удачи")}
                                    </h4>
                                    <p className="text-[11px] text-gray-300 mt-0.5">

                                        {t("Делайте ставки в монетах, выигрывайте призы и джекпоты в рубинах!")}
                                    </p>
                                </div>
                                <button
                                    onClick={() => handleOpenCasinoModal(building)}
                                    className="w-full bg-gradient-to-r from-yellow-500 via-amber-400 to-yellow-500 hover:from-yellow-400 hover:to-yellow-300 text-black font-extrabold py-2.5 px-4 rounded-lg text-sm shadow-md flex items-center justify-center gap-2 transition-all transform active:scale-95"
                                >
                                    <span className="text-base">🎰</span>
                                    <span>{t("Войти и играть")}</span>
                                </button>
                                {isMine && (
                                    <button
                                        onClick={() => handleOpenCasinoBankModal(building)}
                                        className="w-full bg-emerald-700/80 hover:bg-emerald-600 text-white font-bold py-1.5 px-3 rounded text-xs flex items-center justify-center gap-1.5 border border-emerald-500/40 transition-colors"
                                    >
                                        <span>🏦</span>
                                        <span>{t("Банк казино")}</span>
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Town Hall Orders / Bounties */}
                        {isTownHall && isMine && !isUnderConstruction && (
                            <div className="mt-4 p-3.5 bg-gradient-to-r from-blue-950/80 via-slate-900/90 to-amber-950/70 rounded-lg border border-yellow-500/50 shadow-lg space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xl">🏛️</span>
                                        <div>
                                            <h4 className="text-yellow-400 font-extrabold text-sm">

                                                {t("Заказы Ратуши")}
                                            </h4>
                                            <p className="text-[11px] text-gray-300">

                                                {t("Городские контракты на поставку ресурсов")}
                                            </p>
                                        </div>
                                    </div>
                                    {townHallAvailableOrdersCount !== undefined && townHallAvailableOrdersCount > 0 && (
                                        <span className="bg-yellow-500 text-black font-extrabold text-xs px-2.5 py-0.5 rounded-full shadow animate-pulse">
                                            {townHallAvailableOrdersCount} {" " + t("доступно")}
                                        </span>
                                    )}
                                </div>

                                <button
                                    onClick={onOpenTownHallOrders}
                                    className="w-full bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 hover:from-amber-500 hover:to-yellow-400 text-black font-extrabold py-2.5 px-4 rounded-lg text-sm shadow-md flex items-center justify-center gap-2 transition-all transform active:scale-95"
                                >
                                    <span>📜</span>
                                    <span>{t("Открыть заказы Ратуши")}</span>
                                </button>
                            </div>
                        )}

                        {/* Financial Intelligence Controls */}
                        {isFinancialIntelligence && isMine && !isUnderConstruction && (
                            <div className="mt-4 p-3.5 bg-gradient-to-r from-amber-950/70 via-gray-900/90 to-yellow-950/60 rounded-xl border border-amber-500/50 shadow-lg space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xl">📡</span>
                                        <div>
                                            <h4 className="text-amber-300 font-extrabold text-sm">

                                                {t("Финансовая разведка")}
                                            </h4>
                                            <p className="text-[11px] text-gray-300">

                                                {t("Управление доходами и производствами базы")}
                                            </p>
                                        </div>
                                    </div>
                                    {hasEgyptianObelisk ? (
                                        <span className="bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 text-[10px] font-black px-2 py-0.5 rounded-full shadow">

                                            {t("✨ Без перезарядки")}
                                        </span>
                                    ) : financialCooldown.isReady ? (
                                        <span className="bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 text-[10px] font-black px-2 py-0.5 rounded-full shadow">

                                            {t("✅ Сбор готов")}
                                        </span>
                                    ) : (
                                        <span className="bg-black/60 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full">
                                            ⏳ {financialCooldownFormatted}
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <button
                                        onClick={onCollectAllReadyIncome}
                                        disabled={readyBuildingsCount === 0 || !financialCooldown.isReady}
                                        className={`w-full py-2.5 px-4 rounded-xl font-black text-xs shadow-md flex items-center justify-center gap-2 transition-all transform active:scale-95 ${
                                            readyBuildingsCount > 0 && financialCooldown.isReady
                                                ? 'bg-gradient-to-r from-yellow-500 via-amber-400 to-yellow-500 hover:from-yellow-400 hover:to-amber-300 text-black shadow-amber-500/20 border border-yellow-300'
                                                : 'bg-gray-800 text-gray-500 border border-gray-700/50 cursor-not-allowed opacity-75'
                                        }`}
                                        title={
                                            readyBuildingsCount === 0
                                                ? t("Нет созревших доходов для сбора")
                                                : !financialCooldown.isReady
                                                ? t("Перезарядка сбора: еще {0}", financialCooldownFormatted)
                                                : t("Собрать весь готовый доход базы в 1 клик")
                                        }
                                    >
                                        <span className="text-sm">⚡</span>
                                        <span>
                                            {readyBuildingsCount === 0
                                                ? t("Нет созревших доходов")
                                                : !financialCooldown.isReady
                                                ? t("Сбор через {0}", financialCooldownFormatted)
                                                : t("Собрать весь готовый доход ({0} готово)", readyBuildingsCount)}
                                        </span>
                                    </button>

                                    <button
                                        onClick={onOpenFinancialProductionModal}
                                        className="w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-purple-700 hover:from-blue-600 hover:to-purple-600 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 border border-blue-400/30 transition-all shadow-md active:scale-95"
                                    >
                                        <span>🏭</span>
                                        <span>{t("Управление производствами")}</span>
                                    </button>

                                    <button
                                        onClick={onOpenFinancialMonsterControl || onOpenFinancialProductionModal}
                                        className="w-full bg-gradient-to-r from-rose-700 via-purple-700 to-indigo-700 hover:from-rose-600 hover:to-indigo-600 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 border border-purple-400/30 transition-all shadow-md active:scale-95"
                                    >
                                        <span>👾</span>
                                        <span>{t("Управление монстрами") + " "}{playerMonstersCount > 0 ? `(${playerMonstersCount})` : ''}</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Monster Behavior Controls for player-owned monster */}
                        {isMonster && isMine && !isUnderConstruction && (() => {
                            const isHealer = isHealerMonster(info.id);
                            const isTroll = isTrollMonster(info.id);
                            const isForeman = Number(info.id) === DRAGON_FOREMAN_ID;
                            const isKotofey = isKotofeyMonster(info.id);
                            const isPatrol = building.monsterMode === 'patrol';
                            const isGuard = building.monsterMode === 'guard';
                            const canStandAndAttack = !isHealer && !isForeman;
                            return (
                                <div className={`mt-4 p-3.5 rounded-xl border shadow-lg space-y-3 ${
                                    isHealer
                                        ? 'bg-gradient-to-r from-emerald-950/70 via-gray-900/90 to-teal-950/60 border-emerald-500/50'
                                        : isTroll
                                            ? 'bg-gradient-to-r from-amber-950/70 via-gray-900/90 to-orange-950/60 border-amber-500/50'
                                            : 'bg-gradient-to-r from-purple-950/70 via-gray-900/90 to-rose-950/60 border-purple-500/50'
                                }`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl">{isHealer ? '🐾' : isTroll ? '🧌' : '👾'}</span>
                                            <div>
                                                <h4 className={`${isHealer ? 'text-emerald-300' : isTroll ? 'text-amber-300' : 'text-purple-300'} font-extrabold text-sm`}>
                                                    {isKotofey ? t("Приказ Котофею") : isHealer ? t("Приказ ({0})", constructionBuildingName(language, info)) : isTroll ? t("Приказ Троллю") : t("Приказ монстру")}
                                                </h4>
                                                <p className="text-[11px] text-gray-300">
                                                    {isPatrol
                                                        ? (isHealer
                                                            ? t("💚 Патрулирует город и ремонтирует постройки и монстров")
                                                            : isTroll
                                                                ? t("⚔️ Патрулирует район, сносит грядки (x2), постройки и монстров")
                                                                : isForeman
                                                                    ? t("📣 Запускает работу в соседних постройках по обычной цене")
                                                                    : t("⚔️ Патрулирует район и атакует чужие постройки"))
                                                        : isGuard && canStandAndAttack
                                                            ? t("🎯 Стоит на месте и атакует всё в радиусе атаки")
                                                        : (isForeman
                                                            ? t("📣 Стоит на месте и запускает работу в соседних постройках")
                                                            : isTroll
                                                            ? t("🛑 Стоит на месте и подгоняет соседний завод/грядку каждые 40с")
                                                            : t("🛑 Стоит на месте и удерживает позицию"))}
                                                </p>
                                            </div>
                                        </div>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                            isPatrol
                                                ? isHealer
                                                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40 animate-pulse'
                                                    : 'bg-red-950/80 text-rose-300 border-rose-500/40 animate-pulse'
                                                : isGuard && canStandAndAttack
                                                    ? 'bg-amber-950/80 text-amber-300 border-amber-500/40 animate-pulse'
                                                    : 'bg-blue-950/80 text-sky-300 border-sky-500/40'
                                        }`}>
                                            {isPatrol ? (isHealer ? t("💚 В патруле") : t("⚔️ В патруле")) : isGuard && canStandAndAttack ? t("🎯 На месте (атака)") : t("🛑 На месте")}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => onSetMonsterMode && onSetMonsterMode(String(building.id), 'stand')}
                                            className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow ${
                                                (building.monsterMode || 'stand') === 'stand'
                                                    ? 'bg-sky-600 text-white border-2 border-sky-300 shadow-lg shadow-sky-500/30 font-black'
                                                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white border border-white/10'
                                            }`}
                                        >
                                            <span>🛑</span>
                                            <span>{t("Стоять на месте")}</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onSetMonsterMode && onSetMonsterMode(String(building.id), 'patrol')}
                                            className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow ${
                                                isPatrol
                                                    ? isHealer
                                                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-2 border-emerald-300 shadow-lg shadow-emerald-500/30 font-black'
                                                        : 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-2 border-rose-300 shadow-lg shadow-red-500/30 font-black'
                                                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white border border-white/10'
                                            }`}
                                        >
                                            <span>{isHealer ? '💚' : '⚔️'}</span>
                                            <span>{t("Патрулировать")}</span>
                                        </button>

                                        {canStandAndAttack && (
                                            <button
                                                type="button"
                                                onClick={() => onSetMonsterMode && onSetMonsterMode(String(building.id), 'guard')}
                                                className={`col-span-2 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow cursor-pointer ${
                                                    isGuard
                                                        ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white border-2 border-amber-300 shadow-lg shadow-amber-500/30 font-black'
                                                        : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white border border-white/10'
                                                }`}
                                            >
                                                <span>🎯</span>
                                                <span>{t("Стоять на месте и атаковать")}</span>
                                            </button>
                                        )}
                                    </div>

                                    {onSetMonsterWalkBridges && (
                                        <label className="flex items-center gap-2 text-sm text-gray-200">
                                            <input type="checkbox" checked={building.monsterWalkBridges === true}
                                                onChange={event => onSetMonsterWalkBridges(String(building.id), event.currentTarget.checked)} />
                                            {t('Ходит по мостам')}
                                        </label>
                                    )}
                                    {isHealer && onUpdateKotofeySettings && (
                                        <KotofeyControlsPanel
                                            buildingId={info.id}
                                            settings={building.kotofeySettings}
                                            onChange={(patch) => onUpdateKotofeySettings(String(building.id), patch)}
                                        />
                                    )}
                                    {isTroll && onUpdateTrollSettings && (
                                        <TrollControlsPanel
                                            monsterMode={building.monsterMode || 'stand'}
                                            trollSettings={building.trollSettings}
                                            onSetMode={(mode) => onSetMonsterMode && onSetMonsterMode(String(building.id), mode)}
                                            onChange={(patch) => onUpdateTrollSettings(String(building.id), patch)}
                                        />
                                    )}
                                </div>
                            );
                        })()}

                        {/* Egyptian Obelisk Perk Banner */}
                        {isEgyptianObelisk && isMine && !isUnderConstruction && (
                            <div className="mt-4 p-3 bg-gradient-to-r from-emerald-950/70 via-gray-900 to-teal-950/60 rounded-xl border border-emerald-500/40 shadow-inner">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-base">✨</span>
                                    <h4 className="text-emerald-300 font-extrabold text-xs">

                                        {t("Благословение Египетского обелиска")}
                                    </h4>
                                </div>
                                <p className="text-[11px] text-gray-300 leading-relaxed">

                                    {t("Полностью снимает 30-минутную перезарядку сбора доходов в «Финансовой разведке». Экспресс-сбор со всех предприятий и грядок базы в 1 клик доступен без задержек!")}
                                </p>
                            </div>
                        )}

                        {info.upgradesTo && !isTerrainBuilding && isMine && (
                            <button
                                onClick={handleUpgrade}
                                disabled={isUnderConstruction}
                                className={`w-full mt-4 font-extrabold py-2.5 px-4 rounded-xl shadow-lg text-xs transition-all flex items-center justify-center gap-2 ${
                                    playerGold >= (info.upgradeCost || 0) && !isUnderConstruction
                                        ? 'bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/40 border border-emerald-400/30'
                                        : 'bg-gradient-to-r from-stone-800 to-stone-700 hover:from-stone-700 hover:to-stone-600 text-stone-300 border border-stone-600/50 shadow-black/40'
                                }`}
                            >
                                <span>{t("⚡ Улучшить (")}{info.upgradeCost} 💰)</span>
                            </button>
                        )}
                        {!info.upgradesTo && !isTerrainBuilding && isMine && buildingData.some(b => Number(b.upgradesTo) === Number(info.id)) && (
                            <div className="w-full mt-3 flex justify-center">
                                <img
                                    src={`${BLD_UI_ASSETS}/ribbon_max.webp`}
                                    alt={t("Максимальный уровень")}
                                    className="w-[88%] max-w-[330px] h-auto object-contain drop-shadow-[0_4px_12px_rgba(168,85,247,0.45)]"
                                />
                            </div>
                        )}

                        {/* Monster Academy - Enter Button */}
                        {isMonsterAcademyBuilding(info.id) && isMine && (
                            <button
                                onClick={() => setShowMonsterAcademyModal(true)}
                                className="w-full mt-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-2.5 px-3 rounded-xl text-xs shadow-md border border-purple-400/30 transition-all flex items-center justify-center gap-1.5"
                            >
                                <span>{t("🎓 Войти в академию")}</span>
                            </button>
                        )}

                        {/* Science Center - Enter Button */}
                        {isScienceCenterBuilding(info.id) && isMine && onOpenScienceCenterModal && (
                            <button
                                onClick={onOpenScienceCenterModal}
                                className="w-full mt-2 bg-gradient-to-r from-cyan-600 via-sky-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-2.5 px-3 rounded-xl text-xs shadow-md border border-cyan-400/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <span>{t("🔬 Научные исследования")}</span>
                            </button>
                        )}

                        {/* University - Enter Button */}
                        {isUniversityBuilding(info.id) && isMine && onOpenUniversityModal && (
                            <button
                                onClick={onOpenUniversityModal}
                                className="w-full mt-2 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-500 hover:to-orange-500 text-white font-bold py-2.5 px-3 rounded-xl text-xs shadow-md border border-amber-400/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                                <span>{t("🏛️ Открыть Университет (Эпохи и Наука)")}</span>
                            </button>
                        )}

                        {/* Siege Workshop - Craft Trebuchet */}
                        {Number(info.id) === SIEGE_WORKSHOP_BUILDING_ID && isMine && onCraftTrebuchetFromWorkshop && (
                            <div className="mt-2 rounded-xl border border-amber-500/35 bg-slate-900/80 p-2.5">
                                <div className="text-[11px] font-bold text-amber-200 mb-1.5 flex items-center justify-between">
                                    <span>⚙️ {t("Производство осадной техники")}</span>
                                </div>
                                <button
                                    onClick={onCraftTrebuchetFromWorkshop}
                                    disabled={Boolean(building.isConstructing)}
                                    className={`w-full font-bold py-2 px-3 rounded-lg text-xs border transition-all flex items-center justify-center gap-2 ${
                                        building.isConstructing
                                            ? 'bg-slate-800 text-slate-400 border-white/10 cursor-not-allowed'
                                            : 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white border-amber-400/40 cursor-pointer shadow'
                                    }`}
                                >
                                    <img src="/buildings/защита/trebuchet_loading_transparent.webp" alt="Trebuchet" className="w-5 h-5 object-contain" />
                                    <span>
                                        {building.isConstructing
                                            ? t("Дождитесь окончания строительства")
                                            : t("Создать Требушет (800 🪙)")}
                                    </span>
                                </button>
                                <div className="text-[10px] text-slate-400 mt-1 text-center">
                                    {t("Таран появится в следующем обновлении")}
                                </div>
                            </div>
                        )}

                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                            {(CANNON_IDS.includes(info.id) || info.id === PROTECTED_TOWER_ID) && isMine && (
                                <button
                                    onClick={handleToggleActive}
                                    className={`col-span-2 ${building.isActive ? 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 border border-emerald-400/30' : 'bg-gray-800 hover:bg-gray-700 border border-white/10'} text-white font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 mb-1 shadow-md transition-all`}
                                >
                                    <DefenseIcon className="w-5 h-5 mb-1" />
                                    <span>{building.isActive ? t("Активировано") : t("Активировать")}</span>
                                </button>
                            )}
                            {isGeneralMarketBuilding(info) && isMine && (
                                <button
                                    onClick={() => onOpenMarket('general')}
                                    className="col-span-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 mb-1 shadow-md border border-emerald-400/30 transition-all"
                                >
                                    <TradeIcon className="w-5 h-5 mb-1" />
                                    <span>{t("Торговля")}</span>
                                </button>
                            )}

                            {isMilitaryMarketBuilding(info) && isMine && (
                                <button
                                    onClick={() => onOpenMarket('military')}
                                    className="col-span-2 bg-gradient-to-r from-red-800 to-rose-900 hover:from-red-700 hover:to-rose-800 text-white font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 mb-1 shadow-md border border-red-500/40 transition-all"
                                >
                                    <TradeIcon className="w-5 h-5 mb-1" />
                                    <span>{t("Купить/Продать")}</span>
                                </button>
                            )}

                            {(canRepairBuilding(building) || isMine || isTerrainBuilding) && (
                                <>
                                    {canRepairBuilding(building) && repairCost > 0 && !isTerrainBuilding ? (
                                        <button
                                            onClick={handleRepair}
                                            aria-label={t("Починить")}
                                            disabled={playerGold < repairCost}
                                            className="relative group cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] disabled:opacity-45 disabled:grayscale disabled:cursor-not-allowed"
                                            title={isMortarActive ? t("Починить за {0} золота (со скидкой 30% от укрепляющего раствора)", repairCost) : t("Починить за {0} золота", repairCost)}
                                        >
                                            <img src={`${BLD_UI_ASSETS}/btn_repair.webp`} alt={t("Починить")} className="w-full h-auto block drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] group-hover:drop-shadow-[0_0_12px_rgba(251,191,36,0.55)]" />
                                            <span className="absolute -bottom-1 right-1 text-[10px] font-black text-amber-200 bg-black/80 border border-amber-400/50 rounded px-1 leading-tight">
                                                {repairCost.toLocaleString()}{isMortarActive ? ' -30%' : ''}
                                            </span>
                                        </button>
                                    ) : canRepairBuilding(building) && !isTerrainBuilding && (
                                        <button disabled className="relative opacity-55 grayscale cursor-not-allowed">
                                            <img src={`${BLD_UI_ASSETS}/btn_repair.webp`} alt={t("Починить")} className="w-full h-auto block" />
                                        </button>
                                    )}

                                    {isMine && !isTerrainBuilding && (
                                        <button
                                            onClick={() => setShowProtectionMenu(true)}
                                            className={`relative group cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] ${isProtected ? 'drop-shadow-[0_0_14px_rgba(56,189,248,0.85)]' : ''}`}
                                            title={isProtected ? t("Защита активна — нажмите для управления или снятия") : t("Защитить здание щитом")}
                                        >
                                            <img src={`${BLD_UI_ASSETS}/btn_protect.webp`} alt={isProtected ? t("Защита 🛡️") : t("Защитить")} className="w-full h-auto block drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] group-hover:drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]" />
                                        </button>
                                    )}

                                    {isMine && !isTerrainBuilding && isQueen && !isProtected && (
                                        <button
                                            onClick={() => onRoyalProtect?.(String(building.id))}
                                            className="bg-gradient-to-r from-yellow-600 to-amber-700 hover:from-yellow-500 hover:to-amber-600 border-yellow-400/50 text-white font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 shadow-md border transition-all"
                                            title={t("Королевская привилегия: бесплатная защита здания на 2 часа (1 раз в день)")}
                                        >
                                            <span className="text-base leading-none mb-0.5">👑</span>
                                            <span>{t("Защита королевы")}</span>
                                        </button>
                                    )}

                                    {(isMine || isMoveableTerrain) && !isStolenTerrain && (
                                        <button
                                            onClick={handleMoveClick}
                                            className={`${isTerrainBuilding ? 'col-span-2' : ''} relative group cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] disabled:grayscale disabled:cursor-not-allowed flex justify-center`}
                                            title={t("Переместить за {0} энергии", isTerrainBuilding ? MOUNTAIN_MOVE_COST : MOVE_ENERGY_COST)}
                                        >
                                            <img src={`${BLD_UI_ASSETS}/btn_move.webp`} alt={t("Переместить")} className={`${isTerrainBuilding ? 'w-[62%] max-w-[210px]' : 'w-full'} h-auto block drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] group-hover:drop-shadow-[0_0_12px_rgba(192,132,252,0.75)]`} />
                                        </button>
                                    )}
                                    {isStolenTerrain && (
                                        <button
                                            onClick={handleMoveClick}
                                            className={`${isTerrainBuilding ? 'col-span-2' : ''} bg-gradient-to-r from-red-700 via-rose-700 to-purple-700 hover:from-red-600 hover:to-purple-600 border-2 border-amber-400/60 shadow-[0_0_14px_rgba(244,63,94,0.45)] animate-pulse text-amber-100 font-black py-2 px-3 rounded-xl text-xs flex flex-col items-center justify-center h-12 transition-all`}
                                            title={t("Украсть (переместить себе) за {0} энергии", MOUNTAIN_MOVE_COST)}
                                        >
                                            <MoveIcon className="w-4 h-4 mb-1" />
                                            <span>{t("Украсть (Переместить)")}</span>
                                        </button>
                                    )}

                                    {isMine && isBuildingStorable(info) && handleUnload && (
                                        <button type="button" onClick={handleUnload}
                                            disabled={isUnloadProcessing || Boolean(getBuildingUnloadBlockReason(building, info))}
                                            title={t(getBuildingUnloadBlockReason(building, info) || "Убрать объект с карты в инвентарь")}
                                            className="bg-gradient-to-r from-cyan-700 to-teal-700 hover:from-cyan-600 hover:to-teal-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 border border-teal-400/30">
                                            <span className="text-base leading-none mb-1">📦</span>
                                            <span>{isUnloadProcessing ? t("Сгружаем…") : t("Сгрузить")}</span>
                                        </button>
                                    )}

                                    {showSellButton && (
                                        <button
                                            onClick={async () => {
                                                if (isSelling) return;
                                                setIsSelling(true);
                                                try { await handleSell(); }
                                                finally { setIsSelling(false); }
                                            }}
                                            disabled={isSelling}
                                            className={`${isTerrainBuilding ? 'col-span-2 w-1/2 mx-auto' : ''} relative group cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] disabled:opacity-50 disabled:cursor-not-allowed`}
                                            title={t("Продать за 50% стоимости")}
                                        >
                                            <img src={`${BLD_UI_ASSETS}/btn_sell.webp`} alt={isSelling ? t("Продаём…") : t("Продать")} className="w-full h-auto block drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] group-hover:drop-shadow-[0_0_12px_rgba(245,158,11,0.65)]" />
                                        </button>
                                    )}
                                </>
                            )}

                            {!isTerrainBuilding && (
                                building.isDestroying ? (
                                    handleDefuse ? (
                                        <button
                                            onClick={handleDefuse}
                                            disabled={!isInitiator && playerRubies < 1}
                                            className={`bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold py-1.5 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 shadow-md shadow-emerald-950/40 border border-emerald-400/40 transition-all active:scale-95 col-span-2`}
                                            title={isInitiator ? t("Вы заминировали это здание. Нажмите, чтобы разминировать бесплатно.") : t("Разминировать здание за 1 рубин.")}
                                        >
                                            <span className="font-extrabold flex items-center gap-1 text-[11px]">{t("✂️ Разминировать")}</span>
                                            <span className="text-[10px] text-emerald-200 flex items-center gap-0.5">
                                                {isInitiator ? t("Бесплатно") : <>1 <img src={rubyImageUrl} className="w-2.5 h-2.5 object-contain inline" alt="ruby" /></>}
                                            </span>
                                        </button>
                                    ) : (
                                        <button
                                            disabled
                                            className={`bg-gray-800/80 text-gray-400 font-bold py-2 px-2 rounded-xl text-xs flex flex-col items-center justify-center h-12 border border-red-500/30 cursor-not-allowed opacity-75 col-span-2`}
                                            title={t("Здание уже взрывается, повторный взрыв невозможен")}
                                        >
                                            <span className="text-red-400 font-bold">{t("💣 Взрывается...")}</span>
                                        </button>
                                    )
                                ) : (
                                    <button
                                        onClick={() => { setShowExplosionMenu(true); setSelectedExplosionOption(null); setExplosionQuantity(1); }}
                                        className={`relative group cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-[0.96] flex justify-center col-span-2 mt-1`}
                                        aria-label={t("Взорвать")}
                                        title={t("Взорвать")}
                                    >
                                        <img src={`${BLD_UI_ASSETS}/btn_explode.webp`} alt={t("Взорвать")} className="w-[62%] max-w-[215px] h-auto block drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)] group-hover:drop-shadow-[0_0_16px_rgba(239,68,68,0.8)]" />
                                    </button>
                                )
                            )}

                            {isMine && gardenId === 6000 && !building.isConstructing && (
                                <section className="col-span-2 grid gap-2 rounded-xl border border-purple-400/25 p-3">
                                    <h3 className="font-semibold">{t("Умения воровского логова")}</h3>
                                    {([
                                        ['master', 'Мастер воровства', 'Подготовить чужой созревший урожай за 5 секунд.'],
                                        ['help', 'Помощь с грядками', 'Отправить рабочих на чужую грядку и получить половину опыта за кражу.'],
                                        ['defense', 'Побить по рукам', 'Пока вы офлайн, есть 30% шанс остановить чужих рабочих.'],
                                    ] as const).map(([skill, title, description]) => (
                                        <div key={skill} className="flex items-center justify-between gap-2 text-xs">
                                            <div><p className="font-bold">{t(title)}</p><p className="text-gray-300">{t(description)}</p></div>
                                            <button type="button"
                                                disabled={Boolean(pendingGardenSkill || gardenTheftSkills[skill] || (skill === 'help' && !gardenTheftSkills.master))}
                                                className="shrink-0 rounded bg-purple-700 px-3 py-2 font-bold disabled:opacity-50"
                                                onClick={async () => {
                                                    setPendingGardenSkill(skill);
                                                    try { await onBuyGardenSkill(skill); }
                                                    finally { setPendingGardenSkill(null); }
                                                }}>
                                                {gardenTheftSkills[skill] ? t("Изучено") : `${GARDEN_SKILL_COSTS[skill].toLocaleString()} 🪙`}
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            )}
                            {gardenWorkerAction && (
                                <button type="button" onClick={() => onSendGardenWorkers(gardenWorkerAction, building)}
                                    className="col-span-2 rounded-lg bg-gradient-to-r from-purple-900 via-purple-700 to-purple-900 hover:from-purple-800 hover:via-purple-600 hover:to-purple-800 border-2 border-amber-400/60 shadow-[0_4px_12px_rgba(0,0,0,0.55),0_0_12px_rgba(168,85,247,0.35)] text-amber-100 p-2.5 text-xs font-black tracking-wide transition-all hover:scale-[1.02] active:scale-[0.97] cursor-pointer">
                                    {t(gardenWorkerAction === 'prepare' ? 'Подготовить урожай · 5 сек.' : 'Отправить рабочих на помощь')}
                                </button>
                            )}
                            {canStealGarden && (
                                <button
                                    onClick={handleStealProduction}
                                    className="col-span-2 bg-gradient-to-r from-purple-800 via-fuchsia-700 to-rose-700 hover:from-purple-700 hover:via-fuchsia-600 hover:to-rose-600 text-amber-100 font-black py-2 px-2 rounded-lg text-xs flex flex-col items-center justify-center h-12 mt-1 shadow-[0_4px_12px_rgba(0,0,0,0.55),0_0_14px_rgba(217,70,239,0.4)] border-2 border-amber-400/65 transition-all hover:scale-[1.02] active:scale-[0.97] cursor-pointer"
                                >
                                    <span className="font-black tracking-wide">{t("Украсть")}</span>
                                    <span className="text-[10px] text-amber-200 font-bold mt-0.5">⚡ -80 {t("энергии")}</span>
                                </button>
                            )}
                        </div>

                        {!!building.giftSenderName && (
                            <div className="mt-2 text-center text-xs text-purple-200">
                                {t("Подарил:")} <span className="font-semibold">{building.giftSenderName}</span>
                            </div>
                        )}
                    </div>
                ) : showExplosionMenu ? (
                    <div className="flex min-h-0 flex-1 flex-col">
                        <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5">
                            <button onClick={() => setShowExplosionMenu(false)} className="mb-4 text-purple-300 hover:text-purple-100 text-sm font-semibold flex items-center gap-1.5 transition-colors">
                                <span>{t("← Назад")}</span>
                            </button>
                            <h3 className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-red-200 via-rose-200 to-orange-200 mb-3">

                                {t("💥 Чем взрываем?")}
                            </h3>
                            <div className="space-y-3">
                                {destructionInfo.length > 0 ? (
                                    destructionInfo.map((option, idx) => {
                                        const item = itemData.find(i => i.id === option.resourceId);
                                        const invCount = inventory[option.resourceId] || 0;
                                        const isSelected = selectedExplosionOption === idx;
                                        const qty = isSelected ? explosionQuantity : 1;
                                        const maxQty = Math.min(option.amount, invCount);
                                        const hasGold = playerGold >= option.goldCost * qty;
                                        const hasEnergy = playerEnergy >= option.energyCost * qty;

                                        return (
                                            <div key={idx} onClick={() => { if (invCount >= 1) { setSelectedExplosionOption(idx); setExplosionQuantity(1); } }} className={`bg-gray-900/70 p-3 rounded-xl border transition-all ${isSelected ? 'border-purple-400 bg-purple-950/40 ring-1 ring-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.2)]' : 'border-purple-500/20 hover:border-purple-500/40'} ${invCount >= 1 ? 'cursor-pointer' : 'opacity-60'}`}>
                                                <div className="flex items-center justify-between mb-2">
                                                    <div className="flex items-center">
                                                        <div className="w-8 h-8 mr-2 flex items-center justify-center bg-black/40 rounded-lg p-1 border border-white/5">
                                                            {item && <img src={item.imageUrl} alt={constructionItemName(language, item.id, item.name)} className="w-full h-full object-contain" />}
                                                        </div>
                                                        <span className="font-bold text-sm text-gray-100">{t(option.weaponName)}</span>
                                                    </div>
                                                    <span className={`${invCount >= qty ? 'text-emerald-400' : 'text-rose-400'} text-xs font-bold px-2 py-0.5 rounded-full bg-black/40`}>
                                                        {invCount} / {option.amount}
                                                    </span>
                                                </div>
                                                {isSelected && maxQty > 1 && (
                                                    <div className="flex items-center justify-center mb-3 gap-2 bg-black/40 p-1.5 rounded-lg border border-purple-500/20">
                                                        <span className="text-xs text-purple-200">{t("Количество:")}</span>
                                                        <button onClick={(e) => { e.stopPropagation(); setExplosionQuantity(prev => Math.max(1, prev - 1)); }} className="w-7 h-7 bg-purple-900/60 hover:bg-purple-800 text-white rounded font-bold text-lg flex items-center justify-center">-</button>
                                                        <span className="text-white font-extrabold min-w-[40px] text-center">{explosionQuantity}</span>
                                                        <button onClick={(e) => { e.stopPropagation(); setExplosionQuantity(prev => Math.min(maxQty, prev + 1)); }} className="w-7 h-7 bg-purple-900/60 hover:bg-purple-800 text-white rounded font-bold text-lg flex items-center justify-center">+</button>
                                                        <button onClick={(e) => { e.stopPropagation(); setExplosionQuantity(maxQty); }} className="text-xs bg-purple-800 hover:bg-purple-700 text-yellow-300 font-bold rounded px-2 py-1">{t("Макс")}</button>
                                                    </div>
                                                )}
                                                <div className="text-xs text-gray-300 space-y-1 mb-3 bg-black/30 p-2 rounded-lg">
                                                    <div className="flex justify-between">
                                                        <span>{t("Стоимость:")}</span>
                                                        <div className="flex items-center">
                                                            <span className={hasGold ? 'text-yellow-400 font-bold' : 'text-red-400 font-bold'}>{option.goldCost * qty}</span>
                                                            <img src={coinImageUrl} className="w-3.5 h-3.5 ml-1 object-contain" alt="gold" />
                                                        </div>
                                                    </div>
                                                    <div className="flex justify-between"><span>{t("Энергия:")}</span> <span className={hasEnergy ? 'text-blue-400 font-bold' : 'text-red-400 font-bold'}>{option.energyCost * qty}</span></div>
                                                    <div className="flex justify-between"><span>{t("Время:")}</span> <span>{option.timeSeconds * qty} {" " + t("сек")}</span></div>
                                                    <div className="flex justify-between"><span>{t("Урон:")}</span> <span className="text-red-400 font-bold">{(option.damage || 0) * qty}</span></div>
                                                </div>
                                                {invCount < 1 && <p className="mb-2 text-xs text-rose-300">{t("Нет этого предмета в инвентаре.")}</p>}
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); if (invCount >= 1) { setSelectedExplosionOption(idx); setExplosionQuantity(1); } }}
                                                    disabled={invCount < 1}
                                                    className={`w-full font-bold py-2 rounded-xl text-xs transition-all ${isSelected ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md' : 'bg-gray-800 hover:bg-gray-700 text-gray-200 border border-white/10'} disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed`}
                                                >
                                                    {isSelected ? t("✓ Выбрано") : `Выбрать`}
                                                </button>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <p className="text-gray-400 text-center py-4">{t("Это здание нельзя взорвать известными способами.")}</p>
                                )}
                            </div>

                            {destructionInfo.length > 0 && (
                                        <div className="mt-4 bg-purple-950/30 rounded-xl p-3 border border-purple-500/20 space-y-2">
                                            <div className="text-xs text-purple-300 font-bold mb-1">{t("Бонусы детонатора (опционально):")}</div>
                                            <button type="button" className="flex items-center gap-2 cursor-pointer group" aria-pressed={detonatorId === DETONATOR_ID} onClick={() => setDetonatorId(current => current === DETONATOR_ID ? null : DETONATOR_ID)}>
                                                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${detonatorId === DETONATOR_ID ? 'bg-orange-500 border-orange-500' : 'border-purple-500/40 bg-gray-900 group-hover:border-orange-400'}`}>
                                                    {detonatorId === DETONATOR_ID && (
                                                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <span className="text-sm text-white flex items-center gap-1">

                                                    {t("💣 Детонатор")}
                                                    <span className={`text-xs ${detonatorCount > 0 ? 'text-emerald-400' : 'text-red-400'}`}>({detonatorCount})</span>
                                                </span>
                                            </button>
                                            <button type="button" className="flex items-center gap-2 cursor-pointer group" aria-pressed={detonatorId === SUPER_DETONATOR_ID} onClick={() => setDetonatorId(current => current === SUPER_DETONATOR_ID ? null : SUPER_DETONATOR_ID)}>
                                                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${detonatorId === SUPER_DETONATOR_ID ? 'bg-purple-500 border-purple-500' : 'border-purple-500/40 bg-gray-900 group-hover:border-purple-400'}`}>
                                                    {detonatorId === SUPER_DETONATOR_ID && (
                                                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <span className="text-sm text-white flex items-center gap-1">

                                                    {t("⚡ Супер детонатор")}
                                                    <span className={`text-xs ${superDetonatorCount > 0 ? 'text-emerald-400' : 'text-red-400'}`}>({superDetonatorCount})</span>
                                                </span>
                                            </button>
                                            {selOption && (
                                                <div className="text-xs text-purple-200/80 mt-1">

                                                    {t("Время:")} {Math.max(1, selOption.timeSeconds * explosionQuantity * timeMultiplier)} {t("сек")}
                                                </div>
                                            )}
                                        </div>
                            )}
                        </div>
                        {destructionInfo.length > 0 && (
                            <footer className="shrink-0 border-t border-purple-500/30 bg-gray-950 px-4 py-3">
                                {selOption && detonatorId !== null && (
                                    <div className="mb-2 text-xs text-purple-200">
                                        {detonatorId === SUPER_DETONATOR_ID ? t("⚡ Супер детонатор") : t("💣 Детонатор")} ×1
                                    </div>
                                )}
                                {explosionRequirements.length > 0 && (
                                    <ul role="status" className="mb-2 space-y-1 text-xs font-semibold text-rose-300">
                                        {explosionRequirements.map(message => <li key={String(message)}>{message}</li>)}
                                    </ul>
                                )}
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (selOption && canExplode && !explosionPendingRef.current) {
                                            const totalGold = selOption.goldCost * explosionQuantity;
                                            if (totalGold >= 50000) {
                                                const confirmed = window.confirm(
                                                    t("Подтверждение: вы действительно хотите потратить {0} монет на подрыв «{1}»?",
                                                    totalGold.toLocaleString(),
                                                    constructionBuildingName(language, info)
                                                ));
                                                if (!confirmed) return;
                                            }
                                            explosionPendingRef.current = true;
                                            setExplosionPending(true);
                                            try {
                                                await handleExplode(selOption, explosionQuantity, detonatorId);
                                            } finally {
                                                explosionPendingRef.current = false;
                                                setExplosionPending(false);
                                            }
                                        }
                                    }}
                                    disabled={!canExplode || explosionPending}
                                    aria-busy={explosionPending}
                                    className="w-full rounded-xl bg-gradient-to-r from-red-600 to-rose-700 py-3 text-sm font-black text-white disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-400"
                                >
                                    {explosionPending ? t("Запускаем взрыв…") : t("💥 Взорвать")}
                                </button>
                            </footer>
                        )}
                    </div>
                ) : (
                    <div className="p-4 sm:p-5">
                        <button onClick={() => setShowProtectionMenu(false)} className="mb-4 text-purple-300 hover:text-purple-100 text-sm font-semibold flex items-center gap-1.5 transition-colors">
                            <span>{t("← Назад")}</span>
                        </button>
                        <h3 className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-200 via-indigo-200 to-purple-200 mb-4 text-center">
                            {isProtected ? t("🛡️ Управление защитой") : t("🛡️ Защитить здание")}
                        </h3>

                        {isProtected && (
                            <div className="mb-4 p-3.5 bg-gradient-to-b from-sky-950/80 to-blue-950/80 border border-cyan-400/50 rounded-xl flex flex-col gap-2.5 shadow-lg shadow-cyan-950/40">
                                <div className="flex items-center justify-between">
                                    <span className="text-cyan-300 font-black text-sm flex items-center gap-1.5">

                                        {t("🛡️ Защита активна")}
                                    </span>
                                    {building.protectionEndTime && building.protectionEndTime > Date.now() && (
                                        <span className="text-xs font-bold text-cyan-200 bg-cyan-950 px-2 py-0.5 rounded-md border border-cyan-500/40">
                                            {(() => {
                                                const diff = Math.max(0, building.protectionEndTime - Date.now());
                                                const totalSec = Math.floor(diff / 1000);
                                                const hours = Math.floor(totalSec / 3600);
                                                const mins = Math.floor((totalSec % 3600) / 60);
                                                const secs = totalSec % 60;
                                                if (hours > 24) {
                                                    const days = Math.floor(hours / 24);
                                                    return t("Осталось: {0} дн. {1} ч.", days, hours % 24);
                                                }
                                                if (hours > 0) {
                                                    return t("Осталось: {0} ч. {1} мин.", hours, mins);
                                                }
                                                return t("Осталось: {0} мин. {1} с.", mins, secs);
                                            })()}
                                        </span>
                                    )}
                                </div>
                                {building.shieldMaxHp !== undefined && building.shieldMaxHp > 0 && (
                                    <div className="text-xs text-gray-300 flex items-center justify-between">
                                        <span>{t("Броня щита:")}</span>
                                        <span className="font-extrabold text-cyan-300">
                                            {building.shieldHp || 0} / {building.shieldMaxHp}
                                        </span>
                                    </div>
                                )}
                                <button
                                    onClick={() => {
                                        if (window.confirm(t("Снять защиту со здания? Щит перестанет защищать постройку от врагов и урона."))) {
                                            handleRemoveProtection?.();
                                            setShowProtectionMenu(false);
                                        }
                                    }}
                                    className="w-full mt-1 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-black py-2.5 px-3 rounded-xl text-xs shadow-md border border-red-400/50 transition-all flex items-center justify-center gap-1.5 active:scale-95"
                                >
                                    <span>{t("❌ Снять защиту")}</span>
                                </button>
                            </div>
                        )}

                        <div className="flex flex-col space-y-3">
                            <div className="text-xs font-semibold text-purple-200/90 mb-0.5">
                                {isProtected ? t("Продлить или сменить защиту:") : t("Выберите длительность защиты:")}
                            </div>
                            {PROTECTION_OPTIONS.map((option, index) => (
                                <button
                                    key={index}
                                    onClick={() => handleApplyProtection(option.cost, option.duration)}
                                    disabled={playerRubies < option.cost}
                                    className="bg-gray-900/80 hover:bg-purple-950/60 disabled:bg-gray-900/40 disabled:cursor-not-allowed text-white p-3.5 rounded-xl border border-purple-500/30 hover:border-purple-400 flex items-center justify-between transition-all shadow-md"
                                >
                                    <div className="flex items-center font-bold">
                                        <img src={rubyImageUrl} alt="Ruby" className="w-6 h-6 mr-2 object-contain" />
                                        <span className="text-xl text-pink-400 font-extrabold">{option.cost}</span>
                                    </div>
                                    <span className="text-base font-semibold text-purple-100">{t(option.label)}</span>
                                </button>
                            ))}
                        </div>
                        <p className="mt-4 text-xs text-center text-purple-300/70">{t("Щит получает урон первым. Когда броня щита падает до 0, урон начинает проходить в здание.")}</p>
                    </div>
                )}
                </div>

                {/* 3-slice Bottom Frame with Owner Plaque pinned to the EXACT middle of the metal bar (y=44.5/85 = 52.35%) */}
                <div className="relative w-full shrink-0 select-none z-20">
                    <img
                        src={`${BLD_UI_ASSETS}/frame_bot.webp?v=3`}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-auto block pointer-events-none"
                    />
                    {!showExplosionMenu && !showProtectionMenu && (
                        <div
                            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[82%] max-w-[336px] min-h-[40px] flex items-center justify-center px-6 py-1 text-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
                            style={{
                                top: '52.35%',
                                backgroundImage: `url('${BLD_UI_ASSETS}/owner_empty.webp')`,
                                backgroundRepeat: 'no-repeat',
                                backgroundSize: '100% 100%',
                            }}
                        >
                            <span className="text-[#f0cc80] text-[13px] uppercase tracking-[0.05em] font-bold">{t("Владелец:") + " "}</span>
                            <span
                                className={`text-[15px] font-bold ${(building.ownerId !== "-1" && building.ownerId !== "monster") ? 'text-[#fff3cc] hover:text-white cursor-pointer underline decoration-dotted underline-offset-4' : 'text-[#fae0a2]'} transition-colors ml-1.5 truncate`}
                                onClick={() => {
                                    if (building.ownerId !== "-1" && building.ownerId !== "monster") {
                                        onSelectPlayer(building.ownerId as string);
                                    }
                                }}
                            >
                                {isMine ? t("Вы") :
                                    (building.ownerId === "-1" || building.ownerId === "monster") ?
                                        (info.category === 'Монстры' ? t("Игра (Персонаж: нет)") : t("Природа")) :
                                        (allUsers[building.ownerId as string]?.name ||
                                            building.ownerName ||
                                            t("Неизвестный игрок"))}
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const arePropsEqual = (prevProps: SelectedBuildingModalProps, nextProps: SelectedBuildingModalProps): boolean => {
    if (!prevProps.selectedBuilding && !nextProps.selectedBuilding) return true;
    if (!prevProps.selectedBuilding || !nextProps.selectedBuilding) return false;

    const prevB = prevProps.selectedBuilding.building;
    const nextB = nextProps.selectedBuilding.building;

    if (
        prevB.id !== nextB.id ||
        prevB.buildingId !== nextB.buildingId ||
        prevB.workEndTime !== nextB.workEndTime ||
        prevB.gardenHarvestPhase !== nextB.gardenHarvestPhase ||
        prevB.hp !== nextB.hp ||
        prevB.shieldHp !== nextB.shieldHp ||
        prevB.shieldMaxHp !== nextB.shieldMaxHp ||
        prevB.protectionEndTime !== nextB.protectionEndTime ||
        prevB.workState !== nextB.workState ||
        prevB.isConstructing !== nextB.isConstructing ||
        prevB.isDestroying !== nextB.isDestroying ||
        prevB.pendingDamage !== nextB.pendingDamage ||
        prevB.destructionStartedAt !== nextB.destructionStartedAt ||
        prevB.destructionCharge?.resourceId !== nextB.destructionCharge?.resourceId ||
        prevB.destructionCharge?.startedAt !== nextB.destructionCharge?.startedAt ||
        prevB.initiatorId !== nextB.initiatorId ||
        prevB.isActive !== nextB.isActive ||
        prevB.bank !== nextB.bank ||
        prevB.taxRate !== nextB.taxRate ||
        prevB.monsterMode !== nextB.monsterMode ||
        prevB.monsterWalkBridges !== nextB.monsterWalkBridges ||
        prevB.kotofeySettings !== nextB.kotofeySettings ||
        prevB.trollSettings !== nextB.trollSettings
    ) {
        return false;
    }

    if (
        prevProps.hasThievesDen !== nextProps.hasThievesDen ||
        prevProps.gardenTheftSkills !== nextProps.gardenTheftSkills ||
        prevProps.playerGold !== nextProps.playerGold ||
        prevProps.playerRubies !== nextProps.playerRubies ||
        prevProps.playerEnergy !== nextProps.playerEnergy ||
        prevProps.playerLevel !== nextProps.playerLevel ||
        prevProps.maxPopulation !== nextProps.maxPopulation ||
        prevProps.currentPopulation !== nextProps.currentPopulation ||
        prevProps.inventory !== nextProps.inventory ||
        prevProps.allUsers !== nextProps.allUsers ||
        prevProps.placedBuildings !== nextProps.placedBuildings ||
        prevProps.currentUserId !== nextProps.currentUserId ||
        prevProps.isUnloadProcessing !== nextProps.isUnloadProcessing ||
        prevProps.playerResearches !== nextProps.playerResearches ||
        prevProps.townHallAvailableOrdersCount !== nextProps.townHallAvailableOrdersCount
    ) {
        return false;
    }

    return true;
};

export const SelectedBuildingModal = React.memo(SelectedBuildingModalComponent, arePropsEqual);
