import { useNotificationText } from './notificationLanguage';
import React, { memo, useEffect } from 'react';

export interface FriendAddedPopupData {
    senderId: string;
    senderName: string;
    senderAvatar?: string | null;
    timestamp: number;
}

export interface FriendAddedPopupProps {
    data: FriendAddedPopupData | null;
    isAlreadyFriend?: boolean;
    onAddFriendBack?: (senderId: string) => void;
    onClose: () => void;
    playOpenSound?: () => void;
}

/**
 * Centered animated popup displayed when another player adds the current user to their friends list.
 */
export const FriendAddedPopup: React.FC<FriendAddedPopupProps> = memo(({
    data,
    isAlreadyFriend = false,
    onAddFriendBack,
    onClose,
    playOpenSound
}) => {
    const t = useNotificationText();
    useEffect(() => {
        if (data && playOpenSound) {
            playOpenSound();
        }
    }, [data, playOpenSound]);

    // Auto-dismiss after 9 seconds if not manually interacted with
    useEffect(() => {
        if (!data) return;
        const timer = setTimeout(() => {
            onClose();
        }, 9000);
        return () => clearTimeout(timer);
    }, [data, onClose]);

    if (!data) return null;

    const handleAddBack = () => {
        if (data.senderId && onAddFriendBack) {
            onAddFriendBack(data.senderId);
        }
        onClose();
    };

    return (
        <div
            className="fixed inset-0 z-[10060] flex items-center justify-center pointer-events-none"
            aria-live="polite"
        >
            <style>{`
                @keyframes friend-popup-pop-in {
                    0% { transform: scale(0.35) rotate(-6deg); opacity: 0; }
                    55% { transform: scale(1.1) rotate(1.5deg); opacity: 1; }
                    75% { transform: scale(0.97) rotate(-0.5deg); }
                    100% { transform: scale(1) rotate(0deg); opacity: 1; }
                }
                @keyframes friend-popup-glow {
                    0%, 100% {
                        box-shadow: 0 0 25px 6px rgba(16, 185, 129, 0.45), 0 0 65px 20px rgba(6, 182, 212, 0.22);
                    }
                    50% {
                        box-shadow: 0 0 45px 12px rgba(16, 185, 129, 0.7), 0 0 95px 32px rgba(6, 182, 212, 0.35);
                    }
                }
                @keyframes friend-pulse-icon {
                    0%, 100% { transform: scale(1); }
                    50% { transform: scale(1.08); }
                }
            `}</style>

            {/* Click-outside backdrop (soft blur, non-blocking click to close) */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px] pointer-events-auto"
                onClick={onClose}
            />

            <div
                className="relative pointer-events-auto flex flex-col items-center text-center select-none"
                style={{
                    background: 'linear-gradient(165deg, rgba(17, 24, 39, 0.98) 0%, rgba(13, 40, 36, 0.98) 50%, rgba(15, 23, 42, 0.98) 100%)',
                    border: '2px solid rgba(52, 211, 153, 0.65)',
                    borderRadius: '24px',
                    padding: '24px 28px',
                    maxWidth: '380px',
                    width: 'calc(100vw - 40px)',
                    animation: 'friend-popup-pop-in 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both, friend-popup-glow 2s ease-in-out infinite'
                }}
            >
                {/* Close X button */}
                <button
                    onClick={onClose}
                    className="absolute top-3 right-3 text-gray-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors"
                    title={t("Закрыть")}
                    aria-label={t("Закрыть")}
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>

                {/* Badge Header */}
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black text-xs uppercase tracking-wider mb-3">
                    <span>✨</span>
                    <span>{t("Новый друг")}</span>
                    <span>✨</span>
                </div>

                {/* Avatar / Icon frame */}
                <div
                    className="my-2 relative flex items-center justify-center"
                    style={{
                        width: '92px',
                        height: '92px',
                        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(6, 182, 212, 0.25) 100%)',
                        border: '2px solid rgba(110, 231, 183, 0.7)',
                        borderRadius: '50%',
                        boxShadow: '0 0 20px rgba(16, 185, 129, 0.5)',
                        animation: 'friend-pulse-icon 2s ease-in-out infinite',
                        overflow: 'hidden'
                    }}
                >
                    {data.senderAvatar ? (
                        <img
                            src={data.senderAvatar}
                            alt={data.senderName}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                            }}
                        />
                    ) : (
                        <span className="text-4xl" role="img" aria-label={t("Друзья")}>🤝</span>
                    )}
                </div>

                {/* Main Heading */}
                <h3
                    className="font-black text-xl text-white mt-1 mb-1 leading-tight"
                    style={{
                        textShadow: '0 2px 10px rgba(16, 185, 129, 0.5)'
                    }}
                >

                    {t("Вас добавили в друзья!")}
                </h3>

                {/* Sender description */}
                <p className="text-sm text-gray-200 mt-1 leading-relaxed">

                    {t("Игрок") + " "}<span className="font-extrabold text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-500/40 inline-block">{data.senderName}</span> {" " + t("добавил вас в список своих друзей.")}
                </p>

                <p className="text-xs text-gray-400 mt-2">
                    {isAlreadyFriend
                        ? t("Вы взаимные друзья! Теперь можно помогать друг другу и общаться.")
                        : t("Вы можете добавить игрока в ответ прямо сейчас в 1 клик.")}
                </p>

                {/* Action Buttons */}
                <div className="mt-5 w-full flex flex-col gap-2">
                    {!isAlreadyFriend && data.senderId && onAddFriendBack && (
                        <button
                            onClick={handleAddBack}
                            className="w-full py-2.5 px-4 rounded-xl font-extrabold text-white text-sm transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2 shadow-lg"
                            style={{
                                background: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #06b6d4 100%)',
                                border: '1px solid rgba(110, 231, 183, 0.8)',
                                boxShadow: '0 4px 18px rgba(16, 185, 129, 0.5)'
                            }}
                        >
                            <span>➕</span>
                            <span>{t("Добавить в ответ")}</span>
                        </button>
                    )}

                    <button
                        onClick={onClose}
                        className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm transition-all active:scale-95 cursor-pointer ${
                            isAlreadyFriend
                                ? 'text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-400/50 shadow-md'
                                : 'text-gray-300 bg-gray-800/80 hover:bg-gray-700/80 border border-white/10'
                        }`}
                    >
                        {isAlreadyFriend ? t("Отлично! 🎉") : t("Закрыть")}
                    </button>
                </div>
            </div>
        </div>
    );
});

FriendAddedPopup.displayName = 'FriendAddedPopup';
