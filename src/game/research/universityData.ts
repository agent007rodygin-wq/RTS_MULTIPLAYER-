/**
 * University & 4-Era Tech Tree System
 */

export type UniversityEraId = 1 | 2 | 3 | 4;

export const UNIVERSITY_BUILDING_IDS = new Set<number>([
    7980101, // Средневековый Университет
    7980102, // Университет эпохи Ренессанса
    7980103, // Индустриальный Университет
    7980104, // Современный Университет
]);

export function isUniversityBuilding(buildingId: number | string | null | undefined): boolean {
    if (!buildingId) return false;
    return UNIVERSITY_BUILDING_IDS.has(Number(buildingId));
}

export function getUniversityEraByBuildingId(buildingId: number | string | null | undefined): UniversityEraId {
    const id = Number(buildingId);
    if (id === 7980104) return 4;
    if (id === 7980103) return 3;
    if (id === 7980102) return 2;
    return 1;
}

export interface UniversityResourceDef {
    id: number;
    name: string;
    shortName: string;
    imageUrl: string;
    packAmount: number;
    packGoldCost: number;
}

export const UNIVERSITY_RESOURCES: UniversityResourceDef[] = [
    { id: 10101, name: 'Очки науки', shortName: 'Наука', imageUrl: '/Gui/university/res_10101.webp', packAmount: 25, packGoldCost: 2500 },
    { id: 10102, name: 'Камень', shortName: 'Камень', imageUrl: '/Gui/university/res_10102.webp', packAmount: 40, packGoldCost: 1500 },
    { id: 10103, name: 'Железо', shortName: 'Железо', imageUrl: '/Gui/university/res_10103.webp', packAmount: 30, packGoldCost: 2200 },
    { id: 10104, name: 'Уголь', shortName: 'Уголь', imageUrl: '/Gui/university/res_10104.webp', packAmount: 30, packGoldCost: 2800 },
    { id: 10105, name: 'Провизия', shortName: 'Провизия', imageUrl: '/Gui/university/res_10105.webp', packAmount: 50, packGoldCost: 1200 },
    { id: 10106, name: 'Порох', shortName: 'Порох', imageUrl: '/Gui/university/res_10106.webp', packAmount: 20, packGoldCost: 4500 },
    { id: 10107, name: 'Нефть', shortName: 'Нефть', imageUrl: '/Gui/university/res_10107.webp', packAmount: 20, packGoldCost: 6500 },
    { id: 10108, name: 'Электроника', shortName: 'Чипы', imageUrl: '/Gui/university/res_10108.webp', packAmount: 15, packGoldCost: 9000 },
];

export interface UniversityEraDef {
    era: UniversityEraId;
    roman: string;
    title: string;
    subtitle: string;
    buildingId: number;
    imageUrl: string;
    advanceGoldCost: number;
    advanceResources: Record<number, number>;
    requiredTechIds: string[];
}

export const UNIVERSITY_ERAS: UniversityEraDef[] = [
    {
        era: 1,
        roman: 'I',
        title: 'Средневековье',
        subtitle: 'Стены, башни, тараны, баллисты и ремесло',
        buildingId: 7980101,
        imageUrl: '/buildings/универ/Средневековый Университет.webp',
        advanceGoldCost: 0,
        advanceResources: {},
        requiredTechIds: [],
    },
    {
        era: 2,
        roman: 'II',
        title: 'Эпоха Пороха и Ренессанса',
        subtitle: 'Пороховодство, мушкетёры, пушки и бастионы',
        buildingId: 7980102,
        imageUrl: '/buildings/универ/Университет эпохи Ренессанса.webp',
        advanceGoldCost: 25000,
        advanceResources: { 10101: 40, 10102: 50, 10103: 40 },
        requiredTechIds: ['era1_siege', 'era1_alchemy'],
    },
    {
        era: 3,
        roman: 'III',
        title: 'Индустриальная эпоха',
        subtitle: 'Паровые двигатели, бронепоезда, заводы и зенитки',
        buildingId: 7980103,
        imageUrl: '/buildings/универ/Индустриальный Университет.webp',
        advanceGoldCost: 100000,
        advanceResources: { 10101: 80, 10104: 60, 10106: 35 },
        requiredTechIds: ['era2_gunpowder', 'era2_metallurgy'],
    },
    {
        era: 4,
        roman: 'IV',
        title: 'Современная эпоха',
        subtitle: 'Танки, дирижабли, авиация, радары и ПВО',
        buildingId: 7980104,
        imageUrl: '/buildings/универ/Современный Университет.webp',
        advanceGoldCost: 350000,
        advanceResources: { 10101: 150, 10107: 60, 10104: 80 },
        requiredTechIds: ['era3_engines', 'era3_aa'],
    },
];

export type UniversityBranch = 'military' | 'siege' | 'science' | 'economy';

