export type ResourceTextureQuality = 'low' | 'high';

const STORAGE_KEY = 'basingse_resource_texture_quality';
const BASE_PREFIX = '/buildings/ресурсы/';
const HD_PREFIX = '/buildings/ресурсы/HD_qad/';

export const HD_RESOURCE_PATHS = new Set<string>([
    'Бомбы/MGM-52 «Ланс»/10012.webp',
    'Бомбы/Атомная бомба «Снежин/10015.webp',
    'Бомбы/Детонатор/10017.webp',
    'Бомбы/Петарда/10013.webp',
    'Бомбы/Садовая бомба/10010.webp',
    'Бомбы/Садовая супер бомба/10011.webp',
    'Бомбы/Супер детонатор/10020.webp',
    'Бомбы/Суператомная бомба/10016.webp',
    'Бомбы/Ящик петард/10014.webp',
    'Грядки/Зёрна гигантской пше/10027.webp',
    'Грядки/Куски супер гриба/10003.webp',
    'Грядки/Куски супер репки/10021.webp',
    'Грядки/Куски супер тыквы/10004.webp',
    'Грядки/Супер лилия/10024.webp',
    'Грядки/Цветок подсолнуха/10030.webp',
    'Монстры/Яйцо Горыныча/10018.webp',
    'Монстры/Яйцо Избушки-убийцы/10007.webp',
    'Ресурсы/Бочка с нефтью/10008.webp',
    'Ресурсы/Дерево/10001.webp',
    'Ресурсы/Доски/10002.webp',
    'Ресурсы/Золотая руда или Самородок/10025.webp',
    'Ресурсы/Золото/10026.webp',
    'Ресурсы/Изумруд/10034.webp',
    'Ресурсы/Изумрудная руда/10036.webp',
    'Ресурсы/Каменные блоки/10006.webp',
    'Ресурсы/Камень Тролля/10037.webp',
    'Ресурсы/Камни/10005.webp',
    'Ресурсы/Канистра с бензином/10009.webp',
    'Ресурсы/Лёд/10038.webp',
    'Ресурсы/Мешок муки/10019.webp',
    'Ресурсы/Песок/10041.webp',
    'Ресурсы/Рекомендация/10032.webp',
    'Ресурсы/Руда/10022.webp',
    'Ресурсы/Символ любви или Сердце/10039.webp',
    'Ресурсы/Сталь/10023.webp',
    'Ресурсы/Стальной лист/10040.webp',
    'Ресурсы/Тюремный замок/10029.webp',
    'Ресурсы/Черепок/10033.webp',
    'Ресурсы/Чертёж таблички/10028.webp',
    'Ресурсы/Элитная древесина/10035.webp',
]);

export function getResourceTextureQuality(): ResourceTextureQuality {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'low' || saved === 'high') return saved;
    } catch {
        // ignore storage errors
    }
    return 'high';
}

export function setResourceTextureQualityStorage(quality: ResourceTextureQuality): void {
    try {
        localStorage.setItem(STORAGE_KEY, quality);
    } catch {
        // ignore storage errors
    }
}

export function resolveResourceImageUrl(
    url: string | undefined | null,
    quality: ResourceTextureQuality = getResourceTextureQuality()
): string {
    if (!url) return '';
    if (quality === 'low') {
        return url.startsWith(HD_PREFIX) ? BASE_PREFIX + url.slice(HD_PREFIX.length) : url;
    }
    if (url.startsWith(HD_PREFIX)) return url;
    if (!url.startsWith(BASE_PREFIX)) return url;
    const relPath = url.slice(BASE_PREFIX.length);
    return HD_RESOURCE_PATHS.has(relPath) ? `${HD_PREFIX}${relPath}` : url;
}
