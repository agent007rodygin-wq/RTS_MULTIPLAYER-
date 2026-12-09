import { useEffect, useState } from 'react';
import { pb } from '../../pocketbase';

type Alignment = 'left' | 'center' | 'right';
type Sign = { text: string; editable: boolean; alignment?: Alignment };
const alignments = [
    { value: 'left', label: 'Слева' },
    { value: 'center', label: 'По центру' },
    { value: 'right', label: 'Справа' },
] as const;

function readSign(buildingId: string, text?: string, alignment?: Alignment) {
    return pb.send<Sign>('/api/basingse/building-sign', {
        method: 'POST', requestKey: null, body: { buildingId, text, alignment },
    });
}

export function BuildingSign({ buildingId }: { buildingId: string }) {
    const [sign, setSign] = useState<Sign | null>(null);
    const [draft, setDraft] = useState('');
    const [alignment, setAlignment] = useState<Alignment>('center');
    const [feedback, setFeedback] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        void readSign(buildingId).then(result => {
            if (!active) return;
            setSign(result);
            setDraft(result.text);
            setAlignment(result.alignment ?? 'center');
        }).catch(() => { if (active) setFeedback('Не удалось прочитать табличку.'); });
        return () => { active = false; };
    }, [buildingId]);

    async function save() {
        if (saving || !sign?.editable) return;
        setSaving(true);
        setFeedback('');
        try {
            const result = await readSign(buildingId, draft, alignment);
            setSign(result);
            setDraft(result.text);
            setAlignment(result.alignment ?? 'center');
            setFeedback('Надпись сохранена.');
        } catch {
            setFeedback('Не удалось сохранить надпись.');
        } finally {
            setSaving(false);
        }
    }

    return <div className="mb-4 rounded-xl border border-purple-500/30 bg-purple-950/20 p-3">
        {sign?.editable ? <>
            <label className="mb-2 block text-sm font-bold text-purple-200" htmlFor="building-sign-text">Надпись</label>
            <div role="group" aria-label="Выравнивание надписи" className="mb-2 flex flex-wrap justify-center gap-1">
                {alignments.map(option => (
                    <button key={option.value} type="button" aria-pressed={alignment === option.value} disabled={saving}
                        onClick={() => setAlignment(option.value)}
                        className={`rounded px-2 py-1 text-xs ${alignment === option.value ? 'bg-purple-700 text-white' : 'bg-gray-800 text-gray-200'}`}>
                        {option.label}
                    </button>
                ))}
            </div>
            <textarea id="building-sign-text" rows={4} maxLength={1000} value={draft} disabled={saving} style={{ textAlign: alignment }}
                onChange={event => setDraft(event.target.value)}
                className="w-full resize-y rounded-lg border border-white/15 bg-gray-950 p-2 text-white" />
            <p aria-label="Предпросмотр надписи" style={{ textAlign: alignment }}
                className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-purple-500/20 p-2 text-gray-100">
                {draft.trim() || 'На табличке пока ничего нет.'}
            </p>
            <button type="button" onClick={() => void save()}
                disabled={saving || (draft.trim() === sign.text && alignment === (sign.alignment ?? 'center'))}
                className="mt-2 rounded-lg bg-purple-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
                Сохранить
            </button>
        </> : sign ? <p style={{ textAlign: sign.alignment ?? 'center' }} className="whitespace-pre-wrap break-words text-gray-100">{sign.text || 'На табличке пока ничего нет.'}</p>
            : !feedback && <p className="text-sm text-gray-400">Загрузка надписи…</p>}
        {feedback && <p role="status" className="mt-2 text-sm text-purple-200">{feedback}</p>}
    </div>;
}
