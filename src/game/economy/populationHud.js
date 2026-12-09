// The game tracks occupied workers and housing capacity, not a live resident count.
export function formatPopulationHud(occupiedWorkers, housingCapacity) {
    const occupied = Math.max(0, Math.floor(Number(occupiedWorkers) || 0));
    const housing = Math.max(0, Math.floor(Number(housingCapacity) || 0));
    return {
        housing: `${housing} мест`,
        occupied: `${occupied} занято`,
        description: `Жилых мест: ${housing}. Занято рабочих: ${occupied}.`,
    };
}
