import type { Building } from '../../../types';
import { items } from '../../../data/items';
import { repairMojibakeCp1251Utf8 } from '../../game/utils/mojibake.js';
import type { GameLanguage } from './LanguageSelector';

const english: Record<string, string> = {
    'Меню строительства': 'Construction Menu',
    'Поиск...': 'Search buildings…',
    'Жилье': 'Housing',
    'Жилые': 'Housing',
    'Грядки': 'Garden Beds',
    'Дороги': 'Roads',
    'Дороги и стены': 'Roads and Walls',
    'Бизнес': 'Business',
    'Заводы': 'Factories',
    'Производство': 'Production',
    'Декор': 'Decor',
    'Буквы': 'Letters',
    'Защита': 'Defense',
    'Монстры': 'Monsters',
    'Клан': 'Clan',
    'Подарки': 'Gifts',
    'Статуи': 'Statues',
    'Спецальное': 'Special',
    'Античность': 'Antiquity',
    'Хранилища монет': 'Coin Storage',
    'Английские (A-Z)': 'English (A–Z)',
    'Русские (А-Я)': 'Russian (А–Я)',
    'Цифры (0-9)': 'Numbers (0–9)',
    'Основные': 'General',
    'Замки': 'Castles',
    'Малыши': 'Babies',
    '8 марта': 'March 8',
    '14 февраля': 'Valentine’s Day',
    'Весеннее обновление': 'Spring Update',
    'Флаги': 'Flags',
    '0 (Бесплатно)': '0 (Free)',
    'Ничего не найдено по этому названию.': 'No buildings found for this search.',
    'Здания для этой категории еще не добавлены.': 'No buildings in this category yet.',
    'Закрыть': 'Close',
    'Хранилище нужно, чтобы хранить накопленные монеты. Чем больше у вас монет, тем больше нужно хранилищ. При взрыве часть монет перейдет к нападающему.': 'Storage holds your coins. The more coins you have, the more storage you need. If a storage building is blown up, the attacker takes some of its coins.',
    'Прочность:': 'Durability:',
    'Постройкам:': 'Damage to Buildings:',
    'Урон:': 'Damage:',
    'Монстрам:': 'Damage to Monsters:',
    'Ненавидит (x2):': 'Hates (×2):',
    'Чинит постройки:': 'Repairs Buildings:',
    'Любит:': 'Likes:',
    'Время строительства:': 'Build Time:',
    '0с (Мгновенно)': '0s (Instant)',
    'Вместимость золота:': 'Coin Capacity:',
    'Дает населения:': 'Population Bonus:',
    'Требуемые ресурсы:': 'Required Resources:',
    '🏴‍☠️ Черный рынок': '🏴‍☠️ Black Market',
    'Нажмите, чтобы докупить на черном рынке': 'Buy the missing resources on the Black Market',
    'Купить ресурсы на черном рынке': 'Buy Resources on the Black Market',
    'Строим...': 'Building…',
    'Построить': 'Build',
    '← Назад к выбору': '← Back to Construction Menu',
};

const supplementaryNames: Record<number, string> = {
    1: 'Frog Burrow',
    26: 'Frog Burrow 2',
    1000: 'Two-Story House',
    1001: 'House with Garage',
    5: 'Wooden House',
    7: 'Brick House',
    1002: 'Mansion',
    146: 'Villa',
    205: 'Palace',
};

const supplementaryMonsterDescriptions: Record<number, string> = {
    70001: 'Roams the map and attacks buildings. Hates garden beds.',
    70002: 'A kind Santa who, for some reason, hates factories.',
    70003: 'The legendary dragon Gorynych. Hates residential buildings.',
    70004: 'Roams the map and attacks buildings. Hates coin storage.',
    70005: 'A dangerous old witch with a fiery temper and a passion for weapons.',
    70006: 'An overwhelmingly powerful monster. If it enters the city, run!',
};

const englishItems = new Map(items.map(item => [Number(item.id), item.englishName]));

export function buildMenuText(language: GameLanguage, text: string) {
    return language === 'en' && Object.prototype.hasOwnProperty.call(english, text) ? english[text] : text;
}

export function constructionBuildingName(language: GameLanguage, building: Building) {
    const name = repairMojibakeCp1251Utf8(building.name);
    return language === 'en' ? (building.englishName || supplementaryNames[building.id] || name) : name;
}

export function constructionMonsterDescription(building: Building) {
    return building.englishDescription || supplementaryMonsterDescriptions[building.id];
}

export function constructionItemName(language: GameLanguage, itemId: number | string, fallback: string) {
    return language === 'en' ? (englishItems.get(Number(itemId)) || fallback) : fallback;
}
