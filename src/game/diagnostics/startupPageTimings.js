const enabled = typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debugStartup') === '1';
const samples = [];

export const recordStartupPage = enabled ? sample => {
    samples.push(sample);
    if (samples.length > 150) samples.shift();
} : undefined;

if (enabled) {
    Object.defineProperty(window, '__BASINGSE_STARTUP_TIMINGS__', {
        configurable: true,
        get: () => samples.map(sample => ({ ...sample })),
    });
}

/** Measure a single queued SDK page without storing its URL, headers or body. */
export async function measureStartupPage(
    runQueued, readPage, details, report,
    now = () => performance.now(), fetchPage = (...args) => fetch(...args),
) {
    const queuedAt = now();
    let startedAt, headersMs, transferMs, parseMs, status, records;
    let outcome = 'failed';
    try {
        const result = await runQueued(signal => {
            startedAt = now();
            return readPage(signal, async (url, options) => {
                const requestedAt = now();
                const response = await fetchPage(url, options);
                const receivedAt = now();
                headersMs = receivedAt - requestedAt;
                status = response.status;
                response.json = async () => {
                    try {
                        const body = await response.text();
                        const parseStartedAt = now();
                        transferMs = parseStartedAt - receivedAt;
                        try {
                            return JSON.parse(body);
                        } finally {
                            parseMs = now() - parseStartedAt;
                        }
                    } finally {
                        transferMs ??= now() - receivedAt;
                    }
                };
                return response;
            });
        });
        records = Array.isArray(result?.items) ? result.items.length : undefined;
        if (records !== undefined) outcome = 'ok';
        return result;
    } finally {
        const finishedAt = now();
        report({
            ...details,
            queueMs: (startedAt ?? finishedAt) - queuedAt,
            headersMs, transferMs, parseMs, totalMs: finishedAt - queuedAt,
            status, records, outcome,
        });
    }
}

/** Wrap synchronous startup work while retaining its result and exception behavior. */
export function trackStartupWork(scope, work, report = recordStartupPage, now = () => performance.now()) {
    if (!report) return work;
    return (...args) => {
        const startedAt = now();
        let outcome = 'failed';
        try {
            const result = work(...args);
            outcome = 'ok';
            return result;
        } finally {
            report({ scope, startedAt, totalMs: now() - startedAt, outcome });
        }
    };
}
