// Local presentation only: snapshots remain the authoritative message source.
export function createPrivateNotificationSound({getVolume, onPlay, environment = globalThis, now = Date.now}) {
    let context, owner = null, baseline = true, newest = -Infinity, lastPlayed = -Infinity, newestIds = new Set();
    const seen = new Set();
    const remember = key => {
        seen.add(key);
        if (seen.size > 1024) seen.delete(seen.values().next().value);
    };
    const unlock = () => {
        try {
            const AudioContext = environment.AudioContext || environment.webkitAudioContext;
            if (!AudioContext) return;
            context ||= new AudioContext();
            if (context.state === 'suspended') context.resume()?.catch(() => {});
        } catch (_) { /* Audio is optional, including when browser policy blocks it. */ }
    };
    const play = () => {
        const volume = Math.max(0, Math.min(1, Number(getVolume()) || 0));
        if (!volume) return;
        if (typeof onPlay === 'function') {
            if (onPlay(volume) !== false) return;
        }
        if (context?.state !== 'running') return;
        try {
            const start = context.currentTime;
            [659.25, 830.61, 987.77].forEach((frequency, index) => {
                const oscillator = context.createOscillator(), gain = context.createGain();
                const at = start + index * 0.075;
                oscillator.type = 'sine';
                oscillator.frequency.value = frequency;
                gain.gain.setValueAtTime(0, at);
                gain.gain.linearRampToValueAtTime(volume * 0.12, at + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
                oscillator.connect(gain); gain.connect(context.destination);
                oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
                oscillator.start(at); oscillator.stop(at + 0.24);
            });
        } catch (_) { /* Never let a missing audio device interrupt chat sync. */ }
    };
    return {
        unlock,
        rebaseline() { baseline = true; },
        observe(ownerId, messages, {initial = false} = {}) {
            if (owner !== ownerId) {
                owner = ownerId; baseline = true; newest = -Infinity; newestIds = new Set(); seen.clear(); lastPlayed = -Infinity;
            }
            const time = now();
            let incoming = false;
            const cutoff = newest, cutoffIds = newestIds;
            for (const message of messages) {
                const key = String(message.gameId || message.id || '');
                const timestamp = Number(message.timestamp);
                if (!key || !Number.isFinite(timestamp) || timestamp > time + 5000) continue;
                const known = seen.has(key);
                const forOwner = message.senderId !== ownerId && (message.receiverId === ownerId || message.recipientId === ownerId) && !message.hiddenFor?.includes(ownerId);
                const knownAtCutoff = timestamp === cutoff && (cutoffIds.has(key) || cutoffIds.size >= 1024);
                remember(key);
                if(forOwner && timestamp > newest){newest=timestamp;newestIds=new Set([key]);}
                else if(forOwner && timestamp === newest && newestIds.size < 1024)newestIds.add(key);
                if (!known && !knownAtCutoff && forOwner && timestamp >= cutoff && time - timestamp < 15000) incoming = true;
            }
            if (!baseline && !initial && incoming && time - lastPlayed >= 1200) {
                lastPlayed = time;
                play();
            }
            baseline = false;
        },
        dispose() {
            const old = context; context = undefined;
            try { old?.close()?.catch(() => {}); } catch (_) {}
            seen.clear();
        },
    };
}
