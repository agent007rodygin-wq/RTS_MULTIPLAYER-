import { useEffect, useState } from 'react';
import type { ResidentDetails } from '../../game/pedestrian/demo';

export function ResidentHud({ read, onClose }: { read: () => ResidentDetails | undefined; onClose: () => void }) {
    const [details, setDetails] = useState(read);
    useEffect(() => {
        const timer = window.setInterval(() => { const next = read(); setDetails(next ? { ...next } : undefined); }, 300);
        return () => window.clearInterval(timer);
    }, [read]);
    if (!details) return null;
    return <aside className="fixed right-6 bottom-24 z-40 max-w-[400px] rounded-2xl border border-amber-300/70 bg-[#241932] p-4 text-white shadow-xl" aria-label="Маршрут жителя">
        <header className="flex items-center justify-between gap-8">
            <strong className="text-amber-200">Житель · {details.status}</strong>
            <button type="button" onClick={onClose} aria-label="Закрыть маршрут жителя">✕</button>
        </header>
        <div className="space-y-1 text-sm text-violet-100">
            <p>Задача: <b>{details.task}</b></p>
            <p>Откуда: {details.from}</p>
            <p>Куда: {details.to}</p>
        </div>
    </aside>;
}
