import { useMainMenuLanguage } from './mainMenu/language';
import React, { useState, useEffect, memo } from 'react';
import { CloseIcon } from '../../../components/IconComponents';
import './royalElections.css';

export interface RoyalElectionsModalProps {
    isOpen: boolean;
    onClose: () => void;
    kingId: string | null;
    kingName: string | null;
    queenId: string | null;
    queenName: string | null;
    royalElectionEndTime: number;
    royalVotesTotal: number;
    royalCandidates: Record<string, number>;
    allUsers: Record<string, any>;
    user: { uid: string } | null;
    coinImageUrl: string;
    royalQueenCrownImageUrl: string;
    royalKingCrownImageUrl: string;
    sheriffId: string | null;
    deputies: string[];
}

export interface RoyalVotingModalProps {
    isOpen: boolean;
    votingForPlayer: string | null;
    onClose: () => void;
    playerGold: number;
    playerEnergy: number;
    allUsers: Record<string, any>;
    coinImageUrl: string;
    royalKingCrownImageUrl: string;
    sheriffId: string | null;
    deputies: string[];
    onVote: (candidateUid: string, voteCount: number) => void;
}

const ROYAL_ASSETS = '/Gui/GUI_KING_VOTE/';
const royalAsset = (name: string) => ROYAL_ASSETS + encodeURIComponent(name);

