import {useEffect, useRef, useState} from 'react';
import {Award, BarChart3, BusFront, Check, ChevronRight, Clock3, Coins, Move, Play, Shield, Sparkles, Users, Wrench, X} from 'lucide-react';
import {requestBusStation, type BusStationKind, type BusStationStatus} from '../../pocketbase';
import {useBuildingDetailLanguage} from './buildingDetailLanguage';
import type {TaxiDepotModalProps} from './TaxiDepotModal';
import styles from './BusStationModal.module.css';

type Tab = 'management' | 'upgrades' | 'fleet' | 'staff' | 'stats';
type Pending = {id: string; kind: BusStationKind};
const art = '/Gui/BusStationGui/';
const taxiArt = '/Gui/TaxiGui/';
const taxiIcons = taxiArt + '02_ICONS/';
const buses = [
    {kind: 'city', ru: 'Городской', en: 'City bus', price: 500000, image: 'bus-city.webp'},
    {kind: 'intercity', ru: 'Междугородний', en: 'Intercity coach', price: 1000000, image: 'bus-intercity.webp'},
    {kind: 'express', ru: 'Экспресс', en: 'Express coach', price: 1500000, image: 'bus-express.webp'},
] as const;
const staff = [
    {kind: 'drivers', ru: 'Водители', en: 'Drivers', price: 2500, icon: BusFront},
    {kind: 'dispatchers', ru: 'Диспетчеры', en: 'Dispatchers', price: 4000, icon: Users},
    {kind: 'mechanics', ru: 'Автомеханики', en: 'Mechanics', price: 6000, icon: Wrench},
] as const;

