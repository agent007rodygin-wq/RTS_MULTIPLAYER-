import type { GameLanguage } from './LanguageSelector';
import { profileTranslator, type ProfileTranslator } from './profile/profileLanguage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, RefreshCw, Search, Shield, Trash2, UserRound, Wallet, MessageSquare, Settings2, MapPinned, Move } from 'lucide-react';
import { items as ITEMS } from '../../../data/items';
import { buildings as BUILDINGS } from '../../../data/buildings';
import {
    adminChangePassword,
    adminAcceleratePlayer,
    adminBanPlayer,
    adminCancelRestart,
    adminDeleteChatMessage,
    adminListChat,
    adminListUsers,
    adminWorldCommand,
    adminWorldList,
    adminLogin,
    adminRestartServer,
    adminSendSystemMessage,
    adminUpdatePlayer,
    type AdminChatMessage,
    type AdminPlayer,
    type AdminWorldObject,
} from '../../game/adminApi';

type Props = { language?: GameLanguage; playerName: string; userId: string; initialToken?: string };
type Section = 'players' | 'world' | 'chat' | 'settings' | 'server';

const controlStyle: React.CSSProperties = {
    width: '100%', minWidth: 0, height: 38, padding: '0 10px', borderRadius: 6,
    border: '1px solid rgba(255,255,255,.14)', background: '#151d25', color: '#f2f5f7',
};

const buttonStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
    minHeight: 36, padding: '0 12px', borderRadius: 6, border: '1px solid rgba(129,190,179,.32)',
    background: '#27584f', color: 'white', fontWeight: 700, cursor: 'pointer',
};

function formatError(error: unknown, t: ProfileTranslator): string {
    const text = error instanceof Error ? error.message : String(error);
    if (text === 'INVALID_PASSWORD') return t("Неверный пароль");
    if (text === 'ADMIN_SESSION_REQUIRED') return t("Сессия администратора истекла. Войдите снова.");
    if (text === 'NOT_FOUND') return t("Объект не найден");
    return text;
}

