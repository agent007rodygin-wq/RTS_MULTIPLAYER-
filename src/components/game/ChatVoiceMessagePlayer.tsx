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

export const ChatVoiceMessagePlayer: React.FC<{
    url: string;
    duration?: number;
    expiresAt?: number;
    t: ChatTranslator;
}> = ({ url, duration = 0, expiresAt, t }) => {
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

    return (
        <span
            data-chat-interactive
            onPointerDown={e => e.stopPropagation()}
            onClick={togglePlay}
            className="inline-flex items-center gap-2 px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 cursor-pointer align-middle transition-colors select-none"
            title={playing ? t('Пауза') : t('Воспроизвести голосовое')}
        >
            <span className="w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center shrink-0">
                {loading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                ) : playing ? (
                    <Pause className="w-3 h-3" />
                ) : (
                    <Play className="w-3 h-3 ml-0.5" />
                )}
            </span>
            <span className="w-20 h-1.5 rounded-full bg-black/40 overflow-hidden inline-block">
                <span
                    className="block h-full bg-emerald-400 transition-all duration-100"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                />
            </span>
            <span className="text-[11px] font-bold text-emerald-200 tabular-nums">
                {formatVoiceSec(audioDuration)}
            </span>
        </span>
    );
};
