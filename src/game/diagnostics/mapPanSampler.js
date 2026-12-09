const WINDOW_DURATION_MS = 6000;
const REPORT_INTERVAL_MS = 60000;
const SUSPENDED_FRAME_MS = 2000;

/** Sample a contiguous movement window using requestAnimationFrame timestamps. */
export function createMapPanSampler(moduleUrl, report) {
    // The asset name identifies the executing client even when /version.json changes mid-session.
    const build = /\/(index-[A-Za-z0-9_-]{1,64})\.js$/.exec(moduleUrl)?.[1];
    if (!build) return () => {};

    let mode = null;
    let previous = null;
    let nextReportAt = 0;
    let elapsed = 0;
    const frames = [];

    return (timestamp, movement) => {
        const interval = previous === null ? 0 : timestamp - previous;
        previous = timestamp;
        if (!movement || mode !== movement || interval <= 0 ||
            interval >= SUSPENDED_FRAME_MS || timestamp - interval < nextReportAt) {
            mode = movement;
            elapsed = 0;
            frames.length = 0;
            return;
        }

        frames.push(interval);
        elapsed += interval;
        if (elapsed < WINDOW_DURATION_MS) return;

        frames.sort((a, b) => a - b);
        report({
            build,
            mode,
            elapsedMs: Math.round(elapsed),
            frames: frames.length,
            delayedFrames: frames.filter(frame => frame > 25).length,
            p95Ms: Math.round(frames[Math.ceil(frames.length * 0.95) - 1]),
            maxMs: Math.round(frames[frames.length - 1]),
        });
        nextReportAt = timestamp + REPORT_INTERVAL_MS;
        elapsed = 0;
        frames.length = 0;
    };
}