export interface UniversityTechDef {
    id: string;
    era: UniversityEraId;
    branch: UniversityBranch;
    title: string;
    icon: string;
    shortEffect: string;
    description: string;
    costGold: number;
    costResources: Record<number, number>;
    requiredTechId?: string;
}

export const UNIVERSITY_TECHS: UniversityTechDef[] = [
    // ERA 1: Средневековье
    {
        id: 'era1_basics',
        era: 1,
        branch: 'science',
        title: 'Базовые знания',
        icon: '📜',
        shortEffect: '+20% к сбору науки в Университете',
        description: 'Систематизация архивов и свитков. Открывает путь к инженерным и экономическим дисциплинам.',
        costGold: 2000,
        costResources: { 10101: 10, 10105: 10 },
    },
    {
        id: 'era1_military',
        era: 1,
        branch: 'military',
        title: 'Военное дело',
        icon: '⚔️',
        shortEffect: 'Фундамент казарм, мечников и копейщиков',
        description: 'Устав, строевая подготовка, ковка мечей и копий. Подготовка к созданию управляемых отрядов.',
        costGold: 4000,
        costResources: { 10101: 15, 10103: 15, 10105: 20 },
        requiredTechId: 'era1_basics',
    },
    {
        id: 'era1_siege',
        era: 1,
        branch: 'siege',
        title: 'Осадная инженерия',
        icon: '🪵',
        shortEffect: 'Чертежи тарана, стен и осадных машин',
        description: 'Изучение рычагов, противовесов и осадных таранов для пробития ворот и укреплений.',
        costGold: 6000,
        costResources: { 10101: 20, 10102: 25, 10103: 15 },
        requiredTechId: 'era1_basics',
    },
    {
        id: 'era1_economy',
        era: 1,
        branch: 'economy',
        title: 'Цеховое хозяйство',
        icon: '🌾',
        shortEffect: '+10% доход и вместимость провизии',
        description: 'Учёт урожая, амбаров и ремесленных гильдий для стабильного снабжения города.',
        costGold: 5000,
        costResources: { 10101: 15, 10105: 25 },
        requiredTechId: 'era1_basics',
    },
    {
        id: 'era1_alchemy',
        era: 1,
        branch: 'science',
        title: 'Алхимия и селитра',
        icon: '⚗️',
        shortEffect: 'Ключ к пороховой эпохе',
        description: 'Первые опыты с селитрой, серой и древесным углём. Необходимо для перехода в Эпоху Пороха.',
        costGold: 9000,
        costResources: { 10101: 25, 10104: 20 },
        requiredTechId: 'era1_siege',
    },

    // ERA 2: Эпоха Пороха и Ренессанса
    {
        id: 'era2_gunpowder',
        era: 2,
        branch: 'military',
        title: 'Пороховодство',
        icon: '💣',
        shortEffect: 'Открывает производство пороха и мушкетёров',
        description: 'Формула гранулированного пороха для ручного огнестрельного оружия и первых пушек.',
        costGold: 18000,
        costResources: { 10101: 35, 10104: 25, 10106: 10 },
        requiredTechId: 'era1_alchemy',
    },
    {
        id: 'era2_bastions',
        era: 2,
        branch: 'siege',
        title: 'Бастионная фортификация',
        icon: '🏰',
        shortEffect: 'Усиление стен, ворот и артиллерийских башен',
        description: 'Угловые каменные бастионы, выдерживающие обстрел тяжёлых ядер и мортир.',
        costGold: 22000,
        costResources: { 10101: 35, 10102: 45, 10103: 25 },
        requiredTechId: 'era2_gunpowder',
    },
    {
        id: 'era2_artillery',
        era: 2,
        branch: 'siege',
        title: 'Полевая артиллерия',
        icon: '🎯',
        shortEffect: '+15% дальность и точность пушек и требушетов',
        description: 'Баллистические таблицы и лафеты для быстрой переброски орудий.',
        costGold: 26000,
        costResources: { 10101: 40, 10103: 30, 10106: 20 },
        requiredTechId: 'era2_gunpowder',
    },
    {
        id: 'era2_metallurgy',
        era: 2,
        branch: 'science',
        title: 'Металлургия стали',
        icon: '⚒️',
        shortEffect: 'Ключ к Индустриальной эпохе',
        description: 'Доменные печи на каменном угле и выплавка высокопрочной стали для машин.',
        costGold: 32000,
        costResources: { 10101: 45, 10103: 45, 10104: 40 },
        requiredTechId: 'era2_gunpowder',
    },
    {
        id: 'era2_logistics',
        era: 2,
        branch: 'economy',
        title: 'Армейская логистика',
        icon: '📦',
        shortEffect: 'Снижение затрат снабжения войск',
        description: 'Обозы, склады боеприпасов и регулярное снабжение гарнизонов.',
        costGold: 20000,
        costResources: { 10101: 30, 10105: 40 },
        requiredTechId: 'era1_economy',
    },

    // ERA 3: Индустриальная эпоха
    {
        id: 'era3_engines',
        era: 3,
        branch: 'science',
        title: 'Паровой и ДВС двигатель',
        icon: '⚙️',
        shortEffect: 'Открывает механизацию и транспорт',
        description: 'Преобразование энергии пара и нефти в тягу для локомотивов, заводов и будущих машин.',
        costGold: 55000,
        costResources: { 10101: 60, 10103: 50, 10104: 55 },
        requiredTechId: 'era2_metallurgy',
    },
    {
        id: 'era3_armored_trains',
        era: 3,
        branch: 'siege',
        title: 'Бронепоезда и рельсы',
        icon: '🚂',
        shortEffect: 'Тяжёлая подвижная огневая поддержка по ЖД',
        description: 'Бронирование локомотивов и установка артиллерийских башен на платформы.',
        costGold: 75000,
        costResources: { 10101: 70, 10103: 65, 10104: 50, 10106: 25 },
        requiredTechId: 'era3_engines',
    },
    {
        id: 'era3_aa',
        era: 3,
        branch: 'military',
        title: 'Первые зенитки (ПВО)',
        icon: '🔫',
        shortEffect: 'Защита неба от летающих угроз и дирижаблей',
        description: 'Скорострельные зенитные орудия с вертикальной наводкой для прикрытия города.',
        costGold: 85000,
        costResources: { 10101: 75, 10103: 55, 10106: 35 },
        requiredTechId: 'era3_engines',
    },
    {
        id: 'era3_oil_refining',
        era: 3,
        branch: 'economy',
        title: 'Нефтепереработка',
        icon: '🛢️',
        shortEffect: '+25% добыча нефти и топлива',
        description: 'Перегонка сырой нефти в авиационное и танковое топливо.',
        costGold: 65000,
        costResources: { 10101: 60, 10104: 40, 10107: 25 },
        requiredTechId: 'era3_engines',
    },
    {
        id: 'era3_electrotech',
        era: 3,
        branch: 'science',
        title: 'Электротехника',
        icon: '⚡',
        shortEffect: 'Радиосвязь и основа Современной эпохи',
        description: 'Генераторы, линии электропередач и радиолокация для координации армии.',
        costGold: 95000,
        costResources: { 10101: 90, 10103: 50, 10107: 35 },
        requiredTechId: 'era3_engines',
    },

    // ERA 4: Современная эпоха
    {
        id: 'era4_tanks',
        era: 4,
        branch: 'military',
        title: 'Бронетанковые войска',
        icon: '🛡️',
        shortEffect: 'Тяжёлые танки прорыва и противотанковые расчёты',
        description: 'Гусеничная бронетехника с вращающейся башней для прямого штурма укреплений.',
        costGold: 160000,
        costResources: { 10101: 110, 10103: 90, 10107: 60, 10108: 20 },
        requiredTechId: 'era3_electrotech',
    },
    {
        id: 'era4_airships',
        era: 4,
        branch: 'siege',
        title: 'Боевые дирижабли',
        icon: '🎈',
        shortEffect: 'Тяжёлые воздушные крейсеры (в духе Red Alert)',
        description: 'Дирижабли большой грузоподъёмности для бомбардировки укреплённых районов с воздуха.',
        costGold: 190000,
        costResources: { 10101: 120, 10107: 80, 10108: 30 },
        requiredTechId: 'era3_electrotech',
    },
    {
        id: 'era4_radars',
        era: 4,
        branch: 'science',
        title: 'Радары и ракетное ПВО',
        icon: '📡',
        shortEffect: 'Раннее обнаружение и перехват воздушных целей',
        description: 'Радиолокационные станции и управляемые зенитные комплексы дальнего радиуса.',
        costGold: 210000,
        costResources: { 10101: 130, 10108: 45, 10107: 50 },
        requiredTechId: 'era3_aa',
    },
    {
        id: 'era4_aviation',
        era: 4,
        branch: 'military',
        title: 'Штурмовая авиация',
        icon: '✈️',
        shortEffect: 'Быстрые самолёты-разведчики и бомбардировщики',
        description: 'Авиационная техника для прикрытия наземных отрядов и точечных ударов.',
        costGold: 220000,
        costResources: { 10101: 135, 10107: 85, 10108: 40 },
        requiredTechId: 'era4_airships',
    },
    {
        id: 'era4_robotics',
        era: 4,
        branch: 'economy',
        title: 'Автоматизация и ИИ',
        icon: '🤖',
        shortEffect: 'Максимум науки и подготовка к будущей V эпохе',
        description: 'Промышленные роботы, компьютеризированные заводы и задел для космических технологий.',
        costGold: 280000,
        costResources: { 10101: 180, 10108: 75, 10107: 70 },
        requiredTechId: 'era4_radars',
    },
];

export function hasUniversityTech(techId: string, learned: string[] | null | undefined): boolean {
    return Array.isArray(learned) && learned.includes(techId);
}
