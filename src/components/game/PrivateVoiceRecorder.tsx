import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';

type Capture = { stream?: MediaStream; recorder?: MediaRecorder; timeout?: number };

export function PrivateVoiceRecorder({ onSend }: { onSend: (blob: Blob, seconds: number) => Promise<boolean> }) {
    const capture = useRef<Capture | null>(null);
    const mounted = useRef(false);
    const [state, setState] = useState<'idle' | 'opening' | 'recording' | 'sending'>('idle');
    const [error, setError] = useState('');
    const [draft, setDraft] = useState<{ blob: Blob; seconds: number } | null>(null);

    function release(job: Capture) {
        window.clearTimeout(job.timeout);
        if (job.recorder && job.recorder.state !== 'inactive') {
            job.recorder.onstop = null;
            try { job.recorder.stop(); } catch { /* The recorder may have just stopped. */ }
        }
        job.stream?.getTracks().forEach(track => track.stop());
    }

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            const job = capture.current;
            capture.current = null;
            if (job) release(job);
        };
    }, []);

    async function send(recording: { blob: Blob; seconds: number }) {
        setState('sending');
        setError('');
        try {
            if (await onSend(recording.blob, recording.seconds)) {
                if (mounted.current) setDraft(null);
            } else if (mounted.current) setError('Не удалось подтвердить отправку голосового.');
        } catch (err) {
            if (mounted.current) setError(err instanceof Error ? err.message : 'Не удалось отправить голосовое.');
        } finally {
            if (mounted.current) setState('idle');
        }
    }

    async function start() {
        if (capture.current) return;
        const job: Capture = {};
        capture.current = job;
        setState('opening');
        setError('');
        try {
            job.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (capture.current !== job) { release(job); return; }
            const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
                .find(type => MediaRecorder.isTypeSupported(type));
            const recorder = new MediaRecorder(job.stream, mimeType ? { mimeType } : undefined);
            job.recorder = recorder;
            const chunks: Blob[] = [];
            const started = Date.now();
            recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
            recorder.onstop = () => {
                if (capture.current !== job) return;
                capture.current = null;
                release(job);
                const blob = new Blob(chunks, { type: recorder.mimeType });
                if (!blob.size) { setState('idle'); return; }
                const recording = { blob, seconds: Math.max(1, Math.min(60, Math.round((Date.now() - started) / 1000))) };
                setDraft(recording);
                void send(recording);
            };
            recorder.start();
            job.timeout = window.setTimeout(() => {
                if (recorder.state !== 'inactive') recorder.stop();
            }, 60_000);
            setState('recording');
        } catch {
            if (capture.current !== job) return;
            capture.current = null;
            release(job);
            setState('idle');
            setError('Микрофон недоступен для записи голосового сообщения.');
        }
    }

    const label = state === 'recording' ? 'Остановить и отправить голосовое' :
        draft ? 'Повторить отправку голосового' : 'Записать голосовое сообщение';
    return <div className="relative flex shrink-0 gap-1">
        <button type="button" disabled={state === 'opening' || state === 'sending'} title={label} aria-label={label}
            className="grid h-9 w-9 place-items-center rounded-xl border border-purple-500/30 bg-black/60 text-purple-200 disabled:opacity-50"
            onClick={() => {
                if (state === 'recording') {
                    const recorder = capture.current?.recorder;
                    if (recorder && recorder.state !== 'inactive') recorder.stop();
                }
                else if (draft) void send(draft);
                else void start();
            }}>
            {state === 'recording' ? <Square size={16} className="fill-current text-red-400" /> : <Mic size={16} />}
        </button>
        {(state === 'recording' || (draft && state === 'idle')) && <button type="button" aria-label="Отменить голосовое"
            className="text-purple-200" onClick={() => {
                const job = capture.current;
                capture.current = null;
                if (job) release(job);
                setState('idle');
                setDraft(null);
                setError('');
            }}><X size={16} /></button>}
        {error && <span role="status" className="absolute bottom-full z-30 mb-2 w-48 rounded bg-gray-950 p-2 text-xs text-red-300">{error}</span>}
    </div>;
}