export function AdminTab({ playerName, userId, initialToken = '', language = 'ru' }: Props) {
    const t = profileTranslator(language);
    const [adminToken, setAdminToken] = useState(initialToken);
    const [password, setPassword] = useState('');
    const [section, setSection] = useState<Section>('players');
    const [players, setPlayers] = useState<AdminPlayer[]>([]);
    const [messages, setMessages] = useState<AdminChatMessage[]>([]);
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState('');
    const [field, setField] = useState('gold');
    const [operation, setOperation] = useState<'add' | 'remove' | 'set'>('add');
    const [amount, setAmount] = useState('100');
    const [reason, setReason] = useState('');
    const [banMinutes, setBanMinutes] = useState('60');
    const [systemText, setSystemText] = useState('');
    const [chatQuery, setChatQuery] = useState('');
    const [chatFilter, setChatFilter] = useState('all');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [restartDelay, setRestartDelay] = useState('10');
    const [restartWarning, setRestartWarning] = useState('2');
    const [restartMessage, setRestartMessage] = useState(t("Сервер будет перезапущен для технических работ."));
    const [worldObjects, setWorldObjects] = useState<AdminWorldObject[]>([]);
    const [worldQuery, setWorldQuery] = useState('');
    const [worldCollection, setWorldCollection] = useState<'buildings' | 'map_resources' | 'dropped_items'>('buildings');
    const [worldKind, setWorldKind] = useState('301');
    const [worldX, setWorldX] = useState('0');
    const [worldY, setWorldY] = useState('0');
    const [worldOwner, setWorldOwner] = useState('');
    const [worldAmount, setWorldAmount] = useState('1');
    const [selectedWorldObject, setSelectedWorldObject] = useState<AdminWorldObject | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');

    const refreshPlayers = useCallback(async () => {
        if (!adminToken) return;
        setPlayers(await adminListUsers(adminToken));
    }, [adminToken]);

    const refreshChat = useCallback(async () => {
        if (!adminToken) return;
        setMessages(await adminListChat(adminToken));
    }, [adminToken]);

    const refreshWorld = useCallback(async () => {
        if (!adminToken) return;
        setWorldObjects(await adminWorldList(adminToken, worldQuery));
    }, [adminToken, worldQuery]);

    useEffect(() => {
        setAdminToken('');
        setPassword('');
    }, [userId]);

    useEffect(() => {
        if (!adminToken) return;
        setError('');
        const refresh = section === 'chat' ? refreshChat : section === 'world' ? refreshWorld : refreshPlayers;
        refresh().catch((reason) => {
            setError(formatError(reason, t));
            if (String(reason).includes('ADMIN_SESSION_REQUIRED')) setAdminToken('');
        });
    }, [adminToken, section, refreshChat, refreshPlayers, refreshWorld, t]);

    const filteredPlayers = useMemo(() => players.filter((player) =>
        `${player.name} ${player.id} ${player.uid}`.toLowerCase().includes(query.toLowerCase())
    ), [players, query]);
    const selectedPlayer = players.find((player) => player.id === selectedId) || null;
    const resourceOptions = useMemo(() => [
        ...ITEMS.map((item) => ({ value: `inventory:${item.id}`, label: t("Ресурс: {0} ({1})", (language === "en" && item.englishName) || item.name, item.id) })),
        ...BUILDINGS.filter((building) => building.buildable !== false).map((building) => ({ value: `inventory:${building.id}`, label: t("Здание: {0} ({1})", (language === "en" && building.englishName) || building.name, building.id) })),
    ], [language, t]);
    const filteredMessages = useMemo(() => messages.filter((message) => {
        const matchesQuery = `${message.sender} ${message.senderId} ${message.text}`.toLowerCase().includes(chatQuery.toLowerCase());
        const matchesType = chatFilter === 'all' || (chatFilter === 'system' ? message.type === 'system' : message.type !== 'system');
        return matchesQuery && matchesType;
    }), [messages, chatQuery, chatFilter]);

    const login = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true); setError(''); setNotice('');
        try { setAdminToken(await adminLogin(password)); setPassword(''); setNotice(t("Доступ подтверждён")); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const updatePlayer = async () => {
        if (!selectedPlayer) return;
        const parsed = Number(amount);
        if (!Number.isSafeInteger(parsed) || parsed < 0) { setError(t("Укажи целое неотрицательное количество")); return; }
        const action = operation === 'remove' ? t("забрать") : operation === 'set' ? t("установить") : t("выдать");
        const fieldName = field.startsWith('inventory:') ? (resourceOptions.find((item) => item.value === field)?.label || field) : field;
        if (!window.confirm(t("{0}{1} {2} ({3}) игроку {4}?", action[0].toUpperCase(), action.slice(1), parsed, fieldName, selectedPlayer.name))) return;
        setBusy(true); setError(''); setNotice('');
        try {
            await adminUpdatePlayer(adminToken, { targetId: selectedPlayer.id, field, operation, amount: parsed });
            await refreshPlayers();
            setNotice(t("Изменение применено для {0}", selectedPlayer.name));
        } catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const sendSystem = async () => {
        const text = systemText.trim();
        if (!text || !window.confirm(t("Отправить системное сообщение всем игрокам?"))) return;
        setBusy(true); setError(''); setNotice('');
        try { await adminSendSystemMessage(adminToken, text); setSystemText(''); await refreshChat(); setNotice(t("Системное сообщение отправлено")); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const deleteMessage = async (message: AdminChatMessage) => {
        if (!window.confirm(t("Удалить сообщение {0}?", message.type === 'system' ? t("системы") : t("игрока {0}", message.sender)))) return;
        setBusy(true); setError(''); setNotice('');
        try { await adminDeleteChatMessage(adminToken, message.id); await refreshChat(); setNotice(t("Сообщение удалено у всех игроков")); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const moderatePlayer = async () => {
        if (!selectedPlayer) return;
        if (reason.trim().length < 3) { setError(t("Для бана укажи причину")); return; }
        const duration = Number(banMinutes);
        if (!Number.isSafeInteger(duration) || duration < 1 || duration > 525600) { setError(t("Срок бана указывается в минутах: от 1 до 525600")); return; }
        if (!window.confirm(t("Заблокировать на {0} мин. игрока {1}? Причина: {2}", duration, selectedPlayer.name, reason.trim()))) return;
        setBusy(true); setError(''); setNotice('');
        try {
            await adminBanPlayer(adminToken, selectedPlayer.id, duration, reason.trim());
            setReason(''); await refreshPlayers(); setNotice(t("Игрок заблокирован"));
        } catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const changePassword = async (event: React.FormEvent) => {
        event.preventDefault(); setBusy(true); setError(''); setNotice('');
        try {
            await adminChangePassword(adminToken, currentPassword, newPassword);
            setAdminToken(''); setCurrentPassword(''); setNewPassword('');
            setNotice(t("Пароль обновлён. Войдите с новым паролем."));
        } catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const scheduleRestart = async () => {
        const delay = Number(restartDelay);
        const warning = Number(restartWarning);
        if (!Number.isSafeInteger(delay) || delay < 1 || delay > 60 || !Number.isSafeInteger(warning) || warning < 0 || warning > delay) {
            setError(t("Задай перезапуск через 1-60 минут и предупреждение от 0 до этого срока")); return;
        }
        if (!window.confirm(t("Запланировать рестарт через {0} минут?", delay))) return;
        setBusy(true); setError(''); setNotice('');
        try { await adminRestartServer(adminToken, delay, warning, restartMessage.trim()); setNotice(t("Рестарт сервера запланирован")); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const cancelRestart = async () => {
        if (!window.confirm(t("Отменить запланированный рестарт?"))) return;
        setBusy(true); setError(''); setNotice('');
        try { await adminCancelRestart(adminToken); setNotice(t("Рестарт отменён")); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const runWorldCommand = async (command: Record<string, unknown>, successText: string) => {
        setBusy(true); setError(''); setNotice('');
        try { await adminWorldCommand(adminToken, command); await refreshWorld(); setNotice(successText); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    const createWorldObject = async () => {
        const x = Number(worldX); const y = Number(worldY);
        if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) { setError(t("Укажи целые неотрицательные координаты")); return; }
        if (!window.confirm(t("Создать объект {0} в координатах {1}, {2}?", worldKind, x, y))) return;
        await runWorldCommand({ command: 'create', collection: worldCollection, kind: worldKind, x, y, ownerId: worldOwner, ownerName: selectedPlayer?.name || '', amount: Number(worldAmount) }, t("Объект создан"));
    };

    const moveWorldObject = async () => {
        if (!selectedWorldObject) return;
        const x = Number(worldX); const y = Number(worldY);
        if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) { setError(t("Укажи целые неотрицательные координаты")); return; }
        await runWorldCommand({ command: 'move', collection: selectedWorldObject.collection, objectId: selectedWorldObject.id, x, y }, t("Объект перемещён"));
    };

    const deleteWorldObject = async () => {
        if (!selectedWorldObject || !window.confirm(t("Удалить объект {0}?", selectedWorldObject.id))) return;
        await runWorldCommand({ command: 'delete', collection: selectedWorldObject.collection, objectId: selectedWorldObject.id }, t("Объект удалён"));
    };

    const accelerate = async (mode: 'construction' | 'production' | 'all') => {
        if (!selectedPlayer || !window.confirm(t("Мгновенно завершить процессы игрока {0}?", selectedPlayer.name))) return;
        setBusy(true); setError(''); setNotice('');
        try { const updated = await adminAcceleratePlayer(adminToken, selectedPlayer.id, mode); setNotice(t("Обновлено процессов: {0}", updated)); }
        catch (reason) { setError(formatError(reason, t)); }
        finally { setBusy(false); }
    };

    if (!adminToken) return (
        <div style={{ maxWidth: 480, margin: '20px auto', padding: 20, border: '1px solid rgba(255,255,255,.12)', borderRadius: 8, background: 'rgba(9,15,20,.72)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, color: '#f1f6f3' }}><Shield size={21} /><h3 style={{ margin: 0, fontSize: 17 }}>{t("Доступ администратора")}</h3></div>
            <p style={{ color: '#9fadb5', fontSize: 13 }}>{t("Аккаунт:") + " "}{playerName}</p>
            <form onSubmit={login} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                <input style={controlStyle} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("Пароль админки")} />
                <button style={buttonStyle} disabled={busy}><KeyRound size={16} /> {" " + t("Войти")}</button>
            </form>
            {error && <p role="alert" style={{ color: '#ff9b91', fontSize: 13 }}>{error}</p>}
            {notice && <p role="status" style={{ color: '#a4d8c9', fontSize: 13 }}>{notice}</p>}
        </div>
    );

    const nav: { id: Section; label: string; icon: React.ReactNode }[] = [
        { id: 'players', label: t("Игроки"), icon: <UserRound size={16} /> },
        { id: 'world', label: t("Мир"), icon: <MapPinned size={16} /> },
        { id: 'chat', label: t("Чат"), icon: <MessageSquare size={16} /> },
        { id: 'server', label: t("Сервер"), icon: <RefreshCw size={16} /> },
        { id: 'settings', label: t("Безопасность"), icon: <Settings2 size={16} /> },
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, color: '#e8edf0', minHeight: 360 }}>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', borderBottom: '1px solid rgba(255,255,255,.1)', paddingBottom: 10 }}>
                {nav.map((item) => <button key={item.id} onClick={() => setSection(item.id)} style={{ ...buttonStyle, background: section === item.id ? '#27584f' : '#1a242c', borderColor: section === item.id ? '#528b7e' : 'rgba(255,255,255,.1)' }}>{item.icon}{item.label}</button>)}
                <button title={t("Обновить")} aria-label={t("Обновить")} onClick={() => (section === 'chat' ? refreshChat() : section === 'world' ? refreshWorld() : refreshPlayers()).catch((reason) => setError(formatError(reason, t)))} style={{ ...buttonStyle, marginLeft: 'auto', padding: '0 10px', background: '#1a242c' }}><RefreshCw size={16} /></button>
            </div>
            {error && <div role="alert" style={{ padding: 9, borderRadius: 6, background: 'rgba(150,40,35,.18)', color: '#ffb2a8', fontSize: 13 }}>{error}</div>}
            {notice && <div role="status" style={{ padding: 9, borderRadius: 6, background: 'rgba(35,120,90,.18)', color: '#a4d8c9', fontSize: 13 }}>{notice}</div>}

            {section === 'players' && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(190px, .8fr) minmax(260px, 1.2fr)', gap: 12, alignItems: 'start' }}>
                <div style={{ minWidth: 0 }}>
                    <div style={{ position: 'relative', marginBottom: 8 }}><Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#82919a' }} /><input style={{ ...controlStyle, paddingLeft: 32 }} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Ник или ID")} /></div>
                    <div style={{ maxHeight: 355, overflow: 'auto', border: '1px solid rgba(255,255,255,.1)', borderRadius: 6 }}>
                        {filteredPlayers.map((player) => <button key={player.id} onClick={() => setSelectedId(player.id)} style={{ display: 'block', width: '100%', padding: '9px 10px', textAlign: 'left', color: '#e8edf0', border: 0, borderBottom: '1px solid rgba(255,255,255,.06)', background: selectedId === player.id ? 'rgba(53,115,101,.36)' : 'transparent', cursor: 'pointer' }}><strong>{player.name}</strong><span style={{ display: 'block', color: '#95a3ab', fontSize: 11 }}>{t("Уровень") + " "}{player.level} · {player.id.slice(0, 12)}</span></button>)}
                        {!filteredPlayers.length && <p style={{ padding: 12, color: '#95a3ab', fontSize: 13 }}>{t("Игроки не найдены")}</p>}
                    </div>
                </div>
                <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
                    {selectedPlayer ? <>
                        <div style={{ padding: 12, borderRadius: 6, background: 'rgba(255,255,255,.045)', border: '1px solid rgba(255,255,255,.1)' }}>
                            <strong>{selectedPlayer.name}</strong><div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 5, marginTop: 8, color: '#bac5ca', fontSize: 12 }}>
                                <span>{t("Уровень:") + " "}{selectedPlayer.level}</span><span>{t("Энергия:") + " "}{selectedPlayer.energy}</span><span>{t("Монеты:") + " "}{selectedPlayer.gold}</span><span>{t("Рубины:") + " "}{selectedPlayer.rubies}</span><span style={{ gridColumn: '1 / -1' }}>{t("Ресурсов в инвентаре:") + " "}{Object.keys(selectedPlayer.inventory || {}).length} {" " + t("видов")}</span>
                                {selectedPlayer.bannedUntil > Date.now() && <span style={{ gridColumn: '1 / -1', color: '#ffab9e' }}>{t("Бан до") + " "}{new Date(selectedPlayer.bannedUntil).toLocaleString()}</span>}
                            </div>
                        </div>
                        <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Параметр")}
                            <select style={controlStyle} value={field} onChange={(event) => setField(event.target.value)}>
                                <optgroup label={t("Баланс")}><option value="gold">{t("Деньги")}</option><option value="rubies">{t("Рубины")}</option><option value="energy">{t("Энергия")}</option><option value="level">{t("Уровень")}</option></optgroup>
                                <optgroup label={t("Ресурсы и здания")}>{resourceOptions.map((resource) => <option key={resource.value} value={resource.value}>{resource.label}</option>)}</optgroup>
                            </select>
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(100px,.7fr) minmax(100px,1fr)', gap: 8 }}>
                            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Действие")}<select style={controlStyle} value={operation} onChange={(event) => setOperation(event.target.value as typeof operation)}><option value="add">{t("Выдать")}</option><option value="remove">{t("Забрать")}</option><option value="set">{t("Установить")}</option></select></label>
                            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Количество")}<input style={controlStyle} type="number" min="0" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
                        </div>
                        <button style={buttonStyle} disabled={busy} onClick={updatePlayer}><Wallet size={16} /> {" " + t("Применить изменение")}</button>
                        <div style={{ display: 'grid', gap: 7, padding: 10, border: '1px solid rgba(255,255,255,.1)', borderRadius: 6 }}>
                            <strong style={{ fontSize: 13 }}>{t("Завершить процессы")}</strong>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                <button style={buttonStyle} disabled={busy} onClick={() => accelerate('construction')}>{t("Строительство")}</button>
                                <button style={buttonStyle} disabled={busy} onClick={() => accelerate('production')}>{t("Производство")}</button>
                                <button style={buttonStyle} disabled={busy} onClick={() => accelerate('all')}>{t("Всё")}</button>
                            </div>
                        </div>
                        <details style={{ color: '#b9c4c9', fontSize: 12 }}><summary style={{ cursor: 'pointer' }}>{t("Полный инвентарь")}</summary><div style={{ maxHeight: 150, overflow: 'auto', marginTop: 7 }}>{Object.entries(selectedPlayer.inventory || {}).map(([id, count]) => <div key={id} style={{ padding: '3px 0' }}>{ITEMS.find((item) => String(item.id) === id)?.name || BUILDINGS.find((building) => String(building.id) === id)?.name || `ID ${id}`}: {count}</div>)}</div></details>
                        <div style={{ padding: 10, border: '1px solid rgba(255,255,255,.1)', borderRadius: 6, display: 'grid', gap: 8 }}>
                            <strong style={{ fontSize: 13, color: '#e4c5bd' }}>{t("Модерация")}</strong>
                            <input style={controlStyle} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} placeholder={t("Причина обязательна")} />
                            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,.7fr) auto auto', gap: 7 }}>
                                <input style={controlStyle} type="number" min="1" max="525600" value={banMinutes} onChange={(event) => setBanMinutes(event.target.value)} aria-label={t("Срок блокировки в минутах")} />
                                <button style={{ ...buttonStyle, background: '#713535', borderColor: 'rgba(255,130,120,.28)', gridColumn: '1 / -1' }} disabled={busy} onClick={moderatePlayer}>{t("Бан на указанный срок")}</button>
                            </div>
                        </div>
                    </> : <div style={{ padding: 18, color: '#98a7af', border: '1px dashed rgba(255,255,255,.15)', borderRadius: 6 }}>{t("Выбери игрока для просмотра его состояния и изменения ресурсов.")}</div>}
                </div>
            </div>}

            {section === 'world' && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px,.8fr) minmax(300px,1.2fr)', gap: 12, alignItems: 'start' }}>
                <div style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}><input style={controlStyle} value={worldQuery} onChange={(event) => setWorldQuery(event.target.value)} placeholder={t("ID, тип или владелец")} /><button style={buttonStyle} onClick={() => refreshWorld().catch((reason) => setError(formatError(reason, t)))} aria-label={t("Искать")} title={t("Искать")}><Search size={16} /></button></div>
                    <div style={{ maxHeight: 380, overflow: 'auto', border: '1px solid rgba(255,255,255,.1)', borderRadius: 6 }}>
                        {worldObjects.map((object) => <button key={`${object.collection}:${object.id}`} onClick={() => { setSelectedWorldObject(object); setWorldCollection(object.collection); setWorldKind(object.kind); setWorldX(String(object.x)); setWorldY(String(object.y)); setWorldOwner(object.ownerId); }} style={{ width: '100%', padding: 9, textAlign: 'left', color: '#e8edf0', border: 0, borderBottom: '1px solid rgba(255,255,255,.06)', background: selectedWorldObject?.id === object.id ? 'rgba(53,115,101,.36)' : 'transparent', cursor: 'pointer' }}><strong>{object.collection} · {object.kind}</strong><span style={{ display: 'block', color: '#95a3ab', fontSize: 11 }}>ID {object.id} · {object.x}, {object.y} {" " + t("· владелец") + " "}{object.ownerId || t("нет")}</span></button>)}
                        {!worldObjects.length && <p style={{ padding: 12, color: '#95a3ab', fontSize: 13 }}>{t("Объекты не найдены")}</p>}
                    </div>
                </div>
                <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                    <strong>{t("Создать объект")}</strong>
                    <select style={controlStyle} value={worldCollection} onChange={(event) => { const value = event.target.value as typeof worldCollection; setWorldCollection(value); setWorldKind(value === 'buildings' ? '301' : value === 'map_resources' ? 'tree' : '10000'); }}><option value="buildings">{t("Постройка игроку")}</option><option value="map_resources">{t("Ресурс / нейтральный объект")}</option><option value="dropped_items">{t("Предмет на земле")}</option></select>
                    {worldCollection === 'buildings' ? <select style={controlStyle} value={worldKind} onChange={(event) => setWorldKind(event.target.value)}>{BUILDINGS.filter((item) => item.buildable !== false || item.id === 50004 || item.id === 50005).map((item) => <option key={item.id} value={item.id}>{(language === "en" && item.englishName) || item.name} ({item.id})</option>)}</select> : worldCollection === 'map_resources' ? <select style={controlStyle} value={worldKind} onChange={(event) => setWorldKind(event.target.value)}><option value="tree">{t("Дерево")}</option><option value="oil">{t("Нефть")}</option><option value="chest">{t("Treasure-сундук")}</option><option value="quarry">{t("Каменоломня")}</option><option value="arcade">{t("Аркада")}</option></select> : <select style={controlStyle} value={worldKind} onChange={(event) => setWorldKind(event.target.value)}>{ITEMS.map((item) => <option key={item.id} value={item.id}>{(language === "en" && item.englishName) || item.name} ({item.id})</option>)}</select>}
                    <select style={controlStyle} value={worldOwner} onChange={(event) => setWorldOwner(event.target.value)}><option value="">{t("Владелец: нейтральный")}</option>{players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select>
                    {worldCollection === 'dropped_items' && <input style={controlStyle} type="number" min="1" value={worldAmount} onChange={(event) => setWorldAmount(event.target.value)} aria-label={t("Количество предметов")} />}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}><label style={{ display: 'grid', gap: 4, fontSize: 12 }}>X<input style={controlStyle} type="number" min="0" value={worldX} onChange={(event) => setWorldX(event.target.value)} /></label><label style={{ display: 'grid', gap: 4, fontSize: 12 }}>Y<input style={controlStyle} type="number" min="0" value={worldY} onChange={(event) => setWorldY(event.target.value)} /></label></div>
                    <button style={buttonStyle} disabled={busy} onClick={createWorldObject}>{t("Создать")}</button>
                    {selectedWorldObject && <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', borderTop: '1px solid rgba(255,255,255,.1)', paddingTop: 9 }}><button style={buttonStyle} disabled={busy} onClick={moveWorldObject}><Move size={15} /> {" " + t("Переместить выбранный")}</button><button style={{ ...buttonStyle, background: '#713535' }} disabled={busy} onClick={deleteWorldObject}><Trash2 size={15} /> {" " + t("Удалить")}</button></div>}
                    <small style={{ color: '#88979e' }}>{t("Показаны последние 500 объектов каждого типа.")}</small>
                </div>
            </div>}

            {section === 'chat' && <div style={{ display: 'grid', gap: 9 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px,1fr) 140px', gap: 8 }}><input style={controlStyle} value={chatQuery} onChange={(event) => setChatQuery(event.target.value)} placeholder={t("Поиск по автору и тексту")} /><select style={controlStyle} value={chatFilter} onChange={(event) => setChatFilter(event.target.value)}><option value="all">{t("Все сообщения")}</option><option value="player">{t("Игроки")}</option><option value="system">{t("Система")}</option></select></div>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8 }}><textarea style={{ ...controlStyle, height: 68, padding: 9, resize: 'vertical' }} value={systemText} onChange={(event) => setSystemText(event.target.value)} maxLength={1000} placeholder={t("Сообщение от имени системы")} /><button style={buttonStyle} disabled={busy || !systemText.trim()} onClick={sendSystem}>{t("Отправить")}</button></div>
                <div style={{ maxHeight: 380, overflow: 'auto', display: 'grid', gap: 6 }}>
                    {filteredMessages.map((message) => <article key={message.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 36px', gap: 8, padding: 9, border: '1px solid rgba(255,255,255,.09)', borderRadius: 6, background: 'rgba(255,255,255,.035)' }}><div style={{ minWidth: 0 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: message.type === 'system' ? '#a8d8ca' : '#bcc8ce', fontSize: 11 }}><strong>{message.type === 'system' ? t("Система") : message.sender}</strong><time>{message.timestamp ? new Date(message.timestamp).toLocaleString() : ''}</time></div><div style={{ marginTop: 4, color: '#e2e8eb', fontSize: 13, overflowWrap: 'anywhere' }}>{message.text}</div></div><button aria-label={t("Удалить сообщение")} title={t("Удалить сообщение")} disabled={busy} onClick={() => deleteMessage(message)} style={{ ...buttonStyle, width: 36, minHeight: 36, padding: 0, background: '#402927', borderColor: 'rgba(255,120,105,.25)' }}><Trash2 size={15} /></button></article>)}
                    {!filteredMessages.length && <div style={{ color: '#98a7af', padding: 14 }}>{t("Сообщения не найдены")}</div>}
                </div>
            </div>}

            {section === 'settings' && <form onSubmit={changePassword} style={{ display: 'grid', gap: 10, maxWidth: 460, padding: 14, border: '1px solid rgba(255,255,255,.1)', borderRadius: 6, background: 'rgba(255,255,255,.035)' }}>
                <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={17} /> {" " + t("Смена пароля админки")}</h3>
                <input style={controlStyle} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder={t("Текущий пароль")} />
                <input style={controlStyle} type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder={t("Новый пароль, минимум 8 символов")} />
                <button style={buttonStyle} disabled={busy}>{t("Сохранить и закрыть сессию")}</button>
                <p style={{ margin: 0, color: '#91a0a8', fontSize: 12 }}>{t("После смены пароля потребуется заново войти. Активные сессии админки будут отозваны.")}</p>
            </form>}
            {section === 'server' && <div style={{ display: 'grid', gap: 10, maxWidth: 520, padding: 14, border: '1px solid rgba(255,255,255,.1)', borderRadius: 6, background: 'rgba(255,255,255,.035)' }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>{t("Плановый перезапуск")}</h3>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Сообщение игрокам")}<textarea style={{ ...controlStyle, height: 70, padding: 9, resize: 'vertical' }} value={restartMessage} onChange={(event) => setRestartMessage(event.target.value)} maxLength={500} /></label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Рестарт через, минут")}<input style={controlStyle} type="number" min="1" max="60" value={restartDelay} onChange={(event) => setRestartDelay(event.target.value)} /></label>
                    <label style={{ display: 'grid', gap: 5, fontSize: 12, color: '#aebbc1' }}>{t("Предупредить заранее, минут")}<input style={controlStyle} type="number" min="0" max="60" value={restartWarning} onChange={(event) => setRestartWarning(event.target.value)} /></label>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button style={buttonStyle} disabled={busy} onClick={scheduleRestart}>{t("Запланировать")}</button><button style={{ ...buttonStyle, background: '#493a31' }} disabled={busy} onClick={cancelRestart}>{t("Отменить")}</button></div>
            </div>}
            <div style={{ borderTop: '1px solid rgba(255,255,255,.08)', paddingTop: 8, color: '#788991', fontSize: 11 }}>{t("Админ:") + " "}{playerName} · ID {userId.slice(0, 12)}</div>
        </div>
    );
}
