/**
 * No network probes. Missing or ambiguous estimates mean black loading screen.
 * @param {{effectiveType?: string, downlink?: number, rtt?: number, saveData?: boolean} | null | undefined} connection
 * @param {boolean} [online]
 */
export function shouldLoadLoadingVideo(connection, online = true) {
    return Boolean(online && connection && connection.saveData === false &&
        connection.effectiveType === '4g' &&
        typeof connection.downlink === 'number' && Number.isFinite(connection.downlink) && connection.downlink >= 10 &&
        typeof connection.rtt === 'number' && Number.isFinite(connection.rtt) && connection.rtt >= 0 && connection.rtt <= 150);
}
