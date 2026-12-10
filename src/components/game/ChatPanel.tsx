import { AchievementTitle, RoleShieldBadge } from './AchievementBadge';
import { chatTranslator } from './chatLanguage';
import type { GameLanguage } from './LanguageSelector';
import { chatReactionButton, chatReactionImage, chatReplyButton, chatTeleportButton } from './chatActionStyles';
import { ForwardChatButton } from './ForwardChatMessageModal';
import React, { useRef, useCallback } from 'react';
import { ChatDraftInput, type ChatDraftStore } from './ChatDraftInput';
import { Trash2, Reply, Mic, Square, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { usePublicChatControls } from './usePublicChatControls';
import { resolveChatRoleBadge } from '../../game/chat/chatRoleBadge.js';
import { ClanVoicePanel } from './ClanVoicePanel';
import { ChatVoiceMessagePlayer } from './ChatVoiceMessagePlayer';
import type { ClanVoiceController } from '../../game/voice/useClanVoice';
import {
    ChatBubbleIcon,
    ChevronDownIcon,
    CompassIcon,
    SmileyIcon
} from '../../../components/IconComponents';

export type ChatTab = 'general' | 'banya' | 'loot' | 'clan' | 'voice' | 'police';

export interface ChatMessage {
    id: number | string;
    sender: string;
    senderId?: string;
    targetUserName?: string;
    targetUserId?: string;
    text: string;
    type: 'normal' | 'shout' | 'system';
    timestamp: number;
    tab: ChatTab | 'all';
    teleportCoordinates?: { x: number; y: number };
    clanId?: number | null;
    localOnly?: boolean;
    title?: string | null;
    reactions?: Record<string, string[]>;
    hiddenFor?: string[];
    replyTo?: { id: string | number; text: string; sender: string };
    voiceUrl?: string;
    voiceDuration?: number;
    voiceExpiresAt?: number;
}

export interface ReactionItem {
    id: string;
    label: string;
    url?: string;
    emoji: string;
}

const CROWN_REACTION_URL = '/Chat/reactions/crown.webp';

export const TELEGRAM_REACTIONS: ReactionItem[] = [
    { id: 'heart', label: 'Любовь', url: '/Chat/reactions/heart.webp', emoji: '❤️' },
    { id: 'thumbs_up', label: 'Класс', url: '/Chat/reactions/thumbs_up.webp', emoji: '👍' },
    { id: 'fire', label: 'Огонь', url: '/Chat/reactions/fire.webp', emoji: '🔥' },
    { id: 'joy', label: 'Ржач', url: '/Chat/reactions/joy.webp', emoji: '😂' },
    { id: 'mind_blown', label: 'Шок', url: '/Chat/reactions/mind_blown.webp', emoji: '🤯' },
    { id: 'cry', label: 'Рыдаю', url: '/Chat/reactions/cry.webp', emoji: '😭' },
    { id: 'party', label: 'Праздник', url: '/Chat/reactions/party.webp', emoji: '🎉' },
    { id: 'clap', label: 'Браво', url: '/Chat/reactions/clap.webp', emoji: '👏' },
    { id: 'poop', label: 'Какаха', url: '/Chat/reactions/poop.webp', emoji: '💩' },
    { id: 'ok_hand', label: 'OK', url: '/Chat/reactions/ok_hand.webp', emoji: '👌' },
    { id: 'crown', label: 'Король', url: CROWN_REACTION_URL, emoji: '👑' },
    { id: 'rofl', label: 'Катаюсь со смеху', url: '/Chat/reactions/rofl.webp', emoji: '🤣' },
    { id: 'heart_eyes', label: 'Влюблен', url: '/Chat/reactions/heart_eyes.webp', emoji: '😍' },
    { id: 'star_struck', label: 'Восторг', url: '/Chat/reactions/star_struck.webp', emoji: '🤩' },
    { id: 'sunglasses', label: 'Крутой', url: '/Chat/reactions/sunglasses.webp', emoji: '😎' },
    { id: 'partying_face', label: 'Тусовка', url: '/Chat/reactions/partying_face.webp', emoji: '🥳' },
    { id: 'smirk', label: 'Ухмылка', url: '/Chat/reactions/smirk.webp', emoji: '😏' },
    { id: 'thinking', label: 'Думаю', url: '/Chat/reactions/thinking.webp', emoji: '🤔' },
    { id: 'screaming', label: 'Кошмар', url: '/Chat/reactions/screaming.webp', emoji: '😱' },
    { id: 'enraged', label: 'Злость', url: '/Chat/reactions/enraged.webp', emoji: '😡' },
    { id: 'swearing', label: 'Ярость', url: '/Chat/reactions/swearing.webp', emoji: '🤬' },
    { id: 'clown', label: 'Клоун', url: '/Chat/reactions/clown.webp', emoji: '🤡' },
    { id: 'ghost', label: 'Призрак', url: '/Chat/reactions/ghost.webp', emoji: '👻' },
    { id: 'skull', label: 'Череп', url: '/Chat/reactions/skull.webp', emoji: '💀' },
    { id: 'hot_face', label: 'Жара', url: '/Chat/reactions/hot_face.webp', emoji: '🥵' },
    { id: 'cold_face', label: 'Холод', url: '/Chat/reactions/cold_face.webp', emoji: '🥶' },
    { id: 'vomiting', label: 'Тошнит', url: '/Chat/reactions/vomiting.webp', emoji: '🤮' },
    { id: 'zany', label: 'Безумие', url: '/Chat/reactions/zany.webp', emoji: '🤪' },
    { id: 'nerd', label: 'Ботан', url: '/Chat/reactions/nerd.webp', emoji: '🤓' },
    { id: 'shushing', label: 'Тихо', url: '/Chat/reactions/shushing.webp', emoji: '🤫' },
    { id: 'yawning', label: 'Скука', url: '/Chat/reactions/yawning.webp', emoji: '🥱' },
    { id: 'sleeping', label: 'Сплю', url: '/Chat/reactions/sleeping.webp', emoji: '😴' },
    { id: 'drooling', label: 'Слюнки', url: '/Chat/reactions/drooling.webp', emoji: '🤤' },
    { id: 'pensive', label: 'Грусть', url: '/Chat/reactions/pensive.webp', emoji: '😔' },
    { id: 'hugging', label: 'Обнимаю', url: '/Chat/reactions/hugging.webp', emoji: '🤗' },
    { id: 'kissing_heart', label: 'Поцелуй', url: '/Chat/reactions/kissing_heart.webp', emoji: '😘' },
    { id: 'saluting', label: 'Честь имею', url: '/Chat/reactions/saluting.webp', emoji: '🫡' },
    { id: 'melting', label: 'Таю', url: '/Chat/reactions/melting.webp', emoji: '🫠' },
    { id: 'eyes', label: 'Глазею', url: '/Chat/reactions/eyes.webp', emoji: '👀' },
    { id: 'folded_hands', label: 'Молюсь', url: '/Chat/reactions/folded_hands.webp', emoji: '🙏' },
    { id: 'thumbs_down', label: 'Дизлайк', url: '/Chat/reactions/thumbs_down.webp', emoji: '👎' },
    { id: 'victory', label: 'Победа', url: '/Chat/reactions/victory.webp', emoji: '✌️' },
    { id: 'biceps', label: 'Сила', url: '/Chat/reactions/biceps.webp', emoji: '💪' },
    { id: 'handshake', label: 'Договорились', url: '/Chat/reactions/handshake.webp', emoji: '🤝' },
    { id: 'crossed_fingers', label: 'На удачу', url: '/Chat/reactions/crossed_fingers.webp', emoji: '🤞' },
    { id: 'call_me', label: 'Позвони', url: '/Chat/reactions/call_me.webp', emoji: '🤙' },
    { id: 'rock_on', label: 'Рок', url: '/Chat/reactions/rock_on.webp', emoji: '🤘' },
    { id: 'raising_hands', label: 'Ура', url: '/Chat/reactions/raising_hands.webp', emoji: '🙌' },
    { id: 'broken_heart', label: 'Разбитое сердце', url: '/Chat/reactions/broken_heart.webp', emoji: '💔' },
    { id: 'sparkles', label: 'Блеск', url: '/Chat/reactions/sparkles.webp', emoji: '✨' },
    { id: 'collision', label: 'Бабах', url: '/Chat/reactions/collision.webp', emoji: '💥' },
    { id: 'trophy', label: 'Трофей', url: '/Chat/reactions/trophy.webp', emoji: '🏆' },
    { id: 'medal_1', label: '1-е место', url: '/Chat/reactions/medal_1.webp', emoji: '🥇' },
    { id: 'gem', label: 'Алмаз', url: '/Chat/reactions/gem.webp', emoji: '💎' },
    { id: 'money_bag', label: 'Деньги', url: '/Chat/reactions/money_bag.webp', emoji: '💰' },
    { id: 'coin', label: 'Монета', url: '/Chat/reactions/coin.webp', emoji: '🪙' },
    { id: 'rocket', label: 'Ракета', url: '/Chat/reactions/rocket.webp', emoji: '🚀' },
    { id: 'bomb', label: 'Бомба', url: '/Chat/reactions/bomb.webp', emoji: '💣' },
    { id: 'hundred', label: '100 баллов', url: '/Chat/reactions/hundred.webp', emoji: '💯' },
    { id: 'check_mark', label: 'Принято', url: '/Chat/reactions/check_mark.webp', emoji: '✅' },
    { id: 'cross_mark', label: 'Отклонено', url: '/Chat/reactions/cross_mark.webp', emoji: '❌' },
    { id: 'eyes_heart', label: 'Котик', url: '/Chat/reactions/eyes_heart.webp', emoji: '😻' },
    { id: 'cat_joy', label: 'Ржущий кот', url: '/Chat/reactions/cat_joy.webp', emoji: '😹' },
    { id: 'alien', label: 'Пришелец', url: '/Chat/reactions/alien.webp', emoji: '👽' },
    { id: 'devil', label: 'Дьяволенок', url: '/Chat/reactions/devil.webp', emoji: '👿' },
    { id: 'steam_nose', label: 'Фыркаю', url: '/Chat/reactions/steam_nose.webp', emoji: '😤' },
];

const quickReactions = TELEGRAM_REACTIONS;
const quickReactionUrls = new Map(quickReactions.map(reaction => [reaction.emoji, reaction.url]));
const quickReactionPattern = new RegExp(`(${quickReactions.map(reaction => reaction.emoji.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gu');

export function splitQuickChatReactions(text: string) {
    return text.split(quickReactionPattern).map(part => ({ text: part, url: quickReactionUrls.get(part) }));
}

export function renderQuickChatReactions(text: string) {
    return splitQuickChatReactions(text).map((part, index) => part.url
        ? <img key={index} src={part.url} alt={part.text} loading="lazy" className="inline-block size-[1.4em] align-middle object-contain" />
        : part.text);
}

export function ReactionIcon({ reaction, label, className }: { reaction: ReactionItem; label: string; className: string }) {
    return reaction.url
        ? <img src={reaction.url} alt={label} className={className} />
        : <span role="img" aria-label={label} className={className + ' text-center leading-none'}>{reaction.emoji}</span>;
}

export function QuickChatEmojiBar({ onInsert, translate, draftStore, placement = 'composer', onDismiss }: {
    onInsert: (emoji: string) => void;
    draftStore: ChatDraftStore;
    translate?: (text: string) => string;
    placement?: 'composer' | 'sidebar';
    onDismiss?: () => void;
}) {
    const text = React.useSyncExternalStore(draftStore.subscribe, draftStore.getSnapshot, draftStore.getSnapshot);
    const hasEnoughChars = [...text.trim()].length >= 3;
    const [dismissed, setDismissed] = React.useState(false);
    React.useEffect(() => {
        if (!hasEnoughChars && dismissed) {
            setDismissed(false);
        }
    }, [hasEnoughChars, dismissed]);
    if (!hasEnoughChars || dismissed) return null;
    const handleDismiss = () => {
        setDismissed(true);
        onDismiss?.();
    };
    const layoutClass = placement === 'sidebar'
        ? 'absolute inset-0 z-40 grid grid-cols-[repeat(auto-fill,minmax(28px,1fr))] content-start gap-1 overflow-y-auto public-chat-scrollbar rounded-xl border border-purple-500/50 bg-slate-950/95 p-2 pt-8 shadow-lg'
        : 'absolute bottom-full left-2 z-40 mb-1 flex max-w-[calc(100%-1rem)] max-h-[84px] flex-wrap gap-1 overflow-y-auto public-chat-scrollbar rounded-2xl border border-purple-500/50 bg-slate-950/95 p-1.5 shadow-lg';
    return (
        <div className={layoutClass} aria-label={translate?.("Быстрые эмодзи") ?? "Быстрые эмодзи"}>
            {placement === 'sidebar' && (
                <button
                    type="button"
                    aria-label={translate?.("Закрыть") ?? "Закрыть"}
                    title={translate?.("Закрыть") ?? "Закрыть"}
                    onPointerDown={event => event.preventDefault()}
                    onClick={handleDismiss}
                    className="absolute top-1.5 right-1.5 z-50 w-6 h-6 rounded-full bg-slate-900/95 border border-white/25 text-white hover:text-red-500 hover:border-red-500/70 hover:bg-red-500/15 flex items-center justify-center shadow-md transition-colors cursor-pointer"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            )}
            {quickReactions.map(reaction => {
                const label = translate?.(reaction.label) ?? reaction.label;
                return (
                    <button key={reaction.id} type="button" title={label}
                        onPointerDown={event => event.preventDefault()}
                        onClick={() => onInsert(reaction.emoji)}
                        className={placement === 'sidebar'
                            ? 'flex size-8 items-center justify-center rounded-full p-1 hover:bg-purple-800/60'
                            : 'shrink-0 rounded-full p-1 hover:bg-purple-800/60'}>
                        <ReactionIcon reaction={reaction} label={label} className="block size-7 object-contain text-xl" />
                    </button>
                );
            })}
        </div>
    );
}


export interface ChatPanelProps {
    language?: GameLanguage;
    chatCollapseState: 'button' | 'tabs' | 'open';
    setChatCollapseState: (state: 'button' | 'tabs' | 'open') => void;
    activeChatTab: ChatTab;
    onSwitchChatTab: (tab: ChatTab) => void;
    isBanned: () => boolean;
    banEndTime: number;
    sheriffId: string | null;
    deputies: string[];
    user: any;
    chatOpen: boolean;
    isInClan: boolean;
    chatMessagesRef: React.RefObject<HTMLDivElement>;
    handleChatScroll: () => void;
    orderedChatMessages: ChatMessage[];
    uiText: (text: string) => string;
    getUserLevel: (name: string, uid?: string) => number;
    getLevelIcon: (level: number) => string;
    handleChatUserClick: (name: string, uid: string, e: React.MouseEvent) => void;
    renderMessageText: (text: string) => React.ReactNode;
    handleSectorTeleport: (x: number, y: number) => void;
    onlineUsers: Record<string, { name: string; uid: string }[]>;
    playerName: string;
    allUsers: Record<string, any>;
    showEmojiPicker: boolean;
    setShowEmojiPicker: (show: boolean) => void;
    KOLOBOK_EMOJIS: { code: string; url: string; isSticker?: boolean }[];
    handleEmojiClick: (code: string) => void;
    chatDraftStore: ChatDraftStore;
    setChatInput: React.Dispatch<React.SetStateAction<string>>;
    handleSendMessage: (type: 'normal' | 'shout', replyTo?: ChatMessage['replyTo']) => void | Promise<boolean>;
    onSendVoiceMessage?: (blob: Blob, durationSec: number, replyTo?: ChatMessage['replyTo']) => Promise<boolean>;
    allChatMessages?: ChatMessage[];
    replyReceipt?: { owner: string; id: string; nonce: number } | null;
    messagesReady?: boolean;
    onForwardMessage?: (text: string, sender: string, image?: undefined, coordinates?: ChatMessage['teleportCoordinates']) => void;
    onDeleteMessage?: (id: string | number, scope: 'self' | 'both') => Promise<void>;
    handleSendLocation: () => void;
    isLocationCooldown: boolean;
    chatFontSize?: 'small' | 'normal' | 'large' | 'xlarge';
    onToggleReaction?: (messageId: string | number, reactionId: string) => void;
    isAdmin?: boolean;
    queenId?: string | null;
    onAdminDeleteMessage?: (messageId: string | number) => void;
    clanVoice?: ClanVoiceController;
    isClanLeader?: boolean;
    clanMembers?: any[];
    clanName?: string;
    clanId?: number | null;
    externalReplyTarget?: { name: string; seq: number } | null;
    chatGuiStyle?: 'old' | 'medieval';
}

interface ParsedAddressedMessage {
    targetName: string | null;
    targetUid?: string;
    cleanText: string;
}

const parseAddressedMessage = (
    text: string,
    isSystem: boolean,
    explicitTarget?: string,
    allUsersMap?: Record<string, any>,
    onlineUsersMap?: Record<string, { name: string; uid: string }[]>,
    currentPlayerName?: string
): ParsedAddressedMessage => {
    if (isSystem || !text) {
        return { targetName: null, cleanText: text || '' };
    }

    // 1. Bracket format: "для [Name]: text" or "[Name]: text" or "[Name], text"
    const bracketMatch = text.match(/^(?:(?:для|to)\s*)?\[([^\]]+)\]\s*[:,-]?\s*(.*)$/i);
    if (bracketMatch) {
        const targetName = bracketMatch[1].trim();
        const found = Object.values(allUsersMap || {}).find(
            (u: any) => (u?.name || '').toLowerCase() === targetName.toLowerCase() || (u?.username || '').toLowerCase() === targetName.toLowerCase()
        );
        return {
            targetName,
            targetUid: found?.uid || (found as any)?.id,
            cleanText: bracketMatch[2]
        };
    }

    // 2. "для Name: text"
    const dlyaMatch = text.match(/^(?:для|to)\s+([A-Za-zА-Яа-я0-9_ -]{2,25})\s*[:,-]\s*(.*)$/i);
    if (dlyaMatch) {
        const targetName = dlyaMatch[1].trim();
        const found = Object.values(allUsersMap || {}).find(
            (u: any) => (u?.name || '').toLowerCase() === targetName.toLowerCase() || (u?.username || '').toLowerCase() === targetName.toLowerCase()
        );
        return {
            targetName,
            targetUid: found?.uid || (found as any)?.id,
            cleanText: dlyaMatch[2]
        };
    }

    // 3. "Name, text" if Name is a known player (or current player)
    const commaMatch = text.match(/^([A-Za-zА-Яа-я0-9_ -]{2,25})\s*,\s+(.*)$/);
    if (commaMatch) {
        const potentialName = commaMatch[1].trim();
        const isCurrent = currentPlayerName && potentialName.toLowerCase() === currentPlayerName.toLowerCase();
        const found = Object.values(allUsersMap || {}).find(
            (u: any) => (u?.name || '').toLowerCase() === potentialName.toLowerCase() || (u?.username || '').toLowerCase() === potentialName.toLowerCase()
        );
        const isOnline = Object.values(onlineUsersMap || {}).some(list =>
            list.some(u => u.name.toLowerCase() === potentialName.toLowerCase())
        );

        if (isCurrent || found || isOnline) {
            return {
                targetName: potentialName,
                targetUid: found?.uid || (found as any)?.id,
                cleanText: commaMatch[2]
            };
        }
    }

    if (explicitTarget) {
        const found = Object.values(allUsersMap || {}).find(
            (u: any) => (u?.name || '').toLowerCase() === explicitTarget.toLowerCase() || (u?.username || '').toLowerCase() === explicitTarget.toLowerCase()
        );
        return {
            targetName: explicitTarget,
            targetUid: found?.uid || (found as any)?.id,
            cleanText: text
        };
    }

    return { targetName: null, cleanText: text };
};

const FONT_SIZE_PX_MAP: Record<string, string> = {
    small: '12px',
    normal: '14px',
    large: '16px',
    xlarge: '18px',
};

export const ChatPanel: React.FC<ChatPanelProps> = React.memo(({
    language = 'ru',
    chatCollapseState,
    setChatCollapseState,
    activeChatTab,
    onSwitchChatTab,
    isBanned,
    banEndTime,
    sheriffId,
    deputies,
    user,
    chatOpen,
    isInClan,
    chatMessagesRef,
    handleChatScroll,
    orderedChatMessages,
    uiText,
    getUserLevel,
    getLevelIcon,
    handleChatUserClick,
    renderMessageText,
    handleSectorTeleport,
    onlineUsers,
    playerName,
    allUsers,
    showEmojiPicker,
    setShowEmojiPicker,
    KOLOBOK_EMOJIS,
    handleEmojiClick,
    chatDraftStore,
    setChatInput,
    handleSendMessage,
    onSendVoiceMessage,
    handleSendLocation,
    isLocationCooldown,
    chatFontSize = 'normal',
    onToggleReaction,
    isAdmin = false,
    queenId = null,
    onAdminDeleteMessage,
    allChatMessages = orderedChatMessages,
    replyReceipt,
    messagesReady = false,
    onForwardMessage,
    onDeleteMessage,
    clanVoice,
    isClanLeader = false,
    clanMembers = [],
    clanName = '',
    clanId = null,
    externalReplyTarget = null,
    chatGuiStyle = 'medieval'
}) => {
    const isOldChat = chatGuiStyle === 'old';
    const chatInputRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const emojiButtonRef = useRef<HTMLButtonElement>(null);
    const emojiPickerRef = useRef<HTMLDivElement>(null);
    const [emojiBox, setEmojiBox] = React.useState({ left: 8, bottom: 48, height: 280 });
    const [sending, setSending] = React.useState(false);
    const [isRecordingVoice, setIsRecordingVoice] = React.useState(false);
    const [recordingSec, setRecordingSec] = React.useState(0);
    const [sendingVoice, setSendingVoice] = React.useState(false);
    const voiceRecorderRef = useRef<MediaRecorder | null>(null);
    const voiceStreamRef = useRef<MediaStream | null>(null);
    const voiceChunksRef = useRef<Blob[]>([]);
    const voiceTimerRef = useRef<number | null>(null);
    const voiceStartedAtRef = useRef<number>(0);
    const voiceCancelFlagRef = useRef(false);
    const t = chatTranslator(language);
    const displayedOnlineUsers = React.useMemo(() => {
        if (activeChatTab !== 'clan' || !isInClan) {
            return onlineUsers[activeChatTab] || [];
        }
        const clanTabUsers = onlineUsers.clan || [];
        const clanTabUids = new Set(clanTabUsers.map(u => u.uid));
        const clanMemberUids = new Set(
            (clanMembers || [])
                .map(m => String(m?.uid || m?.id || '').trim())
                .filter(Boolean)
        );
        const targetClanId = clanId != null ? Number(clanId) : null;
        const merged: { name: string; uid: string }[] = [];
        const seen = new Set<string>();
        const pushUnique = (u: { name: string; uid: string }) => {
            const key = u.uid || u.name;
            if (!key || seen.has(key)) return;
            seen.add(key);
            merged.push(u);
        };
        clanTabUsers.forEach(pushUnique);
        Object.values(onlineUsers || {}).forEach(list => {
            (list || []).forEach(u => {
                if (!u || seen.has(u.uid || u.name)) return;
                const uProfile = allUsers?.[u.uid];
                const uClanRaw = uProfile?.clanId ?? uProfile?.data?.clanId;
                const matchesClanId = targetClanId !== null && uClanRaw != null && Number(uClanRaw) === targetClanId;
                if (clanTabUids.has(u.uid) || clanMemberUids.has(u.uid) || matchesClanId) {
                    pushUnique(u);
                }
            });
        });
        return merged;
    }, [activeChatTab, isInClan, onlineUsers, clanMembers, clanId, allUsers]);
    const controls = usePublicChatControls({ t, owner: user?.uid || '', messages: allChatMessages, ready: messagesReady, onlineCount: displayedOnlineUsers.length,
        tab: activeChatTab, collapse: chatCollapseState, panelRef, onDelete: onDeleteMessage });
    React.useEffect(() => {
        if (replyReceipt?.owner === user?.uid && String(controls.reply?.id) === replyReceipt?.id) controls.setReply(null);
    }, [replyReceipt]);

    const cleanupVoiceRecording = useCallback(() => {
        if (voiceTimerRef.current !== null) {
            window.clearInterval(voiceTimerRef.current);
            voiceTimerRef.current = null;
        }
        if (voiceStreamRef.current) {
            voiceStreamRef.current.getTracks().forEach(track => {
                try { track.stop(); } catch (_e) {}
            });
            voiceStreamRef.current = null;
        }
        voiceRecorderRef.current = null;
        voiceChunksRef.current = [];
        setIsRecordingVoice(false);
        setRecordingSec(0);
    }, []);

    const cancelVoiceRecording = useCallback(() => {
        voiceCancelFlagRef.current = true;
        const rec = voiceRecorderRef.current;
        if (rec && rec.state !== 'inactive') {
            try { rec.stop(); } catch (_e) {}
        }
        cleanupVoiceRecording();
    }, [cleanupVoiceRecording]);

    const stopAndSendVoiceRecording = useCallback(() => {
        const rec = voiceRecorderRef.current;
        if (!rec || rec.state === 'inactive') {
            cleanupVoiceRecording();
            return;
        }
        voiceCancelFlagRef.current = false;
        try { rec.stop(); } catch (_e) { cleanupVoiceRecording(); }
    }, [cleanupVoiceRecording]);

    const startVoiceRecording = useCallback(async () => {
        if (isRecordingVoice || sendingVoice || !onSendVoiceMessage) return;
        if (!navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            alert(t('Микрофон недоступен для записи голосового сообщения.'));
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: false,
            });
            const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
            const mimeType = mimeCandidates.find(m => {
                try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
            });
            const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
            voiceStreamRef.current = stream;
            voiceRecorderRef.current = recorder;
            voiceChunksRef.current = [];
            voiceCancelFlagRef.current = false;
            voiceStartedAtRef.current = Date.now();
            setRecordingSec(0);
            setIsRecordingVoice(true);

            recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) {
                    voiceChunksRef.current.push(ev.data);
                }
            };
            recorder.onstop = async () => {
                const cancelled = voiceCancelFlagRef.current;
                const chunks = voiceChunksRef.current.slice();
                const finalType = recorder.mimeType || mimeType || 'audio/webm';
                const elapsedSec = Math.max(1, Math.min(60, Math.round((Date.now() - voiceStartedAtRef.current) / 1000)));
                cleanupVoiceRecording();
                if (cancelled || chunks.length === 0) return;

                const blob = new Blob(chunks, { type: finalType });
                if (blob.size < 256) return;

                const selected = controls.reply;
                setSendingVoice(true);
                try {
                    const sent = await onSendVoiceMessage(
                        blob,
                        elapsedSec,
                        selected ? { id: selected.id, text: uiText(selected.text).slice(0, 300), sender: uiText(selected.sender) } : undefined
                    );
                    if (sent) controls.setReply(current => current === selected ? null : current);
                } finally {
                    setSendingVoice(false);
                }
            };

            recorder.start(250);
            voiceTimerRef.current = window.setInterval(() => {
                const sec = Math.floor((Date.now() - voiceStartedAtRef.current) / 1000);
                setRecordingSec(sec);
                if (sec >= 60) {
                    stopAndSendVoiceRecording();
                }
            }, 250);
        } catch (_err) {
            cleanupVoiceRecording();
            alert(t('Микрофон недоступен для записи голосового сообщения.'));
        }
    }, [cleanupVoiceRecording, controls, isRecordingVoice, onSendVoiceMessage, sendingVoice, stopAndSendVoiceRecording, t]);

    React.useEffect(() => () => cancelVoiceRecording(), [cancelVoiceRecording]);
    React.useEffect(() => {
        if (chatCollapseState !== 'open' || activeChatTab === 'voice') {
            cancelVoiceRecording();
        }
    }, [activeChatTab, cancelVoiceRecording, chatCollapseState]);

    const [replyTargetChip, setReplyTargetChip] = React.useState<string | null>(null);

    const send = async (type: 'normal' | 'shout') => {
        if (isRecordingVoice && type === 'normal') {
            stopAndSendVoiceRecording();
            return;
        }
        if (sending) return;
        const selected = controls.reply;
        if (replyTargetChip) {
            const currentDraft = (chatInputRef.current?.value || '').trim();
            if (!currentDraft) return;
            const addressRegex = /^(?:(?:для|to)\s*\[[^\]]+\]|\[[^\]]+\]|(?:для|to)\s+[^:]+:)\s*:?\s*/i;
            if (!addressRegex.test(currentDraft)) {
                const prefixed = `${t('для')} [${replyTargetChip}]: ${currentDraft}`;
                chatDraftStore.set(prefixed);
                setChatInput(prefixed);
            }
        }
        setSending(true);
        try {
            const sent = await handleSendMessage(type, selected ? { id: selected.id, text: uiText(selected.text).slice(0, 300), sender: uiText(selected.sender) } : undefined);
            if (sent) {
                controls.setReply(current => current === selected ? null : current);
                setReplyTargetChip(null);
            }
        } finally { setSending(false); }
    };
    React.useEffect(() => { controls.setReply(null); }, [activeChatTab]);
    React.useLayoutEffect(() => {
        if (!showEmojiPicker) return;
        const place = () => {
            const rect = emojiButtonRef.current?.getBoundingClientRect();
            if (!rect) return;
            const below = window.innerHeight - rect.bottom - 8;
            const above = rect.top - 8;
            const useAbove = above >= below;
            setEmojiBox({ left: Math.max(8, Math.min(window.innerWidth - Math.min(360, window.innerWidth - 16) - 8, rect.left)),
                bottom: useAbove ? window.innerHeight - rect.top + 6 : Math.max(8, window.innerHeight - rect.bottom - Math.min(320, below)),
                height: Math.min(320, Math.max(80, (useAbove ? above : below) - 8)) });
        };
        const outside = (event: PointerEvent) => {
            if (!emojiPickerRef.current?.contains(event.target as Node) && !emojiButtonRef.current?.contains(event.target as Node)) setShowEmojiPicker(false);
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setShowEmojiPicker(false); };
        place(); window.addEventListener('resize', place); document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escape);
        return () => { window.removeEventListener('resize', place); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape); };
    }, [showEmojiPicker, setShowEmojiPicker]);
    React.useEffect(() => { if (chatCollapseState !== 'open') setShowEmojiPicker(false); }, [chatCollapseState, setShowEmojiPicker]);
    const badge = (tab: ChatTab) => {
        const count = controls.unread.counts[tab] ||
            (chatCollapseState === 'open' && activeChatTab === tab && controls.recent?.tab === tab ? controls.recent.count : 0);
        return count > 0 ? (
            <span className="absolute -top-[7px] -right-[5px] z-30 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-none flex items-center justify-center shadow-[0_1px_4px_rgba(0,0,0,0.85)] pointer-events-none">
                {count > 99 ? '99+' : count}
            </span>
        ) : null;
    };

    const activeFontSize = FONT_SIZE_PX_MAP[chatFontSize] || '14px';
    const [hoveredMsgId, setHoveredMsgId] = React.useState<string | null>(null);
    const [activeReactionPickerMsgId, setActiveReactionPickerMsgId] = React.useState<string | null>(null);

    React.useEffect(() => {
        const handleClickOutside = () => {
            setActiveReactionPickerMsgId(null);
        };
        if (activeReactionPickerMsgId) {
            window.addEventListener('click', handleClickOutside);
            return () => window.removeEventListener('click', handleClickOutside);
        }
    }, [activeReactionPickerMsgId]);

    const handleReplyToUser = useCallback((targetName: string) => {
        if (!targetName) return;
        if (chatCollapseState !== 'open') {
            setChatCollapseState('open');
        }
        const cleanTarget = uiText(targetName).trim();
        if (!cleanTarget) return;
        setReplyTargetChip(cleanTarget);
        setTimeout(() => {
            if (chatInputRef.current) {
                chatInputRef.current.focus();
            }
        }, 0);
    }, [chatCollapseState, setChatCollapseState, uiText]);

    const lastExternalReplySeqRef = React.useRef<number | null>(null);
    React.useEffect(() => {
        if (externalReplyTarget?.name && externalReplyTarget.seq !== lastExternalReplySeqRef.current) {
            lastExternalReplySeqRef.current = externalReplyTarget.seq;
            handleReplyToUser(externalReplyTarget.name);
        }
    }, [externalReplyTarget, handleReplyToUser]);

    if (chatCollapseState === 'button') {
        return (
            <button
                onClick={() => setChatCollapseState('tabs')}
                data-public-chat-dock
                className="fixed bottom-2 left-2 w-10 h-10 bg-black/70 border border-white/10 shadow-2xl rounded-xl flex items-center justify-center hover:bg-white/20 transition-all duration-300 z-50"
                title={t("Открыть чат")}
            >
                <ChatBubbleIcon className="w-5 h-5 text-gray-300" />
                {clanVoice?.joined && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-black animate-pulse" />
                )}
                {controls.unread.total > 0 && <span className="public-chat-unread">{controls.unread.total > 99 ? '99+' : controls.unread.total}</span>}
            </button>
        );
    }

    const tabCrown = (isActive: boolean) => isOldChat ? null : (isActive ? (
        <img src="/chat-assets/active_tab_frame.webp?v=2" alt="" className="absolute inset-x-0 -top-[18px] h-[51px] w-full object-fill pointer-events-none z-10" />
    ) : (
        <span className="absolute inset-0 rounded-[4px] border border-[#5e546d]/75 bg-gradient-to-b from-[#2b2537] via-[#1f1b2a] to-[#16131f] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_-1px_0_rgba(0,0,0,0.45)] pointer-events-none z-0" />
    ));

    return (
        <>
        <style>{`
            @keyframes chatSunFlash {
                0%, 98.4%, 100% { filter: drop-shadow(0 0 2px rgba(255, 240, 210, 0.35)); color: #f6e7d8; transform: scale(1); }
                99.1% { filter: drop-shadow(0 0 10px rgba(255, 255, 255, 1)) drop-shadow(0 0 18px rgba(255, 255, 255, 0.85)); color: #ffffff; transform: scale(1.14); }
            }
            @keyframes chatCompassNeedle {
                0%, 100% { transform: rotate(-22deg); }
                50% { transform: rotate(24deg); }
            }
            @keyframes chatCompassGoldGlow {
                0%, 100% { box-shadow: 0 0 6px rgba(251, 191, 36, 0.55), inset 0 0 5px rgba(251, 191, 36, 0.25); }
                50% { box-shadow: 0 0 14px rgba(251, 191, 36, 0.95), inset 0 0 8px rgba(253, 224, 71, 0.45); }
            }
            @keyframes chatCompassShimmer {
                0% { transform: translateX(-140%) skewX(-22deg); opacity: 0; }
                30% { opacity: 0.75; }
                60% { transform: translateX(180%) skewX(-22deg); opacity: 0; }
                100% { transform: translateX(180%) skewX(-22deg); opacity: 0; }
            }
        `}</style>
        {controls.portals}
        <div
            ref={panelRef}
            data-public-chat-dock
            className={`fixed left-0 z-50 flex flex-col select-none chat-window ${
                isOldChat
                    ? `${chatCollapseState === 'open' ? 'bottom-0 chat-window-open rounded-tr-xl' : 'bottom-0 chat-collapsed rounded-tr-xl'} bg-slate-950/75 border-t border-r border-white/15 shadow-2xl overflow-hidden`
                    : (chatCollapseState === 'open' ? '-bottom-[2px] chat-window-open' : 'bottom-0 chat-collapsed')
            }`}
            style={{
                ...controls.style,
                ...(isOldChat ? { backdropFilter: 'blur(var(--public-chat-blur, 8px))' } : {}),
                ...(chatCollapseState === 'open'
                    ? {
                        width: 'min(var(--chat-width, 760px), 100vw)',
                        height: 'min(var(--chat-height, clamp(260px, 34vh, 380px)), 100dvh)',
                    }
                    : {
                        width: 'max-content',
                        maxWidth: '100vw',
                        height: isOldChat ? '40px' : '54px',
                    })
            }}
        >
            {/* TOP ORNATE BAR */}
            <div className={`relative flex items-stretch shrink-0 z-20 w-full ${isOldChat ? 'h-[40px] bg-slate-900/85 border-b border-white/15 px-1.5 gap-1' : 'h-[54px] bg-transparent'}`}>
                {/* Left cap + collapse button */}
                {isOldChat ? (
                    <button
                        type="button"
                        onClick={() => setChatCollapseState(chatCollapseState === 'open' ? 'tabs' : chatCollapseState === 'tabs' ? 'button' : 'open')}
                        className="shrink-0 my-auto w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 flex items-center justify-center cursor-pointer transition"
                        title={chatCollapseState === 'open' ? t("Свернуть до вкладок") : t("Развернуть чат")}
                    >
                        <ChevronDownIcon className={`w-4 h-4 transition-transform ${chatCollapseState === 'open' ? '' : 'rotate-180'}`} />
                    </button>
                ) : (
                    <div className="relative shrink-0 h-full w-[50px]">
                        <img src="/chat-assets/top_left_cap.webp" alt="" className="w-full h-full object-fill pointer-events-none" />
                        <button
                            type="button"
                            onClick={() => setChatCollapseState(chatCollapseState === 'open' ? 'tabs' : chatCollapseState === 'tabs' ? 'button' : 'open')}
                            className="absolute top-[18px] left-[14px] w-[32px] h-[30px] flex items-center justify-center cursor-pointer hover:brightness-125 transition"
                            title={chatCollapseState === 'open' ? t("Свернуть до вкладок") : t("Развернуть чат")}
                        />
                    </div>
                )}

                {/* Scrollable Tabs Strip */}
                <div
                    className="relative flex-1 min-w-0 h-full"
                    style={isOldChat ? undefined : { backgroundImage: "url('/chat-assets/top_rail_tile.webp?v=2')", backgroundRepeat: 'repeat-x', backgroundSize: 'auto 100%' }}
                >
                    <div
                        className={`w-full h-full flex items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-1 text-[12px] sm:text-[13px] font-medium ${isOldChat ? 'py-1' : ''}`}
                        style={isOldChat ? undefined : { paddingTop: 18, paddingBottom: 5 }}
                    >
                        <button
                            type="button"
                            onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('banya'); }}
                            className={`relative shrink-0 h-full px-3 flex items-center justify-center transition-colors cursor-pointer ${activeChatTab === 'banya' ? 'text-white' : 'text-gray-300 hover:text-white'}`}
                        >
                            {tabCrown(activeChatTab === 'banya')}
                            <span className="relative z-20 flex items-center gap-1">{t("Баня")}{isBanned() && <span className="ml-1 text-red-400">({Math.ceil((banEndTime - Date.now()) / 60000)} {t("мин")})</span>}</span>
                            {badge('banya')}
                        </button>

                        {!isBanned() && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('general'); }}
                                    className={`relative shrink-0 h-full px-3.5 flex items-center justify-center transition-colors cursor-pointer ${activeChatTab === 'general' ? 'text-white' : 'text-gray-300 hover:text-white'}`}
                                >
                                    {tabCrown(activeChatTab === 'general')}
                                    <span className="relative z-20 flex items-center gap-1">{t("Общий")}</span>
                                    {badge('general')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('loot'); }}
                                    className={`relative shrink-0 h-full px-3.5 flex items-center justify-center transition-colors cursor-pointer ${activeChatTab === 'loot' ? 'text-white' : 'text-gray-300 hover:text-white'}`}
                                >
                                    {tabCrown(activeChatTab === 'loot')}
                                    <span className="relative z-20 flex items-center gap-1">{t("Находки")}</span>
                                    {badge('loot')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('clan'); }}
                                    className={`relative shrink-0 h-full px-3 flex items-center justify-center transition-colors cursor-pointer ${activeChatTab === 'clan' ? 'text-white' : 'text-gray-300 hover:text-white'}`}
                                >
                                    {tabCrown(activeChatTab === 'clan')}
                                    <span className="relative z-20 flex items-center gap-1">{t("Клан")}</span>
                                    {badge('clan')}
                                </button>
                                {isInClan && (
                                    <button
                                        type="button"
                                        onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('voice'); }}
                                        className={`relative shrink-0 h-full px-3 flex items-center justify-center gap-1 transition-colors cursor-pointer ${activeChatTab === 'voice' ? 'text-emerald-100' : 'text-gray-300 hover:text-white'}`}
                                    >
                                        {tabCrown(activeChatTab === 'voice')}
                                        <span className="relative z-20 flex items-center gap-1">
                                            <span>🎙️</span>
                                            <span>{t("Голосовой")}</span>
                                            {clanVoice?.joined && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                                            {(clanVoice?.peers?.length || 0) > 0 && (
                                                <span className="text-[10px] px-1 rounded-full bg-emerald-500/30 text-emerald-200 font-bold">{clanVoice!.peers.length}</span>
                                            )}
                                        </span>
                                    </button>
                                )}
                                {(sheriffId === user?.uid || deputies.includes(user?.uid || '')) && (
                                    <button
                                        type="button"
                                        onClick={() => { if (chatCollapseState === 'tabs') { setChatCollapseState('open'); } onSwitchChatTab('police'); }}
                                        className={`relative shrink-0 h-full px-3.5 flex items-center justify-center transition-colors cursor-pointer ${activeChatTab === 'police' ? 'text-white' : 'text-gray-300 hover:text-white'}`}
                                    >
                                        {tabCrown(activeChatTab === 'police')}
                                        <span className="relative z-20 flex items-center gap-1">{t("Полиция")}</span>
                                        {badge('police')}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* Right Header: Clean Ornate Sun Opacity + Players(N) + Centered Yellow Orb Resize Handle */}
                {isOldChat ? (
                    <div className="relative shrink-0 h-full flex items-center gap-2 pr-1">
                        <button
                            type="button"
                            data-public-chat-appearance
                            title={t("Внешний вид и прозрачность чата")}
                            aria-label={t("Прозрачность чата")}
                            onClick={e => controls.openOpacity(e.currentTarget)}
                            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition"
                        >
                            <img src="/chat-assets/sun_icon.webp" alt="" className="w-4 h-4 object-contain pointer-events-none" />
                        </button>
                        {chatCollapseState === 'open' ? (
                            <>
                                <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
                                    {t("Игроки")} ({displayedOnlineUsers.length})
                                </span>
                                <button
                                    type="button"
                                    aria-label={t("Изменить размер чата")}
                                    title={t("Потяните, чтобы изменить размер чата")}
                                    onPointerDown={controls.beginResize}
                                    className="w-6 h-6 rounded-md bg-white/10 hover:bg-amber-400/25 text-amber-300 text-xs flex items-center justify-center cursor-nesw-resize transition"
                                >
                                    ↗
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setChatCollapseState('button')}
                                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-red-500/30 text-gray-200 flex items-center justify-center cursor-pointer transition"
                                title={t("Скрыть чат полностью")}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                ) : chatCollapseState === 'open' ? (
                    <div className="relative shrink-0 h-full w-[242px] sm:w-[282px]">
                        <img src="/chat-assets/top_right_players.webp?v=5" alt="" className="w-full h-full object-fill pointer-events-none" />
                        <button
                            type="button"
                            data-public-chat-appearance
                            title={t("Внешний вид и прозрачность чата")}
                            aria-label={t("Прозрачность чата")}
                            onClick={e => controls.openOpacity(e.currentTarget)}
                            className="absolute top-[19px] left-0 w-[34px] h-[29px] rounded-[4px] border border-[#685d79]/85 bg-gradient-to-b from-[#2e273b] via-[#211c2c] to-[#171320] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),inset_0_-1px_0_rgba(0,0,0,0.5)] flex items-center justify-center cursor-pointer hover:brightness-125 transition"
                        >
                            <img
                                src="/chat-assets/sun_icon.webp"
                                alt=""
                                className="w-[22px] h-[22px] object-contain pointer-events-none"
                                style={{ animation: 'chatSunFlash 300s ease-in-out infinite' }}
                            />
                        </button>
                        <div className="absolute top-[18px] left-[56.25%] -translate-x-1/2 w-[140px] h-[30px] flex items-center justify-center text-slate-100 font-semibold text-[12px] pointer-events-none truncate">
                            {t("Игроки")} ({displayedOnlineUsers.length})
                        </div>
                        <button
                            type="button"
                            aria-label={t("Изменить размер чата")}
                            title={t("Потяните, чтобы изменить размер чата")}
                            onPointerDown={controls.beginResize}
                            className="absolute left-[93.6%] top-[46.1%] -translate-x-1/2 -translate-y-1/2 w-[24px] h-[24px] rounded-full cursor-nesw-resize hover:ring-2 hover:ring-amber-400/90 hover:bg-amber-400/20 transition"
                        />
                    </div>
                ) : (
                    <div className="relative shrink-0 h-full flex items-stretch">
                        {/* Sun button with exact tab gap right after last tab */}
                        <div
                            className="h-full flex items-center pr-1.5"
                            style={{ backgroundImage: "url('/chat-assets/top_rail_tile.webp?v=2')", backgroundRepeat: 'repeat-x', backgroundSize: 'auto 100%', paddingTop: 18, paddingBottom: 5 }}
                        >
                            <button
                                type="button"
                                data-public-chat-appearance
                                title={t("Внешний вид и прозрачность чата")}
                                onClick={e => controls.openOpacity(e.currentTarget)}
                                className="w-[30px] h-[29px] rounded-[4px] border border-[#685d79]/85 bg-gradient-to-b from-[#2e273b] via-[#211c2c] to-[#171320] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),inset_0_-1px_0_rgba(0,0,0,0.5)] flex items-center justify-center cursor-pointer hover:brightness-125 transition"
                            >
                                <img
                                    src="/chat-assets/sun_icon.webp"
                                    alt=""
                                    className="w-[22px] h-[22px] object-contain pointer-events-none"
                                    style={{ animation: 'chatSunFlash 300s ease-in-out infinite' }}
                                />
                            </button>
                        </div>
                        {/* Mirrored bat-wing collapse button on right end */}
                        <div className="relative shrink-0 h-full w-[50px]">
                            <img src="/chat-assets/top_left_cap.webp" alt="" className="w-full h-full object-fill scale-x-[-1] pointer-events-none" />
                            <button
                                type="button"
                                onClick={() => setChatCollapseState('button')}
                                className="absolute top-[18px] right-[14px] w-[32px] h-[30px] flex items-center justify-center cursor-pointer hover:brightness-125 transition"
                                title={t("Скрыть чат полностью")}
                            />
                        </div>
                    </div>
                )}
            </div>

            {chatOpen && (
                <div className="flex-1 flex items-stretch min-h-0 w-full relative z-10">
                    {/* Left Ornate Border */}
                    {!isOldChat && (
                        <div className="relative z-10 w-[22px] -mr-[12px] shrink-0" style={{ backgroundImage: "url('/chat-assets/mid_left_border.webp?v=3')", backgroundRepeat: 'repeat-y', backgroundSize: '100% auto' }} />
                    )}

                    {activeChatTab === 'voice' ? (
                        <div className="flex-1 min-w-0 flex flex-col relative overflow-hidden" style={{ backdropFilter: 'blur(var(--public-chat-blur, 0px))' }}>
                            {!isOldChat && <img src="/chat-assets/chat_bg_left.webp" alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" style={{ opacity: 'var(--public-chat-opacity, 0.85)' }} />}
                            <div className="relative z-10 flex-1 flex flex-col min-h-0">
                                <ClanVoicePanel
                                    t={t}
                                    user={user}
                                    clanName={clanName}
                                    isInClan={isInClan}
                                    isClanLeader={isClanLeader}
                                    clanMembers={clanMembers}
                                    allUsers={allUsers}
                                    clanVoice={clanVoice}
                                />
                            </div>
                        </div>
                    ) : activeChatTab === 'clan' && !isInClan ? (
                        <div className="flex-1 min-w-0 flex items-center justify-center text-gray-400 p-4 text-center select-none relative overflow-hidden" style={{ backdropFilter: 'blur(var(--public-chat-blur, 0px))' }}>
                            {!isOldChat && <img src="/chat-assets/chat_bg_left.webp" alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" style={{ opacity: 'var(--public-chat-opacity, 0.85)' }} />}
                            <p className="relative z-10">{t("Вы еще не создали или не вступили в клан.")}</p>
                        </div>
                    ) : (
                        <>
                            <div className="flex-1 min-w-0 flex flex-col relative overflow-hidden chat-messages-container" style={{ backdropFilter: 'blur(var(--public-chat-blur, 0px))' }}>
                                {!isOldChat && (
                                    <>
                                        <img src="/chat-assets/chat_bg_left.webp" alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" style={{ opacity: 'var(--public-chat-opacity, 0.85)' }} />
                                        <img src="/chat-assets/corner_wing_left.webp" alt="" className="absolute -bottom-[1px] -left-[3px] w-[44px] h-[45px] object-contain pointer-events-none z-10" />
                                        <img src="/chat-assets/corner_wing_right.webp" alt="" className="absolute -bottom-[1px] -right-[2px] w-[44px] h-[45px] object-contain pointer-events-none z-10" />
                                    </>
                                )}
                                <div
                                    ref={chatMessagesRef}
                                    className="relative z-10 flex-grow overflow-y-auto p-2 space-y-1 bg-transparent chat-messages public-chat-scrollbar"
                                    style={{
                                        fontSize: activeFontSize,
                                        maskImage: 'linear-gradient(to bottom, transparent 0px, black 6px, black calc(100% - 6px), transparent 100%)',
                                        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0px, black 6px, black calc(100% - 6px), transparent 100%)',
                                    }}
                                    onScroll={handleChatScroll}
                                >
                                        {orderedChatMessages.map((msg, idx) => {
                                            const senderText = msg.type === 'system' ? t('Система') : uiText(msg.sender);
                                            const senderLower = senderText.toLowerCase();
                                            const msgCoords = msg.teleportCoordinates || (() => {
                                                const m = (msg.text || '').match(/\[(\d+)[,\s]+(\d+)\]/);
                                                if (m) return { x: Number(m[1]), y: Number(m[2]) };
                                                const m2 = (msg.text || '').match(/сектор[еа]?\s+(\d+)[-.](\d+)/i);
                                                if (m2) return { x: (Number(m2[1]) - 1) * 200 + 100, y: (Number(m2[2]) - 1) * 200 + 100 };
                                                return null;
                                            })();
                                            const isSystemMessage = msg.type === 'system' || senderLower.includes('система');
                                            const isQueen = Boolean(msg.senderId && queenId && msg.senderId === queenId);
                                            const roleBadge = resolveChatRoleBadge(msg.senderId, sheriffId, deputies);
                                            const isBorisBurda = !isSystemMessage && (
                                                msg.sender?.trim().toLowerCase() === 'borisburda' ||
                                                msg.senderId === 'uxiuqgl79m6cn0w' ||
                                                allUsers[msg.senderId || '']?.name?.trim().toLowerCase() === 'borisburda' ||
                                                allUsers[msg.senderId || '']?.username?.trim().toLowerCase() === 'borisburda'
                                            );
                                            const msgTitle = !isSystemMessage
                                                ? (msg.title || (msg.senderId ? (allUsers[msg.senderId]?.selectedTitle || allUsers[msg.senderId]?.data?.selectedTitle) : null))
                                                : null;

                                            const parsed = parseAddressedMessage(
                                                msg.text,
                                                isSystemMessage,
                                                (msg as any).targetUserName,
                                                allUsers,
                                                onlineUsers,
                                                playerName
                                            );
                                            const isAddressedToMe = Boolean(
                                                !isSystemMessage &&
                                                parsed.targetName &&
                                                playerName &&
                                                parsed.targetName.trim().toLowerCase() === playerName.trim().toLowerCase()
                                            );

                                            const msgIdStr = String(msg.id);
                                            const isHovered = hoveredMsgId === msgIdStr;
                                            const isPickerOpen = activeReactionPickerMsgId === msgIdStr;

                                            return (
                                                <div
                                                    key={msg.id}
                                                    data-public-message={String(msg.id)}
                                                    onClick={event => controls.openDelete(msg, event)}
                                                    style={{ fontSize: activeFontSize, lineHeight: 1.35 }}
                                                    className={`relative group break-words transition-all duration-200 rounded px-1.5 py-1 my-0.5 ${
                                                        isAddressedToMe
                                                            ? 'bg-amber-500/10 border-l-2 border-amber-400 pl-2'
                                                            : 'hover:bg-white/[0.04]'
                                                    }`}
                                                    onMouseEnter={() => setHoveredMsgId(msgIdStr)}
                                                    onMouseLeave={() => setHoveredMsgId(null)}
                                                >
                                                    {msg.replyTo && <button type="button" className="public-chat-reply-quote" title={t("Перейти к исходному сообщению")}
                                                        onClick={event => { event.stopPropagation(); if (!controls.jump(msg.replyTo!.id)) alert(t('Исходное сообщение уже недоступно в загруженной истории.')); }}>
                                                        <strong>{uiText(msg.replyTo.sender)}</strong><span>{uiText(msg.replyTo.text)}</span>
                                                    </button>}

                                                    {/* Floating Telegram / WhatsApp Reaction Bar (only opens when smiley button is clicked) */}
                                                    {isPickerOpen && !isSystemMessage && (
                                                        <div
                                                            className={`absolute right-0 sm:right-2 ${idx === 0 ? 'top-8' : '-top-11'} z-30 max-w-[min(390px,calc(100vw-36px))] flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/95 border border-purple-500/50 shadow-[0_8px_30px_rgba(0,0,0,0.9)] backdrop-blur-md animate-reaction-pop select-none overflow-x-auto public-chat-scrollbar`}
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            {TELEGRAM_REACTIONS.map((rDef) => {
                                                                const hasReacted = Boolean(user?.uid && msg.reactions?.[rDef.id]?.includes(user.uid));
                                                                return (
                                                                    <button
                                                                        key={rDef.id}
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            onToggleReaction?.(msg.id, rDef.id);
                                                                            setActiveReactionPickerMsgId(null);
                                                                        }}
                                                                        title={t(rDef.label)}
                                                                        className={`reaction-emoji-btn shrink-0 relative group/btn p-0.5 sm:p-1 rounded-full transition-all focus:outline-none ${
                                                                            hasReacted ? 'ring-2 ring-purple-400 bg-purple-500/30' : 'hover:bg-white/10'
                                                                        }`}
                                                                    >
                                                                        <ReactionIcon reaction={rDef} label={t(rDef.label)} className="w-7 h-7 sm:w-8 sm:h-8 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)] pointer-events-none" />
                                                                        {/* Tooltip on individual emoji hover */}
                                                                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-0.5 rounded-lg bg-black/95 border border-purple-500/40 text-[10px] text-white font-black opacity-0 group-hover/btn:opacity-100 transition-all pointer-events-none whitespace-nowrap shadow-xl">
                                                                            {t(rDef.label)}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    <span className="text-gray-500 text-[11px] mr-1.5 inline-block">
                                                        [{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}]
                                                    </span>
                                                    {!isSystemMessage && (
                                                        isQueen ? (
                                                            <img
                                                                src={CROWN_REACTION_URL}
                                                                className="w-4 h-4 inline-block mr-1 align-middle object-contain translate-y-[-1px] cursor-pointer hover:scale-110 transition-transform"
                                                                alt={t("Королева")}
                                                                onClick={(e) => { e.stopPropagation(); handleReplyToUser(msg.sender); }}
                                                                title={t("Нажмите, чтобы ответить")}
                                                            />
                                                        ) : roleBadge === 'sheriff' || roleBadge === 'deputy' ? (
                                                            <RoleShieldBadge
                                                                role={roleBadge}
                                                                size={17}
                                                                aria-label={roleBadge === 'sheriff' ? t("Шериф") : t("Помощник шерифа")}
                                                                title={roleBadge === 'sheriff' ? t("Шериф") : t("Помощник шерифа")}
                                                                className="mr-1 translate-y-[-1px] cursor-pointer hover:scale-110 transition-transform"
                                                                onClick={(e) => { e.stopPropagation(); handleReplyToUser(msg.sender); }}
                                                            />
                                                        ) : (
                                                            <img
                                                                src={getLevelIcon(getUserLevel(msg.sender, msg.senderId))}
                                                                className="w-4 h-4 inline-block mr-1 align-middle object-contain translate-y-[-1px] cursor-pointer hover:scale-110 transition-transform"
                                                                alt="Level"
                                                                onClick={(e) => { e.stopPropagation(); handleReplyToUser(msg.sender); }}
                                                                title={t("Нажмите, чтобы ответить")}
                                                            />
                                                        )
                                                    )}
                                                    {msgTitle && (
                                                        <AchievementTitle value={msgTitle} size={20} badgeClassName="mr-1" labelText={uiText(msgTitle)} className="text-yellow-400 font-extrabold text-[10px] mr-1 bg-yellow-500/10 border border-yellow-500/30 px-1 py-0.2 rounded shadow-sm inline-block" />
                                                    )}
                                                    {isBorisBurda && (
                                                        <span className="text-red-500 font-extrabold text-[10px] mr-1 bg-red-500/20 border border-red-500/50 px-1 py-0.2 rounded shadow-sm inline-block">
                                                            Admin
                                                        </span>
                                                    )}
                                                    <span
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (!isSystemMessage) handleReplyToUser(msg.sender);
                                                        }}
                                                        className={`font-bold mr-1 ${isSystemMessage ? 'text-red-500 cursor-default' : isQueen ? 'text-[#a6ddd6] cursor-pointer hover:underline' : 'text-blue-400 cursor-pointer hover:underline'}`}
                                                        title={!isSystemMessage ? t("Нажмите, чтобы ответить игроку") : undefined}
                                                    >
                                                        {senderText}:
                                                    </span>

                                                    {parsed.targetName && (
                                                        <span
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleReplyToUser(parsed.targetName!);
                                                            }}
                                                            className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 mr-1 rounded cursor-pointer transition-all ${
                                                                isAddressedToMe
                                                                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/50 hover:bg-amber-400/30 shadow-[0_0_8px_rgba(251,191,36,0.2)]'
                                                                    : 'bg-gradient-to-b from-[#2c2642] to-[#1a162a] text-purple-200 border border-purple-500/55 hover:border-purple-400 shadow-[inset_0_0_8px_rgba(139,92,246,0.25)]'
                                                            }`}
                                                            title={t("Нажмите, чтобы ответить")}
                                                        >
                                                            [{t('для')} {parsed.targetName}]
                                                        </span>
                                                    )}

                                                    <span className={
                                                        isQueen
                                                            ? 'text-[#a6ddd6] font-bold'
                                                            : isBorisBurda
                                                            ? 'text-[#BAE6FD] font-semibold drop-shadow-[0_1px_3px_rgba(56,189,248,0.5)]'
                                                            : (msg.type === 'shout' ? 'text-blue-400 font-bold uppercase' : (isSystemMessage ? 'text-red-400 font-semibold' : 'text-gray-200'))
                                                    }>
                                                        {msg.voiceUrl ? (
                                                            <ChatVoiceMessagePlayer
                                                                url={msg.voiceUrl}
                                                                duration={msg.voiceDuration}
                                                                expiresAt={msg.voiceExpiresAt}
                                                                isOwn={Boolean(user?.uid && msg.senderId === user.uid)}
                                                                t={t}
                                                            />
                                                        ) : (
                                                            renderMessageText(parsed.cleanText)
                                                        )}
                                                    </span>
                                                    {(() => {
                                                        if (!msgCoords) return null;
                                                        return (
                                                            <span
                                                                onClick={() => handleSectorTeleport(msgCoords.x, msgCoords.y)}
                                                                className="ml-2 text-green-400 font-bold cursor-pointer hover:text-green-300 hover:underline inline-flex items-center text-xs group/teleport"
                                                                title={t("Телепортироваться в сектор")}
                                                            >
                                                                <img
                                                                    src="/Chat/icons/compass.webp"
                                                                    alt={t("ТУТ")}
                                                                    className="w-4 h-4 mr-1 object-contain inline-block group-hover/teleport:scale-125 transition-transform drop-shadow"
                                                                    onError={(e) => {
                                                                        (e.target as HTMLElement).style.display = 'none';
                                                                    }}
                                                                />
                                                                {t("ТУТ")}
                                                            </span>
                                                        );
                                                    })()}

                                                    {/* Action buttons (Delete, Reaction, Reply) */}
                                                    {!isSystemMessage ? (
                                                        <div
                                                            className={`opacity-0 group-hover:opacity-100 transition-all duration-150 absolute right-1.5 top-1 z-20 flex items-center gap-1 ${
                                                                (isPickerOpen || isHovered) ? '!opacity-100' : ''
                                                            }`}
                                                        >
                                                            {isAdmin && (
                                                                <button
                                                                    type="button"
                                                                    title={t("Удалить сообщение для всех")}
                                                                    aria-label={t("Удалить сообщение")}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        onAdminDeleteMessage?.(msg.id);
                                                                    }}
                                                                    className="w-6 h-6 rounded-md bg-red-950/90 hover:bg-red-900 border border-red-500/40 hover:border-red-400 text-red-200 flex items-center justify-center shadow-lg transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            )}
                                                            {msgCoords && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleSectorTeleport(msgCoords.x, msgCoords.y);
                                                                    }}
                                                                    title={t("Телепортироваться в сектор")}
                                                                    aria-label={t("Телепортироваться в сектор")}
                                                                    className={chatTeleportButton}
                                                                >
                                                                    <img
                                                                        src="/Chat/icons/compass.webp"
                                                                        alt={t("ТУТ")}
                                                                        className={chatReactionImage}
                                                                    />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setActiveReactionPickerMsgId(prev => prev === msgIdStr ? null : msgIdStr);
                                                                }}
                                                                title={t("Добавить реакцию")}
                                                                className={`${chatReactionButton} ${
                                                                    isPickerOpen ? 'ring-2 ring-yellow-400/60 border-yellow-400 bg-purple-950/80' : ''
                                                                }`}
                                                            >
                                                                <img
                                                                    src="/Chat/icons/smiley.webp"
                                                                    alt={t("Реакция")}
                                                                    className={chatReactionImage}
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label={t("Ответить на сообщение")}
                                                                title={t("Ответить на сообщение")}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    controls.setReply(msg);
                                                                    if (msg.sender) handleReplyToUser(msg.sender);
                                                                    chatInputRef.current?.focus();
                                                                }}
                                                                className={chatReplyButton}
                                                            >
                                                                <Reply size={13} />
                                                            </button>
                                                            {onForwardMessage && (msg.text?.trim() || msgCoords) && <ForwardChatButton language={language} onClick={() => onForwardMessage(msg.text, senderText, undefined, msgCoords ?? undefined)} />}
                                                        </div>
                                                    ) : (
                                                        <div className="absolute right-1.5 top-1 z-20 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                                                            {msgCoords && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleSectorTeleport(msgCoords.x, msgCoords.y);
                                                                    }}
                                                                    title={t("Телепортироваться в сектор")}
                                                                    aria-label={t("Телепортироваться в сектор")}
                                                                    className={chatTeleportButton}
                                                                >
                                                                    <img
                                                                        src="/Chat/icons/compass.webp"
                                                                        alt={t("ТУТ")}
                                                                        className={chatReactionImage}
                                                                    />
                                                                </button>
                                                            )}
                                                            {onForwardMessage && msgCoords && <ForwardChatButton language={language} onClick={() => onForwardMessage(msg.text, msg.sender, undefined, msgCoords)} />}
                                                            {isAdmin && (
                                                                <button
                                                                    type="button"
                                                                    title={t("Удалить сообщение для всех")}
                                                                    aria-label={t("Удалить сообщение")}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        onAdminDeleteMessage?.(msg.id);
                                                                    }}
                                                                    className="opacity-0 group-hover:opacity-100 transition-all duration-150 w-6 h-6 rounded-md bg-red-950/90 hover:bg-red-900 border border-red-500/40 text-red-200 flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 cursor-pointer"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Active Reaction Badges below the message */}
                                                    {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                                                        <div className="flex flex-wrap items-center gap-1 mt-1 pl-0.5">
                                                            {Object.entries(msg.reactions).map(([rId, uids]) => {
                                                                if (!Array.isArray(uids) || uids.length === 0) return null;
                                                                const rDef = TELEGRAM_REACTIONS.find(r => r.id === rId);
                                                                if (!rDef) return null;
                                                                const hasReacted = Boolean(user?.uid && uids.includes(user.uid));
                                                                const reactorNames = uids
                                                                    .map(uid => allUsers[uid]?.name || allUsers[uid]?.username || (uid === user?.uid ? t('Вы') : t('Игрок')))
                                                                    .slice(0, 5)
                                                                    .join(', ') + (uids.length > 5 ? ` ${t('и еще {0}', uids.length - 5)}` : '');

                                                                return (
                                                                    <button
                                                                        key={rId}
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            onToggleReaction?.(msg.id, rId);
                                                                        }}
                                                                        title={`${t(rDef.label)}: ${reactorNames}`}
                                                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold transition-all transform active:scale-95 border ${
                                                                            hasReacted
                                                                                ? 'bg-purple-900/40 border-purple-400 text-purple-200 shadow-[0_0_12px_rgba(168,85,247,0.35)] ring-1 ring-purple-400/50'
                                                                                : 'bg-black/60 border-white/10 hover:border-purple-400/40 text-gray-300 hover:text-white hover:bg-white/10'
                                                                        }`}
                                                                    >
                                                                        <ReactionIcon reaction={rDef} label={t(rDef.label)} className="w-5 h-5 object-contain inline-block pointer-events-none" />
                                                                        <span className="text-[11px] font-extrabold">{uids.length}</span>
                                                                    </button>
                                                                );
                                                            })}
                                                            {msgCoords && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleSectorTeleport(msgCoords.x, msgCoords.y);
                                                                    }}
                                                                    title={t("Телепортироваться в сектор")}
                                                                    aria-label={t("Телепортироваться в сектор")}
                                                                    className={chatTeleportButton}
                                                                >
                                                                    <img
                                                                        src="/Chat/icons/compass.webp"
                                                                        alt={t("ТУТ")}
                                                                        className={chatReactionImage}
                                                                    />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setActiveReactionPickerMsgId(prev => prev === msgIdStr ? null : msgIdStr);
                                                                }}
                                                                className="w-5 h-5 rounded-full bg-black/40 hover:bg-white/10 border border-white/15 flex items-center justify-center text-[11px] text-gray-400 hover:text-white transition-all"
                                                                title={t("Добавить реакцию")}
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {orderedChatMessages.length === 0 && (
                                            <div className="text-gray-500 text-center italic pt-4 text-sm">{t("Сообщений пока нет...")}</div>
                                        )}
                                    </div>
                                </div>

                                {/* Center Vertical Divider */}
                                <div className="relative w-[22px] shrink-0 flex items-center justify-center" style={{ backgroundImage: "url('/chat-assets/mid_divider_tile.webp')", backgroundRepeat: 'repeat-y', backgroundSize: '100% auto' }}>
                                    <img src="/chat-assets/mid_divider_gem.webp?v=2" alt="" className="w-[26px] h-[75px] max-w-none pointer-events-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]" />
                                </div>

                                {/* Players Sidebar */}
                                <div className={`relative overflow-hidden w-[178px] sm:w-[220px] shrink-0 flex flex-col chat-players-sidebar ${isOldChat ? 'border-l border-white/15 bg-slate-900/45' : ''}`} style={{ backdropFilter: 'blur(var(--public-chat-blur, 0px))' }}>
                                    {!isOldChat && <img src="/chat-assets/chat_bg_right.webp" alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" style={{ opacity: 'var(--public-chat-opacity, 0.85)' }} />}
                                    <img src="/chat-assets/corner_wing_left.webp" alt="" className="absolute -bottom-[1px] -left-[2px] w-[44px] h-[45px] object-contain pointer-events-none z-10" />
                                    <img src="/chat-assets/corner_wing_right.webp" alt="" className="absolute -bottom-[1px] -right-[2px] w-[44px] h-[45px] object-contain pointer-events-none z-10" />
                                    <div className="relative z-10 overflow-y-auto flex-grow p-2 space-y-1 public-chat-scrollbar">
                                        {displayedOnlineUsers.map((u, idx) => {
                                            const isQueen = u.uid === queenId;
                                            const roleBadge = resolveChatRoleBadge(u.uid, sheriffId, deputies);
                                            const uTitle = allUsers[u.uid]?.selectedTitle || allUsers[u.uid]?.data?.selectedTitle;
                                            const isUserBorisBurda = u.name?.trim().toLowerCase() === 'borisburda' || u.uid === 'uxiuqgl79m6cn0w' || allUsers[u.uid]?.username?.trim().toLowerCase() === 'borisburda' || allUsers[u.uid]?.name?.trim().toLowerCase() === 'borisburda';
                                            return (
                                                <div key={idx} className={`text-sm truncate flex items-center ${isQueen ? 'text-[#a6ddd6]' : u.name === playerName ? 'text-green-400 font-bold' : 'text-gray-300'}`}>
                                                    {isUserBorisBurda && (
                                                        <span className="text-red-500 font-extrabold text-[10px] mr-1 bg-red-500/20 border border-red-500/50 px-1 py-0.2 rounded shadow-sm inline-block">Admin</span>
                                                    )}
                                                    {uTitle && (
                                                        <AchievementTitle value={uTitle} size={20} badgeClassName="mr-1" labelText={uiText(uTitle)} className="text-yellow-400 font-extrabold text-[10px] mr-1 truncate" />
                                                    )}
                                                    <span
                                                        onClick={(e) => handleChatUserClick(u.name, u.uid, e)}
                                                        className="cursor-pointer hover:text-white hover:underline truncate"
                                                        title={t("Открыть профиль игрока")}
                                                    >
                                                        {uiText(u.name)}
                                                    </span>
                                                    <img
                                                        src={isQueen ? CROWN_REACTION_URL : getLevelIcon(allUsers[u.uid]?.level || 1)}
                                                        className="w-4 h-4 ml-1 object-contain translate-y-[-1px] shrink-0 cursor-pointer hover:scale-110 transition-transform"
                                                        alt={isQueen ? t("Королева") : "Level"}
                                                        onClick={(e) => handleChatUserClick(u.name, u.uid, e)}
                                                        title={t("Открыть профиль игрока")}
                                                    />
                                                    {(roleBadge === 'sheriff' || roleBadge === 'deputy') && (
                                                        <span
                                                            className="inline-flex ml-1 shrink-0"
                                                            title={roleBadge === 'sheriff' ? t("Шериф") : t("Помощник шерифа")}
                                                        >
                                                            <RoleShieldBadge
                                                                role={roleBadge}
                                                                size={17}
                                                                aria-label={roleBadge === 'sheriff' ? t("Шериф") : t("Помощник шерифа")}
                                                                className="cursor-pointer hover:scale-110 transition-transform"
                                                                onClick={(e) => handleChatUserClick(u.name, u.uid, e)}
                                                            />
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {!showEmojiPicker && !isRecordingVoice && !sendingVoice && (
                                        <QuickChatEmojiBar draftStore={chatDraftStore} onInsert={handleEmojiClick} translate={t} placement="sidebar" />
                                    )}
                                </div>
                        </>
                    )}

                    {/* Right Ornate Border */}
                    {!isOldChat && (
                        <div className="relative z-10 w-[22px] -ml-[11px] shrink-0" style={{ backgroundImage: "url('/chat-assets/mid_right_border.webp?v=2')", backgroundRepeat: 'repeat-y', backgroundSize: '100% auto' }} />
                    )}
                </div>
            )}

            {chatOpen && activeChatTab !== 'voice' && !(activeChatTab === 'clan' && !isInClan) && (
                <>
                    {controls.reply && (
                        <div className="mx-[19px] px-3 py-1.5 flex items-center justify-between gap-2 bg-[#1a1528]/95 border-t border-x border-purple-500/45 border-l-2 border-l-purple-400 text-xs text-slate-200 shadow-lg">
                            <button
                                type="button"
                                onClick={() => controls.jump(controls.reply!.id)}
                                className="min-w-0 flex-1 text-left truncate flex items-center gap-1.5 hover:text-white transition cursor-pointer"
                            >
                                <span className="text-[11px] uppercase tracking-wide font-bold text-purple-300 shrink-0">{t("Ответ")}:</span>
                                <strong className="text-sky-300 shrink-0">{uiText(controls.reply.sender)}</strong>
                                <span className="text-slate-300 truncate">{uiText(controls.reply.text)}</span>
                            </button>
                            <button
                                type="button"
                                aria-label={t("Отменить ответ")}
                                title={t("Отменить ответ")}
                                onClick={() => controls.setReply(null)}
                                className="w-6 h-6 shrink-0 rounded-md bg-white/10 hover:bg-red-500/30 border border-white/15 hover:border-red-400/60 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
                    <div className={`relative flex items-stretch shrink-0 z-20 w-full chat-input-area ${isOldChat ? 'h-[44px] bg-slate-900/90 border-t border-white/15 px-2 py-1.5 gap-1.5 items-center' : 'h-[54px] bg-transparent'}`}>
                        {showEmojiPicker && createPortal(
                            <div ref={emojiPickerRef} role="dialog" aria-label={t("Смайлики и стикеры")} className="public-chat-emoji-picker public-chat-scrollbar"
                                style={{ left: emojiBox.left, bottom: emojiBox.bottom, maxHeight: emojiBox.height }}>
                                {KOLOBOK_EMOJIS.map((emoji, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => handleEmojiClick(emoji.code)}
                                        className="hover:bg-purple-500/20 active:scale-90 p-1 rounded-lg flex items-center justify-center transition-all"
                                        title={emoji.code}
                                    >
                                        <img
                                            src={emoji.url}
                                            alt={emoji.code}
                                            loading="lazy"
                                            className={`${emoji.isSticker ? 'w-14 h-14' : 'w-10 h-10'} object-contain`}
                                        />
                                    </button>
                                ))}
                            </div>, document.body
                        )}

                        {!isOldChat && <img src="/chat-assets/bot_left_cap.webp" alt="" className="w-[48px] h-full shrink-0 object-fill pointer-events-none" />}

                        {/* Flexible Input Box */}
                        <div
                            className={`relative z-10 flex-1 min-w-0 h-full flex items-center ${isOldChat ? 'bg-black/45 border border-white/15 rounded-lg px-2' : '-ml-[18px]'}`}
                            style={isOldChat ? undefined : { backgroundImage: "url('/chat-assets/bot_input_tile.webp')", backgroundRepeat: 'repeat-x', backgroundSize: 'auto 100%' }}
                        >
                            <div className="w-full flex items-center px-1" style={{ marginTop: 1, height: 30 }}>
                                {isRecordingVoice || sendingVoice ? (
                                    <div className="w-full h-full mr-[8px] bg-red-950/90 border border-red-400/70 rounded px-2 flex items-center justify-between gap-2 text-xs text-red-100 shadow-[inset_0_0_8px_rgba(239,68,68,0.25)]">
                                        <span className="flex items-center gap-1.5 truncate">
                                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                                            <span className="font-semibold">
                                                {sendingVoice
                                                    ? t('Отправка голосового...')
                                                    : `${t('Запись')}: 0:${String(recordingSec).padStart(2, '0')} / 1:00`}
                                            </span>
                                        </span>
                                        {!sendingVoice && (
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={stopAndSendVoiceRecording}
                                                    className="px-1.5 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                                                    title={t('Остановить и отправить голосовое')}
                                                >
                                                    <Square className="w-2.5 h-2.5 fill-current" />
                                                    <span>{t('Стоп')}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={cancelVoiceRecording}
                                                    className="p-0.5 rounded hover:bg-red-500/40 text-red-200 hover:text-white transition cursor-pointer"
                                                    title={t('Отмена')}
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="w-full h-full flex items-center min-w-0">
                                        {replyTargetChip && (
                                            <button
                                                type="button"
                                                onClick={() => { setReplyTargetChip(null); chatInputRef.current?.focus(); }}
                                                className="shrink-0 mr-1.5 px-2 py-0.5 rounded bg-gradient-to-b from-[#2c2642] to-[#1a162a] border border-purple-500/60 text-[11px] font-medium text-purple-200 flex items-center gap-1 shadow-[inset_0_0_8px_rgba(139,92,246,0.25)] hover:border-purple-400 transition cursor-pointer max-w-[160px]"
                                                title={t("Нажмите, чтобы убрать")}
                                            >
                                                <span className="truncate">[{t("для")} {replyTargetChip}]</span>
                                                <X className="w-3 h-3 text-purple-300 shrink-0" />
                                            </button>
                                        )}
                                        <ChatDraftInput
                                            draftStore={chatDraftStore}
                                            splitReactions={splitQuickChatReactions}
                                            inputRef={chatInputRef}
                                            type="text"
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send('normal');
                                                if (e.key === 'Backspace' && !(chatInputRef.current?.value || '') && replyTargetChip) {
                                                    setReplyTargetChip(null);
                                                }
                                            }}
                                            style={{ fontSize: activeFontSize }}
                                            className="min-w-0 flex-1 h-full bg-transparent text-white px-1 focus:outline-none placeholder-gray-400"
                                            placeholder={t("Напишите сообщение...")}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Right Ornate Action Buttons */}
                        {isOldChat ? (
                            <div className="relative shrink-0 flex items-center gap-1">
                                {onSendVoiceMessage && (
                                    <button
                                        type="button"
                                        disabled={sendingVoice}
                                        onClick={() => isRecordingVoice ? stopAndSendVoiceRecording() : void startVoiceRecording()}
                                        className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition border ${
                                            isRecordingVoice
                                                ? 'bg-red-600/80 border-red-400 text-white animate-pulse'
                                                : 'bg-white/10 hover:bg-white/20 border-white/15 text-gray-200'
                                        }`}
                                        title={isRecordingVoice ? t("Остановить и отправить голосовое") : t("Записать голосовое сообщение")}
                                    >
                                        <Mic className="w-4 h-4" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    ref={emojiButtonRef}
                                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition border ${showEmojiPicker ? 'bg-amber-500/30 border-amber-400 text-amber-200' : 'bg-white/10 hover:bg-white/20 border-white/15 text-gray-200'}`}
                                    title={t("Смайлики и стикеры")}
                                >
                                    <SmileyIcon className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void send('normal')}
                                    disabled={sending}
                                    className="px-3 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer transition"
                                >
                                    {t("Отправить")}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSendLocation}
                                    disabled={isLocationCooldown}
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition border border-white/15 ${isLocationCooldown ? 'opacity-35 cursor-not-allowed bg-white/5' : 'bg-white/10 hover:bg-white/20 text-emerald-300'}`}
                                    title={isLocationCooldown ? t("Подождите...") : t("Отправить текущее местоположение (ТУТ)")}
                                >
                                    <CompassIcon className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void send('shout')}
                                    className="px-2.5 h-8 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer transition"
                                >
                                    {t("Крик")}
                                </button>
                            </div>
                        ) : (
                        <div className="relative shrink-0 h-full w-[320px]">
                            <img src="/chat-assets/bot_right_actions.webp?v=3" alt="" className="w-full h-full object-fill pointer-events-none" />
                            {onSendVoiceMessage && (
                                <button
                                    type="button"
                                    disabled={sendingVoice}
                                    onClick={() => isRecordingVoice ? stopAndSendVoiceRecording() : void startVoiceRecording()}
                                    className={`absolute left-[5.4%] top-[22.7%] w-[7.4%] h-[54.5%] rounded-[4px] flex items-center justify-center cursor-pointer transition ${
                                        isRecordingVoice
                                            ? 'bg-red-500/25 ring-1 ring-red-400/90 shadow-[0_0_10px_rgba(239,68,68,0.75)] animate-pulse'
                                            : 'hover:bg-white/15 hover:shadow-[0_0_10px_rgba(255,255,255,0.45),inset_0_0_6px_rgba(255,255,255,0.22)]'
                                    }`}
                                    title={isRecordingVoice ? t("Остановить и отправить голосовое") : t("Записать голосовое сообщение")}
                                />
                            )}
                            <button
                                type="button"
                                ref={emojiButtonRef}
                                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                className={`absolute left-[15.9%] top-[22.7%] w-[7.5%] h-[54.5%] rounded-[4px] cursor-pointer transition hover:bg-white/15 hover:shadow-[0_0_10px_rgba(255,255,255,0.45),inset_0_0_6px_rgba(255,255,255,0.22)] ${showEmojiPicker ? 'ring-1 ring-amber-400/90 bg-white/10' : ''}`}
                                title={t("Смайлики и стикеры")}
                            />
                            <button
                                type="button"
                                onClick={() => void send('normal')}
                                disabled={sending}
                                className="group absolute left-[26.8%] top-[20%] w-[37.5%] h-[56%] flex items-center justify-center text-white text-[12px] font-bold tracking-wide cursor-pointer active:scale-[0.98] transition drop-shadow"
                            >
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-[1px] opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                                    style={{
                                        clipPath: 'polygon(12% 0%, 88% 0%, 100% 50%, 88% 100%, 12% 100%, 0% 50%)',
                                        background: 'radial-gradient(ellipse at center, rgba(243,232,255,0.62) 0%, rgba(192,132,252,0.42) 55%, rgba(147,51,234,0.18) 100%)',
                                        boxShadow: 'inset 0 0 14px rgba(243,232,255,0.9)',
                                    }}
                                />
                                <span className="relative z-10">{t("Отправить")}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleSendLocation}
                                disabled={isLocationCooldown}
                                className={`absolute left-[66.6%] top-[21%] w-[8.4%] h-[55%] rounded-[4px] overflow-hidden flex items-center justify-center cursor-pointer transition ${
                                    isLocationCooldown ? 'opacity-35 cursor-not-allowed' : 'hover:bg-white/15 hover:shadow-[0_0_10px_rgba(255,255,255,0.45),inset_0_0_6px_rgba(255,255,255,0.22)]'
                                }`}
                                title={isLocationCooldown ? t("Подождите...") : t("Отправить текущее местоположение (ТУТ)")}
                            >
                                {!isLocationCooldown && (
                                    <span
                                        className="absolute inset-y-0 w-[65%] bg-gradient-to-r from-transparent via-amber-200/75 to-transparent pointer-events-none"
                                        style={{ animation: 'chatCompassShimmer 2.8s ease-in-out infinite' }}
                                    />
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => void send('shout')}
                                className="group absolute left-[76.5%] top-[20%] w-[19.6%] h-[56%] flex items-center justify-center text-amber-50 text-[12px] font-bold tracking-wide cursor-pointer active:scale-[0.98] transition drop-shadow"
                            >
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-[1px] opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                                    style={{
                                        clipPath: 'polygon(16% 0%, 84% 0%, 100% 50%, 84% 100%, 16% 100%, 0% 50%)',
                                        background: 'radial-gradient(ellipse at center, rgba(254,243,199,0.62) 0%, rgba(251,191,36,0.42) 55%, rgba(217,119,6,0.18) 100%)',
                                        boxShadow: 'inset 0 0 14px rgba(254,249,195,0.9)',
                                    }}
                                />
                                <span className="relative z-10">{t("Крик")}</span>
                            </button>
                        </div>
                        )}
                    </div>
                </>
            )}
        </div>
        </>
    );
});
