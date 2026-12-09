import React, { useEffect, useRef, useState, useCallback } from 'react';
import { TetrisModeConfig, saveTetrisScore } from '../../game/arcade/arcadeMachineLogic';

export interface TetrisGameModalProps {
    mode: TetrisModeConfig;
    playerName: string;
    coinImageUrl: string;
    onClose: () => void;
    onClaimReward: (rewardGold: number, message: string) => void;
    onPlayAgain: (mode: TetrisModeConfig) => void;
    onChangeMode: () => void;
}

interface TournamentParticipant {
    id: string;
    name: string;
    avatar: string;
    score: number;
    isAlive: boolean;
    isUser: boolean;
    targetScore: number;
    scoreRate: number;
}

const SHAPES: Record<string, number[][]> = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]]
};

const COLORS: Record<string, string> = {
    I: '#22d3ee',
    J: '#3b82f6',
    L: '#f97316',
    O: '#facc15',
    S: '#22c55e',
    T: '#a855f7',
    Z: '#ef4444'
};

const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];
const COLS = 10;
const ROWS = 20;
const CELL = 24;

const OPPONENT_NAMES = [
    'Барундубра', 'Мастер Кирки', 'Старейшина Гном', 'Быстрый Палец',
    'Железный Дворф', 'Камнелом', 'Златоискатель', 'Гном-Инженер',
    'Хранитель Руды', 'Рунный Кузнец', 'Горный Шахтер', 'Скала'
];

const OPPONENT_AVATARS = ['🧔', '🧙‍♂️', '⚒️', '⛏️', '👑', '🛡️', '⚡', '🔥'];

