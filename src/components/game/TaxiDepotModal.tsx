import { findTaxi, launchTaxi, stopTaxi, taxiId, taxiRevision, taxiStats, taxisOnLine, watchTaxiService, type TaxiClass, type TaxiWorld } from '../../game/taxi/taxiService';
import { TaxiRideDetails, taxiStatus } from './TaxiRideHud';
import { useBuildingDetailLanguage } from './buildingDetailLanguage';
import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import styles from './TaxiDepotModal.module.css';
import type { Building, PlacedBuilding } from '../../../types';
import {
    Shield,
    Heart,
    Users,
    Coins,
    Wrench,
    ChevronsUp,
    ChevronRight,
    Play,
    Clock,
    Settings,
    X,
    Sparkles,
    Move,
    Flame,
    CheckCircle2,
    TrendingUp,
    Award,
    Car,
    UserCheck,
    Plus,
    UserPlus
} from 'lucide-react';

export interface TaxiDepotModalProps {
    building: PlacedBuilding;
    info: Building;
    onClose: () => void;
    playerGold: number;
    playerLevel: number;
    inventory: Record<number, number>;
    coinImageUrl?: string;
    rubyImageUrl?: string;
    populationImageUrl?: string;
    isMine: boolean;
    canRepair: boolean;
    repairCost: number;
    handleStartProduction?: () => void;
    handleCollectProduction?: () => void;
    handleRepair?: () => void;
    handleMoveClick?: () => void;
    handleSell?: () => void;
    taxiOwner?: string;
    taxiWorld?: TaxiWorld;
    chargeTaxiDepot?: (buildingId: string, price: number) => Promise<boolean>;
    handleExplode?: (...args: any[]) => void;
    handleDefuse?: () => void;
    handleApplyProtection?: (...args: any[]) => void;
    handleUpgrade?: () => void;
    onOpenExplosionMenu?: () => void;
    onOpenProtectionMenu?: () => void;
    getCanonicalItemName?: (itemId: number, defaultName?: string, buildingId?: number | string) => string;
    initialTab?: TabType;
}

type TabType = 'management' | 'upgrades' | 'fleet' | 'staff' | 'stats';

const taxiArt = '/Gui/TaxiGui/';
const taxiIcons = taxiArt + '02_ICONS/';

function TaxiIcon({name}: {name: string}) {
    return <img className={styles.icon} src={taxiIcons + name + '.png'} alt="" />;
}

