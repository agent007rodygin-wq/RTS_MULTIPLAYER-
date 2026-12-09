import { pb } from '../../pocketbase';

const root = '/api/basingse/aquarium';
export type Fry = {
    id: string;
    name: string;
    speciesKey: 'goldfish';
    caughtAt: number;
    price: number;
    mine: boolean;
    status: 'inventory' | 'listed' | 'sold' | 'transferred';
};
export type Pet = {
    id: string; name: string; speciesKey: 'goldfish'; rarity: 'common';
    lifeStage: 'juvenile' | 'adult'; visualKey: 'baby_fish' | 'goldfish';
    tintProfile: string | null; growth: number; sat: number; mood: number; arrivedAt: number;
};
export type Aquarium = {
    coins: number; crystals: number; level: number; xp: number; capacity: number; slotPrice: number;
    purchasedSlots: number; lastFreeFoodAt: number; decor?: string[]; discoveredGoldfish?: boolean;
    foodStock: Record<string, number>; pets: Pet[]; revision: number;
};
export type FryAction = 'sell' | 'list' | 'cancel' | 'buy' | 'transfer';
export type CareAction = 'open' | 'free-food' | 'buy-food' | 'buy-slot' | 'feed' | 'pet' | 'release' | 'sell-pet' | 'rename' | 'buy-decor';

export function getFry(scope: 'mine' | 'market', signal?: AbortSignal) {
    return pb.send<{items: Fry[]}>(root+'/fry',{method:'GET',query:{scope},signal,requestKey:null});
}
export function sendFry(action: FryAction, fishId: string, operationId: string, options: {buildingId?: string;price?: number} = {}) {
    return pb.send<Fry>(root+'/fry',{method:'POST',requestKey:null,body:{action,fishId,operationId,...options}});
}
export function sendCare(buildingId: string, action: CareAction, operationId?: string, petId?: string, foodId?: string) {
    return pb.send<Aquarium>(root+'/state',{method:'POST',requestKey:null,body:{buildingId,action,operationId,petId,foodId}});
}

const messages: Record<string,string> = {
    AQUARIUM_BUILDING_REQUIRED:'Нужно готовое собственное здание «Колоссальный океанариум».',
    AQUARIUM_FISH_UNAVAILABLE:'Малёк уже недоступен.',
    AQUARIUM_LISTING_CHANGED:'Лот изменился. Обнови список рынка.',
    AQUARIUM_FULL:'В океанариуме нет свободных мест.',
    AQUARIUM_GOLD_UNAVAILABLE:'Не хватает городских монет.',
    AQUARIUM_COINS_UNAVAILABLE:'Не хватает монет океанариума.',
    AQUARIUM_FOOD_UNAVAILABLE:'Нет выбранного корма.',
    AQUARIUM_FOOD_COOLDOWN:'Бесплатная порция уже получена.',
    AQUARIUM_PET_COOLDOWN:'Рыбка ещё отдыхает после ухода.',
    AQUARIUM_PET_UNAVAILABLE:'Эта рыбка уже недоступна.',
};
export function aquariumError(e: unknown) {
    const error = e as {response?: {message?: string};message?: string};
    return messages[error?.response?.message ?? error?.message ?? ''] ?? 'Не удалось выполнить действие. Попробуй ещё раз.';
}