const RoyalElectionsModalComponent: React.FC<RoyalElectionsModalProps> = ({
    isOpen, onClose, kingId, kingName, queenId, queenName, royalElectionEndTime,
    royalVotesTotal, royalCandidates, allUsers, user, coinImageUrl,
    sheriffId, deputies
}) => {
    const { t } = useMainMenuLanguage();
    const [royalElectionsTab, setRoyalElectionsTab] = useState<'queen' | 'king'>('queen');
    const [clockNow, setClockNow] = useState(Date.now());
    useEffect(() => {
        if (!isOpen) return;
        setClockNow(Date.now());
        const timer = window.setInterval(() => setClockNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, [isOpen]);
    if (!isOpen) return null;

    const isQueen = royalElectionsTab === 'queen';
    const rulerName = isQueen ? queenName : kingName;
    const rulerId = isQueen ? queenId : kingId;
    const elapsed = Math.max(0, royalElectionEndTime - clockNow);
    const days = Math.floor(elapsed / 86400000);
    const hours = Math.floor((elapsed % 86400000) / 3600000);
    const minutes = Math.floor((elapsed % 3600000) / 60000);
    const remaining = royalElectionEndTime > 0 && elapsed > 0
        ? (days > 0 ? `${days}${t('д')} ${hours}${t('ч')}` : `${hours}${t('ч')} ${minutes}${t('м')}`)
        : royalElectionEndTime > 0 ? t('Идет подсчет...') : t('скоро');
    const filteredCandidates = Object.entries(royalCandidates)
        .filter(([uid]) => {
            if (uid === sheriffId || deputies.includes(uid)) return false;
            const gender = allUsers[uid]?.gender;
            return gender === (isQueen ? 'female' : 'male') || gender == null;
        })
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10);
    const privileges = [
        ['▣', t('Пишут красным цветом в чате')],
        ['♢', t('1 иммунитет от сбития славы в день')],
        ['◀', t('Бесплатные крики и анонимные сообщения')],
        ['⚒', t('1 помилование бана в день')],
        ['⚒', t('Строительство и производство на 1% быстрее')],
        ['▣', t('+1,000,000 к хранилищу монет')],
        ['♙', t('Не платят налоги')],
        ['♟', t('+50 жителей')],
        ['♜', t('Защита 1 здания на 2 часа в день')],
        ['✤', t('+1% шанс супер ресурсов')],
    ];
    const inPolice = sheriffId === user?.uid || deputies.includes(user?.uid || '');

    return (
        <div data-modal-appearance="business" className="royal-vote-overlay" onClick={onClose}>
            <div className={`royal-vote-window ${isQueen ? 'royal-vote-queen' : 'royal-vote-king'}`}
                role="dialog" aria-modal="true" aria-label={t('Королевские выборы')}
                onClick={event => event.stopPropagation()}>
                <div className="royal-vote-frame" aria-hidden="true" />
                <header className="royal-vote-heading">
                    <strong>{t('Королевские выборы')}</strong>
                    <span>{t('Выборы монарха сервера и королевские привилегии')}</span>
                </header>
                <button type="button" className="royal-vote-close" onClick={onClose} aria-label={t('Закрыть')} />
                <div className="royal-vote-content">
                    <nav className="royal-vote-tabs" aria-label={t('Королевские выборы')}>
                        {(['queen', 'king'] as const).map(tab => {
                            const active = tab === royalElectionsTab;
                            const image = tab === 'queen'
                                ? active ? 'Gemini_Generated_Image_aobty6aobty6aobt.webp' : 'Gemini_Generated_Image_aobty6aobty6aobt-2.webp'
                                : active ? 'Gemini_Generated_Image_aobty6aobty6aobt-1.webp' : 'Gemini_Generated_Image_aobty6aobty6aobt-3.webp';
                            return <button key={tab} type="button" aria-pressed={active}
                                style={{ backgroundImage: `url("${royalAsset(image)}")` }}
                                className="royal-vote-tab" onClick={() => setRoyalElectionsTab(tab)}>
                                {t(tab === 'queen' ? 'Королева' : 'Король')}
                            </button>;
                        })}
                    </nav>
                    <section className="royal-vote-ruler"
                        style={{ backgroundImage: `url("${royalAsset(isQueen ? 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a.webp' : 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a-1.webp')}")` }}>
                        <img src={royalAsset(isQueen ? 'Gemini_Generated_Image_aobty6aobty6aobt (1).webp' : 'Gemini_Generated_Image_aobty6aobty6aobt (1)-1.webp')} alt="" />
                        <div>
                            <strong>{rulerId ? rulerName || t(isQueen ? 'Королева' : 'Король')
                                : t(isQueen ? 'Королева мира еще не объявлена' : 'Король мира еще не объявлен')}</strong>
                            <small>{t('Следующие выборы:')} <b>◷ {remaining}</b></small>
                        </div>
                    </section>
                    <section className="royal-vote-bank">
                        <div className="royal-vote-caption">{t('Собрано в банке')}</div>
                        <strong>{royalVotesTotal.toLocaleString()} / 1 000 000 000 <small>{t('монет')}</small></strong>
                        <div className="royal-vote-meter" role="progressbar" aria-valuenow={royalVotesTotal}
                            aria-valuemin={0} aria-valuemax={1_000_000_000}
                            style={{ backgroundImage: `url("${royalAsset(isQueen ? 'meter_queen_empty.webp' : 'meter_king_empty.webp')}")` }}>
                            {royalVotesTotal > 0 && (
                                <div className="royal-vote-meter-fill"
                                    style={{ width: `${Math.max(13, Math.min(100, 7.2 + (royalVotesTotal / 10_000_000) * 0.856))}%` }}>
                                    <img src={royalAsset(isQueen ? 'meter_queen_fill.webp' : 'meter_king_fill.webp')} alt="" />
                                </div>
                            )}
                        </div>
                    </section>
                    <section className="royal-vote-candidates">
                        <div className="royal-vote-caption">{t('Список претендентов на трон')}</div>
                        <div className="royal-vote-candidate-list">
                            {filteredCandidates.length === 0 && <p className="royal-vote-empty">{t('Пока никто не голосовал')}</p>}
                            {filteredCandidates.map(([uid, votes], index) =>
                                <div key={uid} className={`royal-vote-candidate ${index === 0 ? 'royal-vote-candidate-first' : ''}`}
                                    style={{ backgroundImage: `url("${royalAsset(index === 0
                                        ? isQueen ? 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a-6.webp' : 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a-8.webp'
                                        : isQueen ? 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a-7.webp' : 'Gemini_Generated_Image_gs5ar2gs5ar2gs5a-9.webp')}")` }}>
                                    <span className="royal-vote-candidate-name"><b>{index + 1}.</b> {allUsers[uid]?.name || t('Неизвестный')}{uid === user?.uid ? ' • Вы' : ''}</span>
                                    <span className="royal-vote-candidate-votes"><img src={coinImageUrl} alt="" />{votes.toLocaleString()}</span>
                                </div>
                            )}
                        </div>
                    </section>
                    <section className="royal-vote-privileges">
                        <div className="royal-vote-caption">{t('Привилегии')} {t(isQueen ? 'королевы' : 'короля')}:</div>
                        <div className="royal-vote-privilege-grid">
                            {privileges.map(([icon, label]) => <span key={label}><b aria-hidden="true">{icon}</b>{label}</span>)}
                        </div>
                    </section>
                    {inPolice && <div className="royal-vote-warning"
                        style={{ backgroundImage: `url("${royalAsset(isQueen ? 'warning_queen.webp' : 'warning_king.webp')}")` }}>
                        {t('Вы не можете стать королем/королевой, так как состоите в полиции!')}
                    </div>}
                </div>
            </div>
        </div>
    );
};

export const RoyalElectionsModal = memo(RoyalElectionsModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen) return false;
    if (prev.kingId !== next.kingId || prev.kingName !== next.kingName) return false;
    if (prev.queenId !== next.queenId || prev.queenName !== next.queenName) return false;
    if (prev.royalElectionEndTime !== next.royalElectionEndTime) return false;
    if (prev.royalVotesTotal !== next.royalVotesTotal) return false;
    if (prev.royalCandidates !== next.royalCandidates) return false;
    if (prev.allUsers !== next.allUsers) return false;
    if (prev.user?.uid !== next.user?.uid) return false;
    if (prev.coinImageUrl !== next.coinImageUrl) return false;
    if (prev.sheriffId !== next.sheriffId) return false;
    if (prev.deputies !== next.deputies) return false;
    return true;
});