export const TetrisGameModal: React.FC<TetrisGameModalProps> = ({
    mode,
    playerName,
    coinImageUrl,
    onClose,
    onClaimReward,
    onPlayAgain,
    onChangeMode
}) => {
    const boardCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const holdCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const nextCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

    // Game state
    const [score, setScore] = useState(0);
    const [lines, setLines] = useState(0);
    const [level, setLevel] = useState(1);
    const [isGameOver, setIsGameOver] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [bgEnabled, setBgEnabled] = useState(true);
    const [rewardClaimed, setRewardClaimed] = useState(false);
    const [newRecordRank, setNewRecordRank] = useState<number | null>(null);

    // Tournament matchmaking & live opponents
    const [participants, setParticipants] = useState<TournamentParticipant[]>([]);
    const [finalRank, setFinalRank] = useState<number>(1);
    const [isWinner, setIsWinner] = useState(false);

    // Mutable game references to keep animation loop 60fps without React stale closures
    const stateRef = useRef<{
        grid: (string | 0)[][];
        cur: { type: string; m: number[][]; x: number; y: number } | null;
        hold: string | null;
        canHold: boolean;
        bag: string[];
        nextp: string;
        score: number;
        lines: number;
        level: number;
        over: boolean;
        paused: boolean;
        dropTimer: number;
        lockTimer: number;
        soft: boolean;
        flash: number;
        held: { left: boolean; right: boolean };
        dasTimer: number;
        arrTimer: number;
    }>({
        grid: Array.from({ length: ROWS }, () => Array(COLS).fill(0)),
        cur: null,
        hold: null,
        canHold: true,
        bag: [],
        nextp: 'T',
        score: 0,
        lines: 0,
        level: 1,
        over: false,
        paused: false,
        dropTimer: 0,
        lockTimer: 0,
        soft: false,
        flash: 0,
        held: { left: false, right: false },
        dasTimer: 0,
        arrTimer: 0
    });

    const animFrameRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(performance.now());

    // Initialize tournament participants
    useEffect(() => {
        if (mode.playersCount <= 1) {
            setParticipants([{
                id: 'player',
                name: playerName || 'Житель',
                avatar: '🧙‍♂️',
                score: 0,
                isAlive: true,
                isUser: true,
                targetScore: 0,
                scoreRate: 0
            }]);
            return;
        }

        const pickedNames = [...OPPONENT_NAMES].sort(() => 0.5 - Math.random());
        const opponentList: TournamentParticipant[] = [];

        // Player is participant 0
        opponentList.push({
            id: 'player',
            name: playerName || 'Житель',
            avatar: '🧙‍♂️',
            score: 0,
            isAlive: true,
            isUser: true,
            targetScore: 0,
            scoreRate: 0
        });

        // Add opponents
        for (let i = 1; i < mode.playersCount; i++) {
            const oppName = pickedNames[i % pickedNames.length];
            const oppAvatar = OPPONENT_AVATARS[i % OPPONENT_AVATARS.length];
            // Base target score between 1200 and 4500 points
            const targetScore = Math.floor(1200 + Math.random() * 3200);
            const scoreRate = 35 + Math.random() * 75; // points added every 2 seconds
            opponentList.push({
                id: `opp_${i}`,
                name: oppName,
                avatar: oppAvatar,
                score: 0,
                isAlive: true,
                isUser: false,
                targetScore,
                scoreRate
            });
        }

        setParticipants(opponentList);
    }, [mode, playerName]);

    // Live Tournament Score progression for opponents
    useEffect(() => {
        if (mode.playersCount <= 1 || isGameOver || isPaused) return;

        const interval = setInterval(() => {
            setParticipants(prev => {
                const next = prev.map(p => {
                    if (p.isUser) {
                        return { ...p, score: stateRef.current.score };
                    }
                    if (!p.isAlive) return p;

                    const increment = Math.floor(p.scoreRate * (0.6 + Math.random() * 0.8));
                    const newScore = Math.min(p.targetScore, p.score + increment);
                    const isStillAlive = newScore < p.targetScore || Math.random() > 0.08;

                    return {
                        ...p,
                        score: newScore,
                        isAlive: isStillAlive
                    };
                });

                return next.sort((a, b) => b.score - a.score);
            });
        }, 1800);

        return () => clearInterval(interval);
    }, [mode.playersCount, isGameOver, isPaused]);

    // Tetris Engine Helpers
    const rot = (m: number[][], d: number) => {
        const N = m.length;
        return m.map((r, y) => r.map((_, x) => (d > 0 ? m[N - 1 - x][y] : m[x][N - 1 - y])));
    };

    const newBag = () => {
        const b = Object.keys(SHAPES);
        for (let i = b.length - 1; i > 0; i--) {
            const j = (Math.random() * (i + 1)) | 0;
            [b[i], b[j]] = [b[j], b[i]];
        }
        return b;
    };

    const pull = useCallback(() => {
        const s = stateRef.current;
        if (!s.bag.length) s.bag = newBag();
        return s.bag.pop()!;
    }, []);

    const spawn = useCallback((t: string) => {
        const m = SHAPES[t];
        return {
            type: t,
            m,
            x: ((COLS - m.length) / 2) | 0,
            y: t === 'I' ? -1 : 0
        };
    }, []);

    const collide = useCallback((p: { m: number[][]; x: number; y: number }, dx: number = 0, dy: number = 0, m?: number[][]) => {
        const shape = m || p.m;
        const grid = stateRef.current.grid;
        for (let y = 0; y < shape.length; y++) {
            for (let x = 0; x < shape[y].length; x++) {
                if (!shape[y][x]) continue;
                const gx = p.x + x + dx;
                const gy = p.y + y + dy;
                if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
                if (gy >= 0 && grid[gy][gx]) return true;
            }
        }
        return false;
    }, []);

    const tryRotate = useCallback((d: number) => {
        const s = stateRef.current;
        if (!s.cur || s.over || s.paused) return false;
        const m = rot(s.cur.m, d);
        for (let i = 0; i < KICKS.length; i++) {
            const k = KICKS[i];
            if (!collide(s.cur, k[0], k[1], m)) {
                s.cur.m = m;
                s.cur.x += k[0];
                s.cur.y += k[1];
                s.lockTimer = 0;
                return true;
            }
        }
        return false;
    }, [collide]);

    const move = useCallback((dx: number) => {
        const s = stateRef.current;
        if (!s.cur || s.over || s.paused) return;
        if (!collide(s.cur, dx, 0)) {
            s.cur.x += dx;
            s.lockTimer = 0;
        }
    }, [collide]);

    const softDrop = useCallback(() => {
        const s = stateRef.current;
        if (!s.cur || s.over || s.paused) return false;
        if (!collide(s.cur, 0, 1)) {
            s.cur.y++;
            s.score += 1;
            s.lockTimer = 0;
            setScore(s.score);
            return true;
        }
        return false;
    }, [collide]);

    const ghostY = useCallback(() => {
        const s = stateRef.current;
        if (!s.cur) return 0;
        let y = s.cur.y;
        while (!collide(s.cur, 0, y - s.cur.y + 1)) y++;
        return y;
    }, [collide]);

    const clearLines = useCallback(() => {
        const s = stateRef.current;
        let c = 0;
        for (let y = ROWS - 1; y >= 0; y--) {
            if (s.grid[y].every(v => v !== 0)) {
                s.grid.splice(y, 1);
                s.grid.unshift(Array(COLS).fill(0));
                c++;
                y++;
            }
        }
        if (c > 0) {
            s.flash = c;
            const points = [0, 100, 300, 500, 800][c] * s.level;
            s.score += points;
            s.lines += c;
            s.level = Math.floor(s.lines / 10) + 1;
            setScore(s.score);
            setLines(s.lines);
            setLevel(s.level);
        }
    }, []);

    const handleGameOver = useCallback(() => {
        const s = stateRef.current;
        s.over = true;
        setIsGameOver(true);

        // Check leaderboard record
        const recordResult = saveTetrisScore(playerName, s.score, s.lines);
        if (recordResult.isNewRecord && recordResult.rank > 0) {
            setNewRecordRank(recordResult.rank);
        }

        // Calculate tournament outcome
        if (mode.playersCount <= 1) {
            setIsWinner(true);
            setFinalRank(1);
        } else {
            setParticipants(prev => {
                const currentParticipants = prev.map(p =>
                    p.isUser ? { ...p, score: s.score, isAlive: false } : p
                ).sort((a, b) => b.score - a.score);

                const userIndex = currentParticipants.findIndex(p => p.isUser);
                const rank = userIndex >= 0 ? userIndex + 1 : currentParticipants.length;
                setFinalRank(rank);
                setIsWinner(rank === 1);
                return currentParticipants;
            });
        }
    }, [playerName, mode.playersCount]);

    const lock = useCallback(() => {
        const s = stateRef.current;
        if (!s.cur) return;

        for (let y = 0; y < s.cur.m.length; y++) {
            for (let x = 0; x < s.cur.m[y].length; x++) {
                if (s.cur.m[y][x]) {
                    const gy = s.cur.y + y;
                    if (gy < 0) {
                        s.over = true;
                    } else {
                        s.grid[gy][s.cur.x + x] = s.cur.type;
                    }
                }
            }
        }

        clearLines();

        if (s.over) {
            handleGameOver();
            return;
        }

        s.cur = spawn(s.nextp);
        s.nextp = pull();
        s.canHold = true;
        s.lockTimer = 0;
        s.dropTimer = 0;

        if (collide(s.cur, 0, 0)) {
            handleGameOver();
        }
    }, [clearLines, spawn, pull, collide, handleGameOver]);

    const hardDrop = useCallback(() => {
        const s = stateRef.current;
        if (!s.cur || s.over || s.paused) return;
        let d = 0;
        while (!collide(s.cur, 0, 1)) {
            s.cur.y++;
            d++;
        }
        s.score += d * 2;
        setScore(s.score);
        lock();
    }, [collide, lock]);

    const swapHold = useCallback(() => {
        const s = stateRef.current;
        if (!s.cur || !s.canHold || s.over || s.paused) return;

        const currentType = s.cur.type;
        if (s.hold) {
            s.cur = spawn(s.hold);
        } else {
            s.cur = spawn(s.nextp);
            s.nextp = pull();
        }
        s.hold = currentType;
        s.canHold = false;
        s.lockTimer = 0;
        s.dropTimer = 0;

        if (collide(s.cur, 0, 0)) {
            handleGameOver();
        }
    }, [spawn, pull, collide, handleGameOver]);

    const gravityMs = useCallback(() => {
        const lvl = stateRef.current.level;
        return Math.max(60, 1000 * Math.pow(0.8 - (lvl - 1) * 0.007, lvl - 1));
    }, []);

    // Draw helpers
    const drawCell = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, s: number, ghost: boolean = false) => {
        const px = x * s;
        const py = y * s;
        if (ghost) {
            ctx.strokeStyle = color + '66';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
            return;
        }
        ctx.fillStyle = color;
        ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(px + 1, py + 1, s - 2, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(px + 1, py + s - 4, s - 2, 3);
    };

    const drawMini = (canvas: HTMLCanvasElement | null, type: string | null) => {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, 96, 64);
        if (!type) return;

        const m = SHAPES[type];
        const rows = m.length;
        const cols = m[0].length;
        let minx = cols, maxx = -1, miny = rows, maxy = -1;
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                if (m[y][x]) {
                    if (x < minx) minx = x;
                    if (x > maxx) maxx = x;
                    if (y < miny) miny = y;
                    if (y > maxy) maxy = y;
                }
            }
        }
        const s = 15;
        const ww = (maxx - minx + 1) * s;
        const hh = (maxy - miny + 1) * s;
        const ox = (96 - ww) / 2;
        const oy = (64 - hh) / 2;

        for (let y = miny; y <= maxy; y++) {
            for (let x = minx; x <= maxx; x++) {
                if (m[y][x]) {
                    const px = ox + (x - minx) * s;
                    const py = oy + (y - miny) * s;
                    ctx.fillStyle = COLORS[type];
                    ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
                    ctx.fillStyle = 'rgba(255,255,255,0.25)';
                    ctx.fillRect(px + 1, py + 1, s - 2, 2);
                }
            }
        }
    };

    const renderBoard = () => {
        const canvas = boardCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const s = stateRef.current;

        // Background
        ctx.fillStyle = '#070b12';
        ctx.fillRect(0, 0, 240, 480);

        // Grid lines
        ctx.strokeStyle = '#141d29';
        ctx.lineWidth = 1;
        for (let x = 1; x < COLS; x++) {
            ctx.beginPath();
            ctx.moveTo(x * CELL + 0.5, 0);
            ctx.lineTo(x * CELL + 0.5, 480);
            ctx.stroke();
        }
        for (let y = 1; y < ROWS; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y * CELL + 0.5);
            ctx.lineTo(240, y * CELL + 0.5);
            ctx.stroke();
        }

        // Locked grid blocks
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                const val = s.grid[y][x];
                if (val && typeof val === 'string') {
                    drawCell(ctx, x, y, COLORS[val] || '#fff', CELL, false);
                }
            }
        }

        // Falling current piece & Ghost piece
        if (s.cur && !s.over) {
            const gy = ghostY();
            for (let y = 0; y < s.cur.m.length; y++) {
                for (let x = 0; x < s.cur.m[y].length; x++) {
                    if (s.cur.m[y][x] && gy + y >= 0) {
                        drawCell(ctx, s.cur.x + x, gy + y, COLORS[s.cur.type], CELL, true);
                    }
                }
            }
            for (let y = 0; y < s.cur.m.length; y++) {
                for (let x = 0; x < s.cur.m[y].length; x++) {
                    if (s.cur.m[y][x] && s.cur.y + y >= 0) {
                        drawCell(ctx, s.cur.x + x, s.cur.y + y, COLORS[s.cur.type], CELL, false);
                    }
                }
            }
        }

        // Line clear flash
        if (s.flash > 0) {
            ctx.fillStyle = `rgba(255,255,255,${s.flash * 0.08})`;
            ctx.fillRect(0, 0, 240, 480);
            s.flash--;
        }

        // Pause / Game Over overlay
        if (s.paused || s.over) {
            ctx.fillStyle = 'rgba(4,8,14,0.85)';
            ctx.fillRect(0, 0, 240, 480);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#e6edf7';
            ctx.font = '700 20px system-ui, sans-serif';
            ctx.fillText(s.over ? 'ИГРА ОКОНЧЕНА' : 'ПАУЗА', 120, 215);
            ctx.font = '13px system-ui, sans-serif';
            ctx.fillStyle = '#8b9bb4';
            ctx.fillText(s.over ? 'Счёт: ' + s.score : 'P — продолжить', 120, 240);
        }

        drawMini(holdCanvasRef.current, s.hold);
        drawMini(nextCanvasRef.current, s.nextp);
    };

    // Step physics & animation loop
    const step = useCallback((dt: number) => {
        const s = stateRef.current;
        if (s.over || s.paused) return;

        // Delayed Auto Shift (DAS) & Auto Repeat Rate (ARR)
        const DAS = 140;
        const ARR = 38;
        if (s.held.left !== s.held.right) {
            s.dasTimer += dt;
            if (s.dasTimer >= DAS) {
                s.arrTimer += dt;
                while (s.arrTimer >= ARR) {
                    s.arrTimer -= ARR;
                    move(s.held.left ? -1 : 1);
                }
            }
        } else {
            s.dasTimer = 0;
            s.arrTimer = 0;
        }

        const g = gravityMs() / (s.soft ? 20 : 1);
        s.dropTimer += dt;
        while (s.dropTimer >= g) {
            s.dropTimer -= g;
            if (!softDrop()) break;
        }

        if (s.cur && collide(s.cur, 0, 1)) {
            s.lockTimer += dt;
            if (s.lockTimer >= 500) {
                lock();
            }
        } else {
            s.lockTimer = 0;
        }
    }, [gravityMs, move, softDrop, collide, lock]);

    // Main 60fps Game Loop
    useEffect(() => {
        const s = stateRef.current;
        s.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
        s.bag = newBag();
        s.nextp = pull();
        s.cur = spawn(pull());
        s.hold = null;
        s.canHold = true;
        s.score = 0;
        s.lines = 0;
        s.level = 1;
        s.over = false;
        s.paused = false;
        s.dropTimer = 0;
        s.lockTimer = 0;
        s.soft = false;
        s.flash = 0;

        lastTimeRef.current = performance.now();

        const tick = (now: number) => {
            const dt = Math.min(80, now - lastTimeRef.current);
            lastTimeRef.current = now;
            step(dt);
            renderBoard();
            animFrameRef.current = requestAnimationFrame(tick);
        };

        animFrameRef.current = requestAnimationFrame(tick);

        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, [pull, spawn, step]);

    // Keybindings listener
    useEffect(() => {
        const s = stateRef.current;

        const onKeyDown = (e: KeyboardEvent) => {
            if (s.over) {
                if (e.code === 'KeyR') {
                    onPlayAgain(mode);
                }
                return;
            }

            if (e.code === 'KeyP' || e.code === 'Escape') {
                s.paused = !s.paused;
                setIsPaused(s.paused);
                return;
            }

            if (s.paused) return;

            if (e.code === 'ArrowLeft') {
                move(-1);
                s.held.left = true;
                s.held.right = false;
                s.dasTimer = 0;
                e.preventDefault();
            } else if (e.code === 'ArrowRight') {
                move(1);
                s.held.right = true;
                s.held.left = false;
                s.dasTimer = 0;
                e.preventDefault();
            } else if (e.code === 'ArrowDown') {
                s.soft = true;
                softDrop();
                e.preventDefault();
            } else if (e.code === 'ArrowUp' || e.code === 'KeyX' || e.code === 'KeyW') {
                tryRotate(1);
                e.preventDefault();
            } else if (e.code === 'KeyZ') {
                tryRotate(-1);
                e.preventDefault();
            } else if (e.code === 'Space') {
                hardDrop();
                e.preventDefault();
            } else if (e.code === 'KeyC' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                swapHold();
                e.preventDefault();
            }
        };

        const onKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'ArrowLeft') s.held.left = false;
            if (e.code === 'ArrowRight') s.held.right = false;
            if (e.code === 'ArrowDown') s.soft = false;
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [mode, move, tryRotate, softDrop, hardDrop, swapHold, onPlayAgain]);

    // Procedural falling background pieces
    useEffect(() => {
        if (!bgEnabled || !bgCanvasRef.current) return;
        const canvas = bgCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let W = canvas.clientWidth;
        let H = canvas.clientHeight;
        canvas.width = W;
        canvas.height = H;

        const TYPES = Object.keys(SHAPES);
        const pieces: Array<{
            m: number[][];
            color: string;
            x: number;
            y: number;
            vy: number;
            vx: number;
            rot: number;
            spin: number;
            size: number;
            alpha: number;
        }> = [];

        for (let i = 0; i < 16; i++) {
            const t = TYPES[(Math.random() * TYPES.length) | 0];
            pieces.push({
                m: SHAPES[t],
                color: COLORS[t],
                x: Math.random() * W,
                y: Math.random() * H,
                vy: 20 + Math.random() * 50,
                vx: (Math.random() - 0.5) * 16,
                rot: (Math.random() * 4) | 0,
                spin: (Math.random() - 0.5) * 0.4,
                size: 14 + Math.random() * 16,
                alpha: 0.08 + Math.random() * 0.16
            });
        }

        let bgAnimId: number;
        let lastTime = performance.now();

        const tickBg = (now: number) => {
            const dt = Math.min(80, now - lastTime) / 1000;
            lastTime = now;
            ctx.clearRect(0, 0, W, H);

            for (let i = pieces.length - 1; i >= 0; i--) {
                const p = pieces[i];
                p.y += p.vy * dt;
                p.x += p.vx * dt;
                p.rot += p.spin * dt;
                if (p.y - 80 > H) {
                    p.y = -60;
                    p.x = Math.random() * W;
                }

                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.globalAlpha = p.alpha;
                ctx.fillStyle = p.color;
                const N = p.m.length;
                for (let y = 0; y < N; y++) {
                    for (let x = 0; x < N; x++) {
                        if (p.m[y][x]) {
                            ctx.fillRect((x - (N - 1) / 2) * p.size, (y - (N - 1) / 2) * p.size, p.size - 2, p.size - 2);
                        }
                    }
                }
                ctx.restore();
            }

            bgAnimId = requestAnimationFrame(tickBg);
        };

        bgAnimId = requestAnimationFrame(tickBg);

        return () => {
            cancelAnimationFrame(bgAnimId);
        };
    }, [bgEnabled]);

    // Handle claim tournament/game reward
    const handleClaim = () => {
        if (rewardClaimed) return;
        setRewardClaimed(true);

        if (mode.playersCount <= 1) {
            onClaimReward(mode.rewardGold, `🎮 Тетрис: завершена одиночная игра (+${mode.rewardGold} монет)`);
        } else if (isWinner) {
            onClaimReward(mode.rewardGold, `🏆 Тетрис: ПОБЕДА в турнире ${mode.name}! Занято 1-е место (+${mode.rewardGold} монет)`);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md select-none">
            {/* Background Canvas */}
            <canvas
                ref={bgCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
            />

            {/* Modal Dialog Card */}
            <div className="relative z-10 w-full max-w-4xl bg-gray-950/95 border-2 border-purple-500/40 rounded-2xl shadow-[0_0_50px_rgba(168,85,247,0.25)] flex flex-col max-h-[95vh] overflow-hidden">
                {/* Header Bar */}
                <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-purple-900/60 via-indigo-900/40 to-purple-900/60 border-b border-purple-500/30">
                    <div className="flex items-center gap-2">
                        <span className="text-2xl">{mode.icon}</span>
                        <div>
                            <h2 className="text-lg font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-pink-400 to-purple-300">
                                ТЕТРИС — {mode.name.toUpperCase()}
                            </h2>
                            <p className="text-xs text-purple-200/70">
                                {mode.playersCount === 1 ? 'Одиночная игра · Награда: 200 монет' : `Турнир на ${mode.playersCount} игроков · Приз за 1-е место: ${mode.rewardGold} монет`}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => {
                                const s = stateRef.current;
                                s.paused = !s.paused;
                                setIsPaused(s.paused);
                            }}
                            className="px-3 py-1 text-xs font-bold rounded-lg bg-purple-950/70 text-purple-200 border border-purple-500/30 hover:bg-purple-900/80 cursor-pointer"
                        >
                            {isPaused ? '▶ Продолжить' : '⏸ Пауза'}
                        </button>
                        <button
                            onClick={onClose}
                            className="w-8 h-8 rounded-full bg-red-950/60 hover:bg-red-900/90 text-red-200 border border-red-500/30 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                        >
                            ✕
                        </button>
                    </div>
                </div>

                {/* Main Content: Tetris Board + Live Tournament Panel */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col md:flex-row items-center md:items-start justify-center gap-6">
                    {/* Tetris Board Column */}
                    <div className="flex flex-col items-center">
                        <div className="relative rounded-xl overflow-hidden border-2 border-purple-500/40 shadow-[0_0_25px_rgba(0,0,0,0.8)]">
                            <canvas
                                ref={boardCanvasRef}
                                width={240}
                                height={480}
                                className="block bg-[#070b12]"
                            />
                        </div>

                        {/* Touch D-Pad for Mobile / Tablets */}
                        <div className="flex flex-wrap justify-center gap-1.5 mt-3 max-w-[260px]">
                            <button
                                onPointerDown={(e) => { e.preventDefault(); move(-1); stateRef.current.held.left = true; }}
                                onPointerUp={() => { stateRef.current.held.left = false; }}
                                className="w-12 h-11 bg-gray-900 border border-purple-500/40 rounded-lg text-white font-bold active:bg-purple-800 text-lg flex items-center justify-center shadow-md cursor-pointer"
                            >
                                ◀
                            </button>
                            <button
                                onPointerDown={(e) => { e.preventDefault(); move(1); stateRef.current.held.right = true; }}
                                onPointerUp={() => { stateRef.current.held.right = false; }}
                                className="w-12 h-11 bg-gray-900 border border-purple-500/40 rounded-lg text-white font-bold active:bg-purple-800 text-lg flex items-center justify-center shadow-md cursor-pointer"
                            >
                                ▶
                            </button>
                            <button
                                onPointerDown={(e) => { e.preventDefault(); tryRotate(1); }}
                                className="w-12 h-11 bg-gray-900 border border-purple-500/40 rounded-lg text-yellow-300 font-bold active:bg-purple-800 text-lg flex items-center justify-center shadow-md cursor-pointer"
                            >
                                ⟳
                            </button>
                            <button
                                onPointerDown={(e) => { e.preventDefault(); stateRef.current.soft = true; softDrop(); }}
                                onPointerUp={() => { stateRef.current.soft = false; }}
                                className="w-12 h-11 bg-gray-900 border border-purple-500/40 rounded-lg text-cyan-300 font-bold active:bg-purple-800 text-lg flex items-center justify-center shadow-md cursor-pointer"
                            >
                                ⤓
                            </button>
                            <button
                                onPointerDown={(e) => { e.preventDefault(); hardDrop(); }}
                                className="w-14 h-11 bg-gradient-to-r from-pink-600 to-purple-600 border border-pink-400/40 rounded-lg text-white font-black active:scale-95 text-xs flex items-center justify-center shadow-md cursor-pointer"
                            >
                                DROP
                            </button>
                            <button
                                onPointerDown={(e) => { e.preventDefault(); swapHold(); }}
                                className="w-14 h-11 bg-purple-950 border border-purple-400/40 rounded-lg text-purple-200 font-bold active:scale-95 text-xs flex items-center justify-center shadow-md cursor-pointer"
                            >
                                HOLD
                            </button>
                        </div>
                    </div>

                    {/* Stats & Tournament Scoreboard Column */}
                    <div className="w-full md:w-72 flex flex-col gap-3">
                        {/* Mini Canvases: Hold & Next */}
                        <div className="grid grid-cols-2 gap-2">
                            <div className="bg-gray-900/80 p-2.5 rounded-xl border border-purple-500/30 flex flex-col items-center">
                                <span className="text-[10px] uppercase font-bold text-purple-300 tracking-wider mb-1">Hold (C)</span>
                                <canvas ref={holdCanvasRef} width={96} height={64} className="w-24 h-16" />
                            </div>
                            <div className="bg-gray-900/80 p-2.5 rounded-xl border border-purple-500/30 flex flex-col items-center">
                                <span className="text-[10px] uppercase font-bold text-purple-300 tracking-wider mb-1">Следующая</span>
                                <canvas ref={nextCanvasRef} width={96} height={64} className="w-24 h-16" />
                            </div>
                        </div>

                        {/* Player Score, Lines, Level */}
                        <div className="bg-gray-900/80 p-3 rounded-xl border border-purple-500/30 space-y-2">
                            <div className="flex justify-between items-baseline">
                                <span className="text-xs uppercase font-bold text-purple-300">Ваш счёт</span>
                                <span className="text-2xl font-black text-amber-300 font-mono">{score}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-purple-500/20 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-gray-400">Линии:</span>
                                    <span className="font-bold text-white font-mono">{lines}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-gray-400">Уровень:</span>
                                    <span className="font-bold text-white font-mono">{level}</span>
                                </div>
                            </div>
                        </div>

                        {/* Live Tournament Scoreboard (For Multi-Player Modes) */}
                        {mode.playersCount > 1 && (
                            <div className="bg-gray-900/90 p-3 rounded-xl border border-indigo-500/40 shadow-inner space-y-2">
                                <div className="flex items-center justify-between text-xs font-black text-indigo-300 pb-1 border-b border-indigo-500/30">
                                    <span>⚔️ ЖИВОЙ ТУРНИР ({mode.playersCount} ИГРОКА)</span>
                                    <span className="text-[10px] text-yellow-400">🏆 {mode.rewardGold} монет</span>
                                </div>

                                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                    {participants.map((p, idx) => (
                                        <div
                                            key={p.id}
                                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                                                p.isUser
                                                    ? 'bg-gradient-to-r from-purple-900/70 to-indigo-900/70 border border-purple-400 font-bold text-white shadow-sm'
                                                    : 'bg-black/40 text-gray-300'
                                            }`}
                                        >
                                            <div className="flex items-center gap-1.5 truncate max-w-[140px]">
                                                <span className={`text-[10px] font-black w-4 text-center ${idx === 0 ? 'text-yellow-400' : 'text-gray-500'}`}>
                                                    {idx + 1}
                                                </span>
                                                <span>{p.avatar}</span>
                                                <span className="truncate">{p.name}</span>
                                                {p.isUser && <span className="text-[9px] text-yellow-300 font-bold">(Вы)</span>}
                                            </div>

                                            <div className="flex items-center gap-1">
                                                <span className="font-mono font-bold text-yellow-300">{p.score}</span>
                                                {!p.isAlive && <span className="text-[10px] text-red-400 font-bold">☠️</span>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Controls hints */}
                        <div className="bg-black/50 p-2.5 rounded-xl border border-white/5 text-[11px] text-gray-400 space-y-1 hidden sm:block">
                            <div className="flex justify-between"><span>← → : Движение</span><span>↓ : Мягкий спуск</span></div>
                            <div className="flex justify-between"><span>↑ / X : Поворот</span><span>Space : Сброс</span></div>
                            <div className="flex justify-between"><span>C : Hold</span><span>P : Пауза</span></div>
                        </div>

                        {/* Background Toggle Button */}
                        <button
                            onClick={() => setBgEnabled(!bgEnabled)}
                            className="py-1 text-[11px] text-purple-300/60 hover:text-purple-300 text-center transition-colors cursor-pointer"
                        >
                            {bgEnabled ? 'Фон: падающие фигуры ✓' : 'Фон: выключен'}
                        </button>
                    </div>
                </div>

                {/* Game Over / Victory Modal Overlay */}
                {isGameOver && (
                    <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="w-full max-w-md bg-gradient-to-b from-gray-900 via-purple-950 to-gray-950 border-2 border-yellow-400/60 rounded-2xl p-6 text-center shadow-[0_0_60px_rgba(250,204,21,0.3)] animate-in fade-in zoom-in-95 duration-200">
                            {mode.playersCount === 1 ? (
                                <>
                                    <div className="text-5xl mb-2">🎮</div>
                                    <h3 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-500 mb-1">
                                        ИГРА ЗАВЕРШЕНА!
                                    </h3>
                                    <p className="text-sm text-purple-200/80 mb-4">
                                        Вы завершили классическую одиночную партию.
                                    </p>
                                </>
                            ) : isWinner ? (
                                <>
                                    <div className="text-5xl mb-2 animate-bounce">🏆</div>
                                    <h3 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-300 to-yellow-500 mb-1">
                                        ПОБЕДА В ТУРНИРЕ!
                                    </h3>
                                    <p className="text-sm text-amber-200 font-bold mb-4">
                                        👑 1-е МЕСТО среди {mode.playersCount} игроков!
                                    </p>
                                </>
                            ) : (
                                <>
                                    <div className="text-5xl mb-2">⚔️</div>
                                    <h3 className="text-2xl font-black text-gray-200 mb-1">
                                        ТУРНИР ЗАВЕРШЁН
                                    </h3>
                                    <p className="text-sm text-purple-200/80 mb-4">
                                        Вы заняли {finalRank}-е место из {mode.playersCount}. Победа досталась сопернику!
                                    </p>
                                </>
                            )}

                            {/* Score & Lines summary */}
                            <div className="grid grid-cols-2 gap-3 bg-black/50 p-3 rounded-xl border border-purple-500/30 mb-4 text-center">
                                <div>
                                    <div className="text-[10px] text-gray-400 uppercase font-bold">Набрано очков</div>
                                    <div className="text-xl font-black text-amber-300 font-mono">{score}</div>
                                </div>
                                <div>
                                    <div className="text-[10px] text-gray-400 uppercase font-bold">Собрано линий</div>
                                    <div className="text-xl font-black text-cyan-300 font-mono">{lines}</div>
                                </div>
                            </div>

                            {/* Record notification */}
                            {newRecordRank && newRecordRank > 0 && (
                                <div className="mb-4 py-1.5 px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black animate-pulse">
                                    ⭐ Новый личный рекорд! Вы на {newRecordRank}-м месте в ТОП-10!
                                </div>
                            )}

                            {/* Reward Claim Button (If eligible: Single mode or Tournament Winner) */}
                            {(mode.playersCount === 1 || isWinner) && (
                                <button
                                    onClick={handleClaim}
                                    disabled={rewardClaimed}
                                    className={`w-full py-3 px-4 rounded-xl font-black text-base flex items-center justify-center gap-2 mb-3 shadow-lg transition-all ${
                                        rewardClaimed
                                            ? 'bg-gray-800 text-gray-400 border border-white/10 cursor-default'
                                            : 'bg-gradient-to-r from-yellow-400 via-amber-500 to-orange-500 hover:from-yellow-300 hover:to-orange-400 text-gray-950 border-2 border-yellow-200 shadow-[0_0_25px_rgba(251,191,36,0.5)] active:scale-98 cursor-pointer'
                                    }`}
                                >
                                    <img src={coinImageUrl} alt="coin" className="w-5 h-5 object-contain" />
                                    <span>
                                        {rewardClaimed ? `НАГРАДА ПОЛУЧЕНА (+${mode.rewardGold} ЗОЛОТА)` : `ЗАБРАТЬ ${mode.rewardGold} ЗОЛОТЫХ!`}
                                    </span>
                                </button>
                            )}

                            {/* Action Buttons */}
                            <div className="flex gap-2">
                                <button
                                    onClick={() => onPlayAgain(mode)}
                                    className="flex-1 py-2.5 px-3 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-xs cursor-pointer active:scale-98 transition-all"
                                >
                                    🔄 Играть снова
                                </button>
                                <button
                                    onClick={onChangeMode}
                                    className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-purple-200 font-bold text-xs border border-purple-500/30 cursor-pointer active:scale-98 transition-all"
                                >
                                    📋 Выбрать режим
                                </button>
                                <button
                                    onClick={onClose}
                                    className="py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-gray-400 font-bold text-xs cursor-pointer transition-all"
                                >
                                    Выход
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
