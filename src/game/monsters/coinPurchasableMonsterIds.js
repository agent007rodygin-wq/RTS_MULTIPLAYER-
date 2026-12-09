export const COIN_PURCHASABLE_MONSTER_IDS = new Set([
    70001, // Избушка-убийца
    70002, // Санта
    70004, // Колобок
    70005, // Баба Яга
    70006, // Бронекур
    70007, // Котофей
    70008, // Тролль
    70009, // Айболит
    70010, // Большой Айболит
]);

export const canBuyMonsterWithCoins = (buildingId) =>
    COIN_PURCHASABLE_MONSTER_IDS.has(Number(buildingId));
