import React, {useSyncExternalStore} from 'react';

export interface ChatDraftStore {
    getSnapshot: () => string;
    set: (next: string | ((previous: string) => string)) => void;
    subscribe: (listener: () => void) => () => void;
}
interface DraftInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    draftStore: ChatDraftStore;
    inputRef?: React.Ref<HTMLInputElement>;
    splitReactions?: (text: string) => { text: string; url?: string }[];
}
export function ChatDraftInput({draftStore, inputRef, onKeyDown, splitReactions, ...props}: DraftInputProps) {
    const text = useSyncExternalStore(draftStore.subscribe, draftStore.getSnapshot, draftStore.getSnapshot);
    const editRef = React.useRef<HTMLInputElement>(null);
    const previewRef = React.useRef<HTMLDivElement>(null);
    const lastSelectionRef = React.useRef<number | null>(null);
    React.useImperativeHandle(inputRef, () => editRef.current!);
    const parts = splitReactions?.(text);
    const showPreview = parts?.some(part => part.url);
    const syncScroll = () => {
        if (previewRef.current && editRef.current) previewRef.current.scrollLeft = editRef.current.scrollLeft;
    };
    React.useLayoutEffect(() => {
        const el = editRef.current;
        const saved = lastSelectionRef.current;
        if (el && saved !== null && document.activeElement === el && el.selectionStart === 0 && saved > 0) {
            const pos = Math.min(saved, el.value.length);
            try { el.setSelectionRange(pos, pos); } catch {}
        }
        lastSelectionRef.current = null;
        syncScroll();
    });
    const input = <input dir="ltr" {...props} ref={editRef} value={text}
        className={splitReactions ? props.className + ' w-full' : props.className}
        style={showPreview ? { ...props.style, color: 'transparent', caretColor: 'white' } : props.style}
        onScroll={event => { syncScroll(); props.onScroll?.(event); }}
        onChange={event => {
            lastSelectionRef.current = event.target.selectionStart;
            draftStore.set(event.target.value);
        }} onKeyDown={event => {
            // Editing must not trigger world hotkeys. Preserve Escape dismissal.
            if (event.key !== 'Escape') event.stopPropagation();
            onKeyDown?.(event);
        }} />;
    if (!splitReactions) return input;
    return <div className="relative min-w-0 flex-1 h-full flex items-center">
        {input}
        {showPreview && <div ref={previewRef} aria-hidden="true"
            className={props.className + ' pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre'}
            style={{ ...props.style, background: 'transparent', borderColor: 'transparent', boxShadow: 'none' }}>
            <span>{parts?.map((part, index) => part.url
                ? <span key={index} className="relative inline-block">
                    <span className="invisible">{part.text}</span>
                    <img src={part.url} alt="" className="absolute left-1/2 top-1/2 size-[1.35em] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain" />
                </span>
                : part.text)}</span>
        </div>}
    </div>;
}
interface DraftButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    draftStore: ChatDraftStore;
    hasAttachment: boolean;
}
export function ChatDraftSendButton({draftStore, hasAttachment, disabled, ...props}: DraftButtonProps) {
    const text = useSyncExternalStore(draftStore.subscribe, draftStore.getSnapshot, draftStore.getSnapshot);
    return <button {...props} disabled={disabled || (!text.trim() && !hasAttachment)} />;
}
