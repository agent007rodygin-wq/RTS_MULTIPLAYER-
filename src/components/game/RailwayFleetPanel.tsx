import { useEffect, useRef, useState } from 'react';
import { refreshRailwayMapSoon } from '../../game/railway/railwayMap';
import { pb, invalidateDocMetadataCache } from '../../pocketbase';
import styles from './RailwayFleetPanel.module.css';

type Stop = { id: string; name: string; canProcess: boolean };
type Trip = {
    phase: string;
    blockedReason: string;
    manifest: (Record<string, number> | null)[];
};
type Fleet = { stationId: string; wagons: number; trip?: Trip };
type Purchase = 'buy-train' | 'buy-wagon';

const trainPrice = 15000;
const wagonPrice = 5000;
const coins = new Intl.NumberFormat('ru');

export function RailwayFleetPanel({ stationId, stationArt, gold, destinations }: {
    stationId: string;
    stationArt: string;
    gold: number;
    destinations: Stop[];
}) {
    const [fleet, setFleet] = useState<Fleet | null>(null);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [failure, setFailure] = useState('');
    const [stops, setStops] = useState<{ id: string; kind: 'pickup' | 'process' }[]>([]);
    const [destination, setDestination] = useState('');
    const [takeFuel, setTakeFuel] = useState(false);
    const pending = useRef<AbortController | null>(null);

    async function request(action: Purchase | 'status' | 'start') {
        if (pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(true);
        setFeedback('');
        setFailure('');
        try {
            if (action === 'start') {
                await pb.send('/api/basingse/railway/route/start', {
                    method: 'POST', body: { stationId, stops, takeFuel }, requestKey: null, signal: controller.signal,
                });
                invalidateDocMetadataCache('buildings', [stationId, ...stops.map(s => s.id)]);
            }
            const result = await pb.send<Fleet>('/api/basingse/railway/fleet', {
                method: 'POST',
                body: { stationId, action: action === 'start' ? 'status' : action, expectedWagons: fleet?.wagons },
                requestKey: null,
                signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            setFleet(result);
            if (action === 'start') refreshRailwayMapSoon();
            if (action === 'start') setFeedback('Поезд отправился');
            if (action === 'buy-train') setFeedback('Паровоз и три вагона на вокзале');
            if (action === 'buy-wagon') setFeedback('Вагон прицеплен к составу');
        } catch (error) {
            if (controller.signal.aborted) return;
            const message = error instanceof Error ? error.message : '';
            const errors: Record<string, string> = {
                RAILWAY_FUEL_MISSING: 'На вокзале не хватает бензина для выбранных рецептов',
                RAILWAY_ROUTE_DISCONNECTED: 'Между выбранными остановками нет непрерывного пути',
                RAILWAY_INSUFFICIENT_COINS: 'Недостаточно монет',
                RAILWAY_TRIP_ACTIVE: 'Состав в рейсе',
                RAILWAY_FLEET_CHANGED: 'Состав изменился. Обнови данные вокзала.',
            };
            setFailure(errors[message] || 'Не удалось получить данные вокзала');
        } finally {
            if (pending.current === controller) {
                pending.current = null;
                setBusy(false);
            }
        }
    }

    useEffect(() => {
        void request('status');
        return () => {
            pending.current?.abort();
            pending.current = null;
        };
    }, [stationId]);

    const wagons = fleet?.wagons ?? 0;
    const price = wagons ? wagonPrice : trainPrice;
    const phase = fleet?.trip?.phase;
    const active = Boolean(phase && phase !== 'delivered');
    const selected = destinations.find(stop => stop.id === destination);
    useEffect(() => {
        if (phase !== 'travelling' && phase !== 'processing') return;
        const timer = window.setInterval(() => void request('status'), 5000);
        return () => window.clearInterval(timer);
    }, [phase, stationId]);

    return (
        <section className={styles.panel} aria-label="Железнодорожный состав" aria-busy={busy}>
            <div className={styles.platform}>
                <img className={styles.station} src={stationArt} alt="" />
                <div className={styles.track} aria-hidden="true">
                    <span className={wagons ? styles.engine : styles.enginePreview} />
                    {Array.from({ length: Math.min(wagons || 3, 6) }, (_, index) => <span className={fleet?.trip?.manifest[index] ? styles.loadedWagon : styles.wagon} key={index} />)}
                    {wagons > 6 && <span className={styles.more}>+{wagons - 6}</span>}
                </div>
            </div>
            <div className={styles.details}>
                <h3>{wagons ? `Паровоз · вагонов: ${wagons}` : 'Грузовой состав'}</h3>
                {!wagons && fleet && <p>Паровоз и три открытых вагона</p>}
                {fleet && (
                    <button type="button" className={styles.purchase} disabled={busy || active || gold < price}
                        onClick={() => void request(wagons ? 'buy-wagon' : 'buy-train')}>
                        <span>{wagons ? 'Докупить вагон' : 'Купить поезд'}</span>
                        <span>{coins.format(price)} монет</span>
                    </button>
                )}
                {wagons > 0 && !active && (
                    <div className={styles.route}>
                        <label>Остановка
                            <select value={destination} onChange={event => setDestination(event.target.value)}>
                                <option value="">Выбрать производство</option>
                                {destinations.filter(stop => !stops.some(entry => entry.id === stop.id)).map(stop => (
                                    <option key={stop.id} value={stop.id}>{stop.name}</option>
                                ))}
                            </select>
                        </label>
                        <div>
                            <button type="button" disabled={!selected || stops.length >= 32} onClick={() => {
                                setStops([...stops, {id:destination,kind:'pickup'}]);
                                setDestination('');
                            }}>Добавить сбор</button>
                            {selected?.canProcess && <button type="button" disabled={stops.length >= 32} onClick={() => {
                                setStops([...stops, {id:destination,kind:'process'}]);
                                setDestination('');
                            }}>Добавить переработку</button>}
                        </div>
                        <ol>{stops.map(stop => <li key={stop.id}>
                            {destinations.find(entry => entry.id === stop.id)?.name ?? stop.id}
                            {' · '}{stop.kind === 'pickup' ? 'Сбор' : 'Переработка'}
                            <button type="button" aria-label="Убрать остановку" onClick={() => setStops(stops.filter(entry => entry.id !== stop.id))}>×</button>
                        </li>)}</ol>
                        <label className={styles.fuel}><input type="checkbox" checked={takeFuel} onChange={event => setTakeFuel(event.target.checked)} /> Взять бензин из запасов</label>
                        <button type="button" className={styles.purchase} disabled={busy || !stops.length || stops.some(stop =>
                            !destinations.some(entry => entry.id === stop.id))} onClick={() => void request('start')}>Запустить рейс</button>
                    </div>
                )}
                {phase === 'travelling' && <p role="status">Поезд в пути</p>}
                {phase === 'processing' && <p role="status">Поезд ждёт окончания производства</p>}
                {phase === 'blocked' && <p role="alert">Рейс остановлен: {fleet?.trip?.blockedReason}</p>}
                {phase === 'delivered' && <p role="status">Последний груз доставлен</p>}
                {busy && <p role="status">Загрузка…</p>}
                {failure && <p role="alert">{failure} <button type="button" onClick={() => void request('status')}>Обновить</button></p>}
                {feedback && <p key={wagons} className={styles.feedback} role="status">{feedback}</p>}
            </div>
        </section>
    );
}