const RoyalVotingModalComponent: React.FC<RoyalVotingModalProps> = ({
    isOpen,
    votingForPlayer,
    onClose,
    playerGold,
    playerEnergy,
    allUsers,
    coinImageUrl,
    royalKingCrownImageUrl,
    sheriffId,
    deputies,
    onVote
}) => {
    const { t } = useMainMenuLanguage();
    const [voteCount, setVoteCount] = useState(1);

    if (!isOpen || !votingForPlayer) return null;

    const handleVote = () => {
        const totalCost = voteCount * 800;
        const energyCost = voteCount * 2;
        if (playerGold >= totalCost && playerEnergy >= energyCost) {
            if (sheriffId === votingForPlayer || deputies.includes(votingForPlayer || '')) {
                alert(t(sheriffId === votingForPlayer
                    ? "Игрок не может стать кандидатом: он уже является шерифом."
                    : "Игрок не может стать кандидатом: он уже является помощником шерифа."));
                return;
            }
            onVote(votingForPlayer, voteCount);
            setVoteCount(1);
        }
    };

    return (
        <div data-modal-appearance="business" className="absolute inset-0 bg-black/80 flex items-center justify-center z-[60] backdrop-blur-sm p-3 sm:p-4 animate-fade-in" onClick={onClose}>
            <div className="w-full max-w-sm bg-gradient-to-b from-gray-900 via-gray-950 to-black border-2 border-purple-500/50 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.3)] flex flex-col overflow-hidden text-white animate-scale-up" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="p-4 border-b border-purple-500/30 bg-purple-950/30 flex justify-between items-center">
                    <h2 className="text-base font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-200 via-pink-200 to-yellow-200">

                        {t("Голосование за короля")}
                    </h2>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-full bg-gray-800 hover:bg-red-600/80 border border-white/10 hover:border-red-500 flex items-center justify-center text-gray-300 hover:text-white transition-all duration-200"
                    >
                        ✕
                    </button>
                </div>

                <div className="p-5">
                    {/* Crown */}
                    <div className="flex justify-center mb-3">
                        <img src={royalKingCrownImageUrl} alt="Crown" className="w-16 h-16 object-contain filter drop-shadow-[0_2px_10px_rgba(234,179,8,0.4)]" />
                    </div>

                    {/* Player Info */}
                    <div className="bg-purple-950/30 p-3 rounded-xl mb-4 text-center border border-purple-500/20">
                        <p className="text-purple-300/80 text-xs mb-1.5">{t("Вы голосуете за:")}</p>
                        <div className="flex items-center justify-center gap-2.5">
                            <div className="w-10 h-10 rounded-full ring-2 ring-purple-400/80 ring-offset-2 ring-offset-black bg-purple-950/60 flex items-center justify-center overflow-hidden">
                                {allUsers[votingForPlayer]?.avatar ? (
                                    <img src={allUsers[votingForPlayer].avatar} alt="Avatar" className="w-full h-full object-cover" />
                                ) : (
                                    <span className="text-base font-bold text-white">{allUsers[votingForPlayer]?.name?.charAt(0) || '?'}</span>
                                )}
                            </div>
                            <span className="text-white font-extrabold text-base">{allUsers[votingForPlayer]?.name || t("Игрок")}</span>
                        </div>
                    </div>

                    {/* Vote Count */}
                    <div className="bg-gray-900/60 p-3.5 rounded-xl border border-purple-500/20 mb-4 shadow-md">
                        <div className="flex justify-between items-center mb-2 text-xs">
                            <span className="text-purple-300/80 font-medium">{t("Количество голосов:")}</span>
                            <span className="text-yellow-300 font-black">{voteCount} <span className="text-purple-300/60 text-[10px]">{t("(макс 1255)")}</span></span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setVoteCount(prev => Math.max(1, prev - 1))}
                                className="w-9 h-9 bg-purple-950/60 hover:bg-purple-900 border border-purple-500/30 rounded-xl text-white font-bold text-lg flex items-center justify-center transition-all"
                            >-</button>
                            <input
                                type="range"
                                min="1"
                                max="1255"
                                value={voteCount}
                                onChange={(e) => setVoteCount(parseInt(e.target.value) || 1)}
                                className="flex-1 h-2 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
                            />
                            <button
                                onClick={() => setVoteCount(prev => Math.min(1255, prev + 1))}
                                className="w-9 h-9 bg-purple-950/60 hover:bg-purple-900 border border-purple-500/30 rounded-xl text-white font-bold text-lg flex items-center justify-center transition-all"
                            >+</button>
                        </div>
                        <div className="flex justify-between text-[11px] text-purple-300/60 mt-2">
                            <span>1</span>
                            <span className="text-yellow-300 font-bold">{voteCount} × 800 = {(voteCount * 800).toLocaleString()} 💰</span>
                            <span>1255</span>
                        </div>
                    </div>

                    {/* Info */}
                    <div className="bg-black/40 p-2.5 rounded-xl mb-4 text-[11px] text-purple-300/80 border border-purple-500/10 text-center">

                        {t("Если кандидат победит, вам вернется 80% монет + пропорциональный бонус!")}
                    </div>

                    {/* Vote Button */}
                    <button
                        onClick={handleVote}
                        disabled={playerGold < voteCount * 800 || playerEnergy < voteCount * 2}
                        className="w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black py-3 px-4 rounded-xl shadow-lg shadow-purple-900/40 border border-purple-400/40 transition-all disabled:from-gray-800 disabled:to-gray-800 disabled:border-transparent disabled:text-gray-500 disabled:cursor-not-allowed flex items-center justify-center gap-3 text-xs"
                    >
                        <span className="flex items-center gap-1 font-bold"><span className="text-blue-300">⚡</span> {voteCount * 2}</span>
                        <span className="flex items-center gap-1 font-bold"><img src={coinImageUrl} alt="coin" className="w-4 h-4 object-contain" /> {(voteCount * 800).toLocaleString()}</span>
                        <span>{t("Сделать ставку")}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export const RoyalVotingModal = memo(RoyalVotingModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen) return false;
    if (prev.votingForPlayer !== next.votingForPlayer) return false;
    if (prev.playerGold !== next.playerGold) return false;
    if (prev.playerEnergy !== next.playerEnergy) return false;
    if (prev.allUsers !== next.allUsers) return false;
    if (prev.coinImageUrl !== next.coinImageUrl) return false;
    return true;
});
