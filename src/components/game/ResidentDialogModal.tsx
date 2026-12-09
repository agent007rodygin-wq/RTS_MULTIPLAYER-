import React, { useEffect, useRef, useState } from 'react';
import type { ResidentDialog } from '../../game/pedestrian/demo';

const STORAGE_KEY = 'basingse_resident_dialog_pos';

function loadSavedPosition(): { x: number; y: number } | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
            return { x: parsed.x, y: parsed.y };
        }
    } catch {}
    return null;
}

function clampPosition(x: number, y: number, width: number, height: number): { x: number; y: number } {
    if (typeof window === 'undefined') return { x, y };
    const maxX = Math.max(8, window.innerWidth - width - 8);
    const maxY = Math.max(8, window.innerHeight - height - 8);
    return {
        x: Math.max(8, Math.min(maxX, x)),
        y: Math.max(8, Math.min(maxY, y)),
    };
}

export interface ResidentDialogModalProps {
    dialog: ResidentDialog | null;
    onClose: () => void;
}

export const ResidentDialogModal: React.FC<ResidentDialogModalProps> = ({ dialog, onClose }) => {
    const boxRef = useRef<HTMLDivElement | null>(null);
    const [pos, setPos] = useState<{ x: number; y: number } | null>(() => loadSavedPosition());
    const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

    useEffect(() => {
        if (!dialog || !pos) return;
        const rect = boxRef.current?.getBoundingClientRect();
        const w = rect?.width || 320;
        const h = rect?.height || 240;
        const clamped = clampPosition(pos.x, pos.y, w, h);
        if (clamped.x !== pos.x || clamped.y !== pos.y) {
            setPos(clamped);
        }
    }, [dialog]);

    useEffect(() => {
        const onPointerMove = (e: PointerEvent) => {
            if (!dragRef.current) return;
            const rect = boxRef.current?.getBoundingClientRect();
            const w = rect?.width || 320;
            const h = rect?.height || 240;
            const nextX = dragRef.current.origX + (e.clientX - dragRef.current.startX);
            const nextY = dragRef.current.origY + (e.clientY - dragRef.current.startY);
            setPos(clampPosition(nextX, nextY, w, h));
        };
        const onPointerUp = () => {
            if (!dragRef.current) return;
            dragRef.current = null;
            setPos(current => {
                if (current) {
                    try {
                        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
                    } catch {}
                }
                return current;
            });
        };
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        return () => {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
        };
    }, []);

    if (!dialog) return null;

    const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if ((e.target as HTMLElement)?.closest('button')) return;
        const rect = boxRef.current?.getBoundingClientRect();
        const curX = pos ? pos.x : (rect ? rect.left : Math.max(8, window.innerWidth / 2 - 160));
        const curY = pos ? pos.y : (rect ? rect.top : Math.max(8, window.innerHeight - 360));
        dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: curX,
            origY: curY,
        };
        if (!pos) {
            setPos({ x: curX, y: curY });
        }
    };

    const style: React.CSSProperties = pos
        ? { left: `${pos.x}px`, top: `${pos.y}px` }
        : { left: '50%', bottom: '112px', transform: 'translateX(-50%)' };

    return (
        <div
            ref={boxRef}
            style={style}
            className="fixed z-40 w-80 max-w-[calc(100vw-1rem)] rounded-2xl border border-amber-400/40 bg-slate-900/95 p-3.5 text-slate-100 shadow-2xl select-none"
        >
            <div
                onPointerDown={handleHeaderPointerDown}
                title="Перетащите окно в удобное место"
                className="mb-2 flex items-start justify-between gap-2 cursor-move touch-none"
            >
                <div>
                    <div className="text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
                        <span>💬</span>
                        <span>{dialog.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">{dialog.subtitle}</div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg px-2 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                    ✕
                </button>
            </div>
            <div className="space-y-2 text-xs leading-relaxed">
                {dialog.lines.map((line, idx) => (
                    <div key={idx} className="rounded-xl bg-slate-800/80 px-2.5 py-1.5">
                        <span className="font-bold text-sky-300">{line.speaker}: </span>
                        <span className="text-slate-200">{line.text}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};
