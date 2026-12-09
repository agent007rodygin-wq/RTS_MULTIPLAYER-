import { useSyncExternalStore } from 'react';
import { findTaxi, taxiRevision, watchTaxiService, type TaxiVehicle } from '../../game/taxi/taxiService';
import { useBuildingDetailLanguage } from './buildingDetailLanguage';

type Translate = (label: string, ...args: unknown[]) => string;

export function taxiStatus(taxi: TaxiVehicle | undefined, t: Translate) {
    if (!taxi) return t('В парке');
    if (taxi.queuedAt) return t('Ждёт выезда из парка');
    if (taxi.phase === 'waiting') return t('Ожидает заказ');
    return taxi.phase === 'pickup' ? t('Едет к пассажиру') : t('Везёт пассажира');
}

export function TaxiRideDetails({taxi, t}: {taxi: TaxiVehicle; t: Translate}) {
    if (!taxi.ride) return null;
    const ride = taxi.ride;
    return (
        <div className="space-y-1 text-sm text-violet-100">
            <p>{t('Пассажир:')} <b>{ride.name}</b> · {t(ride.reason)}</p>
            <p>{t('Откуда:')} {ride.from.name} [{ride.from.x}, {ride.from.y}]</p>
            <p>{t('Куда:')} {ride.to.name} [{ride.to.x}, {ride.to.y}]</p>
        </div>
    );
}

export function TaxiRideHud({taxiId, owner, onClose}: {taxiId: string; owner: string; onClose: () => void}) {
    useSyncExternalStore(watchTaxiService, taxiRevision);
    const {t} = useBuildingDetailLanguage();
    const taxi = findTaxi(taxiId);
    if (!taxi || taxi.owner !== owner) return null;
    return (
        <aside className="fixed right-6 bottom-24 z-40 max-w-[400px] rounded-2xl border border-amber-300/70 bg-[#241932] p-4 text-white shadow-xl" aria-label={t('Заказ такси')}>
            <header className="flex items-center justify-between gap-8">
                <strong className="text-amber-200">{t('Такси №{0}', taxi.number)} · {taxiStatus(taxi, t)}</strong>
                <button type="button" onClick={onClose} aria-label={t('Закрыть')}>✕</button>
            </header>
            <TaxiRideDetails taxi={taxi} t={t} />
        </aside>
    );
}
