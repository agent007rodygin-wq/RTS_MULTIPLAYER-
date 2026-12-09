import { PrivateVoiceRecorder } from './PrivateVoiceRecorder';
import { ChatVoiceMessagePlayer } from './ChatVoiceMessagePlayer';
import { useNotificationText } from './notificationLanguage';
import { chatTranslator } from './chatLanguage';
import type { GameLanguage } from './LanguageSelector';
import { PrivateChatVideo } from './PrivateChatVideo';
import { uploadPrivateChatVideo } from '../../pocketbase';
import { Reply, Star } from 'lucide-react';
import { chatReactionButton, chatReactionImage, chatReplyButton } from './chatActionStyles';
import { ForwardChatButton } from './ForwardChatMessageModal';
import {createPrivateReactionNotifications,reconcilePrivateReactionNotifications,markPrivateReactionViewed, PRIVATE_MESSAGE_PIN} from '../../game/chat/privateReactionNotifications.js';
import {readAppearance, saveAppearance, chatSurfaceStyle} from '../../game/chat/privateChatAppearance.js';
import { getPrivateImageRefreshDelay } from '../../game/chat/privateImageClock.js';
import { createChatDraftStore } from '../../game/chat/chatDraftStore.js';
import { ChatDraftInput, ChatDraftSendButton } from './ChatDraftInput';
import { createPortal } from 'react-dom';
import React, { memo, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { CloseIcon, UserIcon, SmileyIcon } from '../../../components/IconComponents';
import type { PrivateMessage } from '../../../types';
import { CHAT_EMOJI_RENDER_ENTRIES, KOLOBOK_EMOJIS } from '../../game/chat/chatEmojis';
import { repairMojibakeCp1251Utf8 } from '../../game/utils/mojibake.js';
import { QuickChatEmojiBar, ReactionIcon, TELEGRAM_REACTIONS, splitQuickChatReactions, renderQuickChatReactions } from './ChatPanel';

export interface ShoutModalProps {
    language?: GameLanguage;
    isOpen: boolean;
    onClose: () => void;
    chatInput: string;
    playerEnergy: number;
    playerGold: number;
    coinImageUrl: string;
    onConfirmShout: () => void;
    isQueen?: boolean;
}

export interface PrivateChatModalProps {
    isOpen: boolean;
    onClose: () => void;
    activePrivateChat: string | null;
    activePrivateChatId?: string | null;
    allUsers: Record<string, any>;
    privateMessages: PrivateMessage[];
    messagesReady?: boolean;
    user: { uid: string } | null;
    playerAvatar: string | null;
    playerName: string;
    onSendVoice?: (blob: Blob, seconds: number, reply?: {id:string; text:string; senderName:string}) => Promise<boolean>;
    onSendPrivateMessage: (text: string, imagePayload?: { url: string; expiresAt: number }, replyTo?: { id: string; text: string; senderName: string }) => Promise<boolean>;
    chatMode?: 'mail' | 'private';
    onToggleChatMode?: (mode: 'mail' | 'private') => void;
    isAnonymousMessage?: boolean;
    chatFontSize?: 'small' | 'normal' | 'large' | 'xlarge';
    onToggleReaction?: (messageId: string, reactionId: string) => void;
    targetUserIsOnline?: boolean;
    onForwardMessage?: (text: string, sender: string, image?: { url: string; expiresAt: number }, coordinates?: PrivateMessage['teleportCoordinates']) => void;
    onTeleportToMessage?: (x: number, y: number) => void;
    onEditMessage?: (messageId: string, text: string) => Promise<void>;
    onDeleteMessage?: (messageId: string, scope: 'self' | 'both') => Promise<void>;
    collapsed?: boolean;
    onCollapsedChange?: (collapsed: boolean) => void;
    minimizedPosition?: {x:number; y:number};
    onMarkMessagesRead?: (ids: string[]) => Promise<void>;
}

const SHOUT_COST_ENERGY = 10;
const SHOUT_COST_GOLD = 1000;

const PRIVATE_CHAT_SIZE_KEY = 'private-chat-size';

function readPrivateChatSize(): { width: number; height: number } | null {
    try {
        const raw = JSON.parse(localStorage.getItem(PRIVATE_CHAT_SIZE_KEY) || 'null');
        const width = Number(raw?.width);
        const height = Number(raw?.height);
        if (Number.isFinite(width) && width >= 260 && Number.isFinite(height) && height >= 220) {
            return { width: Math.round(width), height: Math.round(height) };
        }
    } catch { /* optional UI preference */ }
    return null;
}

function savePrivateChatSize(size: { width: number; height: number }) {
    try {
        localStorage.setItem(PRIVATE_CHAT_SIZE_KEY, JSON.stringify({
            width: Math.round(size.width),
            height: Math.round(size.height),
        }));
    } catch { /* optional UI preference */ }
}

const FONT_SIZE_PX_MAP: Record<string, string> = {
    small: '12px',
    normal: '14px',
    large: '16px',
    xlarge: '18px',
};

// Подготовка регулярного выражения для смайликов и стикеров
const sortedEmojis = [...CHAT_EMOJI_RENDER_ENTRIES].sort((a, b) => b.code.length - a.code.length);
const emojiRegex = new RegExp(`(${sortedEmojis.map(e => e.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');

const renderMessageWithEmojis = (text: string) => {
    const safeText = repairMojibakeCp1251Utf8(String(text || ''));
    if (!safeText) return null;

    const parts = safeText.split(emojiRegex);
    return parts.map((part, index) => {
        const emoji = CHAT_EMOJI_RENDER_ENTRIES.find(e => e.code === part);
        if (emoji) {
            return (
                <img
                    key={index}
                    src={emoji.url}
                    alt={emoji.code}
                    className={`inline-block align-middle mx-0.5 object-contain ${emoji.isSticker ? 'w-9 h-9 my-0.5' : 'w-6 h-6'}`}
                    title={emoji.code}
                    loading="lazy"
                />
            );
        }
        return <span key={index}>{renderQuickChatReactions(part)}</span>;
    });
};

function formatRemainingTime(expiresAt?: number): string {
    if (!expiresAt) return '10:00';
    const leftMs = expiresAt - Date.now();
    if (leftMs <= 0) return '0:00';
    const totalSec = Math.floor(leftMs / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function compressImage(file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.8): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > maxWidth || height > maxHeight) {
                    if (width / height > maxWidth / maxHeight) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    } else {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(e.target?.result as string);
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                const isPngOrGif = file.type === 'image/png' || file.type === 'image/gif';
                let dataUrl: string;
                if (isPngOrGif && file.size < 500 * 1024) {
                    dataUrl = canvas.toDataURL('image/png');
                } else {
                    dataUrl = canvas.toDataURL('image/jpeg', quality);
                }
                resolve(dataUrl);
            };
            img.onerror = reject;
            img.src = e.target?.result as string;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

const ShoutModalComponent: React.FC<ShoutModalProps> = ({
    language = 'ru',
    isOpen,
    onClose,
    chatInput,
    playerEnergy,
    playerGold,
    coinImageUrl,
    onConfirmShout,
    isQueen = false
}) => {
    const t = chatTranslator(language);
    if (!isOpen) return null;

    return (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in" onClick={onClose}>
            <div className="w-full max-w-md bg-gradient-to-b from-gray-900 via-gray-950 to-black border-2 border-purple-500/50 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.3)] flex flex-col overflow-hidden text-white animate-scale-up" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="p-4 sm:p-5 border-b border-purple-500/30 bg-purple-950/30 flex justify-between items-center">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-xl shadow-inner">
                            📢
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-yellow-200">
                                {t("Отправь во все чаты")}
                            </h2>
                            <p className="text-[11px] text-purple-300/70">
                                {t("Глобальное объявление для всех игроков")}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-9 h-9 rounded-full bg-gray-800 hover:bg-red-600/80 border border-white/10 hover:border-red-500 flex items-center justify-center text-gray-300 hover:text-white transition-all duration-200"
                    >
                        ✕
                    </button>
                </div>

                <div className="p-5">
                    <div className="bg-purple-950/30 p-4 rounded-xl mb-4 border border-purple-500/30 shadow-inner">
                        <span className="text-[10px] text-purple-300/70 uppercase tracking-wider font-bold block mb-1">{t("Текст сообщения:")}</span>
                        <p className="text-purple-200 font-semibold break-words text-sm">{chatInput}</p>
                    </div>

                    <div className="bg-black/50 p-3 rounded-xl border border-purple-500/20 text-xs mb-5 flex flex-col items-center space-y-2">
                        {isQueen ? (
                            <div className="flex items-center space-x-1.5 font-bold text-yellow-300">
                                <span>👑</span>
                                <span>{t("Королевская привилегия: крик бесплатный")}</span>
                            </div>
                        ) : (
                            <>
                                <div className={`flex items-center space-x-1.5 font-bold ${playerEnergy < SHOUT_COST_ENERGY ? 'text-red-400' : 'text-blue-300'}`}>
                                    <span>⚡</span>
                                    <span>{t("Стоимость энергии:")} {SHOUT_COST_ENERGY}</span>
                                </div>
                                <div className={`flex items-center space-x-1.5 font-bold ${playerGold < SHOUT_COST_GOLD ? 'text-red-400' : 'text-yellow-300'}`}>
                                    <img src={coinImageUrl} className="w-4 h-4 object-contain" alt="coin" />
                                    <span>{t("Стоимость монет:")} {SHOUT_COST_GOLD.toLocaleString()}</span>
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        onClick={onConfirmShout}
                        disabled={!isQueen && (playerGold < SHOUT_COST_GOLD || playerEnergy < SHOUT_COST_ENERGY)}
                        className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black py-3 px-4 rounded-xl shadow-lg shadow-purple-900/40 border border-purple-400/40 transition-all disabled:from-gray-800 disabled:to-gray-800 disabled:border-transparent disabled:text-gray-500 disabled:cursor-not-allowed flex justify-center items-center text-sm"
                    >
                        {isQueen ? t('👑 Бесплатно (королева) • Отправить') : t('{0} энергии • {1} монет • Отправить', SHOUT_COST_ENERGY, SHOUT_COST_GOLD)}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const ShoutModal = memo(ShoutModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen || prev.language !== next.language) return false;
    if (prev.chatInput !== next.chatInput) return false;
    if (prev.playerEnergy !== next.playerEnergy) return false;
    if (prev.playerGold !== next.playerGold) return false;
    return true;
});

interface PrivateMessageRowActions {
    elements: Map<string, HTMLDivElement>;
    openDelete: (id: string, mine: boolean, rect: DOMRect) => void;
    openReactions: (id: string, rect: DOMRect) => void;
    scrollToMessage: (id?: string) => void;
    showImage: (url: string | null) => void;
    react: (id: string, reaction: string) => void;
    reply: (message: PrivateMessage) => void;
    forward?: PrivateChatModalProps['onForwardMessage'];
    teleport?: PrivateChatModalProps['onTeleportToMessage'];
    reactorName: (uid: string) => string;
}
interface PrivateMessageRowProps {
    msg: PrivateMessage;
    userId?: string;
    playerAvatar: string | null;
    playerName: string;
    isAnonymousView: boolean;
    targetName?: string;
    targetAvatar?: string;
    activeFontSize: string;
    isHighlighted: boolean;
    replyAvailable: boolean;
    isImageExpired: boolean;
    // Semantic invalidation keys: memo ignores unrelated modal activity while
    // still refreshing reactor names and live image countdowns.
    reactorNamesKey: string;
    imageTimerTick: number;
    actionsRef: React.MutableRefObject<PrivateMessageRowActions | null>;
}
const PRIVATE_CHAT_PAGE_SIZE = 40;

const isPrivateVideo = (path?: string) => Boolean(path?.startsWith('/api/basingse/private-chat-video/'));
const attachmentLabel = (path?: string) => path ? (isPrivateVideo(path) ? 'Видео' : 'Изображение') : '';

const PrivateMessageRow = memo(function PrivateMessageRow({msg, userId, playerAvatar, playerName, isAnonymousView, targetName, targetAvatar, activeFontSize, isHighlighted, replyAvailable, isImageExpired, actionsRef}: PrivateMessageRowProps) {
    const notice = useNotificationText();
    const isMine = msg.senderId === userId;
    const displayText = msg.text || (msg as any).message;
    const hasVideo = isPrivateVideo(msg.imageUrl);
    const effectiveExpiresAt = msg.imageExpiresAt || (msg.timestamp ? msg.timestamp + 600000 : 0);
    const senderName = isMine ? 'Вы' : (isAnonymousView ? 'Аноним' : (msg.senderName || targetName || 'Неизвестный'));
    const senderAvatar = isMine ? playerAvatar : (isAnonymousView ? undefined : (targetAvatar || msg.senderAvatar));
    return (
        <div
            key={msg.id}
            ref={element => {
                if (element) actionsRef.current!.elements.set(String(msg.id), element);
                else actionsRef.current!.elements.delete(String(msg.id));
            }}
            id={`private-message-${String(msg.id)}`}
            data-message-side={isMine ? 'self' : 'other'}
            className={`flex items-end gap-2 ${isMine ? 'flex-row-reverse justify-start' : 'justify-start'}`}
        >
            {/* Your avatar stays right; the conversation partner stays left. */}
            {isMine ? (
                playerAvatar ? (
                    <img src={playerAvatar} alt="avatar" loading="lazy" decoding="async" className="w-14 h-14 rounded-full object-cover border border-amber-500/40 flex-shrink-0 self-end mb-0.5 shadow-sm" />
                ) : (
                    <div className="w-14 h-14 rounded-full bg-purple-700 flex items-center justify-center border border-amber-500/40 flex-shrink-0 self-end mb-0.5 shadow-sm">
                        <span className="text-xs font-bold text-white">{playerName?.charAt(0) || '?'}</span>
                    </div>
                )
            ) : (
                isAnonymousView ? (
                    <div className="w-14 h-14 rounded-full bg-purple-950 border border-purple-500/40 flex items-center justify-center text-sm flex-shrink-0 self-end mb-0.5 shadow-inner">
                        🕵️
                    </div>
                ) : senderAvatar ? (
                    <img src={senderAvatar} alt="avatar" loading="lazy" decoding="async" className="w-14 h-14 rounded-full object-cover border border-purple-400/40 flex-shrink-0 self-end mb-0.5 shadow-sm" />
                ) : (
                    <div className="w-14 h-14 rounded-full bg-gray-800 flex items-center justify-center border border-purple-400/40 flex-shrink-0 self-end mb-0.5 shadow-sm">
                        <span className="text-xs font-bold text-amber-300">{senderName?.charAt(0) || '?'}</span>
                    </div>
                )
            )}

            <div className="flex min-w-0 items-end gap-1.5 max-w-[calc(100%_-_64px)] group/msg">
                <div
                    data-message-bubble
                    onClick={event => {
                        if ((event.target as HTMLElement).closest('button, a, img') || window.getSelection()?.toString()) return;
                        event.stopPropagation();
                        actionsRef.current!.openDelete(String(msg.id), isMine, event.currentTarget.getBoundingClientRect());
                    }}
                    style={{ fontSize: activeFontSize }}
                    className={`relative min-w-0 max-w-full group rounded-xl p-2.5 shadow-md transition-colors ${
                        isHighlighted ? 'ring-2 ring-purple-300/80' : ''
                    } ${
                        isMine
                            ? (isAnonymousView
                                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border border-purple-400/30'
                                : 'bg-purple-950/80 text-purple-50 border border-purple-500/30')
                            : 'bg-gray-800/90 text-gray-200 border border-purple-500/20'
                    }`}
                >
                    {msg.replyToId && (
                        <button
                            type="button"
                            onClick={() => actionsRef.current!.scrollToMessage(msg.replyToId)}
                            className="mb-1.5 min-w-0 max-w-full w-full overflow-hidden text-left border-l-2 border-purple-300/70 bg-black/15 rounded-r-lg px-2 py-1 hover:bg-black/25 transition-colors"
                            title="Перейти к исходному сообщению"
                        >
                            <span className="block text-[11px] font-semibold text-purple-200 truncate">{msg.replyToSenderName ? repairMojibakeCp1251Utf8(msg.replyToSenderName) : 'Ответ на сообщение'}</span>
                            <span className="block text-xs text-white/75 truncate">{replyAvailable ? repairMojibakeCp1251Utf8(msg.replyToText || '') : 'Сообщение недоступно'}</span>
                        </button>
                    )}

                    {!isMine && (
                        <p
                            style={{ fontSize: `max(11px, calc(${activeFontSize} - 2px))` }}
                            className={`mb-1 font-bold ${isAnonymousView ? 'text-purple-300' : 'text-amber-300'}`}
                        >
                            {senderName}
                        </p>
                    )}

                    {/* Текст сообщения с поддержкой смайликов и стикеров */}
                    {msg.voiceUrl && <ChatVoiceMessagePlayer key={msg.voiceUrl} url={msg.voiceUrl} duration={msg.voiceDuration}
                        expiresAt={msg.voiceExpiresAt} t={notice} />}
                    {displayText && !msg.voiceUrl && (
                        <div style={{ fontSize: activeFontSize, lineHeight: 1.4, overflowWrap: 'anywhere' }} className="break-words font-medium">
                            {renderMessageWithEmojis(displayText)}
                        </div>
                    )}

                    {msg.teleportCoordinates && actionsRef.current?.teleport && (
                        <button type="button" className="mt-1 rounded px-2 py-1 text-xs font-bold text-green-300 hover:underline"
                            onClick={() => actionsRef.current?.teleport?.(msg.teleportCoordinates!.x, msg.teleportCoordinates!.y)}>
                            📍 ТУТ
                        </button>
                    )}

                    {/* Временная картинка (хранится 10 минут) */}
                    {msg.imageUrl && (
                        <div className="mt-1.5">
                            {isImageExpired ? (
                                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-gray-400 italic">
                                    <span>⌛</span>
                                    <span>{notice(hasVideo ? 'Срок хранения видео истёк' : 'Изображение удалено (срок 10 мин истек)')}</span>
                                </div>
                            ) : hasVideo ? (
                                <div>
                                    <PrivateChatVideo key={msg.imageUrl} path={msg.imageUrl} />
                                    <span className="text-[10px] text-amber-300">⏳ {formatRemainingTime(effectiveExpiresAt)}</span>
                                </div>
                            ) : (
                                <div
                                    onClick={() => actionsRef.current!.showImage(msg.imageUrl || null)}
                                    className="relative group rounded-lg overflow-hidden border border-white/20 bg-black/40 cursor-pointer shadow-md inline-block max-w-full"
                                    title="Нажмите для просмотра в полном размере"
                                >
                                    <img
                                        src={msg.imageUrl}
                                        alt="Изображение"
                                        loading="lazy"
                                        decoding="async"
                                        className="max-h-56 max-w-full rounded-lg object-contain block hover:scale-[1.02] transition-transform duration-200"
                                        onError={(e) => {
                                            const parent = (e.target as HTMLElement).parentElement;
                                            if (parent) {
                                                parent.innerHTML = '<div class="p-2 text-[11px] text-gray-400 italic flex items-center gap-1"><span>⌛</span><span>Изображение удалено с сервера</span></div>';
                                            }
                                        }}
                                    />
                                    <div className="absolute bottom-1 right-1 bg-black/75 backdrop-blur-sm text-[10px] px-2 py-0.5 rounded-md text-amber-300 font-mono font-bold flex items-center gap-1 shadow pointer-events-none">
                                        <span>⏳</span>
                                        <span>{formatRemainingTime(effectiveExpiresAt)}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {/* Реакции в стиле Telegram (или смайлик добавления реакции, если реакций нет) */}
                        {msg.reactions && Object.keys(msg.reactions).some(id => id !== PRIVATE_MESSAGE_PIN) ? (
                            <div className="flex flex-wrap items-center gap-1">
                                {Object.entries(msg.reactions).map(([rId, uids]) => {
                                    if (!Array.isArray(uids) || uids.length === 0) return null;
                                    const rDef = TELEGRAM_REACTIONS.find(r => r.id === rId);
                                    if (!rDef) return null;
                                    const hasReacted = Boolean(userId && uids.includes(userId));
                                    const reactorNames = uids
                                        .map(uid => actionsRef.current!.reactorName(uid))
                                        .slice(0, 5)
                                        .join(', ') + (uids.length > 5 ? ` и еще ${uids.length - 5}` : '');

                                    return (
                                        <button
                                            key={rId}
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                actionsRef.current!.react(String(msg.id), rId);
                                            }}
                                            title={`${rDef.label}: ${reactorNames}`}
                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-bold transition-all transform active:scale-95 border ${
                                                hasReacted
                                                    ? 'bg-purple-900/50 border-purple-400 text-purple-200 shadow-[0_0_10px_rgba(168,85,247,0.35)] ring-1 ring-purple-400/50'
                                                    : 'bg-black/60 border-white/10 hover:border-purple-400/40 text-gray-300 hover:text-white hover:bg-white/10'
                                            }`}
                                        >
                                            <ReactionIcon reaction={rDef} label={rDef.label} className="w-5 h-5 object-contain inline-block pointer-events-none" />
                                            <span className="text-[10px] font-extrabold">{uids.length}</span>
                                        </button>
                                    );
                                })}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        actionsRef.current!.openReactions(String(msg.id), e.currentTarget.getBoundingClientRect());
                                    }}
                                    className="w-4 h-4 rounded-full bg-black/40 hover:bg-white/10 border border-white/15 flex items-center justify-center text-[10px] text-gray-400 hover:text-white transition-all"
                                    data-private-reaction-trigger
                                    title="Добавить реакцию"
                                >
                                    +
                                </button>
                            </div>
                        ) : (
                            <span />
                        )}

                        {/* Время и статус прочтения (без лишнего счетчика лайков!) */}
                        <div className="flex items-center gap-1 ml-auto shrink-0">
                            <button
                                type="button"
                                aria-pressed={Boolean(msg.reactions?.[PRIVATE_MESSAGE_PIN]?.length)}
                                aria-label={notice("Закрепить или открепить сообщение")}
                                title={notice("Закрепить или открепить сообщение")}
                                onClick={() => actionsRef.current!.react(String(msg.id), PRIVATE_MESSAGE_PIN)}
                                className={chatReplyButton}
                            >
                                <Star size={13} aria-hidden="true" className={msg.reactions?.[PRIVATE_MESSAGE_PIN]?.length ? 'fill-amber-400 text-amber-400' : ''} />
                            </button>
                            <div
                                style={{ fontSize: `max(10px, calc(${activeFontSize} - 3px))` }}
                                className={isMine ? 'text-purple-200/80 text-right' : 'text-gray-400 text-right'}
                            >
                                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            {isMine && (
                                <span
                                    title={msg.read ? 'Прочитано' : 'Отправлено'}
                                    aria-label={msg.read ? 'Прочитано' : 'Отправлено'}
                                    className={`font-semibold tracking-[-0.18em] ${msg.read ? 'inline-flex px-0.5 text-[14px] text-[#f3e8ff]' : 'text-[13px] text-amber-300/50'}`}
                                >
                                    {msg.read ? <svg data-read-receipt width="20" height="14" viewBox="0 0 24 14" fill="none" style={{filter:'drop-shadow(0 0 3px #c084fc)'}} aria-hidden="true"><path d="M2 7l4 4L14 3M10 7l4 4L22 3" stroke="#6d28d9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><path d="M2 7l4 4L14 3M10 7l4 4L22 3" stroke="#f3e8ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg> : '✓'}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
                <div className="flex shrink-0 flex-col items-center gap-1" data-message-actions>
                    {!msg.voiceUrl && (displayText?.trim() || msg.teleportCoordinates || (msg.imageUrl && !hasVideo && !isImageExpired)) && (
                        <ForwardChatButton onClick={() => actionsRef.current?.forward?.(displayText || '',
                            isAnonymousView ? 'Аноним' : isMine ? playerName : senderName,
                            msg.imageUrl && !hasVideo && !isImageExpired && effectiveExpiresAt ? { url: msg.imageUrl, expiresAt: effectiveExpiresAt } : undefined, msg.teleportCoordinates)} />
                    )}
                    <button
                        type="button"
                        onClick={event => {
                            event.stopPropagation();
                            actionsRef.current!.openReactions(String(msg.id), event.currentTarget.getBoundingClientRect());
                        }}
                        title="Добавить реакцию"
                        data-private-reaction-trigger
                        aria-label="Добавить реакцию"
                        className={chatReactionButton}
                    >
                        <img src="/Chat/icons/smiley.webp" alt="" className={chatReactionImage} />
                    </button>
                    <button
                        type="button"
                        onClick={() => actionsRef.current!.reply(msg)}
                        title="Ответить на сообщение"
                        aria-label="Ответить на сообщение"
                        className={chatReplyButton}
                    >
                        <Reply size={13} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>
    );
});

