import React from 'react';
import { Mic, MicOff, Volume2, VolumeX, PhoneCall, PhoneOff, Power, ShieldAlert, Crown, Headphones } from 'lucide-react';
import type { ClanVoiceController } from '../../game/voice/useClanVoice';
import type { ChatTranslator } from './chatLanguage';

interface ClanVoicePanelProps {
    t: ChatTranslator;
    user: any;
    clanName?: string;
    isInClan: boolean;
    isClanLeader: boolean;
    clanMembers: any[];
    allUsers: Record<string, any>;
    clanVoice?: ClanVoiceController;
}

export const ClanVoicePanel: React.FC<ClanVoicePanelProps> = ({
    t,
    user,
    clanName,
    isInClan,
    isClanLeader,
    clanMembers,
    allUsers,
    clanVoice,
}) => {
    const [busyAction, setBusyAction] = React.useState(false);

    if (!isInClan || !clanVoice) {
        return (
            <div className="flex-grow flex items-center justify-center bg-transparent text-gray-400 p-4 text-center select-none text-sm">
                <p>{t('Вы еще не создали или не вступили в клан.')}</p>
            </div>
        );
    }

    const roomEnabled = clanVoice.room ? clanVoice.room.enabled : true;
    const leaderId = clanVoice.room?.leaderId || '';
    const mutedUids = clanVoice.room?.mutedUids || [];
    const activePeerIds = new Set(clanVoice.peers.map(p => p.userId));
    const offlineClanMembers = isClanLeader
        ? clanMembers.filter(m => {
            const uid = String(m?.uid || m?.id || '');
            return uid && uid !== user?.uid && !activePeerIds.has(uid);
        })
        : [];

    const runAction = async (fn: () => Promise<void>) => {
        if (busyAction) return;
        setBusyAction(true);
        try {
            await fn();
        } finally {
            setBusyAction(false);
        }
    };

    return (
        <div className="flex-grow flex flex-col overflow-hidden text-white select-none">
            {/* Top control bar */}
            <div className="px-3 py-2 border-b border-white/10 bg-black/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                    <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            roomEnabled
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                : 'bg-red-500/20 border-red-400/50 text-red-200'
                        }`}
                    >
                        <span className={`w-1.5 h-1.5 rounded-full ${roomEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`} />
                        {roomEnabled ? t('Включён') : t('Выключен')}
                    </span>
                    {clanName && (
                        <span className="text-xs font-semibold text-amber-300 truncate max-w-[140px]">
                            {clanName}
                        </span>
                    )}
                    <span className="text-[11px] text-gray-400">
                        {t('В эфире')}: <strong className="text-gray-200">{clanVoice.peers.length}</strong>
                    </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                    {clanVoice.joined && (
                        <>
                            <button
                                type="button"
                                disabled={busyAction || clanVoice.leaderMuted}
                                onClick={() => void runAction(() => clanVoice.toggleSelfMute())}
                                title={
                                    clanVoice.leaderMuted
                                        ? t('Вы замучены главой клана')
                                        : clanVoice.selfMuted
                                            ? t('Включить микрофон')
                                            : t('Выключить микрофон')
                                }
                                className={`h-7 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 border transition-all ${
                                    clanVoice.leaderMuted
                                        ? 'bg-red-950/60 border-red-500/50 text-red-300 cursor-not-allowed opacity-80'
                                        : clanVoice.selfMuted
                                            ? 'bg-zinc-800/80 border-white/20 text-gray-200 hover:bg-zinc-700'
                                            : 'bg-emerald-600/80 border-emerald-400/60 text-white hover:bg-emerald-500'
                                }`}
                            >
                                {clanVoice.leaderMuted || clanVoice.selfMuted ? (
                                    <MicOff className="w-3.5 h-3.5" />
                                ) : (
                                    <Mic className="w-3.5 h-3.5" />
                                )}
                                <span>
                                    {clanVoice.leaderMuted
                                        ? t('Замучен главой')
                                        : clanVoice.selfMuted
                                            ? t('Микр. выкл')
                                            : t('Микр. вкл')}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={clanVoice.toggleSpeakerAll}
                                title={clanVoice.speakerMutedAll ? t('Включить звук') : t('Отключить звук')}
                                className={`h-7 px-2 rounded-lg text-xs font-bold flex items-center gap-1 border transition-all ${
                                    clanVoice.speakerMutedAll
                                        ? 'bg-amber-900/50 border-amber-400/50 text-amber-200'
                                        : 'bg-black/40 border-white/15 text-gray-200 hover:bg-white/10'
                                }`}
                            >
                                {clanVoice.speakerMutedAll ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                            </button>

                            <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void runAction(() => clanVoice.leave())}
                                className="h-7 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 bg-red-600/80 hover:bg-red-500 border border-red-400/50 text-white transition-all"
                            >
                                <PhoneOff className="w-3.5 h-3.5" />
                                <span>{t('Выйти')}</span>
                            </button>
                        </>
                    )}

                    {!clanVoice.joined && roomEnabled && (
                        <>
                            <button
                                type="button"
                                disabled={clanVoice.joining || busyAction}
                                onClick={() => void runAction(() => clanVoice.join())}
                                className="h-7 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-white shadow-sm transition-all disabled:opacity-50"
                            >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>{clanVoice.joining ? t('Подключение...') : t('Войти в голосовой чат')}</span>
                            </button>
                            <button
                                type="button"
                                disabled={clanVoice.joining || busyAction}
                                onClick={() => void runAction(() => clanVoice.join({ listenOnly: true }))}
                                title={t('Войти без микрофона (только слушать)')}
                                className="h-7 px-2 rounded-lg text-xs font-medium flex items-center gap-1 bg-black/50 hover:bg-white/15 border border-white/20 text-gray-200 transition-all disabled:opacity-50"
                            >
                                <Headphones className="w-3.5 h-3.5" />
                                <span>{t('Слушать')}</span>
                            </button>
                        </>
                    )}

                    {isClanLeader && (
                        <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void runAction(() => clanVoice.toggleRoomEnabled(!roomEnabled))}
                            className={`h-7 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 border transition-all ${
                                roomEnabled
                                    ? 'bg-rose-900/50 hover:bg-rose-800/70 border-rose-400/50 text-rose-100'
                                    : 'bg-emerald-700/80 hover:bg-emerald-600 border-emerald-400/60 text-white'
                            }`}
                            title={roomEnabled ? t('Отключить голосовой чат для клана') : t('Включить голосовой чат для клана')}
                        >
                            <Power className="w-3.5 h-3.5" />
                            <span>{roomEnabled ? t('Выключить чат') : t('Включить чат')}</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Notices / Errors */}
            {(clanVoice.leaderMuted || clanVoice.micError || clanVoice.audioBlocked || clanVoice.error) && (
                <div className="px-3 py-1.5 bg-amber-950/60 border-b border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2 shrink-0">
                    <span className="truncate">
                        {clanVoice.leaderMuted
                            ? t('Глава клана закрыл вам микрофон. Вы можете слушать участников.')
                            : clanVoice.error || clanVoice.micError || t('Браузер заблокировал воспроизведение звука.')}
                    </span>
                    {clanVoice.audioBlocked && (
                        <button
                            type="button"
                            onClick={clanVoice.retryPlayAudio}
                            className="px-2 py-0.5 rounded bg-amber-500 text-black font-bold shrink-0 hover:bg-amber-400"
                        >
                            {t('Включить звук')}
                        </button>
                    )}
                </div>
            )}

            {/* Main body */}
            <div className="flex-grow overflow-y-auto p-2.5 space-y-2 public-chat-scrollbar">
                {!roomEnabled ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-gray-300 px-4 py-4 gap-2">
                        <ShieldAlert className="w-8 h-8 text-red-400/80" />
                        <p className="text-sm font-medium">{t('Голосовой чат клана отключён владельцем клана.')}</p>
                        {isClanLeader && (
                            <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void runAction(() => clanVoice.toggleRoomEnabled(true))}
                                className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white border border-emerald-400/60"
                            >
                                {t('Включить голосовой чат')}
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        {clanVoice.peers.length === 0 ? (
                            <div className="text-center text-gray-400 text-xs py-6 italic">
                                {t('В голосовом чате пока никого нет. Нажмите «Войти в голосовой чат», чтобы начать общение.')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {clanVoice.peers.map((peer) => {
                                    const isSelf = peer.userId === user?.uid;
                                    const isPeerLeader = Boolean(leaderId && peer.userId === leaderId);
                                    const isSpeaking = Boolean(clanVoice.speakingUids[peer.userId]) && !peer.selfMuted && !peer.leaderMuted;
                                    const isMutedLocally = Boolean(clanVoice.localMutedUids[peer.userId]);
                                    const connState = clanVoice.peerStates[peer.userId];
                                    const avatar = allUsers[peer.userId]?.avatar || allUsers[peer.userId]?.data?.avatar;

                                    return (
                                        <div
                                            key={peer.userId}
                                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-all ${
                                                isSpeaking
                                                    ? 'bg-emerald-950/50 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                                                    : 'bg-black/45 border-white/10'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className={`relative w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border ${
                                                    isSpeaking ? 'border-emerald-400 ring-2 ring-emerald-400/40' : 'border-white/20'
                                                } bg-slate-800 overflow-hidden`}>
                                                    {avatar ? (
                                                        <img src={avatar} alt={peer.userName} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <span>{(peer.userName || '?').slice(0, 1).toUpperCase()}</span>
                                                    )}
                                                </div>

                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        {isPeerLeader && (
                                                            <span title={t('Глава клана')} className="shrink-0 flex items-center">
                                                                <Crown className="w-3.5 h-3.5 text-yellow-400" />
                                                            </span>
                                                        )}
                                                        <span className={`text-xs font-bold truncate ${isSelf ? 'text-emerald-300' : 'text-white'}`}>
                                                            {peer.userName}
                                                        </span>
                                                        {isSelf && (
                                                            <span className="text-[10px] text-emerald-400/90 shrink-0">({t('Вы')})</span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-[10px]">
                                                        {peer.leaderMuted ? (
                                                            <span className="text-red-400 font-semibold">{t('Замучен главой')}</span>
                                                        ) : peer.selfMuted ? (
                                                            <span className="text-gray-400">{t('Микр. выкл')}</span>
                                                        ) : isSpeaking ? (
                                                            <span className="text-emerald-300 font-semibold">{t('Говорит...')}</span>
                                                        ) : (
                                                            <span className="text-emerald-400/80">{t('В эфире')}</span>
                                                        )}
                                                        {!isSelf && clanVoice.joined && (connState || clanVoice.relayConnected) && (
                                                            <span
                                                                className={`w-1.5 h-1.5 rounded-full ${
                                                                    connState === 'connected' || clanVoice.relayActivePeers[peer.userId] || clanVoice.relayConnected
                                                                        ? 'bg-emerald-400'
                                                                        : connState === 'failed' || connState === 'disconnected'
                                                                            ? 'bg-red-400'
                                                                            : 'bg-amber-400 animate-pulse'
                                                                }`}
                                                                title={
                                                                    connState === 'connected'
                                                                        ? 'P2P Connected'
                                                                        : clanVoice.relayConnected
                                                                            ? 'Relay Connected'
                                                                            : `WebRTC: ${connState}`
                                                                }
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                                {!isSelf && (
                                                    <button
                                                        type="button"
                                                        onClick={() => clanVoice.toggleLocalMutePeer(peer.userId)}
                                                        title={isMutedLocally ? t('Включить звук игрока у себя') : t('Приглушить игрока у себя')}
                                                        className={`p-1 rounded border transition-colors ${
                                                            isMutedLocally
                                                                ? 'bg-amber-900/50 border-amber-400/50 text-amber-200'
                                                                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/15'
                                                        }`}
                                                    >
                                                        {isMutedLocally ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                                                    </button>
                                                )}

                                                {isClanLeader && !isSelf && (
                                                    <button
                                                        type="button"
                                                        disabled={busyAction}
                                                        onClick={() => void runAction(() => clanVoice.setLeaderMute(peer.userId, !peer.leaderMuted))}
                                                        title={peer.leaderMuted ? t('Размутить игрока') : t('Замутить игрока (закрыть микрофон)')}
                                                        className={`px-2 py-1 rounded text-[11px] font-bold border transition-colors ${
                                                            peer.leaderMuted
                                                                ? 'bg-emerald-700/70 hover:bg-emerald-600 border-emerald-400/50 text-white'
                                                                : 'bg-red-800/70 hover:bg-red-700 border-red-400/50 text-red-100'
                                                        }`}
                                                    >
                                                        {peer.leaderMuted ? t('Размутить') : t('Замутить')}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {isClanLeader && offlineClanMembers.length > 0 && (
                            <div className="pt-2 border-t border-white/10">
                                <div className="text-[11px] font-semibold text-gray-400 mb-1.5">
                                    {t('Управление мутами участников клана')}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {offlineClanMembers.map((member) => {
                                        const uid = String(member?.uid || member?.id || '');
                                        const isMuted = mutedUids.includes(uid);
                                        return (
                                            <div
                                                key={uid}
                                                className="flex items-center gap-1.5 px-2 py-1 rounded bg-black/40 border border-white/10 text-[11px]"
                                            >
                                                <span className="text-gray-200 truncate max-w-[110px]">{member?.name || uid}</span>
                                                <button
                                                    type="button"
                                                    disabled={busyAction}
                                                    onClick={() => void runAction(() => clanVoice.setLeaderMute(uid, !isMuted))}
                                                    className={`px-1.5 py-0.5 rounded font-bold border ${
                                                        isMuted
                                                            ? 'bg-emerald-700/70 hover:bg-emerald-600 border-emerald-400/50 text-white'
                                                            : 'bg-red-800/60 hover:bg-red-700 border-red-400/40 text-red-100'
                                                    }`}
                                                >
                                                    {isMuted ? t('Размутить') : t('Замутить')}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};
