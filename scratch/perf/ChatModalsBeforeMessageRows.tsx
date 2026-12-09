import { createChatDraftStore } from '/src/game/chat/chatDraftStore.js';
import { ChatDraftInput, ChatDraftSendButton } from '/src/components/game/ChatDraftInput';
import { createPortal } from 'react-dom';
import React, { memo, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { CloseIcon, UserIcon, SmileyIcon } from '/components/IconComponents';
import type { PrivateMessage } from '/types';
import { KOLOBOK_EMOJIS } from '/src/game/chat/chatEmojis';
import { repairMojibakeCp1251Utf8 } from '/src/game/utils/mojibake.js';
import { TELEGRAM_REACTIONS } from '/src/components/game/ChatPanel';

export interface ShoutModalProps {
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
    user: { uid: string } | null;
    playerAvatar: string | null;
    playerName: string;
    onSendPrivateMessage: (text: string, imagePayload?: { url: string; expiresAt: number }, replyTo?: { id: string; text: string; senderName: string }) => Promise<boolean>;
    chatMode?: 'mail' | 'private';
    onToggleChatMode?: (mode: 'mail' | 'private') => void;
    isAnonymousMessage?: boolean;
    chatFontSize?: 'small' | 'normal' | 'large' | 'xlarge';
    onToggleReaction?: (messageId: string, reactionId: string) => void;
    targetUserIsOnline?: boolean;
    onDeleteMessage?: (messageId: string, scope: 'self' | 'both') => Promise<void>;
}

const SHOUT_COST_ENERGY = 10;
const SHOUT_COST_GOLD = 1000;

const FONT_SIZE_PX_MAP: Record<string, string> = {
    small: '12px',
    normal: '14px',
    large: '16px',
    xlarge: '18px',
};

// Подготовка регулярного выражения для смайликов и стикеров
const sortedEmojis = [...KOLOBOK_EMOJIS].sort((a, b) => b.code.length - a.code.length);
const emojiRegex = new RegExp(`(${sortedEmojis.map(e => e.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');

const renderMessageWithEmojis = (text: string) => {
    const safeText = repairMojibakeCp1251Utf8(String(text || ''));
    if (!safeText) return null;

    const parts = safeText.split(emojiRegex);
    return parts.map((part, index) => {
        const emoji = KOLOBOK_EMOJIS.find(e => e.code === part);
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
        return <span key={index}>{part}</span>;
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
    isOpen,
    onClose,
    chatInput,
    playerEnergy,
    playerGold,
    coinImageUrl,
    onConfirmShout,
    isQueen = false
}) => {
    if (!isOpen) return null;

    return (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50 p-3 sm:p-4 animate-fade-in" onClick={onClose}>
            <div className="w-full max-w-md bg-gradient-to-b from-gray-900 via-gray-950 to-black border-2 border-purple-500/50 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.3)] flex flex-col overflow-hidden text-white animate-scale-up" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="p-4 sm:p-5 border-b border-purple-500/30 bg-purple-950/30 flex justify-between items-center">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-xl shadow-inner">
                            📢
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-yellow-200">
                                Отправь во все чаты
                            </h2>
                            <p className="text-[11px] text-purple-300/70">
                                Глобальное объявление для всех игроков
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
                        <span className="text-[10px] text-purple-300/70 uppercase tracking-wider font-bold block mb-1">Текст сообщения:</span>
                        <p className="text-purple-200 font-semibold break-words text-sm">{chatInput}</p>
                    </div>

                    <div className="bg-black/50 p-3 rounded-xl border border-purple-500/20 text-xs mb-5 flex flex-col items-center space-y-2">
                        {isQueen ? (
                            <div className="flex items-center space-x-1.5 font-bold text-yellow-300">
                                <span>👑</span>
                                <span>Королевская привилегия: крик бесплатный</span>
                            </div>
                        ) : (
                            <>
                                <div className={`flex items-center space-x-1.5 font-bold ${playerEnergy < SHOUT_COST_ENERGY ? 'text-red-400' : 'text-blue-300'}`}>
                                    <span>⚡</span>
                                    <span>Стоимость энергии: {SHOUT_COST_ENERGY}</span>
                                </div>
                                <div className={`flex items-center space-x-1.5 font-bold ${playerGold < SHOUT_COST_GOLD ? 'text-red-400' : 'text-yellow-300'}`}>
                                    <img src={coinImageUrl} className="w-4 h-4 object-contain" alt="coin" />
                                    <span>Стоимость монет: {SHOUT_COST_GOLD.toLocaleString()}</span>
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        onClick={onConfirmShout}
                        disabled={!isQueen && (playerGold < SHOUT_COST_GOLD || playerEnergy < SHOUT_COST_ENERGY)}
                        className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black py-3 px-4 rounded-xl shadow-lg shadow-purple-900/40 border border-purple-400/40 transition-all disabled:from-gray-800 disabled:to-gray-800 disabled:border-transparent disabled:text-gray-500 disabled:cursor-not-allowed flex justify-center items-center text-sm"
                    >
                        {isQueen ? '👑 Бесплатно (королева) • Отправить' : `${SHOUT_COST_ENERGY} энергии • ${SHOUT_COST_GOLD} монет • Отправить`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const ShoutModal = memo(ShoutModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen) return false;
    if (prev.chatInput !== next.chatInput) return false;
    if (prev.playerEnergy !== next.playerEnergy) return false;
    if (prev.playerGold !== next.playerGold) return false;
    return true;
});

const PrivateChatModalComponent: React.FC<PrivateChatModalProps> = ({
    isOpen,
    onClose,
    activePrivateChat,
    activePrivateChatId,
    allUsers,
    privateMessages,
    user,
    playerAvatar,
    playerName,
    onSendPrivateMessage,
    chatMode = 'mail',
    onToggleChatMode,
    isAnonymousMessage = false,
    chatFontSize = 'normal',
    onToggleReaction,
    onDeleteMessage,
    targetUserIsOnline = false
}) => {
    const [privateDraftStore] = useState(() => createChatDraftStore());
    const setPrivateMessageText = privateDraftStore.set;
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
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null);
    const [reactionPosition, setReactionPosition] = useState({x: 12, y: 12});
    const [activeReactionPickerMsgId, setActiveReactionPickerMsgId] = useState<string | null>(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const dialogRef = useRef<HTMLDivElement>(null);
    const [windowPosition, setWindowPosition] = useState<{x: number; y: number} | null>(null);
    const dragRef = useRef<{id: number; dx: number; dy: number} | null>(null);
    const [deleteMenu, setDeleteMenu] = useState<string | null>(null);
    const [deleteMenuPosition, setDeleteMenuPosition] = useState({x: 12, y: 12});
    const [deleting, setDeleting] = useState(false);
    const deleteInFlightRef = useRef(false);
    const [deleteError, setDeleteError] = useState('');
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
                const x = Math.max(minX + 8, Math.min(previous?.x ?? (width - rect.width) / 2, minX + width - rect.width - 8));
                const y = Math.max(minY + 8, Math.min(previous?.y ?? (height - rect.height) / 2, minY + height - rect.height - 8));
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
    useEffect(() => {
        if (!deleteMenu) return;
        const close = () => setDeleteMenu(null);
        window.addEventListener('click', close);
        return () => window.removeEventListener('click', close);
    }, [deleteMenu]);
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

    useEffect(() => {
        const handleClickOutside = () => {
            setActiveReactionPickerMsgId(null);
        };
        if (activeReactionPickerMsgId) {
            window.addEventListener('click', handleClickOutside);
            return () => window.removeEventListener('click', handleClickOutside);
        }
    }, [activeReactionPickerMsgId]);
    const [attachedImage, setAttachedImage] = useState<{ dataUrl: string; name: string } | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [lightboxImage, setLightboxImage] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const lastScrollContainerRef = useRef<HTMLDivElement | null>(null);
    const savedReadPositionRef = useRef<{key: string; top: number} | null>(null);
    const messageElementsRef = useRef(new Map<string, HTMLDivElement>());
    const isNearBottomRef = useRef(true);

    useEffect(() => {
        setPrivateMessageText('');
        setAttachedImage(null);
        setReplyingTo(null);
    }, [conversationKey]);

    // Периодическое обновление таймеров сгорания изображений каждые 3 секунды
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!isOpen) return;
        const interval = setInterval(() => setTick(t => t + 1), 3000);
        return () => clearInterval(interval);
    }, [isOpen]);

    useLayoutEffect(() => {
        setIsCollapsed(false);
        setReplyingTo(null);
        isNearBottomRef.current = true;
    }, [isOpen, conversationKey]);

    // Закрытие просмотрщика или пикера по Escape
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (deleteMenu) {
                    setDeleteMenu(null);
                } else if (lightboxImage) {
                    setLightboxImage(null);
                } else if (showEmojiPicker) {
                    setShowEmojiPicker(false);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxImage, showEmojiPicker, deleteMenu]);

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
    const reactionMessage = displayedMessages.find(message => String(message.id) === activeReactionPickerMsgId);
    const visibleMessageIds = new Set(displayedMessages.map(message => String(message.id)));
    useEffect(() => {
        setReplyingTo(previous => previous && !privateMessages.some(message => String(message.id) === String(previous.id)) ? null : previous);
    }, [privateMessages]);
    const unreadInConversation = displayedMessages.filter(message =>
        message.receiverId === user?.uid && !message.read
    ).length;

    const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
        isNearBottomRef.current = true;
        const container = messagesContainerRef.current;
        if (container) container.scrollTo({ top: container.scrollHeight, behavior });
        setShowScrollToBottom(false);
    };

    // Initial positioning and automatic following happen before paint, without
    // animating hundreds of old messages through the viewport on every opening.
    useLayoutEffect(() => {
        if (!isOpen || isCollapsed) return;
        const container = messagesContainerRef.current;
        const remounted = container !== lastScrollContainerRef.current;
        lastScrollContainerRef.current = container;
        if (isNearBottomRef.current) scrollToBottom('auto');
        else {
            const saved = savedReadPositionRef.current;
            if (remounted && container && saved?.key === conversationKey) container.scrollTop = saved.top;
            setShowScrollToBottom(displayedMessages.length > 0);
        }
    }, [isOpen, isCollapsed, conversationKey, displayedMessages.length]);

    const scrollToMessage = (messageId?: string) => {
        if (!messageId) return;
        const element = messageElementsRef.current.get(String(messageId));
        if (!element) return;
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedMessageId(String(messageId));
        window.setTimeout(() => setHighlightedMessageId(current => current === String(messageId) ? null : current), 1600);
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            alert('Пожалуйста, выберите файл изображения (JPG, PNG, WEBP, GIF)');
            return;
        }

        if (file.size > 15 * 1024 * 1024) {
            alert('Файл слишком большой. Максимальный размер 15 МБ.');
            return;
        }

        const keyAtSelection = conversationKey;
        try {
            const compressed = await compressImage(file);
            if (mountedRef.current && sendContextRef.current.open && sendContextRef.current.key === keyAtSelection) {
                setAttachedImage({ dataUrl: compressed, name: file.name });
            }
        } catch (err) {
            console.error('Failed to process image:', err);
            alert('Не удалось обработать изображение.');
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSend = async () => {
        if (sendInFlightRef.current) return;
        const submittedDraft = privateDraftStore.getSnapshot();
        const text = submittedDraft.trim();
        const imageAtSend = attachedImage;
        const replyAtSend = replyingTo;
        const keyAtSend = conversationKey;
        if (!text && !imageAtSend) return;
        sendInFlightRef.current = true;
        setIsSending(true);
        try {
            let imagePayload: { url: string; expiresAt: number } | undefined;
            if (imageAtSend) {
                setIsUploading(true);
                const res = await fetch('/api/chat-image-upload', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        imageBase64: imageAtSend.dataUrl,
                        senderId: user?.uid || 'anonymous',
                        receiverId: activePrivateChat,
                        chatId: activePrivateChatId,
                    }),
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    alert(data.error || 'Ошибка загрузки изображения на сервер.');
                    return;
                }
                imagePayload = { url: data.imageUrl, expiresAt: data.expiresAt };
            }
            // Do not route a completed upload into a newly opened conversation.
            if (!mountedRef.current || !sendContextRef.current.open || sendContextRef.current.key !== keyAtSend) return;
            const sent = await onSendPrivateMessage(text, imagePayload, replyAtSend ? {
                id: String(replyAtSend.id),
                text: String(replyAtSend.text || (replyAtSend as any).message || (replyAtSend.imageUrl ? 'Изображение' : '')).slice(0, 240),
                senderName: replyAtSend.senderId === user?.uid ? 'Вы' : (replyAtSend.senderName || targetUser?.name || 'Игрок'),
            } : undefined);
            if (!sent || !mountedRef.current || sendContextRef.current.key !== keyAtSend) return;
            setPrivateMessageText(current => current === submittedDraft ? '' : current);
            setAttachedImage(current => current === imageAtSend ? null : current);
            setReplyingTo(current => current === replyAtSend ? null : current);
            setShowEmojiPicker(false);
        } catch (error) {
            console.error('[PrivateChat] send failed', error);
            if (mountedRef.current && sendContextRef.current.key === keyAtSend) alert('Не удалось отправить сообщение. Текст сохранён — попробуйте ещё раз.');
        } finally {
            sendInFlightRef.current = false;
            if (mountedRef.current) {
                setIsUploading(false);
                setIsSending(false);
            }
        }
    };

    if (!isOpen || !activePrivateChat) return null;

    return createPortal(
        <div data-private-chat-overlay className={`fixed inset-0 z-50 ${isCollapsed ? 'pointer-events-none' : 'bg-black/35'}`} onClick={isCollapsed ? undefined : onClose}>
            <div ref={dialogRef} style={{position: 'fixed', left: windowPosition?.x ?? 12, top: windowPosition?.y ?? 12, width: 'calc(100vw - 24px)'}} data-private-chat-dialog className={`pointer-events-auto w-full max-w-lg ${isCollapsed ? 'h-auto' : 'h-[min(640px,calc(100dvh-24px))]'} bg-gradient-to-b from-gray-900 via-gray-950 to-black border-2 border-purple-500/50 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.3)] flex flex-col overflow-hidden text-white`} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div data-private-chat-header
                    style={{touchAction: 'none', cursor: 'grab'}}
                    onPointerDown={event => {
                        if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
                        const rect = dialogRef.current!.getBoundingClientRect();
                        setDeleteMenu(null); setActiveReactionPickerMsgId(null);
                        dragRef.current = {id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top};
                        event.currentTarget.setPointerCapture(event.pointerId);
                        event.preventDefault(); event.stopPropagation();
                    }}
                    onPointerMove={event => {
                        const drag = dragRef.current, rect = dialogRef.current?.getBoundingClientRect();
                        if (!drag || drag.id !== event.pointerId || !rect) return;
                        const viewport = window.visualViewport;
                        const minX = viewport?.offsetLeft || 0, minY = viewport?.offsetTop || 0;
                        setWindowPosition({x: Math.max(minX + 8, Math.min(event.clientX - drag.dx, minX + (viewport?.width || innerWidth) - rect.width - 8)), y: Math.max(minY + 8, Math.min(event.clientY - drag.dy, minY + (viewport?.height || innerHeight) - rect.height - 8))});
                        event.stopPropagation();
                    }}
                    onPointerUp={event => { dragRef.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
                    onPointerCancel={() => { dragRef.current = null; }}
                    className="p-3.5 sm:p-4 border-b border-purple-500/30 bg-purple-950/30 flex justify-between items-center shrink-0">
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
                        <div className="flex flex-col">
                            <span className="text-white font-semibold tracking-[-0.01em] text-sm inline-flex items-center gap-2">
                                {isAnonymousView 
                                    ? (isRecipientOfAnon ? 'Аноним' : (targetUser?.name ? `Кому: ${targetUser.name}` : 'Анонимное сообщение'))
                                    : (targetUser?.name || 'Неизвестный')}
                                {!isAnonymousView && <span aria-label={targetUserIsOnline ? 'В сети' : 'Не в сети'} title={targetUserIsOnline ? 'В сети' : 'Не в сети'} className={`inline-block w-2 h-2 rounded-full ${targetUserIsOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'bg-gray-500'}`} />}
                                {!isAnonymousView && unreadInConversation > 0 && <span title={`${unreadInConversation} непрочитанных сообщений`} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200"><span className="text-sm leading-none">✉</span>{unreadInConversation}</span>}
                            </span>
                            <span className="text-[10px] text-purple-300/70">
                                {isAnonymousView 
                                    ? (isRecipientOfAnon ? 'Личность отправителя скрыта' : 'Приватное сообщение (анонимно)')
                                    : (targetUser?.clanId ? 'В клане' : 'Без клана')}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => setIsCollapsed(value => !value)} aria-label={isCollapsed ? 'Развернуть чат' : 'Свернуть чат'} title={isCollapsed ? 'Развернуть' : 'Свернуть'} className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors">
                            {isCollapsed ? '▢' : '−'}
                        </button>
                        <button type="button" onClick={onClose} aria-label="Закрыть чат" className="w-8 h-8 rounded-full bg-gray-800 hover:bg-red-600/80 border border-white/10 hover:border-red-500 flex items-center justify-center text-gray-300 hover:text-white transition-colors">✕</button>
                    </div>
                </div>

                {/* Messages Body */}
                {!isCollapsed && (
                    <div className="relative flex-1 min-h-0 flex flex-col">
                        <div
                            ref={messagesContainerRef}
                            onScroll={event => {
                                const element = event.currentTarget;
                                const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
                                isNearBottomRef.current = nearBottom;
                                savedReadPositionRef.current = {key: conversationKey, top: element.scrollTop};
                                setShowScrollToBottom(!nearBottom && displayedMessages.length > 0);
                            }}
                            className="flex-1 min-h-0 p-3.5 overflow-y-auto space-y-3 bg-black/30 private-chat-scrollbar"
                        >
                            {displayedMessages.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-center p-6 text-gray-400 space-y-2">
                                    {isAnonymousView ? (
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
                                displayedMessages.map((msg, idx) => {
                                    const isMine = msg.senderId === user?.uid;
                                    const displayText = msg.text || (msg as any).message;
                                    const senderName = isMine ? 'Вы' : (isAnonymousView ? 'Аноним' : (msg.senderName || targetUser?.name || 'Неизвестный'));
                                    const senderAvatar = isMine ? playerAvatar : (isAnonymousView ? undefined : (msg.senderAvatar || targetUser?.avatar));
                                    const now = Date.now();
                                    const effectiveExpiresAt = msg.imageExpiresAt || (msg.timestamp ? msg.timestamp + 600000 : 0);
                                    const isImageExpired = Boolean(msg.imageUrl && effectiveExpiresAt && now > effectiveExpiresAt);

                                    return (
                                        <div
                                            key={msg.id}
                                            ref={element => {
                                                if (element) messageElementsRef.current.set(String(msg.id), element);
                                                else messageElementsRef.current.delete(String(msg.id));
                                            }}
                                            id={`private-message-${String(msg.id)}`}
                                            data-message-side={isMine ? 'self' : 'other'}
                                            className={`flex items-end gap-2 ${isMine ? 'flex-row-reverse justify-start' : 'justify-start'}`}
                                        >
                                            {/* Your avatar stays right; the conversation partner stays left. */}
                                            {isMine ? (
                                                playerAvatar ? (
                                                    <img src={playerAvatar} alt="avatar" className="w-7 h-7 rounded-full object-cover border border-amber-500/40 flex-shrink-0 self-end mb-0.5 shadow-sm" />
                                                ) : (
                                                    <div className="w-7 h-7 rounded-full bg-purple-700 flex items-center justify-center border border-amber-500/40 flex-shrink-0 self-end mb-0.5 shadow-sm">
                                                        <span className="text-xs font-bold text-white">{playerName?.charAt(0) || '?'}</span>
                                                    </div>
                                                )
                                            ) : (
                                                isAnonymousView ? (
                                                    <div className="w-7 h-7 rounded-full bg-purple-950 border border-purple-500/40 flex items-center justify-center text-sm flex-shrink-0 self-end mb-0.5 shadow-inner">
                                                        🕵️
                                                    </div>
                                                ) : senderAvatar ? (
                                                    <img src={senderAvatar} alt="avatar" className="w-7 h-7 rounded-full object-cover border border-purple-400/40 flex-shrink-0 self-end mb-0.5 shadow-sm" />
                                                ) : (
                                                    <div className="w-7 h-7 rounded-full bg-gray-800 flex items-center justify-center border border-purple-400/40 flex-shrink-0 self-end mb-0.5 shadow-sm">
                                                        <span className="text-xs font-bold text-amber-300">{senderName?.charAt(0) || '?'}</span>
                                                    </div>
                                                )
                                            )}

                                            {/* Окошко сообщения + кнопка ответить справа за окошком */}
                                            <div className="flex min-w-0 items-end gap-1.5 max-w-[calc(100%_-_36px)] group/msg">
                                                <div
                                                    data-message-bubble
                                                    onClick={event => {
                                                        if ((event.target as HTMLElement).closest('button, a, img') || window.getSelection()?.toString()) return;
                                                        event.stopPropagation(); setDeleteError('');
                                                        const rect = event.currentTarget.getBoundingClientRect();
                                                        setDeleteMenuPosition({x: Math.max(8, Math.min(isMine ? rect.right - 260 : rect.left, innerWidth - 268)), y: Math.max(8, Math.min(rect.top, innerHeight - 180))});
                                                        setDeleteMenu(String(msg.id));
                                                    }}
                                                    style={{ fontSize: activeFontSize }}
                                                    onMouseEnter={() => setHoveredMsgId(String(msg.id))}
                                                    onMouseLeave={() => setHoveredMsgId(null)}
                                                    className={`relative min-w-0 max-w-full group rounded-xl p-2.5 shadow-md transition-colors ${
                                                        highlightedMessageId === String(msg.id) ? 'ring-2 ring-purple-300/80' : ''
                                                    } ${
                                                        isMine
                                                            ? (isAnonymousView
                                                                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border border-purple-400/30'
                                                                : 'bg-gradient-to-r from-amber-700 to-amber-600 text-white border border-amber-500/30')
                                                            : 'bg-gray-800/90 text-gray-200 border border-purple-500/20'
                                                    }`}
                                                >
                                                    {msg.replyToId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => scrollToMessage(msg.replyToId)}
                                                            className="mb-1.5 min-w-0 max-w-full w-full overflow-hidden text-left border-l-2 border-purple-300/70 bg-black/15 rounded-r-lg px-2 py-1 hover:bg-black/25 transition-colors"
                                                            title="Перейти к исходному сообщению"
                                                        >
                                                            <span className="block text-[11px] font-semibold text-purple-200 truncate">{msg.replyToSenderName || 'Ответ на сообщение'}</span>
                                                            <span className="block text-xs text-white/75 truncate">{visibleMessageIds.has(String(msg.replyToId)) ? msg.replyToText : 'Сообщение недоступно'}</span>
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
                                                    {displayText && (
                                                        <div style={{ fontSize: activeFontSize, lineHeight: 1.4, overflowWrap: 'anywhere' }} className="break-words font-medium">
                                                            {renderMessageWithEmojis(displayText)}
                                                        </div>
                                                    )}

                                                    {/* Временная картинка (хранится 10 минут) */}
                                                    {msg.imageUrl && (
                                                        <div className="mt-1.5">
                                                            {isImageExpired ? (
                                                                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-gray-400 italic">
                                                                    <span>⌛</span>
                                                                    <span>Изображение удалено (срок 10 мин истек)</span>
                                                                </div>
                                                            ) : (
                                                                <div
                                                                    onClick={() => setLightboxImage(msg.imageUrl || null)}
                                                                    className="relative group rounded-lg overflow-hidden border border-white/20 bg-black/40 cursor-pointer shadow-md inline-block max-w-full"
                                                                    title="Нажмите для просмотра в полном размере"
                                                                >
                                                                    <img
                                                                        src={msg.imageUrl}
                                                                        alt="Изображение"
                                                                        loading="lazy"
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

                                                    {/* Reaction badges stay below the text; the reaction picker sits above Reply. */}
                                                    <div className="flex items-center justify-between gap-2 mt-1">
                                                        {/* Реакции в стиле Telegram (или смайлик добавления реакции, если реакций нет) */}
                                                        {msg.reactions && Object.keys(msg.reactions).length > 0 ? (
                                                            <div className="flex flex-wrap items-center gap-1">
                                                                {Object.entries(msg.reactions).map(([rId, uids]) => {
                                                                    if (!Array.isArray(uids) || uids.length === 0) return null;
                                                                    const rDef = TELEGRAM_REACTIONS.find(r => r.id === rId);
                                                                    if (!rDef) return null;
                                                                    const hasReacted = Boolean(user?.uid && uids.includes(user.uid));
                                                                    const reactorNames = uids
                                                                        .map(uid => allUsers[uid]?.name || allUsers[uid]?.username || (uid === user?.uid ? 'Вы' : 'Игрок'))
                                                                        .slice(0, 5)
                                                                        .join(', ') + (uids.length > 5 ? ` и еще ${uids.length - 5}` : '');

                                                                    return (
                                                                        <button
                                                                            key={rId}
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                onToggleReaction?.(String(msg.id), rId);
                                                                            }}
                                                                            title={`${rDef.label}: ${reactorNames}`}
                                                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-bold transition-all transform active:scale-95 border ${
                                                                                hasReacted
                                                                                    ? 'bg-purple-900/50 border-purple-400 text-purple-200 shadow-[0_0_10px_rgba(168,85,247,0.35)] ring-1 ring-purple-400/50'
                                                                                    : 'bg-black/60 border-white/10 hover:border-purple-400/40 text-gray-300 hover:text-white hover:bg-white/10'
                                                                            }`}
                                                                        >
                                                                            <img src={rDef.url} alt={rDef.label} className="w-3.5 h-3.5 object-contain inline-block pointer-events-none" />
                                                                            <span className="text-[10px] font-extrabold">{uids.length}</span>
                                                                        </button>
                                                                    );
                                                                })}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                            setDeleteMenu(null);
                                                            setReactionPosition({x: Math.max(8, Math.min(rect.left - 150, innerWidth - 368)), y: Math.max(8, Math.min(rect.top - 54, innerHeight - 110))});
                                                            setActiveReactionPickerMsgId(prev => prev === String(msg.id) ? null : String(msg.id));
                                                                    }}
                                                                    className="w-4 h-4 rounded-full bg-black/40 hover:bg-white/10 border border-white/15 flex items-center justify-center text-[10px] text-gray-400 hover:text-white transition-all"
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
                                                            <div
                                                                style={{ fontSize: `max(10px, calc(${activeFontSize} - 3px))` }}
                                                                className={isMine ? 'text-amber-100/80 text-right' : 'text-gray-400 text-right'}
                                                            >
                                                                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </div>
                                                            {isMine && (
                                                                <span
                                                                    title={msg.read ? 'Прочитано' : 'Отправлено'}
                                                                    aria-label={msg.read ? 'Прочитано' : 'Отправлено'}
                                                                    className={`font-semibold tracking-[-0.18em] ${msg.read ? 'text-[14px] text-[#d946ef] drop-shadow-[0_0_2px_rgba(217,70,239,0.85)]' : 'text-[13px] text-amber-300/50'}`}
                                                                >
                                                                    {msg.read ? '✓✓' : '✓'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex shrink-0 self-end mb-1 flex-col items-center gap-1" data-message-actions>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const rect = e.currentTarget.getBoundingClientRect();
                                                            setDeleteMenu(null);
                                                            setReactionPosition({x: Math.max(8, Math.min(rect.left - 150, innerWidth - 368)), y: Math.max(8, Math.min(rect.top - 54, innerHeight - 110))});
                                                            setActiveReactionPickerMsgId(prev => prev === String(msg.id) ? null : String(msg.id));
                                                        }}
                                                        title="Поставить реакцию"
                                                        className="opacity-75 hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-white/10 text-gray-400 hover:text-yellow-300 inline-flex items-center text-[12px]"
                                                    >
                                                        <span>😊</span>
                                                    </button>
                                                    {/* Белая стрелочка "Ответить" справа за окошком сообщения (подсвечивается белым при наведении) */}
                                                    <button
                                                        type="button"
                                                        onClick={() => setReplyingTo(msg)}
                                                        title="Ответить на сообщение"
                                                        aria-label="Ответить на сообщение"
                                                        className="p-1 rounded-full text-white/40 hover:text-white transition-all hover:scale-110 hover:drop-shadow-[0_0_6px_rgba(255,255,255,0.9)] shrink-0"
                                                    >
                                                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                                            <polyline points="9 17 4 12 9 7" />
                                                            <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Закрепленная кнопка скролла вниз (всегда на одном месте над полем ввода, скриншот 4) */}
                        {showScrollToBottom && (
                            <button
                                type="button"
                                onClick={() => scrollToBottom()}
                                aria-label="Перейти к последнему сообщению"
                                title="К последнему сообщению"
                                className="absolute bottom-3 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-purple-400/40 bg-gray-950/90 text-white shadow-[0_4px_20px_rgba(0,0,0,0.85)] backdrop-blur-md transition-all hover:bg-purple-900/90 hover:scale-105 active:scale-95 animate-fade-in"
                            >
                                <svg className="w-5 h-5 text-white pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                                </svg>
                                {unreadInConversation > 0 && (
                                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-purple-600 border border-purple-300 text-[10px] font-black text-white flex items-center justify-center shadow">
                                        {unreadInConversation}
                                    </span>
                                )}
                            </button>
                        )}
                    </div>
                )}

                {/* Footer */}
                {!isCollapsed && <div className="p-3 bg-purple-950/20 border-t border-purple-500/30 flex flex-col gap-2 relative shrink-0">
                    {replyingTo && <div className="flex items-center gap-2 rounded-xl border border-purple-400/30 bg-purple-950/35 px-3 py-2">
                        <button type="button" onClick={() => scrollToMessage(String(replyingTo.id))} className="min-w-0 flex-1 text-left">
                            <span className="block text-xs font-semibold text-purple-200">Ответ для {replyingTo.senderId === user?.uid ? 'себя' : (replyingTo.senderName || targetUser?.name || 'игрока')}</span>
                            <span className="block truncate text-xs text-white/70">{String(replyingTo.text || (replyingTo as any).message || (replyingTo.imageUrl ? 'Изображение' : '')).slice(0, 120)}</span>
                        </button>
                        <button type="button" onClick={() => setReplyingTo(null)} aria-label="Отменить ответ" className="h-7 w-7 rounded-full text-white/60 hover:bg-white/10 hover:text-white">×</button>
                    </div>}
                    {/* Прикрепленное превью изображения перед отправкой */}
                    {attachedImage && (
                        <div className="relative inline-flex items-center gap-2 p-1.5 bg-black/85 border border-purple-500/50 rounded-xl mb-1 max-w-fit animate-fade-in shadow-lg">
                            <img
                                src={attachedImage.dataUrl}
                                alt="Preview"
                                className="w-12 h-12 object-cover rounded-lg border border-purple-400/40"
                            />
                            <div className="flex flex-col text-xs pr-1">
                                <span className="font-semibold text-purple-200 truncate max-w-[140px]">
                                    {attachedImage.name || 'Картинка прикреплена'}
                                </span>
                                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                                    <span>⏳</span>
                                    <span>Сгорит через 10 мин</span>
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAttachedImage(null)}
                                className="w-5 h-5 rounded-full bg-red-600/80 hover:bg-red-500 text-white flex items-center justify-center text-xs font-bold transition-all ml-1 shadow"
                                title="Удалить фото"
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {/* Всплывающее окно смайликов и стикеров */}
                    {showEmojiPicker && (
                        <div
                            className="absolute bottom-full left-0 mb-2 ml-2 bg-gray-950/95 backdrop-blur-md border border-purple-500/40 rounded-2xl p-3 shadow-[0_0_30px_rgba(0,0,0,0.85)] w-80 max-h-72 overflow-y-auto z-50 custom-scrollbar flex flex-col gap-2 animate-scale-up"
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
                            <div className="grid grid-cols-6 gap-1.5">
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
                                            className={`${emoji.isSticker ? 'w-8 h-8' : 'w-6 h-6'} object-contain`}
                                        />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {isAnonymousView && <div className="px-1 text-[11px] text-purple-300">
                        {isRecipientOfAnon ? 'Приватное сообщение (анонимно)' : 'Приватное сообщение (анонимно: 500 🪙 + 1 ⚡)'}
                    </div>}

                    <div className="flex min-w-0 items-center gap-1.5" data-private-chat-composer>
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

                        {/* Кнопка прикрепления изображения */}
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            className={`w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0 rounded-xl border flex items-center justify-center transition-all ${
                                attachedImage
                                    ? 'bg-purple-600 text-white border-purple-400 shadow-md ring-2 ring-purple-400/50'
                                    : 'bg-black/60 hover:bg-purple-900/30 text-purple-300 hover:text-white border-purple-500/30'
                            }`}
                            title="Отправить картинку (хранится 10 минут, лимит 30 на сервер)"
                        >
                            <span className="text-base sm:text-lg">📷</span>
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            className="hidden"
                            onChange={handleFileSelect}
                        />

                        {/* Поле ввода текста сообщения */}
                        <ChatDraftInput
                            draftStore={privateDraftStore}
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
                        <ChatDraftSendButton
                            draftStore={privateDraftStore}
                            hasAttachment={Boolean(attachedImage)}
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
                                                            role="toolbar" aria-label="Реакции на сообщение" style={{position: 'fixed', left: reactionPosition.x, top: reactionPosition.y, maxWidth: 'calc(100vw - 16px)'}} className="pointer-events-auto z-[60] flex flex-wrap items-center gap-1 sm:gap-1.5 p-2 rounded-2xl bg-slate-950/95 border border-purple-500/50 shadow-xl select-none"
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
                                                                        <img
                                                                            src={rDef.url}
                                                                            alt={rDef.label}
                                                                            className="w-5 h-5 sm:w-6 sm:h-6 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] pointer-events-none"
                                                                        />
                                                                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-1.5 py-0.5 rounded bg-black/95 border border-purple-500/40 text-[9px] text-white font-bold opacity-0 group-hover/btn:opacity-100 transition-all pointer-events-none whitespace-nowrap shadow-xl">
                                                                            {rDef.label}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>

            )}
            {deleteMenu && !isCollapsed && onDeleteMessage && (
                <div role="menu" aria-label="Удаление сообщения" style={{position: 'fixed', left: deleteMenuPosition.x, top: deleteMenuPosition.y, width: 'min(260px, calc(100vw - 16px))'}} onClick={event => event.stopPropagation()} className="pointer-events-auto z-[60] rounded-xl border border-purple-400/60 bg-gray-950 p-1.5 shadow-xl text-sm text-white">
                    <button role="menuitem" disabled={deleting} className="block w-full rounded-lg p-2 text-left hover:bg-purple-900 disabled:opacity-50" onClick={() => deleteMessage('self')}>Удалить у меня</button>
                    {privateMessages.find(message => String(message.id) === deleteMenu)?.senderId === user?.uid && <button role="menuitem" disabled={deleting} className="block w-full rounded-lg p-2 text-left text-red-300 hover:bg-purple-900 disabled:opacity-50" onClick={() => deleteMessage('both')}>Удалить у меня и у собеседника</button>}
                    {deleteError && <p role="alert" className="p-2 text-xs text-red-300">{deleteError}</p>}
                </div>
            )}
            {/* Полноэкранный просмотр изображения (Lightbox) */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4 animate-fade-in"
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
    if (prev.activePrivateChat !== next.activePrivateChat) return false;
    if (prev.activePrivateChatId !== next.activePrivateChatId) return false;
    if (prev.privateMessages !== next.privateMessages) return false;
    if (prev.user?.uid !== next.user?.uid) return false;
    if (prev.playerAvatar !== next.playerAvatar || prev.playerName !== next.playerName) return false;
    if (prev.allUsers[prev.activePrivateChat || ''] !== next.allUsers[next.activePrivateChat || '']) return false;
    if (prev.onSendPrivateMessage !== next.onSendPrivateMessage) return false;
    if (prev.onDeleteMessage !== next.onDeleteMessage) return false;
    if (prev.chatMode !== next.chatMode) return false;
    if (prev.isAnonymousMessage !== next.isAnonymousMessage) return false;
    if (prev.chatFontSize !== next.chatFontSize) return false;
    if (prev.targetUserIsOnline !== next.targetUserIsOnline) return false;
    return true;
});
