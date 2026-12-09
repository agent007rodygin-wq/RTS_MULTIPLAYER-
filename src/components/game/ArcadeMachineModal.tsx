import React, { useState, useEffect } from 'react';
import {
    ArcadeMachineState,
    TETRIS_MODES,
    TetrisModeConfig,
    getTetrisLeaderboard,
    TetrisLeaderboardEntry
} from '../../game/arcade/arcadeMachineLogic';
import { TetrisGameModal } from './TetrisGameModal';

export interface ArcadeMachineModalProps {
    isOpen: boolean;
    onClose: () => void;
    arcadeState: ArcadeMachineState | null;
    playerName: string;
    coinImageUrl: string;
    onRewardClaimed: (amountGold: number, description: string) => void;
}

export const ArcadeMachineModal: React.FC<ArcadeMachineModalProps> = ({
    isOpen,
    onClose,
    arcadeState,
    playerName,
    coinImageUrl,
    onRewardClaimed
}) => {
    const [view, setView] = useState<'machine' | 'modes' | 'matchmaking' | 'game'>('machine');
    const [selectedMode, setSelectedMode] = useState<TetrisModeConfig>(TETRIS_MODES[0]);
    const [matchmakingCountdown, setMatchmakingCountdown] = useState(3);
    const [matchedPlayers, setMatchedPlayers] = useState<string[]>([]);
    const [leaderboard, setLeaderboard] = useState<TetrisLeaderboardEntry[]>([]);
    const [timeLeftStr, setTimeLeftStr] = useState('10:00');

    // Update remaining time timer
    useEffect(() => {
        if (!isOpen || !arcadeState) return;

        const updateTimer = () => {
            const now = Date.now();
            const cycleElapsed = now % (20 * 60 * 1000);
            const activeDuration = 10 * 60 * 1000;
            const remaining = Math.max(0, activeDuration - cycleElapsed);

            const mins = Math.floor(remaining / 60000);
            const secs = Math.floor((remaining % 60000) / 1000);
            setTimeLeftStr(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [isOpen, arcadeState]);

    // Refresh Leaderboard
    useEffect(() => {
        if (isOpen) {
            setLeaderboard(getTetrisLeaderboard(playerName));
        }
    }, [isOpen, playerName, view]);

    // Matchmaking logic for multiplayer modes
    const startMatchmaking = (mode: TetrisModeConfig) => {
        setSelectedMode(mode);
        if (mode.playersCount <= 1) {
            // Instant launch for solo
            setView('game');
            return;
        }

        setView('matchmaking');
        setMatchmakingCountdown(3);

        const possibleOpponents = [
            'Барундубра', 'Мастер Кирки', 'Старейшина Гном', 'Быстрый Палец',
            'Железный Дворф', 'Камнелом', 'Златоискатель', 'Гном-Инженер',
            'Хранитель Руды', 'Рунный Кузнец'
        ];

        // Shuffle opponents and pick required count
        const picked = [playerName || 'Житель'];
        const shuffled = [...possibleOpponents].sort(() => 0.5 - Math.random());
        for (let i = 1; i < mode.playersCount; i++) {
            picked.push(shuffled[i % shuffled.length]);
        }
        setMatchedPlayers(picked);

        // Countdown timer: 3, 2, 1 -> launch game
        let cd = 3;
        const timer = setInterval(() => {
            cd--;
            setMatchmakingCountdown(cd);
            if (cd <= 0) {
                clearInterval(timer);
                setView('game');
            }
        }, 900);
    };

    if (!isOpen) return null;

    return (
        <>
            {/* If playing Tetris, display TetrisGameModal */}
            {view === 'game' && (
                <TetrisGameModal
                    mode={selectedMode}
                    playerName={playerName}
                    coinImageUrl={coinImageUrl}
                    onClose={() => setView('machine')}
                    onClaimReward={(gold, desc) => {
                        onRewardClaimed(gold, desc);
                    }}
                    onPlayAgain={(m) => startMatchmaking(m)}
                    onChangeMode={() => setView('modes')}
                />
            )}

            {/* Main Arcade / Modes / Matchmaking Dialog */}
            {view !== 'game' && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md select-none animate-in fade-in duration-200">
                    <div className="relative w-full max-w-2xl bg-gradient-to-b from-gray-950 via-[#120b22] to-gray-950 border-2 border-purple-500/50 rounded-2xl shadow-[0_0_60px_rgba(168,85,247,0.35)] overflow-hidden flex flex-col max-h-[92vh]">
                        {/* Header */}
                        <div className="px-5 py-3.5 bg-gradient-to-r from-purple-900/70 via-fuchsia-900/50 to-indigo-900/70 border-b border-purple-500/30 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <span className="text-2xl animate-pulse">🕹️</span>
                                <div>
                                    <h2 className="text-lg font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-pink-400 to-purple-300">
                                        АРКАДНЫЙ АВТОМАТ
                                    </h2>
                                    <div className="flex items-center gap-2 text-[11px] text-purple-200/80">
                                        <span>Сектор: {arcadeState ? `${arcadeState.sectorX}-${arcadeState.sectorY}` : '???'}</span>
                                        <span>•</span>
                                        <span className="text-yellow-300 font-bold">⏳ Исчезнет через: {timeLeftStr}</span>
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={onClose}
                                className="w-8 h-8 rounded-full bg-red-950/60 hover:bg-red-900/90 text-red-200 border border-red-500/30 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Content Body */}
                        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                            {/* View 1: Machine Showcase & Leaderboard */}
                            {view === 'machine' && (
                                <div className="space-y-5">
                                    {/* Visual Showcase: Animated Arcade Machine GIF */}
                                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6 bg-black/40 p-4 rounded-xl border border-purple-500/20">
                                        <div className="relative group">
                                            <div className="absolute -inset-2 bg-gradient-to-r from-pink-600 to-purple-600 rounded-2xl blur-lg opacity-40 group-hover:opacity-70 transition duration-500" />
                                            <img
                                                src="/buildings/arcade/arcade_machine.gif"
                                                onError={(e) => {
                                                    // Fallback to static webp if gif fails
                                                    (e.target as HTMLImageElement).src = '/buildings/arcade/arcade_machine.webp';
                                                }}
                                                alt="Аркадный автомат"
                                                className="relative w-40 sm:w-48 h-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)] transform hover:scale-105 transition-transform duration-300"
                                            />
                                        </div>

                                        <div className="flex-1 text-center sm:text-left space-y-2">
                                            <div className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40 uppercase tracking-widest">
                                                Ретро-турниры Басингсе
                                            </div>
                                            <h3 className="text-xl font-black text-white">
                                                Тетрис на Золото!
                                            </h3>
                                            <p className="text-xs text-purple-200/70 leading-relaxed">
                                                Сыграйте в одиночку за <b>200 монет</b> или испытайте удачу в турнирах <b>1х1, на 3, 4 или 5 игроков</b> с наградой до <b>600 монет</b> за 1-е место!
                                            </p>

                                            <div className="pt-2">
                                                <button
                                                    onClick={() => setView('modes')}
                                                    className="w-full sm:w-auto px-6 py-3 rounded-xl font-black text-sm bg-gradient-to-r from-pink-500 via-purple-600 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-white border-2 border-yellow-300/60 shadow-[0_0_25px_rgba(236,72,153,0.5)] active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-2"
                                                >
                                                    <span className="text-lg">🎮</span>
                                                    <span>ВЫБРАТЬ РЕЖИМ ТЕТРИСА</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Leaderboard: Top-10 Tetris Players */}
                                    <div className="bg-black/50 p-4 rounded-xl border border-purple-500/30 space-y-3">
                                        <div className="flex items-center justify-between pb-2 border-b border-purple-500/20">
                                            <div className="flex items-center gap-2">
                                                <span className="text-lg">🏆</span>
                                                <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                                                    ТОП-10 ЧЕМПИОНОВ ТЕТРИСА
                                                </h4>
                                            </div>
                                            <span className="text-[10px] text-purple-300/60">Рекорды Басингсе</span>
                                        </div>

                                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                                            {leaderboard.map((entry) => (
                                                <div
                                                    key={entry.rank}
                                                    className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs ${
                                                        entry.isCurrentPlayer
                                                            ? 'bg-purple-900/60 border border-yellow-400/60 text-white font-bold'
                                                            : entry.rank === 1
                                                            ? 'bg-amber-500/10 border border-amber-500/30 text-amber-200'
                                                            : entry.rank <= 3
                                                            ? 'bg-purple-950/40 border border-purple-500/20 text-purple-200'
                                                            : 'bg-black/30 text-gray-300'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5">
                                                        <span className={`w-5 text-center font-black ${
                                                            entry.rank === 1 ? 'text-amber-400 text-sm' :
                                                            entry.rank === 2 ? 'text-gray-300' :
                                                            entry.rank === 3 ? 'text-amber-600' : 'text-gray-500'
                                                        }`}>
                                                            {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `${entry.rank}.`}
                                                        </span>
                                                        <span className="font-semibold">{entry.name}</span>
                                                        {entry.isCurrentPlayer && (
                                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-yellow-400 text-gray-950 font-black">
                                                                ВЫ
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[11px] text-gray-400 font-mono">{entry.lines} лин.</span>
                                                        <span className="font-mono font-black text-amber-300 text-sm">{entry.score}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* View 2: Mode Selection */}
                            {view === 'modes' && (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between pb-2 border-b border-purple-500/20">
                                        <button
                                            onClick={() => setView('machine')}
                                            className="text-xs text-purple-300 hover:text-white flex items-center gap-1 cursor-pointer font-bold"
                                        >
                                            ← Назад к автомату
                                        </button>
                                        <span className="text-xs text-purple-200/70 font-bold uppercase tracking-wider">
                                            Выберите режим игры
                                        </span>
                                    </div>

                                    <div className="grid gap-3">
                                        {TETRIS_MODES.map((mode) => (
                                            <div
                                                key={mode.id}
                                                onClick={() => startMatchmaking(mode)}
                                                className="group p-3.5 rounded-xl bg-gradient-to-r from-gray-900/90 to-purple-950/60 hover:from-purple-900/60 hover:to-indigo-900/60 border border-purple-500/30 hover:border-yellow-400/70 shadow-md hover:shadow-[0_0_20px_rgba(250,204,21,0.25)] transition-all cursor-pointer flex items-center justify-between"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="w-11 h-11 rounded-xl bg-purple-900/60 border border-purple-400/30 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                                                        {mode.icon}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <h4 className="font-black text-sm text-white group-hover:text-yellow-300 transition-colors">
                                                                {mode.name}
                                                            </h4>
                                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 font-bold">
                                                                {mode.playersCount === 1 ? '1 игрок' : `${mode.playersCount} игроков`}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-gray-400 mt-0.5 max-w-sm">
                                                            {mode.description}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex flex-col items-end pl-3">
                                                    <span className="text-[10px] text-gray-400 uppercase font-bold">Выигрыш</span>
                                                    <div className="flex items-center gap-1 text-base font-black text-amber-300 font-mono">
                                                        <img src={coinImageUrl} alt="gold" className="w-4 h-4 object-contain" />
                                                        <span>+{mode.rewardGold}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* View 3: Fast Matchmaking */}
                            {view === 'matchmaking' && (
                                <div className="py-6 flex flex-col items-center justify-center text-center space-y-6">
                                    <div className="relative">
                                        <div className="w-24 h-24 rounded-full border-4 border-dashed border-purple-500 animate-spin" />
                                        <div className="absolute inset-0 flex items-center justify-center text-3xl font-black text-yellow-300">
                                            {matchmakingCountdown}
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="text-xl font-black text-white tracking-wide">
                                            ПОДБОР ИГРОКОВ В ТЕТРИС
                                        </h3>
                                        <p className="text-xs text-purple-300/80 mt-1">
                                            Режим: {selectedMode.name} ({selectedMode.playersCount} участников)
                                        </p>
                                    </div>

                                    {/* Matched player cards */}
                                    <div className="flex flex-wrap justify-center gap-2 max-w-md">
                                        {matchedPlayers.map((name, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-950/70 border border-purple-500/40 text-xs font-bold text-purple-200 animate-in zoom-in-75 duration-300"
                                            >
                                                <span>{idx === 0 ? '🧙‍♂️' : '🧔'}</span>
                                                <span>{name}</span>
                                                {idx === 0 && <span className="text-[9px] text-yellow-300">(Вы)</span>}
                                            </div>
                                        ))}
                                    </div>

                                    <p className="text-[11px] text-gray-400">
                                        Игра начнётся через {matchmakingCountdown} сек... Готовьте пальцы!
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Footer Button Bar (When on machine view) */}
                        {view === 'machine' && (
                            <div className="p-3 bg-black/60 border-t border-purple-500/20 flex items-center justify-between">
                                <span className="text-[11px] text-purple-300/60">
                                    Автомат доступен всем жителям города в секторе {arcadeState?.sectorX}-{arcadeState?.sectorY}
                                </span>
                                <button
                                    onClick={() => setView('modes')}
                                    className="px-5 py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-400 hover:to-purple-500 text-white border border-pink-300/40 shadow-md cursor-pointer active:scale-98 transition-all"
                                >
                                    🕹️ ТЕТРИС
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};
