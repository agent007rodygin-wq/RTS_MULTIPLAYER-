// Ephemeral draft only. Editing notifies the input controls, never the world or
// message history. Command handlers read the latest snapshot at submit time.
export function createChatDraftStore() {
    let text = '';
    const listeners = new Set();
    return {
        getSnapshot: () => text,
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
        set(next) {
            const value = typeof next === 'function' ? next(text) : next;
            if (value === text) return;
            text = value;
            for (const listener of listeners) listener();
        },
    };
}
