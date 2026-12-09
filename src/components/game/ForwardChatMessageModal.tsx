import { chatTranslator } from './chatLanguage';
import type { GameLanguage } from './LanguageSelector';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Forward } from 'lucide-react';

export function ForwardChatButton({ onClick, language = 'ru' }: { onClick: () => void; language?: GameLanguage }) {
    const t = chatTranslator(language);
    return (
        <button type="button" title={t("Переслать сообщение")} aria-label={t("Переслать сообщение")}
            onClick={event => { event.stopPropagation(); onClick(); }}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-purple-500/40 bg-slate-950/90 text-purple-200 hover:bg-purple-800 hover:text-white">
            <Forward size={13} aria-hidden="true" />
        </button>
    );
}

export function ForwardChatMessageModal({ text, recipients, recentRecipientIds, onSend, onClose, language = 'ru' }: {
    language?: GameLanguage;
    text: string;
    recipients: { id: string; name: string }[];
    recentRecipientIds: string[];
    onSend: (id: string) => Promise<boolean>;
    onClose: () => void;
}) {
    const t = chatTranslator(language);
    const [search, setSearch] = useState('');
    const recent = recentRecipientIds.flatMap(id => recipients.find(player => player.id === id) || []);
    const [selected, setSelected] = useState(recent[0]?.id || '');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(false);
    const candidates = recipients.filter(player => player.name.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
    return createPortal(
        <div className="fixed inset-0 z-[10040] grid place-items-center bg-black/55 p-4">
            <form role="dialog" aria-modal="true" aria-label={t("Переслать сообщение")}
                className="w-full max-w-sm space-y-3 rounded-2xl border border-purple-400/60 bg-[#211332] p-4 text-white shadow-xl"
                onSubmit={async event => {
                    event.preventDefault();
                    if (!selected || sending) return;
                    setError(false);
                    setSending(true);
                    try {
                        if (await onSend(selected)) onClose();
                        else setError(true);
                    } catch {
                        setError(true);
                    } finally {
                        setSending(false);
                    }
                }}>
                <h2 className="font-bold">{t("Переслать сообщение")}</h2>
                <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-purple-200">{text}</p>
                <input type="search" value={search} autoFocus placeholder={t("Имя игрока")} aria-label={t("Найти получателя")}
                    onChange={event => { setSearch(event.target.value); setSelected(''); }}
                    className="w-full rounded-lg bg-black/40 p-2" />
                <select size={5} value={selected} onChange={event => setSelected(event.target.value)}
                    aria-label={t("Получатель")} className="w-full rounded-lg bg-black/40 p-2">
                    {!search.trim() && recent.length > 0 && (
                        <optgroup label={language === 'en' ? 'Recent recipients' : 'Недавние получатели'}>
                            {recent.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                        </optgroup>
                    )}
                    {candidates.filter(player => search.trim() || !recentRecipientIds.includes(player.id))
                        .map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                </select>
                {error && <p role="alert" className="text-sm text-rose-300">{t("Не удалось переслать сообщение.")}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" disabled={sending} onClick={onClose} className="rounded-lg px-3 py-1.5 hover:bg-white/10">{t("Отмена")}</button>
                    <button type="submit" disabled={!selected || sending} className="rounded-lg bg-purple-700 px-3 py-1.5 disabled:opacity-50">{t("Переслать")}</button>
                </div>
            </form>
        </div>, document.body);
}
