import React, { useEffect, useRef, useState } from 'react';
import { pb } from '../../pocketbase';

function getKievClock(): { hour: number; minute: number; second: number; dateKey: string } {
    const now = new Date();
    try {
        const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Kiev',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }).formatToParts(now);
        const map: Record<string, string> = {};
        for (const p of parts) map[p.type] = p.value;
        return {
            hour: Number(map.hour) % 24,
            minute: Number(map.minute),
            second: Number(map.second),
            dateKey: `${map.year}-${map.month}-${map.day}`,
        };
    } catch {
        const utcMs = now.getTime();
        const kd = new Date(utcMs + 2 * 3600000);
        return {
            hour: kd.getUTCHours(),
            minute: kd.getUTCMinutes(),
            second: kd.getUTCSeconds(),
            dateKey: `${kd.getUTCFullYear()}-${kd.getUTCMonth() + 1}-${kd.getUTCDate()}`,
        };
    }
}

export const DailyRestartOverlay: React.FC = React.memo(() => {
    const [clock, setClock] = useState(getKievClock);
    const [serverMaintenance, setServerMaintenance] = useState<{ active: boolean; retryAfterSec: number; message: string }>({
        active: false,
        retryAfterSec: 0,
        message: '',
    });
    const [dismissedMark, setDismissedMark] = useState<string>('');
    const wasInMaintenanceRef = useRef(false);

    useEffect(() => {
        const id = window.setInterval(() => {
            setClock(getKievClock());
        }, 1000);
        return () => window.clearInterval(id);
    }, []);

    const isNearMidnight = (clock.hour === 23 && clock.minute >= 57) || (clock.hour === 0 && clock.minute <= 1);

    useEffect(() => {
        let cancelled = false;
        const pollMaintenance = async () => {
            if (typeof document !== 'undefined' && document.hidden && !isNearMidnight) return;
            try {
                const res = await fetch(`${pb.baseUrl || 'http://127.0.0.1:8090'}/api/basingse/maintenance-status`);
                if (!res.ok) return;
                const data = await res.json();
                if (cancelled) return;
                const active = Boolean(data?.maintenance);
                if (active) {
                    wasInMaintenanceRef.current = true;
                } else if (wasInMaintenanceRef.current) {
                    wasInMaintenanceRef.current = false;
                    window.location.reload();
                    return;
                }
                setServerMaintenance({
                    active,
                    retryAfterSec: Number(data?.retryAfterSec || 0),
                    message: String(data?.message || ''),
                });
            } catch {}
        };
        void pollMaintenance();
        const timer = window.setInterval(pollMaintenance, isNearMidnight ? 4000 : 60000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [isNearMidnight]);

    const isMidnightLock = (clock.hour === 0 && clock.minute === 0) || serverMaintenance.active;

    useEffect(() => {
        if (isMidnightLock) {
            wasInMaintenanceRef.current = true;
        } else if (wasInMaintenanceRef.current && clock.hour === 0 && clock.minute >= 1 && !serverMaintenance.active) {
            wasInMaintenanceRef.current = false;
            window.location.reload();
        }
    }, [isMidnightLock, clock.hour, clock.minute, serverMaintenance.active]);

    if (isMidnightLock) {
        const secLeft = Math.max(1, serverMaintenance.retryAfterSec || (60 - clock.second));
        return (
            <div className="fixed inset-0 z-[20000] flex items-center justify-center bg-slate-950/95 backdrop-blur-md p-4 select-none">
                <div className="w-full max-w-md rounded-3xl border-2 border-amber-400/60 bg-gradient-to-b from-slate-900 to-slate-950 p-7 text-center text-white shadow-[0_0_50px_rgba(245,158,11,0.35)]">
                    <div className="text-5xl mb-3 animate-spin" style={{ animationDuration: '3s' }}>🔄</div>
                    <h2 className="text-2xl font-black text-amber-300 mb-2 tracking-wide">РЕСТАРТ КАРТЫ</h2>
                    <p className="text-sm text-slate-200 mb-4 leading-relaxed">
                        {serverMaintenance.message || 'Идёт ежедневная очистка лута и восстановление растений. Вход временно закрыт.'}
                    </p>
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono font-bold text-base">
                        <span>⏳</span>
                        <span>Осталось ~{secLeft} сек</span>
                    </div>
                </div>
            </div>
        );
    }

    // 23:59:00 .. 23:59:59 -> Live 59..1 countdown
    if (clock.hour === 23 && clock.minute === 59) {
        const secondsLeft = Math.max(1, 59 - clock.second);
        return (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[19500] pointer-events-none select-none">
                <div className="px-6 py-3 rounded-2xl border-2 border-red-400/80 bg-gradient-to-r from-red-950/95 via-rose-900/95 to-red-950/95 text-white shadow-[0_0_30px_rgba(239,68,68,0.65)] flex items-center gap-3 animate-pulse">
                    <span className="text-2xl">⏳</span>
                    <div className="text-center">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-red-200">Внимание! Рестарт карты</div>
                        <div className="text-xl font-black font-mono text-yellow-300">
                            {secondsLeft} сек
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // 23:30 .. 23:58 -> Every 5 minutes notice banner (visible during the milestone minute or 23:55+)
    if (clock.hour === 23 && clock.minute >= 30 && clock.minute < 59) {
        const minsLeft = 60 - clock.minute;
        const isMilestoneMinute = clock.minute % 5 === 0;
        const markKey = `${clock.dateKey}-23-${Math.floor(clock.minute / 5) * 5}`;
        if (!isMilestoneMinute || dismissedMark === markKey) return null;

        const text = minsLeft === 30
            ? 'Уважаемые игроки! Через 30 минут (в 00:00 по Киеву) состоится рестарт карты.'
            : `Уважаемые игроки! Рестарт карты через ${minsLeft} минут.`;

        return (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[19500] max-w-lg w-[calc(100vw-24px)] select-none">
                <div className="px-4 py-2.5 rounded-2xl border border-amber-400/60 bg-slate-900/95 text-amber-100 shadow-[0_6px_25px_rgba(0,0,0,0.6)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                        <span className="text-lg">⚠️</span>
                        <span>{text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDismissedMark(markKey)}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-300 cursor-pointer shrink-0"
                    >
                        ✕
                    </button>
                </div>
            </div>
        );
    }

    return null;
});

DailyRestartOverlay.displayName = 'DailyRestartOverlay';