export const TaxiDepotModal: React.FC<TaxiDepotModalProps> = ({
    building,
    info,
    onClose,
    playerGold,
    playerLevel,
    inventory,
    coinImageUrl = '/Gui/Front/значек монет/Image-2.webp',
    rubyImageUrl = '/Gui/Front/значек рубинов/Image 1800.webp',
    populationImageUrl = '/Gui/popul.webp',
    isMine,
    canRepair,
    repairCost,
    handleStartProduction,
    handleCollectProduction,
    handleRepair,
    handleMoveClick,
    handleSell,
    chargeTaxiDepot,
    taxiOwner = 'guest',
    taxiWorld,
    handleExplode,
    handleDefuse,
    handleApplyProtection,
    handleUpgrade,
    onOpenExplosionMenu,
    onOpenProtectionMenu,
    initialTab = 'management',
}) => {
    const { language, t } = useBuildingDetailLanguage();
    useSyncExternalStore(watchTaxiService, taxiRevision);
    const [taxiClass, setTaxiClass] = useState<TaxiClass | null>(null);
    const [lineMessage, setLineMessage] = useState('');
    const [activeTab, setActiveTab] = useState<TabType>(initialTab);
    const tabRefs = useRef<Partial<Record<TabType, HTMLButtonElement | null>>>({});
    const navigateToTab = (tab: TabType) => {
        setTaxiClass(null);
        setActiveTab(tab);
        tabRefs.current[tab]?.focus({preventScroll: true});
    };
    const [currentTime, setCurrentTime] = useState<number>(Date.now());
    const dialogRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previous = document.activeElement;
        dialogRef.current?.focus();
        return () => {
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
        };
    }, []);

    const legacyStorageKey = `basingse_taxodepot_fleet_${building.id}`;
    const storageKey = `basingse_taxodepot_fleet_v2_${building.id}`;
    const [fleetData, setFleetData] = useState(() => {
        const demoDefaults = {
            standard: 18,
            comfort: 4,
            minivan: 2,
            hiredDispatchers: 3,
            hiredDrivers: 24,
            hiredMechanics: 2,
            completedTrips: 1428,
            totalEarnedCoins: 142500,
        };
        type Fleet = typeof demoDefaults;
        const fields = Object.keys(demoDefaults) as (keyof Fleet)[];
        let saved: Partial<Fleet> | null = null;
        let legacy = false;
        try {
            const current = localStorage.getItem(storageKey);
            legacy = current === null;
            saved = JSON.parse(current ?? localStorage.getItem(legacyStorageKey) ?? 'null');
        } catch {
            // Treat unreadable saves as an empty fleet.
        }
        // Old saves include the demo fleet. Carry over only what was added after purchase.
        return Object.fromEntries(fields.map(field => {
            const amount = saved?.[field];
            const count = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
            return [field, Math.max(0, Math.floor(count) - (legacy ? demoDefaults[field] : 0))];
        })) as Fleet;
    });

    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(fleetData));
        } catch {
            // ignore
        }
    }, [fleetData, storageKey]);

    // Follow the absolute deadline only while production is active.
    useEffect(() => {
        if (building.workState !== 'working' || !building.workEndTime) return;
        setCurrentTime(Date.now());
        const timer = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);
        return () => clearInterval(timer);
    }, [building.workState, building.workEndTime]);

    // Building Stats calculations
    const durability = info.stats?.durability || 5000;
    const currentHp = building.hp ?? durability;
    const maxHp = building.maxHp ?? durability;
    const populationBonus = info.stats?.populationBonus || 5;
    const workTimeTotal = info.stats?.workTimeSeconds || 1800; // 30 minutes
    const baseIncome = info.stats?.workYieldGold || 1500;

    // Dynamic Level from building (defaults to level 1 for new buildings, supports up to 10)
    const currentLevel = Math.max(1, Math.min(10, Math.floor((building as any).level || 1)));
    const nextLevel = Math.min(10, currentLevel + 1);
    const formatNumber = (value: number) => value.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US');

    // Production State
    const isWorking = building.workState === 'working';
    const isFinished = building.workState === 'finished';
    const workEndTime = building.workEndTime ?? 0;

    const remainingMs = Math.max(0, workEndTime - currentTime);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const progressFraction = isWorking && workEndTime > 0 && workTimeTotal > 0
        ? Math.min(1, Math.max(0, 1 - remainingSeconds / workTimeTotal))
        : isFinished ? 1 : 0;

    // 8 segmented progress steps (concept reference: 2 of 8 lit when 26m 13s remains of 30m)
    const totalSegments = 8;
    const activeSegments = isWorking && workEndTime > 0
        ? Math.max(1, Math.min(totalSegments, Math.floor(progressFraction * totalSegments) + 1))
        : isFinished ? totalSegments : 0;

    const formattedTime = useMemo(() => {
        if (!isWorking) {
            const mins = Math.floor(workTimeTotal / 60);
            const secs = workTimeTotal % 60;
            return t("{0}м {1}", mins, secs > 0 ? t("{0}с", secs) : t("00с"));
        }
        const mins = Math.floor(remainingSeconds / 60);
        const secs = remainingSeconds % 60;
        return t("{0}м {1}с", mins, String(secs).padStart(2, '0'));
    }, [isWorking, remainingSeconds, workTimeTotal, t]);

    const totalCarsCount = fleetData.standard + fleetData.comfort + fleetData.minivan;

    const purchaseInFlight = useRef(false);
    const [purchaseState, setPurchaseState] = useState<{ field: keyof typeof fleetData; phase: 'pending' | 'done' | 'error' } | null>(null);

    const purchase = async (field: keyof typeof fleetData, price: number) => {
        if (!isMine || !chargeTaxiDepot || purchaseInFlight.current || playerGold < price) return;
        purchaseInFlight.current = true;
        setPurchaseState({ field, phase: 'pending' });
        try {
            // Verify that this browser can store the fleet before charging.
            localStorage.setItem(storageKey, JSON.stringify(fleetData));
            if (!await chargeTaxiDepot(String(building.id), price)) {
                setPurchaseState({ field, phase: 'error' });
                return;
            }
            const next = { ...fleetData, [field]: fleetData[field] + 1 };
            // Persist even if the window was closed while payment was pending.
            localStorage.setItem(storageKey, JSON.stringify(next));
            setFleetData(next);
            setPurchaseState({ field, phase: 'done' });
        } catch {
            setPurchaseState({ field, phase: 'error' });
        } finally {
            purchaseInFlight.current = false;
        }
    };

    const staff = [
        { field: 'hiredDrivers', name: t('Водители'), icon: 'car', price: 2500, description: t('Выезжают на заказы и перевозят пассажиров.') },
        { field: 'hiredDispatchers', name: t('Диспетчеры'), icon: 'people', price: 4000, description: t('Принимают заказы и распределяют их между водителями.') },
        { field: 'hiredMechanics', name: t('Автомеханики'), icon: 'wrench_repair_enabled', price: 6000, description: t('Обслуживают и ремонтируют автомобили таксопарка.') },
    ] as const;

    const purchaseButton = (field: keyof typeof fleetData, price: number, label: string) => {
        const phase = purchaseState?.field === field ? purchaseState.phase : undefined;
        return (
            <button type="button" className={styles.purchase} data-phase={phase}
                disabled={!isMine || !chargeTaxiDepot || playerGold < price || purchaseState?.phase === 'pending'}
                onClick={() => void purchase(field, price)}>
                {phase === 'done' ? <CheckCircle2 aria-hidden="true" /> : <Plus aria-hidden="true" />}
                <span>{phase === 'pending' ? t('Оплата…') : label}</span>
                <strong>{formatNumber(price)}</strong><TaxiIcon name="coins" />
            </button>
        );
    };

    const tabs = [
        {id: 'management', label: t('Управление'), icon: 'car'},
        {id: 'upgrades', label: t('Улучшения'), icon: 'upgrade'},
        {id: 'fleet', label: t('Автопарк'), icon: 'car'},
        {id: 'staff', label: t('Персонал'), icon: 'person'},
        {id: 'stats', label: t('Статистика'), icon: 'chart'},
    ] as const;
    const cars = [
        {id: 'standard', label: t('Стандартное такси'), price: 500_000, image: 'car_standard_clean.png'},
        {id: 'comfort', label: t('Комфорт'), price: 1_000_000, image: 'car_comfort_clean.png'},
        {id: 'minivan', label: t('Минивэн'), price: 1_500_000, image: 'car_minivan_clean.png'},
    ] as const;
    const depotId = String(building.id);
    const serviceStats = taxiStats(taxiOwner, depotId);
    const lineCount = taxisOnLine(taxiOwner, depotId);
    const lineLimit = 14 + currentLevel * 2;
    const selectedTaxiClass = cars.find(car => car.id === taxiClass);
    const reliability = serviceStats.trips + serviceStats.failed > 0
        ? 100 * serviceStats.trips / (serviceStats.trips + serviceStats.failed) : 100;
    const averagePickup = serviceStats.trips ? Math.round(serviceStats.pickupMs / serviceStats.trips / 1000) : 0;

    const openTaxiClass = (kind: TaxiClass) => {
        navigateToTab('fleet');
        setTaxiClass(kind);
        setLineMessage('');
    };
    const toggleTaxi = (kind: TaxiClass, number: number) => {
        if (!isMine || !taxiWorld || building.isConstructing || building.isDestroying || number > fleetData[kind]) return;
        setLineMessage('');
        const id = taxiId(taxiOwner, depotId, kind, number);
        if (findTaxi(id)) stopTaxi(id);
        else if (!launchTaxi(taxiOwner, depotId, building, kind, number, lineLimit, taxiWorld)) {
            setLineMessage(lineCount >= lineLimit ? t('Достигнут лимит автомобилей на линии.') :
                t('Постройте дорогу или мостовую рядом с таксопарком.'));
        }
    };

    const productionStatus = building.isConstructing ? t('Строительство') :
        isFinished ? t('Доход готов к сбору') : isWorking ? t('Идет работа парка...') : t('Ожидает запуска');
    const income = t('{0} за цикл', formatNumber(baseIncome));
    const hourlyIncome = t('{0} / ч', formatNumber(baseIncome * 3600 / workTimeTotal));
    const destroyAction = building.isDestroying ? handleDefuse : onOpenExplosionMenu || handleExplode;
    const protectAction = onOpenProtectionMenu || handleApplyProtection;
    const levelBadgeUrl = taxiArt + `levels/level_badge_${String(currentLevel).padStart(2, '0')}.png`;
    const summaryStats = [
        {icon: 'shield', label: t('Прочность'), value: formatNumber(durability)},
        {icon: 'heart', label: t('Здоровье'), value: `${formatNumber(currentHp)} / ${formatNumber(maxHp)}`, tone: styles.green},
        {icon: 'people', label: t('Население'), value: `+${populationBonus}`},
        {icon: 'coins', label: t('Доход'), value: hourlyIncome, tone: styles.gold},
    ];

    return (
        <div
            className={styles.overlay}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        >
        <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            id="taxi-gui-modal-container"
            className={styles.dialog}
            aria-labelledby="taxi-depot-title"
            onKeyDown={event => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    onClose();
                }
                if (event.key !== 'Tab') return;
                const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary'));
                const first = buttons[0];
                const last = buttons.at(-1);
                if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }}
        >
            <div className={styles.frame} lang={language}>
                <img className={styles.badge} src={taxiArt + 'badge_taxi_topped_reference.png'} alt="" />
                <button type="button" className={styles.close} onClick={onClose} aria-label={t('Закрыть')}>
                    <X aria-hidden="true" strokeWidth={3.4} />
                </button>

                <header className={styles.hero}>
                    <div className={styles.building} aria-hidden="true">
                        <div className={styles.buildingSilhouette}>
                            <img src={taxiArt + 'taxi-depot-original-reference.png'} alt="" width={1199} height={1312} />
                        </div>
                    </div>
                    <div className={styles.overview}>
                        <h2 id="taxi-depot-title">{t('Таксопарк')}</h2>
                        <p className={styles.subtitle}>{t('Городская служба такси и стоянка автомобилей')}</p>
                        <div className={styles.summary}>
                            {language === 'ru'
                                ? <img className={styles.levelArt} src={levelBadgeUrl} alt={t('Уровень {0}', currentLevel)} />
                                : <div className={styles.level}><span>{t('Уровень')}</span><strong>{currentLevel}</strong></div>}
                            <div className={styles.status}>
                                <span className={styles.headlight} aria-hidden="true" />
                                <h3><TaxiIcon name="gear" />{t('Производство')}</h3>
                                <small><TaxiIcon name="people" />{t('{0} чел.', info.stats?.takesPopulation ?? 0)}</small>
                                <p><span>{isWorking && workEndTime > 0 ? t('До следующей партии:') : productionStatus}</span>
                                    {isWorking && workEndTime > 0 && <strong>{formattedTime}</strong>}</p>
                                <progress aria-label={t('Производство')} max={1} value={progressFraction} />
                            </div>
                        </div>
                        <dl className={styles.stats}>
                            {summaryStats.map(({icon, label, value, tone}) => (
                                <div key={icon} className={styles.stat}>
                                    <TaxiIcon name={icon} />
                                    <div><dt>{label}</dt><dd className={tone}>{value}</dd></div>
                                </div>
                            ))}
                        </dl>
                    </div>
                </header>

                <nav className={styles.tabs} aria-label={t('Таксопарк')}>
                    {tabs.map(({id, label, icon}) => (
                        <button key={id} type="button" aria-pressed={activeTab === id} ref={node => { tabRefs.current[id] = node; }}
                            onClick={() => navigateToTab(id)} data-tab={id} aria-label={label}>
                            <span className={styles.buttonLabel}><TaxiIcon name={icon} />{label}</span>
                        </button>
                    ))}
                </nav>

                {activeTab === 'management' && (
                    <div className={styles.management}>
                        <div className={styles.operations}>
                            <section className={styles.card}>
                                <h3><img className={styles.icon} src={taxiArt + 'gear_clean.png'} alt="" />{t('Производство такси')}</h3>
                                <div className={styles.batch}>
                                    <img className={styles.conveyor} src="/Gui/TaxiGui/conveyor_scene_369x184.png" alt="" />
                                    <div>
                                        <span className={styles.muted}>{t('Текущая партия')}</span>
                                        <strong><img src={taxiArt + 'icon_taxi_fleet_header_authentic.png'} alt="" />{activeSegments} / {totalSegments}</strong>
                                        <span className={styles.time}>
                                            <Clock size={15} aria-hidden="true" />
                                            {isWorking && !workEndTime ? productionStatus : isFinished ? t('Доход готов к сбору') : formattedTime}
                                        </span>
                                    </div>
                                </div>
                                <div className={styles.segments} aria-hidden="true">
                                    {Array.from({length: totalSegments}, (_, index) => <i key={index} data-filled={index < activeSegments} />)}
                                </div>
                                {isMine && !building.isConstructing && (
                                    <button type="button" className={styles.primary}
                                        disabled={isWorking || (isFinished ? !handleCollectProduction : !handleStartProduction)}
                                        data-skin={language === 'ru' && !isWorking && !isFinished && workTimeTotal === 1800 ? 'start' : undefined}
                                        aria-label={isFinished ? t('Собрать доход') : isWorking ? productionStatus : t('Начать работу')}
                                        onClick={isFinished ? handleCollectProduction : handleStartProduction}>
                                        <span className={styles.buttonLabel}>
                                            {isFinished ? <Coins size={18} aria-hidden="true" /> : isWorking ? <Clock size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                                            {isFinished ? t('Собрать доход') : isWorking ? productionStatus : t('Начать работу')}
                                            <strong>{isFinished ? `+${formatNumber(baseIncome)}` : formattedTime}</strong>
                                        </span>
                                    </button>
                                )}
                            </section>
                            {isMine && (
                                <div className={styles.actions}>
                                    <button id="repair_button" type="button" data-skin={language === 'ru' ? 'repair' : undefined} aria-label={t('Починить')} onClick={handleRepair}
                                        disabled={!handleRepair || !canRepair || playerGold < repairCost}
                                        title={canRepair ? t('Починить ({0} монет)', repairCost) : undefined}>
                                        <span className={styles.buttonLabel}><TaxiIcon name="wrench_repair_enabled" />{t('Починить')}</span>
                                    </button>
                                    <button id="protect_button" type="button" data-skin={language === 'ru' ? 'protect' : undefined} aria-label={t('Защитить')} onClick={protectAction} disabled={!protectAction}>
                                        <span className={styles.buttonLabel}><TaxiIcon name="protect" />{t('Защитить')}</span>
                                    </button>
                                    <button id="move_button" type="button" data-skin={language === 'ru' ? 'move' : undefined} aria-label={t('Переместить')} onClick={handleMoveClick} disabled={!handleMoveClick}>
                                        <span className={styles.buttonLabel}><TaxiIcon name="move" />{t('Переместить')}</span>
                                    </button>
                                </div>
                            )}
                            {isMine && (
                                <div className={styles.dangerActions}>
                                    <button id="sell_button" type="button" aria-label={t('Продать')} onClick={handleSell} disabled={!handleSell}>
                                        <span className={styles.buttonLabel}><TaxiIcon name="coins" />{t('Продать')}</span>
                                    </button>
                                    <button id="destroy_button" type="button"
                                        aria-label={building.isDestroying ? t('Разминировать') : t('Взорвать')} onClick={destroyAction} disabled={!destroyAction}>
                                        <span className={styles.buttonLabel}><TaxiIcon name="explode" />{building.isDestroying ? t('Разминировать') : t('Взорвать')}</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        <section className={`${styles.card} ${styles.fleet}`}>
                            <h3><img className={styles.icon} src={taxiArt + 'icon_taxi_fleet_header_authentic.png'} alt="" />{t('Автопарк')}<small>{t('Всего:')} {totalCarsCount}</small></h3>
                            <div className={styles.cars}>
                                {cars.map(({id, label, image}) => (
                                    <button key={id} type="button" data-featured={id === 'standard'} onClick={() => openTaxiClass(id)}>
                                        <img src={taxiArt + image} alt="" />
                                        <span><strong>{label}</strong><small>{fleetData[id]} {t('шт.')}</small></span>
                                        <ChevronRight size={17} aria-hidden="true" />
                                    </button>
                                ))}
                            </div>
                            <button type="button" className={styles.income} onClick={() => navigateToTab('stats')}
                                title={income} aria-label={`${t('Подробная статистика')}, ${t('Доход:')} ${hourlyIncome}`}>
                                <TaxiIcon name="coins" /><span>{t('Доход:')} <strong>{hourlyIncome}</strong></span>
                                <img className={styles.incomeInfo} src={taxiIcons + 'info.png'} alt="" />
                            </button>
                            {isMine ? (
                                <button type="button" className={styles.upgrade} onClick={() => navigateToTab('upgrades')}>
                                    <TaxiIcon name="upgrade" />
                                    <span>
                                        <strong>{info.upgradesTo && currentLevel < 10 ? `${t('Улучшить до ур.')} ${nextLevel}` : t('Улучшения')}</strong>
                                        {(!info.upgradesTo || currentLevel >= 10) && <small>{t('Нет доступных улучшений')}</small>}
                                    </span>
                                    <ChevronRight size={18} aria-hidden="true" />
                                </button>
                            ) : null}
                        </section>
                    </div>
                )}

                {activeTab === 'upgrades' && (
                    <div className="bg-gradient-to-b from-[#1b0c33]/95 to-[#120625]/95 border border-purple-500/35 rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col gap-5">
                        <div className="bg-gradient-to-r from-amber-500/20 via-purple-900/30 to-amber-500/20 border border-amber-400/40 rounded-2xl p-4 text-center shadow-lg">
                            <h3 className="text-[22px] font-black text-amber-300">{t("Система развития Таксопарка (1 - 10 уровни)")}</h3>
                            <p className="text-[14px] text-purple-200/80 mt-1 max-w-2xl mx-auto">

                                {t("Каждый уровень расширяет автопарк, привлекает водителей и существенно увеличивает доход вашей службы такси.")}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Current Level */}
                            <div className="p-5 rounded-2xl bg-gradient-to-b from-[#1f0e3a] to-[#140727] border-2 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.25)] space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-400 text-black text-[12px] font-black uppercase">

                                        {t("Текущий уровень")}
                                    </span>
                                    <div className="flex items-center gap-2 text-[20px] font-black text-amber-300">
                                        <Award className="w-6 h-6 text-amber-400" />
                                        <span>{t("Уровень") + " "}{currentLevel}</span>
                                    </div>
                                </div>
                                <h4 className="text-[18px] font-black text-white">{t("Золотой таксопарк")}</h4>
                                <ul className="text-[14px] space-y-2 text-purple-200/90 font-medium">
                                    <li className="flex items-center gap-2.5">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                                        <span>{t("Вместимость:") + " "}<b className="text-white">{14 + currentLevel * 2} {" " + t("автомобилей")}</b></span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                                        <span>{t("Базовый доход:") + " "}<b className="text-amber-300">{income}</b></span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                                        <span>{t("Прочность:") + " "}<b className="text-sky-300">{formatNumber(durability)} HP</b></span>
                                    </li>
                                </ul>
                            </div>

                            {/* Next Level */}
                            <div className="p-5 rounded-2xl bg-gradient-to-b from-[#1b0a30] to-[#110521] border border-purple-500/40 hover:border-amber-400/60 shadow-md space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="px-3 py-1 rounded-full bg-purple-900/60 text-purple-300 text-[12px] font-black uppercase border border-purple-400/30">

                                        {t("Следующий")}
                                    </span>
                                    <span className="text-[20px] font-black text-white">{t("Уровень") + " "}{nextLevel}</span>
                                </div>
                                <h4 className="text-[18px] font-black text-white">{t("Флагманский хаб такси")}</h4>
                                <ul className="text-[14px] space-y-2 text-purple-200/90 font-medium">
                                    <li className="flex items-center gap-2.5">
                                        <Sparkles className="w-5 h-5 text-amber-400 flex-shrink-0" />
                                        <span className="text-amber-200">{t("Вместимость:") + " "}<b className="text-white">{14 + nextLevel * 2} {" " + t("автомобилей (+2)")}</b></span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <Sparkles className="w-5 h-5 text-amber-400 flex-shrink-0" />
                                        <span className="text-amber-200">{t("Доход:") + " "}<b className="text-amber-300">{formatNumber(baseIncome + 500)} {" " + t("монет / час (+500)")}</b></span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <Sparkles className="w-5 h-5 text-amber-400 flex-shrink-0" />
                                        <span className="text-amber-200">{t("Прочность:") + " "}<b className="text-sky-300">{formatNumber(durability + 500)} HP (+500)</b></span>
                                    </li>
                                </ul>

                                <div className="pt-2">
                                    <button
                                        onClick={handleUpgrade}
                                        disabled={!isMine || !info.upgradesTo || !handleUpgrade || currentLevel >= 10}
                                        className="w-full py-3.5 px-4 rounded-xl font-black text-[16px] text-[#180828] bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-300 shadow-[0_0_20px_rgba(245,158,11,0.5)] flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        <ChevronsUp className="w-5 h-5" />
                                        <span>{t("Улучшить здание до уровня") + " "}{nextLevel}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ============================================================== */}
                {/* TAB 3: АВТОПАРК (Fleet vehicle management & purchase)          */}
                {/* ============================================================== */}
                {(activeTab === 'fleet' || activeTab === 'staff' || activeTab === 'stats') && (
                    <section className={styles.detailPanel}>
                        <header className={styles.detailHeader}>
                            <TaxiIcon name={activeTab === 'fleet' ? 'car' : activeTab === 'staff' ? 'people' : 'chart'} />
                            <h3>{activeTab === 'fleet' ? t('Автопарк') : activeTab === 'staff' ? t('Штат сотрудников таксопарка') : t('Аналитика и статистика Таксопарка')}</h3>
                            {activeTab === 'fleet' && <span>{t('Всего:')} <strong>{totalCarsCount}</strong></span>}
                        </header>

                        {activeTab === 'fleet' && selectedTaxiClass && (
                            <div className={styles.taxiList}>
                                <button type="button" className={styles.taxiBack} onClick={() => navigateToTab('fleet')}>
                                    ← {t('Все классы')} · {selectedTaxiClass.label}
                                </button>
                                {fleetData[selectedTaxiClass.id] === 0 && <p>{t('В этом классе пока нет машин.')}</p>}
                                {Array.from({length: fleetData[selectedTaxiClass.id]}, (_, index) => {
                                    const number = index + 1;
                                    const taxi = findTaxi(taxiId(taxiOwner, depotId, selectedTaxiClass.id, number));
                                    return (
                                        <article key={number}>
                                            <strong>{selectedTaxiClass.label} №{number}</strong>
                                            <span>{taxiStatus(taxi, t)}</span>
                                            <button type="button" className={styles.purchase}
                                                disabled={!isMine || !taxiWorld || building.isConstructing || building.isDestroying}
                                                onClick={() => toggleTaxi(selectedTaxiClass.id, number)}>
                                                {taxi ? t('Снять с линии') : t('Запустить на линию')}
                                            </button>
                                            {taxi && <TaxiRideDetails taxi={taxi} t={t} />}
                                        </article>
                                    );
                                })}
                                {lineMessage && <p role="status">{lineMessage}</p>}
                            </div>
                        )}

                        {activeTab === 'fleet' && !selectedTaxiClass && (
                            <div className={styles.detailGrid}>
                                {cars.map(({id, label, image, price}) => (
                                    <article key={id} className={styles.detailCard} data-accent={id}>
                                        <div className={styles.carShowcase}><img src={taxiArt + image} alt="" /></div>
                                        <h4><button type="button" className={styles.taxiBack} onClick={() => openTaxiClass(id)}>{label} ›</button></h4>
                                        <p>{t('В наличии:')} <strong>{fleetData[id]} {t('шт.')}</strong></p>
                                        {purchaseButton(id, price, t('Купить'))}
                                    </article>
                                ))}
                            </div>
                        )}

                        {activeTab === 'staff' && (
                            <div className={styles.detailGrid}>
                                {staff.map(({field, name, icon, price, description}) => (
                                    <article key={field} className={`${styles.detailCard} ${styles.staffCard}`} data-accent={field}>
                                        <div className={styles.staffMedallion}><TaxiIcon name={icon} /></div>
                                        <h4>{name}</h4>
                                        <p>{t('В штате:')} <strong>{fleetData[field]}</strong></p>
                                        <p className={styles.staffDescription}>{description}</p>
                                        {purchaseButton(field, price, t('Нанять'))}
                                    </article>
                                ))}
                            </div>
                        )}

                        {activeTab === 'stats' && (
                            <>
                                <p className={styles.taxiCaption}>{t('Показатели эффективности службы такси за все время')}</p>
                                <dl className={styles.detailGrid}>
                                    {[
                                        {label: t('Всего поездок'), value: formatNumber(serviceStats.trips), icon: 'car'},
                                        {label: t('Рейтинг службы'), value: formatNumber(Number(serviceStats.rating.toFixed(2))), icon: 'chart'},
                                        {label: t('Время подачи'), value: t('{0} сек.', formatNumber(averagePickup)), icon: 'clock'},
                                        {label: t('Заработано за всё время'), value: formatNumber(serviceStats.fare), icon: 'coins'},
                                        {label: t('Коэффициент надёжности'), value: `${formatNumber(Number(reliability.toFixed(1)))}%`, icon: 'shield'},
                                        {label: t('Автомобилей на линии'), value: `${lineCount} / ${lineLimit}`, icon: 'car'},
                                    ].map(({label, value, icon}) => (
                                        <div className={styles.metric} key={label}>
                                            <TaxiIcon name={icon} /><dt>{label}</dt><dd>{value}</dd>
                                        </div>
                                    ))}
                                </dl>
                                <div className={styles.taxiGuide}>
                                    <p><strong>{t('Просьба жителей:')}</strong> {serviceStats.streetRequestDone
                                        ? t('Выполнено: жители заметили новую мостовую.')
                                        : t('Положите одну новую мостовую на дорожной сети таксопарка.')}</p>
                                    <p>{t('Проведите три поездки с быстрой подачей: {0} / 3.', Math.min(3, serviceStats.quickTrips))}</p>
                                    {serviceStats.lastReview && <p><strong>{t('Последний отзыв:')}</strong> {t(serviceStats.lastReview)}</p>}
                                    <details>
                                        <summary>{t('Как работает служба такси')}</summary>
                                        <ul>
                                            <li>{t('Откройте класс машины в автопарке и запустите нужное такси. У таксопарка должна быть соседняя дорога.')}</li>
                                            <li>{t('Такси ждёт на дороге и принимает заказы между двумя доступными зданиями. Нажмите на жёлтую машину на карте, чтобы увидеть пассажира и маршрут.')}</li>
                                            <li>{t('Подача — среднее время от заказа до посадки по завершённым поездкам. Близкая машина и прямая дорога сокращают ожидание.')}</li>
                                            <li>{t('Подача за 12 секунд или быстрее повышает рейтинг на 0,04. Долгая подача снижает его на 0,12, а отмена — на 0,20. Мостовая даёт разовый бонус 0,20, три быстрые подачи — ещё 0,10.')}</li>
                                            <li>{t('Надёжность — доля выполненных заказов. Снятие машины с линии во время заказа, исчезновение дороги или здания считается отменой.')}</li>
                                            <li>{t('Тарифы рейсов: 35 за стандарт, 55 за комфорт и 75 за минивэн. В прототипе эти суммы идут в аналитику, а баланс игрока пополняется через обычное производство.')}</li>
                                        </ul>
                                    </details>
                                </div>
                            </>
                        )}

                        {(activeTab === 'fleet' || activeTab === 'staff') && purchaseState?.phase === 'error' && (
                            <p className={styles.paymentError} role="status">{t('Не удалось подтвердить покупку. Проверьте баланс.')}</p>
                        )}
                    </section>
                )}
            </div>
        </div>
        </div>
    );
};
