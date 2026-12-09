import React, { useEffect, memo } from 'react';

export interface ClanInvitePopupData {
    clanId: number;
    clanName: string;
    inviterId: string;
    inviterName: string;
    createdAt: number;
}

export interface ClanInvitePopupProps {
    data: ClanInvitePopupData | null;
    onAccept: (invite: ClanInvitePopupData) => void | Promise<void>;
    onDecline: () => void;
    onDismiss: () => void;
    playOpenSound?: () => void;
}

export const ClanInvitePopup: React.FC<ClanInvitePopupProps> = memo(({
    data,
    onAccept,
    onDecline,
    onDismiss,
    playOpenSound,
}) => {
    const [accepting, setAccepting] = React.useState(false);

    useEffect(() => {
        if (data && playOpenSound) {
            try {
                playOpenSound();
            } catch {}
        }
        setAccepting(false);
    }, [data, playOpenSound]);

    if (!data) return null;

    return (
        <div
            className="fixed inset-0 z-[10055] flex items-center justify-center pointer-events-none"
            style={{ fontFamily: 'Nunito, system-ui, sans-serif' }}
        >
            <style>{`
                @keyframes clan-invite-pop-in {
                    0% { transform: scale(0.35) rotate(-5deg); opacity: 0; }
                    55% { transform: scale(1.08) rotate(1.5deg); opacity: 1; }
                    75% { transform: scale(0.97) rotate(-0.5deg); }
                    100% { transform: scale(1) rotate(0deg); opacity: 1; }
                }
                @keyframes clan-invite-glow {
                    0%, 100% {
                        box-shadow: 0 0 28px 6px rgba(245, 158, 11, 0.45), 0 0 70px 22px rgba(168, 85, 247, 0.25);
                    }
                    50% {
                        box-shadow: 0 0 46px 12px rgba(245, 158, 11, 0.72), 0 0 98px 34px rgba(168, 85, 247, 0.38);
                    }
                }
                @keyframes clan-pulse-icon {
                    0%, 100% { transform: scale(1); }
                    50% { transform: scale(1.09); }
                }
            `}</style>

            <div
                className="absolute inset-0 bg-black/45 backdrop-blur-[2px] pointer-events-auto"
                onClick={onDismiss}
            />

            <div
                className="relative pointer-events-auto flex flex-col items-center text-center select-none"
                style={{
                    background: 'linear-gradient(165deg, rgba(24, 16, 44, 0.98) 0%, rgba(42, 22, 58, 0.98) 50%, rgba(15, 23, 42, 0.98) 100%)',
                    border: '2px solid rgba(251, 191, 36, 0.72)',
                    borderRadius: '24px',
                    padding: '24px 28px',
                    maxWidth: '400px',
                    width: 'calc(100vw - 40px)',
                    animation: 'clan-invite-pop-in 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both, clan-invite-glow 2s ease-in-out infinite',
                }}
            >
                <button
                    type="button"
                    onClick={onDismiss}
                    className="absolute top-3 right-3 text-gray-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                    title="Закрыть"
                    aria-label="Закрыть"
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>

                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/45 text-amber-300 font-black text-xs uppercase tracking-wider mb-3">
                    <span>✨</span>
                    <span>Приглашение в клан</span>
                    <span>✨</span>
                </div>

                <div
                    className="my-2 relative flex items-center justify-center"
                    style={{
                        width: '92px',
                        height: '92px',
                        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.28) 0%, rgba(168, 85, 247, 0.28) 100%)',
                        border: '2px solid rgba(251, 191, 36, 0.75)',
                        borderRadius: '50%',
                        boxShadow: '0 0 22px rgba(245, 158, 11, 0.55)',
                        animation: 'clan-pulse-icon 2s ease-in-out infinite',
                    }}
                >
                    <span className="text-4xl" role="img" aria-label="Клан">🏰</span>
                </div>

                <h3
                    className="font-black text-xl text-white mt-1 mb-1 leading-tight"
                    style={{ textShadow: '0 2px 10px rgba(245, 158, 11, 0.55)' }}
                >
                    Вас приглашают в клан!
                </h3>

                <p className="text-sm text-gray-200 mt-1 leading-relaxed">
                    Игрок{' '}
                    <span className="font-extrabold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-lg border border-amber-500/40 inline-block">
                        {data.inviterName}
                    </span>{' '}
                    хочет добавить вас в клан{' '}
                    <span className="font-extrabold text-purple-200 bg-purple-950/70 px-2 py-0.5 rounded-lg border border-purple-400/40 inline-block">
                        «{data.clanName}»
                    </span>
                </p>

                <div className="mt-3 text-xs font-extrabold uppercase tracking-wider text-amber-200/90">
                    Войти в клан?
                </div>

                <div className="mt-4 flex items-center justify-center gap-3 w-full">
                    <button
                        type="button"
                        disabled={accepting}
                        onClick={async () => {
                            setAccepting(true);
                            try {
                                await onAccept(data);
                            } finally {
                                setAccepting(false);
                            }
                        }}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white font-black text-sm shadow-[0_4px_16px_rgba(16,185,129,0.45)] transition-transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer disabled:opacity-50"
                    >
                        {accepting ? 'Вступаем...' : '✔ Да'}
                    </button>
                    <button
                        type="button"
                        disabled={accepting}
                        onClick={onDecline}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600/85 to-red-700/85 hover:from-rose-500 hover:to-red-600 text-white font-black text-sm border border-rose-400/40 shadow-[0_4px_16px_rgba(225,29,72,0.35)] transition-transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer disabled:opacity-50"
                    >
                        ✖ Нет
                    </button>
                </div>
            </div>
        </div>
    );
});

ClanInvitePopup.displayName = 'ClanInvitePopup';
