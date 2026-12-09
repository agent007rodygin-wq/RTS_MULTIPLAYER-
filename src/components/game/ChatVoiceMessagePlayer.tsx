import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Loader2 } from 'lucide-react';
import { fetchPublicChatVoice } from '../../pocketbase';
import type { ChatTranslator } from './chatLanguage';

function formatVoiceSec(sec: number): string {
    const total = Math.max(0, Math.round(sec));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

const VOICE_WAVE_HEIGHTS = [24,38,30,54,80,44,66,94,56,40,72,88,50,62,96,76,46,84,64,38,76,90,56,70,86,48,74,60,36,66,46,28];

export const ChatVoiceMessagePlayer: React.FC<{
    url: string;
    duration?: number;
    expiresAt?: number;
    isOwn?: boolean;
    t: ChatTranslator;
}> = ({ url, duration = 0, expiresAt, isOwn = false, t }) => {
    const [loading, setLoading] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [expiredOrError, setExpiredOrError] = useState<string | null>(() =>
        expiresAt && Date.now() >= expiresAt ? 'Срок хранения истёк (10 мин)' : null
    );
    const [progress, setProgress] = useState(0);
    const [audioDuration, setAudioDuration] = useState(duration);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const objectUrlRef = useRef<string>('');
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.src = '';
                audioRef.current = null;
            }
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = '';
            }
        };
    }, []);

    const togglePlay = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (expiresAt && Date.now() >= expiresAt) {
            setExpiredOrError('Срок хранения истёк (10 мин)');
            return;
        }
        if (audioRef.current) {
            if (playing) {
                audioRef.current.pause();
                setPlaying(false);
            } else {
                try {
                    await audioRef.current.play();
                    setPlaying(true);
                } catch {
                    setExpiredOrError('Не удалось воспроизвести аудио.');
                }
            }
            return;
        }
        if (loading) return;

        const ctrl = new AbortController();
        abortRef.current = ctrl;
        setLoading(true);
        setExpiredOrError(null);
        try {
            const blob = await fetchPublicChatVoice(url, ctrl.signal);
            if (ctrl.signal.aborted) return;
            const objUrl = URL.createObjectURL(blob);
            objectUrlRef.current = objUrl;
            const audio = new Audio(objUrl);
            audioRef.current = audio;

            audio.onloadedmetadata = () => {
                if (Number.isFinite(audio.duration) && audio.duration > 0) {
                    setAudioDuration(Math.round(audio.duration));
                }
            };
            audio.ontimeupdate = () => {
                if (audio.duration > 0 && Number.isFinite(audio.duration)) {
                    setProgress(Math.min(1, audio.currentTime / audio.duration));
                }
            };
            audio.onended = () => {
                setPlaying(false);
                setProgress(0);
            };
            audio.onerror = () => {
                setPlaying(false);
                setExpiredOrError('Не удалось воспроизвести аудио.');
            };

            await audio.play();
            setPlaying(true);
        } catch (err: any) {
            if (!ctrl.signal.aborted) {
                setExpiredOrError(err instanceof Error ? err.message : 'Голосовое сообщение удалено.');
            }
        } finally {
            abortRef.current = null;
            if (!ctrl.signal.aborted) setLoading(false);
        }
    };

    if (expiredOrError) {
        return (
            <span
                data-chat-interactive
                onClick={e => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-gray-400 italic align-middle"
            >
                🎙️ {t(expiredOrError)}
            </span>
        );
    }

    const barImg = isOwn ? '/chat-assets/voice_std.webp' : '/chat-assets/voice_glow.webp';
    const remainingSec = progress > 0 && audioDuration > 0
        ? Math.max(0, Math.round(audioDuration * (1 - progress)))
        : audioDuration;

    return (
        <span
            data-chat-interactive
            onPointerDown={e => e.stopPropagation()}
            onClick={togglePlay}
            className="relative inline-flex items-center w-full max-w-[360px] h-[44px] cursor-pointer align-middle select-none my-1"
            title={playing ? t('Пауза') : t('Воспроизвести голосовое')}
        >
            <img
                src={barImg}
                alt=""
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            />
            <span className="relative z-10 flex items-center w-full h-full px-[8.5%] gap-2">
                <span className="w-5 h-5 shrink-0 flex items-center justify-center text-white drop-shadow-[0_0_6px_rgba(192,132,252,0.95)]">
                    {loading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : playing ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                </span>
                <span className="flex-1 flex items-center justify-between gap-[2px] h-[22px] px-1">
                    {VOICE_WAVE_HEIGHTS.map((pct, i) => {
                        const barRatio = i / VOICE_WAVE_HEIGHTS.length;
                        const active = barRatio <= progress;
                        const colorCls = !isOwn
                            ? (active
                                ? 'bg-amber-200 shadow-[0_0_4px_rgba(253,230,138,0.85)]'
                                : (i > 10 && i < 22 ? 'bg-gradient-to-t from-purple-400 via-pink-300 to-amber-200' : 'bg-gradient-to-t from-sky-400 to-purple-300'))
                            : (active
                                ? 'bg-purple-200 shadow-[0_0_4px_rgba(216,180,254,0.85)]'
                                : 'bg-gradient-to-t from-indigo-400 to-purple-300');
                        return (
                            <span
                                key={i}
                                className={`flex-1 max-w-[2.5px] rounded-full transition-transform ${colorCls} ${playing ? 'animate-pulse' : ''}`}
                                style={{ height: `${pct}%`, animationDelay: `${(i * 40) % 400}ms` }}
                            />
                        );
                    })}
                </span>
                <span className="w-[38px] shrink-0 text-center text-[11px] font-mono font-bold text-slate-100 tabular-nums">
                    {formatVoiceSec(remainingSec)}
                </span>
            </span>
        </span>
    );
};