const PrivateChatModalComponent: React.FC<PrivateChatModalProps> = ({
    isOpen,
    onClose,
    activePrivateChat,
    activePrivateChatId,
    allUsers,
    privateMessages,
    messagesReady = false,
    user,
    playerAvatar,
    playerName,
    onSendPrivateMessage, onSendVoice,
    chatMode = 'mail',
    onToggleChatMode,
    isAnonymousMessage = false,
    chatFontSize = 'normal',
    onToggleReaction,
    onDeleteMessage,
    onEditMessage,
    onForwardMessage,
    onTeleportToMessage,
    targetUserIsOnline = false,
    collapsed: controlledCollapsed, onCollapsedChange, minimizedPosition, onMarkMessagesRead
}) => {
    const [privateDraftStore] = useState(() => createChatDraftStore());
    const setPrivateMessageText = privateDraftStore.set;
    const notice = useNotificationText();
    const [isSending, setIsSending] = useState(false);
    const sendInFlightRef = useRef(false);
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);
    const conversationKey = `${user?.uid || ''}:${activePrivateChat || ''}:${chatMode}:${isAnonymousMessage}:${activePrivateChat === 'anonymous' ? activePrivateChatId || '' : ''}`;
    const sendContextRef = useRef({ key: conversationKey, open: isOpen });
    sendContextRef.current = { key: conversationKey, open: isOpen };
    const [composerFocused, setComposerFocused] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [reactionPosition, setReactionPosition] = useState({x: 12, y: 12});
    const [activeReactionPickerMsgId, setActiveReactionPickerMsgId] = useState<string | null>(null);
    const [localCollapsed, setLocalCollapsed] = useState(false);
    const isCollapsed = controlledCollapsed ?? localCollapsed;
    const setIsCollapsed = (value: boolean | ((previous:boolean)=>boolean)) => {
        const next = typeof value === 'function' ? value(isCollapsed) : value;
        if (onCollapsedChange) onCollapsedChange(next); else setLocalCollapsed(next);
    };
    const [appearance,setAppearance] = useState(()=>readAppearance(conversationKey));
    const [appearancePanel,setAppearancePanel] = useState<'opacity'|'blur'|null>(null);
    const appearancePanelRef=useRef<HTMLDivElement>(null);
    const deleteMenuRef=useRef<HTMLDivElement>(null);
    const ignoreDeleteOpenRef=useRef(false);
    useLayoutEffect(()=>{setAppearance(readAppearance(conversationKey));setAppearancePanel(null);},[conversationKey]);
    const changeAppearance = (key:'opacity'|'blur',value:number) => {
        const next={...appearance,[key]:value};setAppearance(next);saveAppearance(conversationKey,next);
    };
    useEffect(()=>{if(isCollapsed)setAppearancePanel(null);},[isCollapsed]);
    const dialogRef = useRef<HTMLDivElement>(null);
    const [dialogSize, setDialogSize] = useState<{ width: number; height: number } | null>(() => readPrivateChatSize());
    const resizeCleanupRef = useRef<(() => void) | null>(null);
    useEffect(() => () => resizeCleanupRef.current?.(), []);
    useEffect(() => { if (isCollapsed) resizeCleanupRef.current?.(); }, [isCollapsed]);
    const beginResize = (event: React.PointerEvent<HTMLButtonElement>) => {
        if (isCollapsed || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        resizeCleanupRef.current?.();
        const dialog = dialogRef.current;
        if (!dialog) return;
        const box = dialog.getBoundingClientRect();
        const viewport = window.visualViewport;
        const viewportWidth = viewport?.width || window.innerWidth;
        const viewportHeight = viewport?.height || window.innerHeight;
        const minX = viewport?.offsetLeft || 0;
        const minY = viewport?.offsetTop || 0;
        const startX = event.clientX;
        const startY = event.clientY;
        const startLeft = Math.max(minX + 8, box.left);
        const startTop = box.top;
        const startBottom = box.bottom;
        const maxWidth = Math.max(280, minX + viewportWidth - startLeft - 8);
        const minWidth = Math.min(300, maxWidth);
        const maxHeight = Math.max(220, startBottom - (minY + 8));
        const minHeight = Math.min(260, maxHeight);
        let latestSize = { width: Math.round(box.width), height: Math.round(box.height) };

        const move = (moveEvent: PointerEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            const nextWidth = Math.round(Math.max(minWidth, Math.min(maxWidth, box.width + dx)));
            const nextTop = Math.round(Math.max(minY + 8, Math.min(startBottom - minHeight, startTop + dy)));
            const nextHeight = Math.round(Math.max(minHeight, startBottom - nextTop));
            latestSize = { width: nextWidth, height: nextHeight };
            setDialogSize(latestSize);
            setExpandedPosition({ x: Math.round(startLeft), y: nextTop });
        };

        const finish = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', finish);
            resizeCleanupRef.current = null;
            savePrivateChatSize(latestSize);
        };

        resizeCleanupRef.current = finish;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
    };
    const [expandedPosition,setExpandedPosition] = useState<{x:number;y:number}|null>(null);
    const [compactPosition,setCompactPosition] = useState<{x:number;y:number}|null>(null);
    const windowPosition=isCollapsed?compactPosition:expandedPosition;
    const setWindowPosition=isCollapsed?setCompactPosition:setExpandedPosition;
    const headerMovedRef=useRef(false);
    const dragRef = useRef<{
        id: number;
        startX: number;
        startY: number;
        rect: DOMRect;
        position: {x: number; y: number};
        frame: number | null;
    } | null>(null);
    const clearDrag = () => {
        const drag = dragRef.current;
        if (!drag) return;
        if (drag.frame !== null) cancelAnimationFrame(drag.frame);
        dragRef.current = null;
        const dialog = dialogRef.current;
        if (dialog) {
            dialog.style.transform = '';
            dialog.style.willChange = '';
        }
    };
    useLayoutEffect(() => clearDrag, [isOpen, isCollapsed, conversationKey]);

    const finishDrag = (pointerId: number) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== pointerId) return;
        const dialog = dialogRef.current;
        if (headerMovedRef.current && dialog) {
            const {x, y} = drag.position;
            dialog.style.left = `${x}px`;
            dialog.style.top = `${y}px`;
            setWindowPosition(drag.position);
        }
        clearDrag();
    };
    const [deleteMenu, setDeleteMenu] = useState<string | null>(null);
    const [deleteMenuPosition, setDeleteMenuPosition] = useState({x: 12, y: 12});
    const [deleting, setDeleting] = useState(false);
    const deleteInFlightRef = useRef(false);
    const [deleteError, setDeleteError] = useState('');
    const [editText, setEditText] = useState<string | null>(null);
    const menuMessage = deleteMenu ? privateMessages.find(message => String(message.id) === deleteMenu) : undefined;
    const saveEdit = async () => {
        const text = editText?.trim();
        if (!deleteMenu || !onEditMessage || !text || deleteInFlightRef.current) return;
        const context = conversationKey;
        deleteInFlightRef.current = true;
        setDeleting(true);
        setDeleteError('');
        try {
            await onEditMessage(deleteMenu, text);
            if (mountedRef.current && sendContextRef.current.key === context) setDeleteMenu(null);
        } catch {
            if (mountedRef.current && sendContextRef.current.key === context) setDeleteError('Не удалось изменить сообщение. Попробуй ещё раз.');
        } finally {
            deleteInFlightRef.current = false;
            if (mountedRef.current) setDeleting(false);
        }
    };
    useLayoutEffect(() => {
        if (!isOpen || !dialogRef.current) return;
        const clamp = () => {
            const rect = dialogRef.current?.getBoundingClientRect();
            if (!rect) return;
            const viewport = window.visualViewport;
            const width = viewport?.width || window.innerWidth;
            const height = viewport?.height || window.innerHeight;
            const minX = viewport?.offsetLeft || 0, minY = viewport?.offsetTop || 0;
            setWindowPosition(previous => {
                const x = Math.max(minX + 8, Math.min(previous?.x ?? (isCollapsed ? (width - rect.width) / 2 : (width - rect.width) / 2), minX + width - rect.width - 8));
                const y = Math.max(minY + 8, Math.min(previous?.y ?? (isCollapsed ? height - rect.height - 32 - (minimizedPosition ? Math.max(0, window.innerHeight - 88 - minimizedPosition.y) : 0) : (height - rect.height) / 2), minY + height - rect.height - 8));
                return previous?.x === x && previous?.y === y ? previous : {x, y};
            });
        };
        clamp();
        const observer = new ResizeObserver(clamp);
        observer.observe(dialogRef.current);
        window.addEventListener('resize', clamp);
        window.visualViewport?.addEventListener('resize', clamp);
        window.visualViewport?.addEventListener('scroll', clamp);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', clamp);
            window.visualViewport?.removeEventListener('resize', clamp);
            window.visualViewport?.removeEventListener('scroll', clamp);
        };
    }, [isOpen, isCollapsed]);
    useEffect(() => { setDeleteMenu(null); setActiveReactionPickerMsgId(null); setDeleteError(''); }, [conversationKey, isOpen, isCollapsed]);
    // Capture closes menus even when a map/chat element stops bubbling clicks.
    useEffect(()=>{
        const outside=(event:Event)=>{
            if(event.type==='pointerdown')ignoreDeleteOpenRef.current=false;
            const target=event.target as Node|null;
            if(!target)return;
            if(deleteMenu&&!deleteMenuRef.current?.contains(target)){
                ignoreDeleteOpenRef.current=true;setDeleteMenu(null);
            }
            if (event.type === 'click' && activeReactionPickerMsgId &&
                !(target as Element).closest?.('[data-private-reaction-trigger], [data-private-reaction-picker]')) {
                ignoreDeleteOpenRef.current = true;
                setActiveReactionPickerMsgId(null);
            }
            if(appearancePanel&&!appearancePanelRef.current?.contains(target)&&
               !(event.target as Element)?.closest?.('[data-private-appearance-toggle]'))setAppearancePanel(null);
        };
        document.addEventListener('pointerdown',outside,true);
        document.addEventListener('click',outside,true);
        return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('click',outside,true);};
    },[deleteMenu,appearancePanel,activeReactionPickerMsgId]);
    const deleteMessage = async (scope: 'self' | 'both') => {
        if (!deleteMenu || !onDeleteMessage || deleteInFlightRef.current) return;
        const id = deleteMenu, context = conversationKey;
        deleteInFlightRef.current = true;
        setDeleting(true); setDeleteError('');
        try {
            await onDeleteMessage(id, scope);
            if (mountedRef.current && sendContextRef.current.key === context) {
                setDeleteMenu(null);
                setReplyingTo(previous => String(previous?.id) === id ? null : previous);
            }
        } catch (error) {
            if (mountedRef.current && sendContextRef.current.key === context) setDeleteError('Не удалось удалить сообщение. Попробуй ещё раз.');
        } finally {
            deleteInFlightRef.current = false;
            if (mountedRef.current) setDeleting(false);
        }
    };
    const [replyingTo, setReplyingTo] = useState<PrivateMessage | null>(null);
    const [showScrollToBottom, setShowScrollToBottom] = useState(false);
    const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

    const [attachedMedia, setAttachedMedia] = useState<({ type: 'image'; dataUrl: string } | { type: 'video'; file: File }) & { name: string } | null>(null);
    const uploadedVideoRef = useRef<{ file: File; recipient: string; upload: { url: string; expiresAt: number } } | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [lightboxImage, setLightboxImage] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const firstHistoryPositionRef = useRef<string | null>(null);
    const messagesContentRef = useRef<HTMLDivElement>(null);
    const lastScrollContainerRef = useRef<HTMLDivElement | null>(null);
    const savedReadPositionRef = useRef<{key: string; top: number} | null>(null);
    const messageElementsRef = useRef(new Map<string, HTMLDivElement>());
    const isNearBottomRef = useRef(true);

    useEffect(() => {
        setPrivateMessageText('');
        setAttachedMedia(null);
        setReplyingTo(null);
    }, [conversationKey]);

    const [imageExpiryTick, setImageExpiryTick] = useState(0);
    useLayoutEffect(() => {
        if (controlledCollapsed === undefined) setLocalCollapsed(false);
        setReplyingTo(null);
        isNearBottomRef.current = true;
    }, [isOpen, conversationKey]);

    // Закрытие просмотрщика или пикера по Escape
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (deleteMenu) {
                    setDeleteMenu(null);
                } else if (appearancePanel) {
                    setAppearancePanel(null);
                } else if (lightboxImage) {
                    setLightboxImage(null);
                } else if (showEmojiPicker) {
                    setShowEmojiPicker(false);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxImage, showEmojiPicker, deleteMenu, appearancePanel]);

    const activeFontSize = FONT_SIZE_PX_MAP[chatFontSize] || '14px';

    const isAnonymousView = chatMode === 'private' || isAnonymousMessage || activePrivateChat === 'anonymous' || Boolean(activePrivateChatId?.endsWith('_anon'));
    const targetUser = (activePrivateChat ? allUsers[activePrivateChat] : undefined) || Object.values(allUsers).find(u => u.uid === activePrivateChat);

    const isRecipientOfAnon = activePrivateChat === 'anonymous' || privateMessages.some(m => 
        (m.messageType === 'private' || Boolean(m.chatId?.endsWith('_anon'))) && 
        m.senderId !== user?.uid && 
        (m.senderId === activePrivateChat || (m.receiverId === user?.uid && (m.chatId === activePrivateChatId || !activePrivateChatId)))
    );

    const relevantMessages = privateMessages.filter(m => {
        const mTarget = m.receiverId || (m as any).recipientId;
        const isPair = (m.senderId === user?.uid && mTarget === activePrivateChat) || 
                       (m.senderId === activePrivateChat && (mTarget === user?.uid || mTarget === undefined));
        
        if (isAnonymousView) {
            const isAnonMsg = m.messageType === 'private' || Boolean(m.chatId?.endsWith('_anon'));
            if (!isAnonMsg) return false;
            if (activePrivateChatId?.endsWith('_anon')) {
                return m.chatId === activePrivateChatId;
            }
            return isPair;
        } else {
            const isMail = !m.messageType || m.messageType === 'mail';
            return isPair && isMail && (!m.chatId || !m.chatId.endsWith('_anon'));
        }
    });

    const displayedMessages = relevantMessages;
    const [historyWindow, setHistoryWindow] = useState({key: '', count: PRIVATE_CHAT_PAGE_SIZE});
    const historyCount = historyWindow.key === conversationKey ? historyWindow.count : PRIVATE_CHAT_PAGE_SIZE;
    const firstRenderedIndex = Math.max(0, displayedMessages.length - historyCount);
    const renderedMessages = displayedMessages.slice(firstRenderedIndex);
    const pendingHistoryScroll = useRef<{key: string; id?: string; top?: number; height?: number} | null>(null);
    const pinnedMessages = displayedMessages.filter(message => message.reactions?.[PRIVATE_MESSAGE_PIN]?.length);
    const [activePin, setActivePin] = useState<string | null>(null);
    useEffect(() => setActivePin(null), [conversationKey]);
    const visiblePinIndex = Math.max(0, pinnedMessages.findIndex(message => String(message.id) === activePin));
    const visiblePin = pinnedMessages[visiblePinIndex];
    const reactionConversationKey=`${conversationKey}:${isAnonymousView?activePrivateChatId||'':''}`;
    const reactionTrackerRef=useRef<{key:string;state:any;serialized:string}|null>(null);
    const [pendingReactionIds,setPendingReactionIds]=useState<string[]>([]);
    const persistReactionState=(state:any)=>{
        const serialized=JSON.stringify(state);
        const previous=reactionTrackerRef.current;
        reactionTrackerRef.current={key:reactionConversationKey,state,serialized};
        if(previous?.key!==reactionConversationKey||previous.serialized!==serialized){
            try{localStorage.setItem(`private-reaction-notices:${reactionConversationKey}`,serialized);}catch{/* Local preferences may be unavailable. */}
        }
        setPendingReactionIds(previousIds=>previousIds.length===state.pendingIds.length&&previousIds.every((id,index)=>id===state.pendingIds[index])?previousIds:state.pendingIds);
    };
    useLayoutEffect(()=>{
        let current=reactionTrackerRef.current;
        if(current?.key!==reactionConversationKey){
            let saved;try{saved=JSON.parse(localStorage.getItem(`private-reaction-notices:${reactionConversationKey}`)||'null');}catch{}
            const state=createPrivateReactionNotifications(saved);
            current={key:reactionConversationKey,state,serialized:JSON.stringify(state)};
            reactionTrackerRef.current=current;
        }
        persistReactionState(reconcilePrivateReactionNotifications(current.state,relevantMessages,user?.uid,{fullSnapshot:messagesReady}));
    },[reactionConversationKey,privateMessages,messagesReady]);

    const messageRenderTime = Date.now();
    const reactionMessage = displayedMessages.find(message => String(message.id) === activeReactionPickerMsgId);
    const visibleMessageIds = new Set(displayedMessages.map(message => String(message.id)));
    useEffect(() => {
        if (!isOpen || isCollapsed) return;
        const expirations = renderedMessages.filter(message => message.imageUrl).map(message =>
            message.imageExpiresAt || (message.timestamp ? message.timestamp + 600000 : 0));
        const delay = getPrivateImageRefreshDelay(expirations, messageRenderTime, Date.now());
        if (delay === null) return;
        const timer = window.setTimeout(() => setImageExpiryTick(value => value + 1), delay);
        return () => window.clearTimeout(timer);
    }, [isOpen, isCollapsed, privateMessages, conversationKey, imageExpiryTick, historyCount]);

    useEffect(() => {
        setReplyingTo(previous => previous && !privateMessages.some(message => String(message.id) === String(previous.id)) ? null : previous);
    }, [privateMessages]);
    const unreadMessages = displayedMessages.filter(message =>
        (message.receiverId || message.recipientId) === user?.uid && message.senderId !== user?.uid && !message.read
    );
    const unreadInConversation = unreadMessages.length;
    const firstUnread = unreadMessages[0];
    const pendingReadIdsRef = useRef(new Set<string>());
    const failedReadsRef = useRef(new Map<string, { attempts: number; retryAt: number }>());
    const readRetryTimerRef = useRef<number | null>(null);
    const readSessionRef = useRef(0);
    const [readRetryRevision, setReadRetryRevision] = useState(0);
    useEffect(() => {
        const failed = failedReadsRef.current;
        return () => {
            readSessionRef.current++;
            failed.clear();
            if (readRetryTimerRef.current !== null) {
                window.clearTimeout(readRetryTimerRef.current);
                readRetryTimerRef.current = null;
            }
        };
    }, [isOpen, isCollapsed, conversationKey]);
    useEffect(() => {
        const root = messagesContainerRef.current;
        if (!isOpen || isCollapsed || !onMarkMessagesRead || !root) return;

        const observed = new Map<Element, string>();
        for (const message of renderedMessages) {
            if ((message.receiverId || message.recipientId) !== user?.uid || message.senderId === user?.uid || message.read) continue;
            const id = String(message.id);
            const row = messageElementsRef.current.get(id);
            if (row) observed.set(row, id);
        }
        if (!observed.size) return;

        const visible = new Set<string>();
        const pending = pendingReadIdsRef.current;
        const session = readSessionRef.current;
        const scheduleRetry = (retryAt: number) => {
            if (!Number.isFinite(retryAt) || readRetryTimerRef.current !== null) return;
            readRetryTimerRef.current = window.setTimeout(() => {
                readRetryTimerRef.current = null;
                setReadRetryRevision(revision => revision + 1);
            }, Math.max(0, retryAt - Date.now()));
        };
        const acknowledgeVisible = () => {
            if (document.hidden) return;
            const now = Date.now();
            const failed = failedReadsRef.current;
            const ids = [...visible].filter(id => {
                const retry = failed.get(id);
                return !pending.has(id) && (!retry || (retry.attempts < 3 && now >= retry.retryAt));
            });
            if (!ids.length) {
                let soonest = Infinity;
                for (const id of visible) {
                    const retry = failed.get(id);
                    if (!pending.has(id) && retry && retry.attempts < 3) soonest = Math.min(soonest, retry.retryAt);
                }
                scheduleRetry(soonest);
                return;
            }
            ids.forEach(id => pending.add(id));
            void onMarkMessagesRead(ids).then(() => {
                ids.forEach(id => {
                    visible.delete(id);
                    if (readSessionRef.current === session) failed.delete(id);
                });
            }).catch(() => {
                if (readSessionRef.current !== session) return;
                const retryAt = Date.now() + 3000;
                for (const id of ids) {
                    failed.set(id, { attempts: (failed.get(id)?.attempts ?? 0) + 1, retryAt });
                }
                if (ids.some(id => (failed.get(id)?.attempts ?? 0) < 3)) scheduleRetry(retryAt);
            }).finally(() => {
                ids.forEach(id => pending.delete(id));
            });
        };
        const recordVisibility = (entries: IntersectionObserverEntry[]) => {
            for (const entry of entries) {
                const id = observed.get(entry.target);
                if (!id) continue;
                if (entry.isIntersecting && entry.intersectionRatio > 0) visible.add(id);
                else visible.delete(id);
            }
        };
        const observer = new IntersectionObserver(entries => {
            recordVisibility(entries);
            acknowledgeVisible();
        }, { root });
        for (const row of observed.keys()) observer.observe(row);
        const onVisibilityChange = () => {
            recordVisibility(observer.takeRecords());
            acknowledgeVisible();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            observer.disconnect();
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [isOpen, isCollapsed, conversationKey, privateMessages, historyCount, onMarkMessagesRead, user?.uid, readRetryRevision]);

    const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
        isNearBottomRef.current = true;
        const container = messagesContainerRef.current;
        if (container) container.scrollTo({ top: container.scrollHeight, behavior });
        setShowScrollToBottom(false);
    };

    // Initial positioning and automatic following happen before paint, without
    // animating hundreds of old messages through the viewport on every opening.
    useLayoutEffect(() => {
        if (!isOpen || isCollapsed) { lastScrollContainerRef.current=null; return; }
        const container = messagesContainerRef.current;
        if (displayedMessages.length > 0 && firstHistoryPositionRef.current !== conversationKey) {
            firstHistoryPositionRef.current = conversationKey;
            lastScrollContainerRef.current = container;
            scrollToBottom('auto');
            return;
        }
        const remounted = container !== lastScrollContainerRef.current;
        lastScrollContainerRef.current = container;
        if (isNearBottomRef.current) scrollToBottom('auto');
        else {
            const saved = savedReadPositionRef.current;
            if (remounted && container && saved?.key === conversationKey) container.scrollTop = saved.top;
            setShowScrollToBottom(displayedMessages.length > 0);
        }
    }, [isOpen, isCollapsed, conversationKey, displayedMessages.length]);

    // Late-loading attachments can grow the history after its initial layout.
    useLayoutEffect(() => {
        const content = messagesContentRef.current;
        const container = messagesContainerRef.current;
        if (!isOpen || isCollapsed || !content || !container) return;
        const observer = new ResizeObserver(() => {
            if (isNearBottomRef.current) container.scrollTop = container.scrollHeight;
        });
        observer.observe(content);
        return () => observer.disconnect();
    }, [isOpen, isCollapsed, conversationKey]);

    const scrollToMessage = (messageId?: string) => {
        if (!messageId) return false;
        const id = String(messageId);
        const element = messageElementsRef.current.get(id);
        if (!element) {
            const index = displayedMessages.findIndex(message => String(message.id) === id);
            if (index < 0 || index >= firstRenderedIndex) return false;
            pendingHistoryScroll.current = {key: conversationKey, id};
            setHistoryWindow({key: conversationKey, count: displayedMessages.length - index + PRIVATE_CHAT_PAGE_SIZE});
            return true;
        }
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedMessageId(String(messageId));
        window.setTimeout(() => setHighlightedMessageId(current => current === String(messageId) ? null : current), 1600);
        isNearBottomRef.current=false;
        return true;
    };

    const loadOlderMessages = () => {
        const container = messagesContainerRef.current;
        if (!container || firstRenderedIndex === 0) return;
        pendingHistoryScroll.current = {key: conversationKey, top: container.scrollTop, height: container.scrollHeight};
        setHistoryWindow({key: conversationKey, count: historyCount + PRIVATE_CHAT_PAGE_SIZE});
    };

    useLayoutEffect(() => {
        const pending = pendingHistoryScroll.current;
        if (!pending) return;
        pendingHistoryScroll.current = null;
        if (pending.key !== conversationKey || !isOpen || isCollapsed) return;
        if (pending.id) {
            scrollToMessage(pending.id);
        } else if (messagesContainerRef.current && pending.height !== undefined) {
            const container = messagesContainerRef.current;
            container.scrollTop = (pending.top ?? 0) + container.scrollHeight - pending.height;
        }
    }, [historyCount, conversationKey, isOpen, isCollapsed]);

    const visitPin = (index: number) => {
        const pin = pinnedMessages[(index + pinnedMessages.length) % pinnedMessages.length];
        if (pin && scrollToMessage(String(pin.id))) setActivePin(String(pin.id));
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const video = /^(video\/(mp4|webm))$/i.test(file.type) || (!file.type && /\.(mp4|webm)$/i.test(file.name));
        if (video) {
            if (file.size > 12 * 1024 * 1024) {
                alert(notice('Видео должно быть не больше 12 МБ.'));
                return;
            }
            setAttachedMedia({ type: 'video', file, name: file.name });
            return;
        }
        if (!file.type.startsWith('image/')) {
            alert(notice('Выберите изображение или видео MP4 / WebM.'));
            return;
        }

        if (file.size > 15 * 1024 * 1024) {
            alert(notice('Файл слишком большой. Максимальный размер 15 МБ.'));
            return;
        }

        const keyAtSelection = conversationKey;
        try {
            const compressed = await compressImage(file);
            if (mountedRef.current && sendContextRef.current.open && sendContextRef.current.key === keyAtSelection) {
                setAttachedMedia({ type: 'image', dataUrl: compressed, name: file.name });
            }
        } catch (err) {
            console.error('Failed to process image:', err);
            alert(notice('Не удалось обработать изображение.'));
        }
    };

    const handleSend = async () => {
        if (sendInFlightRef.current) return;
        const submittedDraft = privateDraftStore.getSnapshot();
        const text = submittedDraft.trim();
        const mediaAtSend = attachedMedia;
        const replyAtSend = replyingTo;
        const keyAtSend = conversationKey;
        if (!text && !mediaAtSend) return;
        sendInFlightRef.current = true;
        setIsSending(true);
        setPrivateMessageText('');
        let sent = false;
        try {
            let imagePayload: { url: string; expiresAt: number } | undefined;
            if (mediaAtSend?.type === 'video' && activePrivateChat) {
                setIsUploading(true);
                const cached = uploadedVideoRef.current;
                if (cached?.file === mediaAtSend.file && cached.recipient === activePrivateChat && cached.upload.expiresAt > Date.now()) {
                    imagePayload = cached.upload;
                } else {
                    imagePayload = await uploadPrivateChatVideo(mediaAtSend.file, activePrivateChat);
                    uploadedVideoRef.current = { file: mediaAtSend.file, recipient: activePrivateChat, upload: imagePayload };
                }
            } else if (mediaAtSend?.type === 'image') {
                setIsUploading(true);
                const res = await fetch('/api/chat-image-upload', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        imageBase64: mediaAtSend.dataUrl,
                        senderId: user?.uid || 'anonymous',
                        receiverId: activePrivateChat,
                        chatId: activePrivateChatId,
                    }),
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    alert(notice(data.error || 'Ошибка загрузки изображения на сервер.'));
                    return;
                }
                imagePayload = { url: data.imageUrl, expiresAt: data.expiresAt };
            }
            // Do not route a completed upload into a newly opened conversation.
            if (!mountedRef.current || !sendContextRef.current.open || sendContextRef.current.key !== keyAtSend) return;
            sent = await onSendPrivateMessage(text, imagePayload, replyAtSend ? {
                id: String(replyAtSend.id),
                text: String(replyAtSend.text || (replyAtSend as any).message || attachmentLabel(replyAtSend.imageUrl)).slice(0, 240),
                senderName: replyAtSend.senderId === user?.uid ? 'Вы' : (replyAtSend.senderName || targetUser?.name || 'Игрок'),
            } : undefined);
            if (!sent || !mountedRef.current || sendContextRef.current.key !== keyAtSend) return;
            setAttachedMedia(current => current === mediaAtSend ? null : current);
            setReplyingTo(current => current === replyAtSend ? null : current);
            setShowEmojiPicker(false);
        } catch (error) {
            console.error('[PrivateChat] send failed', error);
            if (mountedRef.current && sendContextRef.current.key === keyAtSend) alert(notice(mediaAtSend?.type === 'video' && error instanceof Error ? error.message : 'Не удалось отправить сообщение. Текст сохранён — попробуйте ещё раз.'));
        } finally {
            sendInFlightRef.current = false;
            if (mountedRef.current && sendContextRef.current.key === keyAtSend && !sent) {
                setPrivateMessageText(current => current || submittedDraft);
            }
            if (mountedRef.current) {
                setIsUploading(false);
                setIsSending(false);
            }
        }
    };

    const rowActionsRef = useRef<PrivateMessageRowActions | null>(null);
    rowActionsRef.current = {
        elements: messageElementsRef.current,
        openDelete(id, mine, rect) {
            if(ignoreDeleteOpenRef.current){ignoreDeleteOpenRef.current=false;return;}
            setDeleteError('');
            setDeleteMenuPosition({x: Math.max(8, Math.min(mine ? rect.right - 260 : rect.left, innerWidth - 268)), y: Math.max(8, Math.min(rect.top, innerHeight - 180))});
            setEditText(null);
            setDeleteMenu(id);
        },
        openReactions(id, rect) {
            setDeleteMenu(null);
            const pickerHeight = 200;
            const targetY = rect.top - pickerHeight > 10 ? rect.top - pickerHeight : rect.bottom + 8;
            setReactionPosition({
                x: Math.max(8, Math.min(rect.left - 120, innerWidth - 368)),
                y: Math.max(8, Math.min(targetY, innerHeight - pickerHeight - 20))
            });
            setActiveReactionPickerMsgId(previous => previous === id ? null : id);
        },
        scrollToMessage,
        showImage: setLightboxImage,
        react: (id, reaction) => onToggleReaction?.(id, reaction),
        reply: setReplyingTo,
        forward: onForwardMessage,
        teleport: onTeleportToMessage,
        reactorName: uid => allUsers[uid]?.name || allUsers[uid]?.username || (uid === user?.uid ? 'Вы' : 'Игрок'),
    };

    if (!isOpen || !activePrivateChat) return null;

    return createPortal(
        <div data-private-chat-overlay style={{zIndex:isCollapsed?50:51}} className="fixed inset-0 pointer-events-none">
            <div ref={dialogRef} style={{position: 'fixed', left: windowPosition?.x ?? 12, top: windowPosition?.y ?? 12, maxWidth: isCollapsed ? 280 : 'calc(100vw - 16px)', height:isCollapsed?'auto':(dialogSize ? `min(${dialogSize.height}px, calc(100dvh - 16px))` : 'min(640px, calc(100dvh - 24px))'), width: isCollapsed ? 'min(280px,calc(100vw - 16px))' : (dialogSize ? `min(${dialogSize.width}px, calc(100vw - 16px))` : 'min(512px, calc(100vw - 24px))'), ...chatSurfaceStyle(appearance,isCollapsed),boxShadow:`0 0 30px rgba(168,85,247,${.2*appearance.opacity})`}} data-private-chat-dialog data-collapsed={isCollapsed} className={`pointer-events-auto ${isCollapsed ? 'h-auto' : ''} border-2 rounded-2xl flex flex-col overflow-hidden text-white`} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div data-private-chat-header
                    style={{touchAction:'none',cursor:isCollapsed?'pointer':'grab',backgroundColor:`rgba(46,16,70,${.7*appearance.opacity})`,borderColor:`rgba(168,85,247,${.3*appearance.opacity})`}}
                    role={isCollapsed?'button':undefined} tabIndex={isCollapsed?0:undefined}
                    onClick={event=>{if(isCollapsed&&!headerMovedRef.current&&!(event.target as HTMLElement).closest('button,input,[data-private-chat-settings]'))setIsCollapsed(false);}}
                    onKeyDown={event=>{if(isCollapsed&&event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();setIsCollapsed(false);}}}
                    onPointerDown={event => {
                        if (event.button !== 0 || (event.target as HTMLElement).closest('button,input,[data-private-chat-settings]')) return;
                        const dialog = dialogRef.current;
                        if (!dialog || dragRef.current) return;
                        headerMovedRef.current = false;
                        const rect = dialog.getBoundingClientRect();
                        setDeleteMenu(null);
                        setActiveReactionPickerMsgId(null);
                        dragRef.current = {
                            id: event.pointerId, startX: event.clientX, startY: event.clientY,
                            rect, position: {x: rect.left, y: rect.top}, frame: null,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                        event.preventDefault();
                        event.stopPropagation();
                    }}
                    onPointerMove={event => {
                        const drag = dragRef.current;
                        if (!drag || drag.id !== event.pointerId) return;
                        event.stopPropagation();
                        const dx = event.clientX - drag.startX;
                        const dy = event.clientY - drag.startY;
                        if (!headerMovedRef.current && dx * dx + dy * dy <= 16) return;
                        headerMovedRef.current = true;
                        const viewport = window.visualViewport;
                        const minX = viewport?.offsetLeft || 0;
                        const minY = viewport?.offsetTop || 0;
                        drag.position = {
                            x: Math.max(minX + 8, Math.min(drag.rect.left + dx, minX + (viewport?.width || innerWidth) - drag.rect.width - 8)),
                            y: Math.max(minY + 8, Math.min(drag.rect.top + dy, minY + (viewport?.height || innerHeight) - drag.rect.height - 8)),
                        };
                        if (drag.frame !== null) return;
                        drag.frame = requestAnimationFrame(() => {
                            drag.frame = null;
                            const dialog = dialogRef.current;
                            if (!dialog) return;
                            dialog.style.willChange = 'transform';
                            dialog.style.transform = `translate3d(${drag.position.x - drag.rect.left}px, ${drag.position.y - drag.rect.top}px, 0)`;
                        });
                    }}
                    onPointerUp={event => finishDrag(event.pointerId)}
                    onPointerCancel={event => finishDrag(event.pointerId)}
                    onLostPointerCapture={event => finishDrag(event.pointerId)}
                    className={`relative ${isCollapsed?'p-3':'p-3.5 sm:p-4'} border-b flex justify-between items-center gap-2 shrink-0`}>
                    <div className="flex items-center gap-2.5">
                        {isAnonymousView ? (
                            <div className="w-9 h-9 rounded-xl bg-purple-950/60 border border-purple-500/40 flex items-center justify-center text-xl shadow-inner">
                                🕵️
                            </div>
                        ) : targetUser?.avatar ? (
                            <img src={targetUser.avatar} alt="avatar" className="w-9 h-9 rounded-xl object-cover border border-purple-400/50" referrerPolicy="no-referrer" />
                        ) : (
                            <div className="w-9 h-9 rounded-xl bg-purple-950/60 border border-purple-500/40 flex items-center justify-center shadow-inner">
                                <UserIcon className="w-5 h-5 text-purple-300" />
                            </div>
                        )}
                        <div className="flex flex-col min-w-0">
                            <span className="text-white font-semibold tracking-[-0.01em] text-sm inline-flex items-center gap-2">
                                <span className="truncate">{isAnonymousView
                                    ? (isRecipientOfAnon ? 'Аноним' : (targetUser?.name ? `Кому: ${targetUser.name}` : 'Анонимное сообщение'))
                                    : (targetUser?.name || 'Неизвестный')}</span>
                                {!isAnonymousView && <span aria-label={targetUserIsOnline ? 'В сети' : 'Не в сети'} title={targetUserIsOnline ? 'В сети' : 'Не в сети'} className={`inline-block shrink-0 w-2 h-2 rounded-full ${targetUserIsOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'bg-gray-500'}`} />}
                                {unreadInConversation > 0 && <span data-private-unread aria-label={`${unreadInConversation} непрочитанных сообщений`} className="inline-flex shrink-0 min-w-5 h-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white shadow-[0_0_8px_rgba(239,68,68,.6)]">{unreadInConversation}</span>}
                            </span>
                            <span className="text-[10px] text-purple-300/70">
                                {isAnonymousView 
                                    ? (isRecipientOfAnon ? 'Личность отправителя скрыта' : 'Приватное сообщение (анонимно)')
                                    : (targetUser?.clanId ? 'В клане' : 'Без клана')}
                            </span>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                        {!isCollapsed && (['opacity','blur'] as const).map(panel=><button data-private-appearance-toggle key={panel} type="button" aria-label={panel==='opacity'?'Прозрачность фона чата':'Размытие фона под чатом'} aria-expanded={appearancePanel===panel} title={panel==='opacity'?'Прозрачность фона':'Размытие под окном'} onClick={()=>setAppearancePanel(previous=>previous===panel?null:panel)} className="w-8 h-8 rounded-full bg-transparent hover:bg-white/10 border border-white/10 text-purple-100 flex items-center justify-center">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4" fill={panel==='opacity'?'currentColor':'none'} fillOpacity=".4"/><path strokeLinecap="round" d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></svg>
                        </button>)}
                        <button type="button" onClick={() => setIsCollapsed(value => !value)} aria-label={isCollapsed ? 'Развернуть чат' : 'Свернуть чат'} title={isCollapsed ? 'Развернуть' : 'Свернуть'} className="w-8 h-8 rounded-full bg-purple-400/25 hover:bg-purple-300/40 border border-purple-200/60 flex items-center justify-center text-white hover:text-white transition-colors">
                            {isCollapsed ? '▢' : <span aria-hidden="true" className="block w-[17px] h-[3px] rounded-full bg-white"/>}
                        </button>
                        <button type="button" onClick={onClose} aria-label="Закрыть чат" className="w-8 h-8 rounded-full bg-gray-800 hover:bg-red-600/80 border border-white/10 hover:border-red-500 flex items-center justify-center text-gray-300 hover:text-white transition-colors">✕</button>
                        {!isCollapsed && (
                            <button
                                type="button"
                                aria-label="Изменить размер чата"
                                title="Потяните, чтобы изменить размер чата"
                                className="public-chat-resize flex items-center justify-center leading-none"
                                onPointerDown={beginResize}
                            >
                                ◢
                            </button>
                        )}
                    </div>
                    {!isCollapsed && appearancePanel && <div ref={appearancePanelRef} data-private-chat-settings style={{width:'min(245px, calc(100vw - 48px))'}} className="absolute right-2 top-full z-30 mt-1 rounded-xl border border-purple-400/50 bg-slate-950 p-3 shadow-xl" onPointerDown={event=>event.stopPropagation()}>
                        <label className="block text-xs text-purple-100">
                            {appearancePanel==='opacity'?`Прозрачность фона — ${Math.round((1-appearance.opacity)*100)}%`:`Размытие под окном — ${appearance.blur}px`}
                            <input aria-label={appearancePanel==='opacity'?'Прозрачность фона':'Размытие под окном'} type="range" min="0" max={appearancePanel==='opacity'?100:16} step="1" value={appearancePanel==='opacity'?Math.round((1-appearance.opacity)*100):appearance.blur} onChange={event=>changeAppearance(appearancePanel,appearancePanel==='opacity'?1-Number(event.target.value)/100:Number(event.target.value))} className="mt-2 w-full accent-purple-400"/>
                        </label>
                    </div>}
                </div>

                {/* Messages Body */}
                {!isCollapsed && (
                    <div className="relative flex-1 min-h-0 flex flex-col">
                        {visiblePin && (
                            <div className="flex shrink-0 items-center gap-2 border-b border-purple-400/30 bg-purple-950/90 px-3 py-1.5">
                                <Star size={16} className="shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
                                <button type="button" onClick={() => visitPin(visiblePinIndex)} className="min-w-0 flex-1 text-left">
                                    <span className="block text-xs font-bold text-amber-300">{notice("Закреплённые сообщения")} · {visiblePinIndex + 1}/{pinnedMessages.length}</span>
                                    <span className="block truncate text-sm text-purple-100">{visiblePin.text || notice(attachmentLabel(visiblePin.imageUrl) || "Сообщение")}</span>
                                </button>
                                {pinnedMessages.length > 1 && <>
                                    <button type="button" className={chatReplyButton} onClick={() => visitPin(visiblePinIndex - 1)} aria-label={notice("Предыдущее закреплённое сообщение")}>‹</button>
                                    <button type="button" className={chatReplyButton} onClick={() => visitPin(visiblePinIndex + 1)} aria-label={notice("Следующее закреплённое сообщение")}>›</button>
                                </>}
                            </div>
                        )}
                        <div
                            ref={messagesContainerRef}
                            onScroll={event => {
                                if (firstHistoryPositionRef.current !== conversationKey) return;
                                const element = event.currentTarget;
                                const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
                                isNearBottomRef.current = nearBottom;
                                savedReadPositionRef.current = {key: conversationKey, top: element.scrollTop};
                                setShowScrollToBottom(!nearBottom && displayedMessages.length > 0);
                            }}
                            style={{backgroundColor:`rgba(0,0,0,${.3*appearance.opacity})`}} className="flex-1 min-h-0 p-3.5 overflow-y-auto private-chat-scrollbar"
                        >
                            <div ref={messagesContentRef} className="space-y-3 min-h-full">
                                {firstRenderedIndex > 0 && (
                                    <button type="button" data-private-chat-older onClick={loadOlderMessages}
                                        className="mx-auto block rounded-lg border border-purple-500/40 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-900/50">
                                        {notice("Показать более ранние сообщения")}
                                    </button>
                                )}
                                {displayedMessages.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-center p-6 text-gray-400 space-y-2">
                                        {!messagesReady ? (
                                            <p role="status" className="text-sm text-purple-300">Загружаем сообщения…</p>
                                        ) : isAnonymousView ? (
                                            <>
                                                <span className="text-3xl">🕵️</span>
                                                <p className="font-bold text-sm text-purple-300">Приватный анонимный диалог</p>
                                                <p className="text-xs text-gray-400 max-w-xs">
                                                    Здесь отображаются конфиденциальные приватные сообщения. Личность отправителя скрыта.
                                                </p>
                                            </>
                                        ) : (
                                            <>
                                                <span className="text-3xl">✉️</span>
                                                <p className="font-bold text-sm text-amber-200/90">Королевская почта (Письма)</p>
                                                <p className="text-xs text-gray-400 max-w-xs">
                                                    Здесь отображаются обычные письма. Отправленное письмо появится в личном кабинете игрока во вкладке «Письма».
                                                </p>
                                            </>
                                        )}
                                    </div>
                                ) : (
                                    renderedMessages.map(msg => {
                                        const expiry = msg.imageExpiresAt || (msg.timestamp ? msg.timestamp + 600000 : 0);
                                        const reactorNamesKey = Object.values(msg.reactions || {}).flat().map(uid => `${uid}:${allUsers[uid]?.name || allUsers[uid]?.username || ''}`).join('|');
                                        return <PrivateMessageRow key={msg.id} msg={msg} userId={user?.uid}
                                            playerAvatar={playerAvatar} playerName={playerName} isAnonymousView={isAnonymousView}
                                            targetName={targetUser?.name} targetAvatar={targetUser?.avatar} activeFontSize={activeFontSize}
                                            isHighlighted={highlightedMessageId === String(msg.id)} replyAvailable={visibleMessageIds.has(String(msg.replyToId))}
                                            isImageExpired={Boolean(msg.imageUrl && expiry && messageRenderTime > expiry)}
                                            reactorNamesKey={reactorNamesKey} imageTimerTick={msg.imageUrl && expiry >= messageRenderTime ? imageExpiryTick : 0} actionsRef={rowActionsRef} />;
                                    })
                                )}
                                <div ref={messagesEndRef} />
                            </div>
                        </div>

                        {/* Закрепленная кнопка скролла вниз (всегда на одном месте над полем ввода, скриншот 4) */}
                        {(pendingReactionIds.length>0 || firstUnread || showScrollToBottom) && (
                            <button
                                type="button"
                                data-private-chat-jump={pendingReactionIds.length?'reactions':firstUnread?'unread':'bottom'}
                                onClick={()=>{
                                    if(pendingReactionIds.length){
                                        const id=pendingReactionIds[0];
                                        if(scrollToMessage(id)&&reactionTrackerRef.current)persistReactionState(markPrivateReactionViewed(reactionTrackerRef.current.state,id));
                                    }else if (firstUnread) scrollToMessage(String(firstUnread.id));
                                    else scrollToBottom();
                                }}
                                aria-label={pendingReactionIds.length?`Новые реакции: ${pendingReactionIds.length}. Перейти к сообщению`:firstUnread?'Перейти к непрочитанному сообщению':'Перейти к последнему сообщению'}
                                title={pendingReactionIds.length?'Посмотреть новую реакцию':'К последнему сообщению'}
                                className="absolute bottom-3 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-purple-400/40 bg-gray-950/90 text-white shadow-[0_4px_20px_rgba(0,0,0,0.85)] backdrop-blur-md transition-all hover:bg-purple-900/90 hover:scale-105 active:scale-95 animate-fade-in"
                            >
                                {pendingReactionIds.length ? <span aria-hidden="true" className="text-[22px] leading-none text-pink-400">♥</span> : <>
                                <svg className="w-5 h-5 text-white pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                                </svg>
                                </>}
                                {(pendingReactionIds.length>0 || unreadInConversation>0) && (
                                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-purple-600 border border-purple-300 text-[10px] font-black text-white flex items-center justify-center shadow">
                                        {pendingReactionIds.length || unreadInConversation}
                                    </span>
                                )}
                            </button>
                        )}
                    </div>
                )}

                {/* Footer */}
                {!isCollapsed && <div style={{backgroundColor:`rgba(46,16,70,${.45*appearance.opacity})`,borderColor:`rgba(168,85,247,${.3*appearance.opacity})`}} className="p-3 border-t flex flex-col gap-2 relative shrink-0">
                    {replyingTo && <div className="flex items-center gap-2 rounded-xl border border-purple-400/30 bg-purple-950/35 px-3 py-2">
                        <button type="button" onClick={() => scrollToMessage(String(replyingTo.id))} className="min-w-0 flex-1 text-left">
                            <span className="block text-xs font-semibold text-purple-200">Ответ для {replyingTo.senderId === user?.uid ? 'себя' : (replyingTo.senderName || targetUser?.name || 'игрока')}</span>
                            <span className="block truncate text-xs text-white/70">{String(replyingTo.text || (replyingTo as any).message || attachmentLabel(replyingTo.imageUrl)).slice(0, 120)}</span>
                        </button>
                        <button type="button" onClick={() => setReplyingTo(null)} aria-label="Отменить ответ" className="h-7 w-7 rounded-full text-white/60 hover:bg-white/10 hover:text-white">×</button>
                    </div>}
                    {/* Прикрепленное превью изображения перед отправкой */}
                    {attachedMedia && (
                        <div className="relative inline-flex items-center gap-2 p-1.5 bg-black/85 border border-purple-500/50 rounded-xl mb-1 max-w-fit animate-fade-in shadow-lg">
                            {attachedMedia.type === 'video' ? <span aria-hidden="true" className="px-2 text-xl">🎬</span> : (
                                <img src={attachedMedia.dataUrl} alt="Предпросмотр"
                                    className="w-12 h-12 object-cover rounded-lg border border-purple-400/40" />
                            )}
                            <div className="flex flex-col text-xs pr-1">
                                <span className="font-semibold text-purple-200 truncate max-w-[140px]">
                                    {attachedMedia.name || 'Картинка прикреплена'}
                                </span>
                                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                                    <span>⏳</span>
                                    <span>Сгорит через 10 мин</span>
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAttachedMedia(null)}
                                className="w-5 h-5 rounded-full bg-red-600/80 hover:bg-red-500 text-white flex items-center justify-center text-xs font-bold transition-all ml-1 shadow"
                                title="Убрать вложение"
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {/* Всплывающее окно смайликов и стикеров */}
                    {showEmojiPicker && (
                        <div
                            className="absolute inset-x-0 bottom-full mb-2 bg-gray-950/95 backdrop-blur-md border border-purple-500/40 rounded-2xl p-3 shadow-[0_0_30px_rgba(0,0,0,0.85)] max-h-[min(24rem,55dvh)] overflow-y-auto overscroll-contain z-50 public-chat-scrollbar flex flex-col gap-2 animate-scale-up"
                            role="dialog"
                            aria-label="Смайлики и стикеры"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between border-b border-purple-500/20 pb-1.5 text-xs">
                                <span className="font-bold text-purple-300">Смайлики и стикеры</span>
                                <button
                                    type="button"
                                    onClick={() => setShowEmojiPicker(false)}
                                    className="text-gray-400 hover:text-white px-1 font-bold transition-colors"
                                >
                                    ✕
                                </button>
                            </div>
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(80px,100%),1fr))] gap-1.5">
                                {KOLOBOK_EMOJIS.map((emoji, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => {
                                            setPrivateMessageText(prev => prev + (prev.length > 0 && !prev.endsWith(' ') ? ' ' : '') + emoji.code + ' ');
                                            setShowEmojiPicker(false);
                                        }}
                                        className="hover:bg-purple-500/20 active:scale-90 p-1.5 rounded-lg flex items-center justify-center transition-all border border-transparent hover:border-purple-400/30"
                                        title={emoji.code}
                                    >
                                        <img
                                            src={emoji.url}
                                            alt={emoji.code}
                                            loading="lazy"
                                            className={`${emoji.isSticker ? 'w-[4.5rem] h-[4.5rem]' : 'w-14 h-14'} object-contain`}
                                        />
                                    </button>
                                ))}
                            </div>
                            <a href="https://www.kolobok.us/" target="_blank" rel="noreferrer" className="text-xs text-purple-300/80 hover:underline">
                                © Aiwan Kolobok Smileys
                            </a>
                        </div>
                    )}

                    {isAnonymousView && <div className="px-1 text-[11px] text-purple-300">
                        {isRecipientOfAnon ? 'Приватное сообщение (анонимно)' : 'Приватное сообщение (анонимно: 500 🪙 + 1 ⚡)'}
                    </div>}

                    <div className="flex min-w-0 items-center gap-1.5" data-private-chat-composer>
                        {onSendVoice && !isAnonymousView && (
                            <PrivateVoiceRecorder key={conversationKey} onSend={async (blob, seconds) => {
                                const reply = replyingTo;
                                const sent = await onSendVoice(blob, seconds, reply ? {
                                    id: String(reply.id), text: String(reply.text || '').slice(0, 240),
                                    senderName: reply.senderName || 'Игрок',
                                } : undefined);
                                if (sent) setReplyingTo(current => current === reply ? null : current);
                                return sent;
                            }} />
                        )}
                        {/* Кнопка прикрепления изображения */}
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            className={`w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0 rounded-xl border flex items-center justify-center transition-all ${
                                attachedMedia
                                    ? 'bg-purple-600 text-white border-purple-400 shadow-md ring-2 ring-purple-400/50'
                                    : 'bg-black/60 hover:bg-purple-900/30 text-purple-300 hover:text-white border-purple-500/30'
                            }`}
                            title="Прикрепить фото или видео (MP4 / WebM до 12 МБ)"
                            aria-label="Прикрепить фото или видео"
                        >
                            <span className="text-base sm:text-lg">📷</span>
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,.mp4,.webm"
                            className="hidden"
                            onChange={handleFileSelect}
                        />

                        {composerFocused && !showEmojiPicker && (
                            <QuickChatEmojiBar draftStore={privateDraftStore} onInsert={emoji => setPrivateMessageText(previous =>
                                previous + (previous && !previous.endsWith(' ') ? ' ' : '') + emoji + ' '
                            )} />
                        )}
                        {/* Поле ввода текста сообщения */}
                        <ChatDraftInput
                            draftStore={privateDraftStore}
                            splitReactions={splitQuickChatReactions}
                            onFocus={() => setComposerFocused(true)}
                            onBlur={() => setComposerFocused(false)}
                            type="text"
                            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && !isSending) { e.preventDefault(); void handleSend(); } }}
                            placeholder={isAnonymousView ? 'Написать анонимное сообщение...' : 'Написать письмо игроку...'}
                            style={{ fontSize: activeFontSize }}
                            className={`min-w-0 flex-1 bg-black/60 text-white px-2 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border focus:outline-none transition-colors ${
                                isAnonymousView
                                    ? 'border-purple-500/40 focus:border-purple-400'
                                    : 'border-amber-500/40 focus:border-amber-400'
                            }`}
                        />

                        {/* Кнопка отправки */}
                        {/* Кнопка вызова смайликов */}
                        <button
                            type="button"
                            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                            className={`w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0 rounded-xl border flex items-center justify-center transition-all p-1 hover:scale-105 active:scale-95 ${
                                showEmojiPicker
                                    ? 'bg-purple-600/40 border-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.5)] ring-2 ring-purple-400/50'
                                    : 'bg-black/60 hover:bg-purple-900/30 border-purple-500/30 hover:border-yellow-400/50'
                            }`}
                            title="Смайлики и стикеры"
                        >
                            <img
                                src="/Chat/icons/smiley.webp"
                                alt="Смайлики"
                                className="w-6 h-6 sm:w-7 sm:h-7 object-contain pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                            />
                        </button>

                        <ChatDraftSendButton
                            draftStore={privateDraftStore}
                            hasAttachment={Boolean(attachedMedia)}
                            onClick={handleSend}
                            aria-label={isAnonymousView ? 'Отправить приватное сообщение' : 'Отправить письмо'}
                            disabled={isSending}
                            style={{ fontSize: activeFontSize }}
                            className={`shrink-0 text-white px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold shadow-md transition-all flex items-center justify-center disabled:from-gray-800 disabled:to-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed whitespace-nowrap ${
                                isAnonymousView
                                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500'
                                    : 'bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600'
                            }`}
                        >
                            {isSending ? (
                                <span className="flex items-center gap-1.5">
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                    <span>{isUploading ? 'Загрузка...' : 'Отправка...'}</span>
                                </span>
                            ) : (
                                'Отправить'
                            )}
                        </ChatDraftSendButton>
                    </div>
                </div>}
            </div>

            {reactionMessage && !isCollapsed && (
                                                        <div
                                                            data-private-reaction-picker role="toolbar" aria-label="Реакции на сообщение" style={{position: 'fixed', left: reactionPosition.x, top: reactionPosition.y, maxWidth: 'min(360px, calc(100vw - 16px))', maxHeight: '200px'}} className="pointer-events-auto z-[60] flex flex-wrap items-center gap-1 sm:gap-1.5 p-2 rounded-2xl bg-slate-950/95 border border-purple-500/50 shadow-xl select-none overflow-y-auto public-chat-scrollbar"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            {TELEGRAM_REACTIONS.map((rDef) => {
                                                                const hasReacted = Boolean(user?.uid && reactionMessage.reactions?.[rDef.id]?.includes(user.uid));
                                                                return (
                                                                    <button
                                                                        key={rDef.id}
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            onToggleReaction?.(String(reactionMessage.id), rDef.id);
                                                                            setActiveReactionPickerMsgId(null);
                                                                        }}
                                                                        title={rDef.label}
                                                                        className={`reaction-emoji-btn relative group/btn p-0.5 rounded-full transition-all focus:outline-none ${
                                                                            hasReacted ? 'ring-2 ring-purple-400 bg-purple-500/30' : 'hover:bg-white/10'
                                                                        }`}
                                                                    >
                                                                        <ReactionIcon reaction={rDef} label={rDef.label} className="w-7 h-7 sm:w-8 sm:h-8 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] pointer-events-none" />
                                                                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-1.5 py-0.5 rounded bg-black/95 border border-purple-500/40 text-[9px] text-white font-bold opacity-0 group-hover/btn:opacity-100 transition-all pointer-events-none whitespace-nowrap shadow-xl">
                                                                            {rDef.label}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>

            )}
            {deleteMenu && !isCollapsed && onDeleteMessage && (
                <div ref={deleteMenuRef} data-private-delete-menu role={editText === null ? "menu" : "dialog"} aria-label="Действия с сообщением" style={{position: 'fixed', left: deleteMenuPosition.x, top: deleteMenuPosition.y, width: 'min(260px, calc(100vw - 16px))'}} onClick={event => event.stopPropagation()} className="pointer-events-auto z-[60] rounded-xl border border-purple-400/60 bg-gray-950 p-1.5 shadow-xl text-sm text-white">
                    {editText === null ? <>
                    {onEditMessage && menuMessage && menuMessage.senderId === user?.uid && (
                        <button role="menuitem" disabled={deleting} className="block w-full rounded-lg p-2 text-left hover:bg-purple-900 disabled:opacity-50" onClick={() => { setEditText(menuMessage.text || ''); setDeleteError(''); setDeleteMenuPosition(previous => ({ ...previous, y: Math.max(8, Math.min(previous.y, innerHeight - 215)) })); }}>Изменить</button>
                    )}
                    <button role="menuitem" disabled={deleting} className="block w-full rounded-lg p-2 text-left hover:bg-purple-900 disabled:opacity-50" onClick={() => deleteMessage('self')}>Удалить у меня</button>
                    {menuMessage && menuMessage.senderId === user?.uid && <button role="menuitem" disabled={deleting} className="block w-full rounded-lg p-2 text-left text-red-300 hover:bg-purple-900 disabled:opacity-50" onClick={() => deleteMessage('both')}>Удалить у меня и у собеседника</button>}
                    </> : <form className="flex flex-col gap-2 p-2" onSubmit={event => { event.preventDefault(); void saveEdit(); }}>
                        <textarea autoFocus aria-label="Текст сообщения" className="w-full rounded bg-gray-800 p-2" rows={3} maxLength={4000} value={editText} disabled={deleting} onChange={event => setEditText(event.target.value)} />
                        <div className="flex justify-end gap-2">
                            <button type="button" disabled={deleting} onClick={() => { setEditText(null); setDeleteError(''); }}>Отмена</button>
                            <button type="submit" disabled={deleting || !editText.trim()} className="rounded bg-purple-700 px-2 py-1 disabled:opacity-50">Сохранить</button>
                        </div>
                    </form>}
                    {deleteError && <p role="alert" className="p-2 text-xs text-red-300">{notice(deleteError)}</p>}
                </div>
            )}
            {/* Полноэкранный просмотр изображения (Lightbox) */}
            {lightboxImage && (
                <div
                    className="pointer-events-auto fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setLightboxImage(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center" onClick={e => e.stopPropagation()}>
                        <img
                            src={lightboxImage}
                            alt="Просмотр"
                            className="max-w-full max-h-[85vh] rounded-xl object-contain shadow-2xl border border-white/20"
                        />
                        <button
                            type="button"
                            onClick={() => setLightboxImage(null)}
                            className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/70 hover:bg-red-600 text-white font-bold flex items-center justify-center border border-white/30 transition-colors shadow-lg"
                            title="Закрыть"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}
        </div>, document.body
    );
};

export const PrivateChatModal = memo(PrivateChatModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen) return false;
    if (prev.collapsed !== next.collapsed || prev.onCollapsedChange !== next.onCollapsedChange || prev.onClose !== next.onClose) return false;
    if (prev.onMarkMessagesRead !== next.onMarkMessagesRead) return false;
    if (prev.minimizedPosition?.x !== next.minimizedPosition?.x || prev.minimizedPosition?.y !== next.minimizedPosition?.y) return false;

    if (prev.activePrivateChat !== next.activePrivateChat) return false;
    if (prev.activePrivateChatId !== next.activePrivateChatId) return false;
    if (prev.privateMessages !== next.privateMessages || prev.messagesReady !== next.messagesReady) return false;
    if (prev.user?.uid !== next.user?.uid) return false;
    if (prev.playerAvatar !== next.playerAvatar || prev.playerName !== next.playerName) return false;
    if (prev.allUsers[prev.activePrivateChat || ''] !== next.allUsers[next.activePrivateChat || '']) return false;
    if (prev.onSendVoice !== next.onSendVoice) return false;
    if (prev.onSendPrivateMessage !== next.onSendPrivateMessage) return false;
    if (prev.onEditMessage !== next.onEditMessage || prev.onDeleteMessage !== next.onDeleteMessage || prev.onForwardMessage !== next.onForwardMessage) return false;
    if (prev.chatMode !== next.chatMode) return false;
    if (prev.isAnonymousMessage !== next.isAnonymousMessage) return false;
    if (prev.chatFontSize !== next.chatFontSize) return false;
    if (prev.targetUserIsOnline !== next.targetUserIsOnline) return false;
    return true;
});