export function BusStationModal({building, info, onClose, playerGold, isMine, canRepair, repairCost,
    handleStartProduction, handleCollectProduction, handleRepair, handleMoveClick, handleSell,
    handleExplode, handleDefuse, onOpenExplosionMenu, onOpenProtectionMenu, handleApplyProtection,
    taxiOwner = 'guest', initialTab = 'management'}: TaxiDepotModalProps) {
    const {language} = useBuildingDetailLanguage();
    const l = (ru: string, en: string) => language === 'ru' ? ru : en;
    const number = (value: number) => value.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US');
    const [tab, setTab] = useState<Tab>(initialTab);
    const [selectedBus, setSelectedBus] = useState<(typeof buses)[number]['kind'] | null>(null);
    const [fleet, setFleet] = useState<BusStationStatus | null>(null);
    const [busy, setBusy] = useState(false);
    const purchaseInFlight = useRef(false);
    const [message, setMessage] = useState('');
    const [now, setNow] = useState(Date.now());
    const buildingId = String(building.id);
    const pendingKey = `basingse_bus_station_pending:${taxiOwner}:${buildingId}`;
    const [pending, setPending] = useState<Pending | null>(() => {
        try {
            const saved = JSON.parse(localStorage.getItem(pendingKey) || 'null');
            return saved && typeof saved.id === 'string' && typeof saved.kind === 'string' ? saved : null;
        } catch { return null; }
    });
    const clearPending = () => {
        try { localStorage.removeItem(pendingKey); } catch { /* Server remains authoritative. */ }
        setPending(null);
    };

    useEffect(() => {
        let alive = true;
        const read = async () => {
            try {
                const result = await requestBusStation('status', buildingId, undefined, pending?.id);
                if (!alive) return;
                setFleet(result);
                if (pending && result.confirmedRequest) clearPending();
            } catch {
                if (alive) setMessage(l('Не удалось загрузить автобусный парк. Повторите позже.', 'Could not load the bus fleet. Try again later.'));
            }
        };
        void read();
        return () => { alive = false; };
    }, [buildingId, taxiOwner]);

    useEffect(() => {
        if (building.workState !== 'working' || !building.workEndTime) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [building.workState, building.workEndTime]);

    const buy = async (kind: BusStationKind) => {
        if (!isMine || purchaseInFlight.current || !fleet || (pending && pending.kind !== kind)) return;
        const price = buses.find(bus => bus.kind === kind)?.price ?? staff.find(person => person.kind === kind)?.price ?? 0;
        if (!pending && playerGold < price) return;
        purchaseInFlight.current = true;
        const request = pending || {id: crypto.randomUUID().replaceAll('-', ''), kind};
        try {
            localStorage.setItem(pendingKey, JSON.stringify(request));
        } catch {
            purchaseInFlight.current = false;
            setMessage(l('Браузер не может сохранить запрос. Покупка не начата.', 'The browser cannot save this request. Purchase was not started.'));
            return;
        }
        setPending(request);
        setBusy(true);
        setMessage('');
        try {
            const result = await requestBusStation('buy', buildingId, kind, request.id);
            setFleet(result);
            clearPending();
            setMessage(l('Покупка подтверждена', 'Purchase confirmed'));
        } catch (error) {
            try {
                const result = await requestBusStation('status', buildingId, undefined, request.id);
                setFleet(result);
                if (result.confirmedRequest) {
                    clearPending();
                    setMessage(l('Покупка подтверждена', 'Purchase confirmed'));
                } else {
                    const reason = error instanceof Error ? error.message : '';
                    if (/BUS_STATION_INSUFFICIENT_COINS|BUS_STATION_UNAVAILABLE|BUS_STATION_FORBIDDEN/.test(reason)) {
                        clearPending();
                        setMessage(l('Покупка отклонена. Проверьте баланс и состояние здания.', 'Purchase rejected. Check balance and station status.'));
                    } else {
                        setMessage(l('Ответ задержался. Повторите эту же покупку для проверки.', 'Response delayed. Retry the same purchase to check it.'));
                    }
                }
            } catch {
                setMessage(l('Не удалось проверить покупку. Повторите эту же покупку позже.', 'Could not verify purchase. Retry this same purchase later.'));
            }
        } finally { purchaseInFlight.current = false; setBusy(false); }
    };

    const duration = Number(info.stats?.workTimeSeconds) || 1800;
    const income = Number(info.stats?.workYieldGold) || 1800;
    const remaining = Math.max(0, Math.ceil(((building.workEndTime || 0) - now) / 1000));
    const working = building.workState === 'working';
    const finished = building.workState === 'finished';
    const time = `${Math.floor((working ? remaining : duration) / 60)}:${String((working ? remaining : duration) % 60).padStart(2, '0')}`;
    const progress = finished ? 1 : working ? Math.max(0, Math.min(1, 1 - remaining / duration)) : 0;
    const busCount = fleet ? Object.values(fleet.fleet).reduce((sum, count) => sum + count, 0) : 0;
    const staffCount = fleet ? Object.values(fleet.staff).reduce((sum, count) => sum + count, 0) : 0;
    const hp = building.hp ?? info.stats?.durability ?? 5000;
    const maxHp = building.maxHp ?? info.stats?.durability ?? 5000;
    const level = Math.max(1, Number((building as {level?: number}).level) || 1);
    const levelBadge = taxiArt + `levels/level_badge_${String(Math.min(10, Math.floor(level))).padStart(2, '0')}.png`;
    const hourlyIncome = number(Math.round(income * 3600 / duration));
    const activeSegments = finished ? 8 : working ? Math.max(1, Math.min(8, Math.floor(progress * 8) + 1)) : 0;
    const status = building.isConstructing ? l('Строительство', 'Under construction') :
        finished ? l('Доход готов к сбору', 'Income ready to collect') :
        working ? l('Автовокзал работает', 'Station operating') : l('Ожидает запуска', 'Ready to start');
    const tabs: {id: Tab; ru: string; en: string; icon: typeof BusFront}[] = [
        {id: 'management', ru: 'Управление', en: 'Management', icon: BusFront},
        {id: 'upgrades', ru: 'Улучшения', en: 'Upgrades', icon: Sparkles},
        {id: 'fleet', ru: 'Автопарк', en: 'Fleet', icon: BusFront},
        {id: 'staff', ru: 'Персонал', en: 'Staff', icon: Users},
        {id: 'stats', ru: 'Статистика', en: 'Statistics', icon: BarChart3},
    ];
    const stats = [
        {image: 'protect.png', ru: 'Прочность', en: 'Durability', value: number(Number(info.stats?.durability) || 5000)},
        {image: 'heart.png', ru: 'Здоровье', en: 'Health', value: `${number(hp)} / ${number(maxHp)}`},
        {image: 'people.png', ru: 'Население', en: 'Population', value: `+${number(Number(info.stats?.populationBonus) || 0)}`},
        {image: 'coins.png', ru: 'Доход', en: 'Income', value: `${hourlyIncome} / ${l('ч', 'h')}`},
    ];
    const purchaseButton = (kind: BusStationKind, price: number) => (
        <button className={styles.purchase} type="button" disabled={!isMine || busy || !fleet ||
            (pending ? pending.kind !== kind : playerGold < price)} onClick={() => void buy(kind)}>
            {pending?.kind === kind ? l('Повторить запрос', 'Retry request') : l('Купить', 'Buy')} · {number(price)} <Coins size={17}/>
        </button>
    );

    return <div className={styles.overlay} onMouseDown={event => {if (event.target === event.currentTarget) onClose();}}>
        <div role="dialog" aria-modal="true" aria-labelledby="bus-station-title" className={styles.dialog}
            onKeyDown={event => {if (event.key === 'Escape') onClose();}}>
            <div className={styles.frame}>
                <img className={styles.emblem} src={art + 'emblem.webp'} alt="" />
                <button className={styles.close} type="button" onClick={onClose} aria-label={l('Закрыть', 'Close')}><X/></button>
                <header className={styles.hero}>
                    <img className={styles.station} src={art + 'station.webp'} alt="" />
                    <div className={styles.overview}>
                        <h2 id="bus-station-title">{l('Автовокзал', 'Bus Station')}</h2>
                        <p>{l('Городской транспортный узел', 'City transport hub')}</p>
                        <div className={styles.statusRow}>
                            {language === 'ru'
                                ? <img className={styles.levelArt} src={levelBadge} alt={l('Уровень', 'Level') + ` ${level}`} />
                                : <div className={styles.level}><Award/>{l('Уровень', 'Level')} <strong>{level}</strong></div>}
                            <div className={styles.production}>
                                <img className={styles.statusBus} src={art + 'bus-city.webp'} alt="" />
                                <strong><img src={taxiArt + 'gear_clean.png'} alt=""/> {l('Производство', 'Production')}</strong>
                                <small><img src={taxiIcons + 'people.png'} alt=""/> {info.stats?.takesPopulation ?? 0} {l('чел.', 'staff')}</small>
                                <span>{status}{working ? ` · ${time}` : ''}</span>
                                <progress max={1} value={progress}/>
                            </div>
                        </div>
                        <dl className={styles.summary}>{stats.map(item => <div key={item.ru}>
                            <img src={taxiIcons + item.image} alt=""/><span><dt>{l(item.ru, item.en)}</dt><dd>{item.value}</dd></span>
                        </div>)}</dl>
                    </div>
                </header>
                <nav className={styles.tabs} aria-label={l('Разделы автовокзала', 'Bus station sections')}>
                    {tabs.map(item => <button key={item.id} type="button" aria-pressed={tab === item.id}
                        onClick={() => {setTab(item.id); setSelectedBus(null);}}><item.icon/> {l(item.ru, item.en)}</button>)}
                </nav>
                {tab === 'management' && <div className={styles.twoColumns}>
                    <section className={styles.card}><h3><img className={styles.sectionIcon} src={taxiArt + 'gear_clean.png'} alt=""/> {l('Производство автобусов', 'Bus station production')}</h3>
                        <div className={styles.productionScene}><img src={art + 'bus-conveyor.webp'} alt=""/>
                            <div><span>{l('Текущая партия', 'Current batch')}</span><strong><BusFront/> {activeSegments} / 8</strong>
                                <span className={styles.timePill}><Clock3/> {time}</span></div></div>
                        <div className={styles.segments} aria-label={l('Прогресс производства', 'Production progress')}>
                            {Array.from({length: 8}, (_, index) => <i key={index} data-filled={index < activeSegments} />)}
                        </div>
                        {isMine && !building.isConstructing && <button className={styles.primary} type="button"
                            disabled={working || (finished ? !handleCollectProduction : !handleStartProduction)}
                            data-skin={language === 'ru' && !working && !finished && duration === 1800 ? 'start' : undefined}
                            aria-label={finished ? l('Собрать доход', 'Collect income') : working ? status : l('Начать работу', 'Start work')}
                            onClick={finished ? handleCollectProduction : handleStartProduction}>
                            <span className={styles.buttonLabel}>{finished ? <Coins/> : working ? <Clock3/> : <Play/>}
                                {finished ? l('Собрать доход', 'Collect income') : working ? status : l('Начать работу', 'Start work')}
                                <strong>{finished ? `+${number(income)}` : time}</strong></span></button>}
                        {isMine && <div className={styles.actions}>
                            <button type="button" data-skin={language === 'ru' ? 'repair' : undefined} aria-label={l('Починить', 'Repair')}
                                disabled={!canRepair || !handleRepair || playerGold < repairCost} onClick={handleRepair}><span><Wrench/> {l('Починить', 'Repair')}</span></button>
                            <button type="button" data-skin={language === 'ru' ? 'protect' : undefined} aria-label={l('Защитить', 'Protect')}
                                onClick={onOpenProtectionMenu || handleApplyProtection}><span><Shield/> {l('Защитить', 'Protect')}</span></button>
                            <button type="button" data-skin={language === 'ru' ? 'move' : undefined} aria-label={l('Переместить', 'Move')}
                                onClick={handleMoveClick}><span><Move/> {l('Переместить', 'Move')}</span></button>
                        </div>}
                        {isMine && <div className={styles.dangerActions}>
                            <button type="button" data-skin={language === 'ru' ? 'sell' : undefined} aria-label={l('Продать', 'Sell')}
                                onClick={handleSell}><span><Coins/> {l('Продать', 'Sell')}</span></button>
                            <button type="button" data-skin={language === 'ru' && !building.isDestroying ? 'destroy' : undefined}
                                aria-label={building.isDestroying ? l('Разминировать', 'Defuse') : l('Взорвать', 'Explode')}
                                onClick={building.isDestroying ? handleDefuse : onOpenExplosionMenu || handleExplode}>
                                <span><Sparkles/> {building.isDestroying ? l('Разминировать', 'Defuse') : l('Взорвать', 'Explode')}</span></button>
                        </div>}
                    </section>
                    <section className={styles.card}><h3><BusFront/> {l('Автопарк', 'Fleet')} <small>{l('Всего', 'Total')}: {busCount}</small></h3>
                        {buses.map(bus => <button className={styles.fleetRow} type="button" key={bus.kind}
                            onClick={() => {setTab('fleet'); setSelectedBus(bus.kind);}}>
                            <img src={art + bus.image} alt=""/><span>{l(bus.ru,bus.en)}<small>{fleet?.fleet[bus.kind] ?? '—'} {l('шт.', 'owned')}</small></span><ChevronRight/></button>)}
                        <button className={styles.income} type="button" onClick={() => setTab('stats')}>
                            <img src={taxiIcons + 'coins.png'} alt=""/><span>{l('Доход', 'Income')}: <strong>{hourlyIncome} / {l('ч', 'h')}</strong></span>
                            <img className={styles.infoIcon} src={taxiIcons + 'info.png'} alt=""/>
                        </button>
                        <button className={styles.upgradeLink} type="button" onClick={() => setTab('upgrades')}>
                            <img src={taxiIcons + 'upgrade.png'} alt=""/><span><strong>{l('Улучшения', 'Upgrades')}</strong>
                            <small>{l('Нет доступных улучшений', 'No upgrades available')}</small></span><ChevronRight/></button>
                    </section>
                </div>}
                {tab === 'fleet' && <section className={styles.card}><h3><BusFront/> {l('Автопарк', 'Fleet')} <small>{busCount} {l('автобусов', 'buses')}</small></h3>
                    {selectedBus && <button className={styles.back} type="button" onClick={() => setSelectedBus(null)}>← {l('Все классы', 'All classes')}</button>}
                    <div className={styles.detailGrid}>{buses.filter(bus => !selectedBus || bus.kind === selectedBus).map(bus =>
                        <article className={styles.detailCard} key={bus.kind}><img src={art + bus.image} alt=""/>
                            <h4>{l(bus.ru,bus.en)}</h4><p>{l('В наличии', 'Owned')}: {fleet?.fleet[bus.kind] ?? '—'}</p>
                            {purchaseButton(bus.kind, bus.price)}
                        </article>)}</div>
                    <p className={styles.note}>{l('Маршруты и движение автобусов появятся позже.', 'Routes and bus movement are coming later.')}</p>
                </section>}
                {tab === 'staff' && <section className={styles.card}><h3><Users/> {l('Штат сотрудников автовокзала', 'Bus station staff')}</h3>
                    <div className={styles.detailGrid}>{staff.map(person => <article className={styles.detailCard} key={person.kind}>
                        <person.icon className={styles.staffIcon}/><h4>{l(person.ru,person.en)}</h4>
                        <p>{l('В штате', 'Employed')}: {fleet?.staff[person.kind] ?? '—'}</p>
                        {purchaseButton(person.kind, person.price)}</article>)}</div></section>}
                {tab === 'stats' && <section className={styles.card}><h3><BarChart3/> {l('Аналитика автовокзала', 'Bus station analytics')}</h3>
                    <dl className={styles.metrics}><div><dt>{l('Автобусов куплено', 'Buses purchased')}</dt><dd>{busCount}</dd></div>
                        <div><dt>{l('Сотрудников нанято', 'Staff hired')}</dt><dd>{staffCount}</dd></div>
                        <div><dt>{l('Всего потрачено на парк', 'Spent on fleet and staff')}</dt><dd>{number(fleet?.spent ?? 0)}</dd></div>
                        <div><dt>{l('Доход здания за цикл', 'Building income per cycle')}</dt><dd>{number(income)}</dd></div></dl>
                    <p className={styles.note}>{l('Статистика рейсов появится вместе с маршрутами.', 'Trip statistics will appear with routes.')}</p></section>}
                {tab === 'upgrades' && <section className={styles.card}><h3><Sparkles/> {l('Развитие автовокзала', 'Bus station development')}</h3>
                    <p className={styles.note}>{l('Идеи будущих улучшений. Сейчас улучшение здания недоступно.', 'Future upgrade ideas. Building upgrades are not available yet.')}</p>
                    <div className={styles.detailGrid}>{[
                        [l('Дополнительные платформы', 'Extra platforms'), l('Место для новых автобусов', 'Room for more buses')],
                        [l('Электронное расписание', 'Digital timetable'), l('Удобное управление рейсами', 'Easier trip management')],
                        [l('Сервисная мастерская', 'Service workshop'), l('Обслуживание автобусного парка', 'Fleet maintenance')],
                    ].map(([title,description]) => <article className={styles.detailCard} key={title}><Sparkles className={styles.staffIcon}/><h4>{title}</h4><p>{description}</p></article>)}</div>
                </section>}
                {message && <p role="status" className={styles.message}>{message}</p>}
                {pending && !busy && <p role="status" className={styles.message}><Clock3/> {l('Один запрос ожидает проверки. Повторите его в соответствующей карточке.', 'One purchase awaits confirmation. Retry it in its card.')}</p>}
                {fleet && !pending && !busy && <span className={styles.ready}><Check/> {l('Данные подтверждены сервером', 'Server data confirmed')}</span>}
            </div>
        </div>
    </div>;
}
