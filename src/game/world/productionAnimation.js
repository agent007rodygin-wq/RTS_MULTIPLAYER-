/** Play each shared sprite sequence only after it has loaded in full. */
export function createProductionAnimationPlayer(isReady) {
    const sequences = new WeakMap();

    return (frames, now, images, fps = 30) => {
        if (!frames.length) return undefined;
        let sequence = sequences.get(frames);
        if (!sequence || sequence.images !== images) {
            sequence = { images, nextCheckAt: -Infinity, sprites: null, lastAt: now, elapsed: 0 };
            sequences.set(frames, sequence);
        }

        if (!sequence.sprites && now >= sequence.nextCheckAt) {
            sequence.nextCheckAt = now + 150;
            const sprites = frames.map(url => images[url]);
            if (sprites.every(isReady)) {
                sequence.sprites = sprites;
                sequence.lastAt = now;
            }
        }
        if (!sequence.sprites) {
            const first = images[frames[0]];
            return isReady(first) ? first : undefined;
        }

        const frameDuration = 1000 / fps;
        // A browser stall or an offscreen interval must not skip a run of frames.
        const delta = Math.min(frameDuration, Math.max(0, now - sequence.lastAt));
        sequence.lastAt = now;
        sequence.elapsed = (sequence.elapsed + delta) % (frameDuration * frames.length);
        return sequence.sprites[Math.floor(sequence.elapsed / frameDuration)];
    };
}
