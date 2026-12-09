import type { ChatTranslator } from './chatLanguage';
import React from 'react';
import { createPortal } from 'react-dom';
import type { ChatMessage, ChatTab } from './ChatPanel';
import { getChatDisplayTab } from '../../game/chat/systemMessageRouting.js';
import { createPublicChatUnreadState, reconcilePublicChatUnread } from '../../game/chat/publicChatUnread.js';

const readAppearance = (owner: string) => {
    try {
        const raw = JSON.parse(localStorage.getItem(`public-chat-appearance:${owner}`) || '{}');
        return {
            opacity: Number.isFinite(raw?.opacity) ? Math.max(0, Math.min(100, Number(raw.opacity))) : 85,
            blur: Number.isFinite(raw?.blur) ? Math.max(0, Math.min(16, Number(raw.blur))) : 0,
            width: raw?.width,
            height: raw?.height,
        };
    } catch {
        return { opacity: 85, blur: 0 };
    }
};
export function usePublicChatControls({ owner, messages, ready, tab, collapse, panelRef, onDelete, t, onlineCount }: {
    t: ChatTranslator;
    owner: string; messages: ChatMessage[]; ready: boolean; tab: ChatTab;
    collapse: 'open' | 'tabs' | 'button'; panelRef: React.RefObject<HTMLDivElement>;
    onDelete?: (id: string | number, scope: 'self' | 'both') => Promise<void>;
    onlineCount?: number;
}) {
    const [appearance, setAppearance] = React.useState(() => ({ owner, ...readAppearance(owner) }));
    const [opacityAnchor, setOpacityAnchor] = React.useState<DOMRect | null>(null);
    const [deleteMenu, setDeleteMenu] = React.useState<{ message: ChatMessage; x: number; y: number } | null>(null);
    const [deleting, setDeleting] = React.useState(false);
    const [reply, setReply] = React.useState<ChatMessage | null>(null);
    const [unread, setUnread] = React.useState(() => createPublicChatUnreadState(owner));
    const unreadRef = React.useRef(unread);
    const recentTimer = React.useRef<number | undefined>(undefined);
    const [recent, setRecent] = React.useState<{ owner: string; tab: ChatTab; count: number } | null>(null);
    React.useEffect(() => () => window.clearTimeout(recentTimer.current), []);
    const opacityRef = React.useRef<HTMLDivElement>(null);
    const deleteRef = React.useRef<HTMLDivElement>(null);
    const gestureRef = React.useRef<(() => void) | null>(null);
    const [visible, setVisible] = React.useState(!document.hidden);
    React.useEffect(() => { const change = () => setVisible(!document.hidden); document.addEventListener('visibilitychange', change); return () => document.removeEventListener('visibilitychange', change); }, []);
    React.useEffect(() => {
        gestureRef.current?.();
        setAppearance({ owner, ...readAppearance(owner) });
        setOpacityAnchor(null); setDeleteMenu(null); setReply(null);
    }, [owner]);
    React.useEffect(() => {
        const previous = unreadRef.current;
        const open = collapse === 'open' && visible;
        const next = reconcilePublicChatUnread(previous, { messages, userId: owner, activeTab: tab, open, ready });
        if (previous.initialized && previous.ownerKey === owner && next !== previous && open && (tab === 'general' || tab === 'loot')) {
            const seen = new Set(previous.seenIds);
            const now = Date.now();
            const incoming = new Set(messages.filter(message => message.senderId !== owner && !message.localOnly &&
                getChatDisplayTab(message) === tab && !seen.has(String(message.id)) &&
                now - message.timestamp < 15000).map(message => String(message.id)));
            if (incoming.size) {
                setRecent(value => ({ owner, tab, count: value?.owner === owner && value.tab === tab ? value.count + incoming.size : incoming.size }));
                window.clearTimeout(recentTimer.current);
                recentTimer.current = window.setTimeout(() => setRecent(null), 5000);
            }
        }
        unreadRef.current = next;
        setUnread(next);
    }, [messages, owner, tab, collapse, ready, visible]);
    React.useEffect(() => {
        if (appearance.owner !== owner) return;
        const timer = window.setTimeout(() => { try { localStorage.setItem(`public-chat-appearance:${owner}`, JSON.stringify(appearance)); } catch { /* optional UI preference */ } }, 250);
        return () => window.clearTimeout(timer);
    }, [appearance, owner]);
    React.useEffect(() => {
        const outside = (event: PointerEvent) => {
            if (!opacityRef.current?.contains(event.target as Node) && !(event.target as HTMLElement).closest('[data-public-chat-appearance]')) setOpacityAnchor(null);
            if (!deleteRef.current?.contains(event.target as Node)) setDeleteMenu(null);
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpacityAnchor(null); setDeleteMenu(null); } };
        if (!opacityAnchor && !deleteMenu) return;
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape); };
    }, [opacityAnchor, deleteMenu]);
    React.useEffect(() => () => gestureRef.current?.(), []);
    React.useEffect(() => { if (collapse !== 'open') { setOpacityAnchor(null); setDeleteMenu(null); } }, [collapse]);
    const beginResize = (event: React.PointerEvent) => {
        event.preventDefault(); event.stopPropagation(); gestureRef.current?.();
        const box = panelRef.current?.getBoundingClientRect(); if (!box) return;
        const { clientX: x, clientY: y } = event;
        const move = (e: PointerEvent) => {
            const width = Math.max(Math.min(360, window.innerWidth - 16), Math.min(window.innerWidth - box.left - 8, box.width + e.clientX - x));
            const height = Math.max(Math.min(160, box.bottom - 8), Math.min(box.bottom - 8, box.height + y - e.clientY));
            setAppearance(previous => ({ ...previous, width, height }));
        };
        const finish = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish); gestureRef.current = null;
        };
        gestureRef.current = finish;
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
    };
    const jump = (id: string | number) => {
        const node = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[data-public-message]') || []).find(el => el.dataset.publicMessage === String(id));
        if (!node) return false;
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
        node.animate([{ backgroundColor: 'rgba(192,132,252,.45)' }, { backgroundColor: 'transparent' }], { duration: 1200 });
        return true;
    };
    const prefs = appearance.owner === owner ? appearance : undefined;
    const opacity = Math.max(0, Math.min(100, Number(prefs?.opacity ?? 85)));
    const blur = Math.max(0, Math.min(16, Number(prefs?.blur ?? 0)));
    const style = {
        '--public-chat-opacity': opacity / 100,
        '--public-chat-blur': `${blur}px`,
        ...(prefs?.width ? { '--chat-width': `${prefs.width}px` } : {}),
        ...(prefs?.height ? { '--chat-height': `${prefs.height}px` } : {}),
    } as React.CSSProperties;
    const portals = <>
        {opacityAnchor && createPortal(<div ref={opacityRef} className="public-chat-popover" role="dialog" aria-label={t("Прозрачность и размытие общего чата")}
            style={{ left: Math.max(8, Math.min(window.innerWidth - 268, opacityAnchor.left - 120)), top: Math.max(8, Math.min(window.innerHeight - 150, opacityAnchor.bottom + 6)) }}>
            <div className="flex flex-col gap-3">
                <label className="flex flex-col text-xs text-purple-100">
                    <div className="flex justify-between mb-1.5 font-medium">
                        <span>{t("Прозрачность фона")}</span>
                        <span className="font-semibold text-white">{100 - opacity}%</span>
                    </div>
                    <input
                        aria-label={t("Прозрачность общего чата")}
                        type="range"
                        min="0"
                        max="100"
                        value={100 - opacity}
                        onChange={event => setAppearance(previous => ({ ...previous, opacity: 100 - Number(event.target.value) }))}
                        className="w-full accent-purple-400 cursor-pointer"
                    />
                </label>
                <label className="flex flex-col text-xs text-purple-100">
                    <div className="flex justify-between mb-1.5 font-medium">
                        <span>{t("Размытие под окном")}</span>
                        <span className="font-semibold text-white">{blur}px</span>
                    </div>
                    <input
                        aria-label={t("Размытие под окном общего чата")}
                        type="range"
                        min="0"
                        max="16"
                        step="1"
                        value={blur}
                        onChange={event => setAppearance(previous => ({ ...previous, blur: Number(event.target.value) }))}
                        className="w-full accent-purple-400 cursor-pointer"
                    />
                </label>
            </div>
        </div>, document.body)}
        {deleteMenu && createPortal(<div ref={deleteRef} role="menu" className="public-chat-popover" style={{ width: 'max-content', maxWidth: 'calc(100vw - 16px)', padding: 4, left: Math.max(8, Math.min(window.innerWidth - 180, deleteMenu.x)), top: Math.max(8, Math.min(window.innerHeight - 52, deleteMenu.y)) }}>
            <button role="menuitem" disabled={deleting} className="block text-left rounded px-2 py-1 text-xs hover:bg-white/10" onClick={async () => {
                setDeleting(true); try { await onDelete?.(deleteMenu.message.id, deleteMenu.message.senderId === owner ? 'both' : 'self'); setDeleteMenu(null); }
                catch (error) { alert(error instanceof Error ? error.message : t("Не удалось удалить сообщение")); }
                finally { setDeleting(false); }
            }}>{deleting ? t("Удаление…") : deleteMenu.message.senderId === owner ? t("Удалить у всех игроков") : t("Удалить только у меня")}</button>
        </div>, document.body)}
    </>;
    return {
        style, opacity, blur, unread, recent: recent?.owner === owner ? recent : null, reply, setReply, jump, portals,
        beginResize,
        openOpacity: (el: HTMLElement) => {
            const box = el.getBoundingClientRect();
            setOpacityAnchor(previous => previous ? null : box);
        },
        openDelete: (message: ChatMessage, event: React.MouseEvent) => {
            if (!onDelete || !owner || (event.target as HTMLElement).closest('button,a,input,[data-chat-interactive]') || window.getSelection()?.toString()) return;
            event.stopPropagation(); setDeleteMenu({ message, x: event.clientX, y: event.clientY });
        },
        controls: <div className="public-chat-header-controls">
            <button
                type="button"
                title={t("Внешний вид и прозрачность чата")}
                aria-label={t("Прозрачность чата")}
                className="public-chat-sun"
                data-public-chat-appearance
                style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.35)' }}
                onClick={event => { const box = event.currentTarget.getBoundingClientRect(); setOpacityAnchor(previous => previous ? null : box); }}
            >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" fill="#ffffff" fillOpacity=".2"/>
                    <path stroke="#ffffff" strokeLinecap="round" d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>
                </svg>
            </button>
            <span className="text-xs font-semibold text-gray-300 flex items-center gap-1">
                <span>{t("Игроки")}</span>
                {typeof onlineCount === 'number' && (
                    <span className="text-emerald-300 font-bold tabular-nums">{onlineCount}</span>
                )}
            </span>
            <button type="button" aria-label={t("Изменить размер чата")} title={t("Потяните, чтобы изменить размер чата")} className="public-chat-resize" onPointerDown={beginResize}>◢</button>
        </div>,
    };
}
