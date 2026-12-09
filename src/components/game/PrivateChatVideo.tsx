import { useNotificationText } from './notificationLanguage';
import React, { useEffect, useRef, useState } from 'react';
import { fetchPrivateChatVideo } from '../../pocketbase';

export function PrivateChatVideo({ path }: { path: string }) {
    const t = useNotificationText();
    const [source, setSource] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const request = useRef<AbortController | null>(null);
    const objectUrl = useRef('');

    useEffect(() => () => {
        request.current?.abort();
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    }, []);

    const openVideo = async () => {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setError('');
        setLoading(true);
        try {
            const blob = await fetchPrivateChatVideo(path, controller.signal);
            if (controller.signal.aborted) return;
            objectUrl.current = URL.createObjectURL(blob);
            setSource(objectUrl.current);
        } catch (error) {
            if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Видео недоступно.');
        } finally {
            request.current = null;
            if (!controller.signal.aborted) setLoading(false);
        }
    };

    return (
        <div data-chat-interactive onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
            {source ? (
                <video src={source} controls playsInline preload="metadata"
                    onError={() => setError('Браузер не может воспроизвести это видео.')}
                    className="max-h-64 w-full min-w-[150px] rounded-lg bg-black object-contain" />
            ) : (
                <button type="button" disabled={loading} onClick={openVideo}
                    className="rounded-lg border border-purple-400/40 bg-black/40 px-3 py-2 text-sm hover:bg-purple-900/40 disabled:opacity-60">
                    {t(loading ? 'Загрузка видео…' : '▶ Открыть видео')}
                </button>
            )}
            {error && <p role="alert" className="mt-1 text-xs text-rose-200">{t(error)}</p>}
        </div>
    );
}
