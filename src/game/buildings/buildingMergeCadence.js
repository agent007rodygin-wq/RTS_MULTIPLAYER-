// Coalesce large world snapshots on phones, where hardwareConcurrency and
// deviceMemory are often absent or do not describe the main-thread budget.
export function getBuildingMergeIntervalMs({ loading, buildingCount, logicalCores, deviceMemoryGB, userAgent, recentMergeMs = 0 }) {
    if (loading || buildingCount < 8000) return 250;
    const smallCpu = logicalCores > 0 && logicalCores <= 2;
    const smallMemory = deviceMemoryGB > 0 && deviceMemoryGB <= 4;
    const phoneOrTablet = /Android|iPhone|iPad|iPod/i.test(userAgent || '');
    // The measured merge cost is more reliable than reported core count on
    // weak laptops. Keep the same bounded cadence already used for phones.
    return smallCpu || smallMemory || phoneOrTablet || recentMergeMs >= 45 ? 1500 : 250;
}
