/// <reference path="../pb_data/types.d.ts" />

// Lightweight server CPU & RAM telemetry endpoint (cached 5s in $app.store()).
routerAdd('GET', '/api/basingse/server-stats', function (e) {
    var now = Date.now();
    var store = $app.store();
    var cachedAt = Number(store.get('server_stats_at')) || 0;
    var cachedJson = store.get('server_stats_json');
    if (typeof cachedJson === 'string' && cachedAt > 0 && (now - cachedAt) < 5000) {
        try {
            return e.json(200, JSON.parse(cachedJson));
        } catch (_err) {}
    }

    var cpuPercent = 0;
    var ramMb = 0;
    var load1 = 0;

    try {
        var statBytes = $os.readFile('/proc/stat');
        var statText = toString(statBytes);
        var firstLine = statText.split('\n')[0] || '';
        var parts = firstLine.trim().split(/\s+/);
        if (parts[0] === 'cpu' && parts.length >= 5) {
            var user = Number(parts[1]) || 0;
            var nice = Number(parts[2]) || 0;
            var system = Number(parts[3]) || 0;
            var idle = Number(parts[4]) || 0;
            var iowait = Number(parts[5]) || 0;
            var irq = Number(parts[6]) || 0;
            var softirq = Number(parts[7]) || 0;
            var steal = Number(parts[8]) || 0;
            var total = user + nice + system + idle + iowait + irq + softirq + steal;
            var idleAll = idle + iowait;

            var prevTotal = Number(store.get('server_cpu_prev_total')) || 0;
            var prevIdle = Number(store.get('server_cpu_prev_idle')) || 0;
            store.set('server_cpu_prev_total', total);
            store.set('server_cpu_prev_idle', idleAll);

            if (prevTotal > 0 && total > prevTotal) {
                var dTotal = total - prevTotal;
                var dIdle = Math.max(0, idleAll - prevIdle);
                cpuPercent = Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
            }
        }
    } catch (_cpuErr) {}

    try {
        var statusText = toString($os.readFile('/proc/self/status'));
        var m = statusText.match(/VmRSS:\s+(\d+)\s+kB/);
        if (m && m[1]) {
            ramMb = Math.round(Number(m[1]) / 1024);
        }
    } catch (_ramErr) {}

    try {
        var loadText = toString($os.readFile('/proc/loadavg'));
        var l1 = parseFloat((loadText.trim().split(/\s+/)[0]) || '0');
        if (isFinite(l1)) load1 = Math.round(l1 * 100) / 100;
    } catch (_loadErr) {}

    var payload = { cpuPercent: cpuPercent, ramMb: ramMb, load1: load1, ts: now };
    store.set('server_stats_json', JSON.stringify(payload));
    store.set('server_stats_at', now);
    return e.json(200, payload);
});
