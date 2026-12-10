import {
    bridgeAxis,
    BRIDGE_NE_ID,
    BRIDGE_NW_ID,
    CROSSING_NE_ID,
    CROSSING_NW_ID,
    PAVEMENT_BRIDGE_NE_ID,
    PAVEMENT_BRIDGE_NW_ID,
    PAVEMENT_CROSSING_NE_ID,
    PAVEMENT_CROSSING_NW_ID,
    RAIL_BRIDGE_NE_ID,
    RAIL_BRIDGE_NW_ID,
    PAVEMENT_RAIL_BRIDGE_NE_ID,
    PAVEMENT_RAIL_BRIDGE_NW_ID,
} from '../../game/buildings/bridges.js';
import { canBuyMonsterWithCoins } from '../../game/monsters/coinPurchasableMonsterIds.js';
import type { GameLanguage } from './LanguageSelector';
import { buildMenuText, constructionBuildingName } from './buildMenuLanguage';
import React, { useState, useMemo, useEffect, memo } from 'react';
import {
    GreeneryIcon,
    ResidentialIcon,
    BusinessIcon,
    DefenseIcon,
    LettersIcon,
    RoadsIcon,
    FactoriesIcon,
    MonstersIcon,
    ClanIcon,
    GiftsIcon,
    ShieldIcon,
    SparklesIcon,
    AntiquityIcon
} from '../../../components/IconComponents';
import type { Building } from '../../../types';
import { repairMojibakeCp1251Utf8 } from '../../game/utils/mojibake.js';
import { getBuildingUniversityLock } from '../../game/research/universityData';

export type BuildMenuTab = 'Грядки' | 'Жилье' | 'Бизнес' | 'Буквы' | 'Декор' | 'Дороги и стены' | 'Заводы' | 'Монстры' | 'Клан' | 'Подарки' | 'Защита' | 'Статуи' | 'Спецальное' | 'Античность';
export type LetterSubTab = 'english' | 'russian' | 'numbers';
export type GiftSubTab = 'main' | 'castles' | 'babies' | 'march8' | 'halloween' | 'valentine' | 'spring';
export type DecorSubTab = 'flags' | 'other';

export interface BuildMenuModalProps {
    language?: GameLanguage;
    isOpen: boolean;
    onClose: () => void;
    onSelectBuilding: (building: Building) => void;
    buildingData: Building[];
    rubyImageUrl: string;
    coinImageUrl: string;
    playCloseSound: () => void;
    enqueueImagePreload?: (urls: string[], options?: { batchSize?: number }) => void;
    getIsBuildingFree?: (buildingId: number) => boolean;
    hasTownHall?: boolean;
    universityTechs?: string[];
    hasSiegeWorkshop?: boolean;
    playerGold?: number;
    playerRubies?: number;
    onNotifyNotEnoughMoney?: (building: Building) => void;
}

const TOWN_HALL_IDS = [301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 360, 361, 371, 381, 413, 414, 452, 726, 752];

const buildTabs: { name: BuildMenuTab; icon: React.ReactNode; label?: string }[] = [
    { name: 'Грядки', icon: <GreeneryIcon className="w-6 h-6" /> },
    { name: 'Жилье', icon: <ResidentialIcon className="w-6 h-6" /> },
    { name: 'Дороги и стены', icon: <RoadsIcon className="w-6 h-6" />, label: 'Дороги' },
    { name: 'Защита', icon: <DefenseIcon className="w-6 h-6" /> },
    { name: 'Бизнес', icon: <BusinessIcon className="w-6 h-6" /> },
    { name: 'Заводы', icon: <FactoriesIcon className="w-6 h-6" />, label: 'Производство' },
    { name: 'Спецальное', icon: <SparklesIcon className="w-6 h-6" /> },
    { name: 'Монстры', icon: <MonstersIcon className="w-6 h-6" /> },
    { name: 'Статуи', icon: <ShieldIcon className="w-6 h-6" /> },
    { name: 'Подарки', icon: <GiftsIcon className="w-6 h-6" /> },
    { name: 'Клан', icon: <ClanIcon className="w-6 h-6" /> },
    { name: 'Декор', icon: <GreeneryIcon className="w-6 h-6" /> },
    { name: 'Буквы', icon: <LettersIcon className="w-6 h-6" /> },
    { name: 'Античность', icon: <AntiquityIcon className="w-6 h-6" /> },
];

const gryadkiSortOrder: number[] = [400, 70, 82, 911, 102, 240, 274, 313, 600];
const zavodySortOrder: number[] = [
    577,   // Улучшенный пруд с Лилиями (15)
    430,   // Монетный заводик (15)
    55,    // Лесопилка (300)
    874,   // Улучшеная Грибная Грядка (300)
    911,   // Улучшеная тыквенная грядка (300)
    307,   // Петардный завод (500)
    668,   // Шахта (20 000)
    606,   // Нефтяная вышка
    610,   // Дикая каменоломня
    615,   // Алхимический завод (30 000)
    689,   // Академия монстров (30 000)
    6200,  // Камнедробилка (100 000)
    620,   // Камнедробилка (fallback)
    330,   // Фабрика рекомендаций (200 000)
    60332, // Военный завод (200 000)
    262,   // Сталеплавильный завод (1 060 000)
    266,   // Золотоплавильный завод (1 570 000)
    601,   // Завод детонаторов (2 000 000)
    853,   // Сталепрокатный завод (2 080 000)
    273,   // Мельница (5 000 000)
    640,   // Изумрудный завод (5 100 000)
    602    // Дьявольская машина (10 000 000)
];
const zhilyeSortOrder: number[] = [1, 5, 7, 1002, 39, 64, 146, 7980067, 7980068, 7980069, 7980070, 7980071, 7980060, 205, 7980059, 7980055, 7980056, 7980057, 7980058, 7980061, 7980062, 7980063, 7980065, 7980066, 7980022];
const biznesSortOrder: number[] = [2, 27, 910, 11, 6000, 31532, 66, 8, 4, 340, 31612, 3, 12, 36, 310, 60, 7980021, 308, 7980020, 57, 311, 328];
const zashchitaSortOrder: number[] = [700, 704, 7980111, 7980112, 7980110];
const dorogiSortOrder: number[] = [
    50001, // Дорога
    50002, // Стена
    50003, // Каменная стена
    500061, // Мостовая
    50008, // Железная дорога
    300, // Табличка с надписью
    BRIDGE_NE_ID, BRIDGE_NW_ID, // Мост обычный
    CROSSING_NE_ID, CROSSING_NW_ID, // Железнодорожный переезд
    PAVEMENT_BRIDGE_NE_ID, PAVEMENT_BRIDGE_NW_ID, // Мост с мостовой
    PAVEMENT_CROSSING_NE_ID, PAVEMENT_CROSSING_NW_ID, // Переезд с мостовой
    RAIL_BRIDGE_NE_ID, RAIL_BRIDGE_NW_ID, // Железнодорожный мост
    PAVEMENT_RAIL_BRIDGE_NE_ID, PAVEMENT_RAIL_BRIDGE_NW_ID, // Железнодорожный мост с брусчаткой
];
const BUILD_SEARCH_EXCLUDED_IDS = new Set([309, 50004, 325, 99999]);
const BUILD_MENU_UNAVAILABLE_IDS = new Set([606, 610]);

const buildTabCategoryAliases: Record<string, string[]> = {
    'Жилье': ['Жилые', 'Жилье', 'Центр города'],
    'Дороги и стены': ['Дороги и стены', 'дороги и стены', 'Дороги', 'Реки и Горы', 'Природа'],
    'Декор': ['Декор', 'декор', 'Природа', 'Реки и Горы'],
    'Спецальное': ['Спецальное', 'спецальное', 'Специальное', 'специальное'],
    'Специальное': ['Спецальное', 'спецальное', 'Специальное', 'специальное'],
    'Античность': ['Античность', 'античность'],
};

const BuildMenuModalComponent: React.FC<BuildMenuModalProps> = ({
    language = 'ru',
    isOpen,
    onClose,
    onSelectBuilding,
    buildingData,
    rubyImageUrl,
    coinImageUrl,
    playCloseSound,
    enqueueImagePreload,
    getIsBuildingFree,
    hasTownHall,
    universityTechs = [],
    hasSiegeWorkshop = false,
    playerGold = Number.POSITIVE_INFINITY,
    playerRubies = Number.POSITIVE_INFINITY,
    onNotifyNotEnoughMoney,
}) => {
    const t = (text: string) => buildMenuText(language, text);
    const [activeBuildTab, setActiveBuildTab] = useState<BuildMenuTab>('Жилье');
    const [lockedHint, setLockedHint] = useState<{ name: string; hint: string } | null>(null);
    const [buildMenuSearch, setBuildMenuSearch] = useState('');
    const [letterSubTab, setLetterSubTab] = useState<LetterSubTab>('english');
    const [giftSubTab, setGiftSubTab] = useState<GiftSubTab>('main');
    const [decorSubTab, setDecorSubTab] = useState<DecorSubTab>('other');

    const openTimeRef = React.useRef(0);
    useEffect(() => {
        if (isOpen) {
            openTimeRef.current = Date.now();
        }
    }, [isOpen]);

    const handleClose = () => {
        setBuildMenuSearch('');
        playCloseSound();
        onClose();
    };

    const handleBackdropClick = () => {
        // Prevent ghost click / tap-through from canvas touch (< 400ms)
        if (Date.now() - openTimeRef.current < 400) {
            return;
        }
        handleClose();
    };

    const handleBuildingSelect = (building: Building) => {
        // Prevent ghost click / tap-through from canvas touch on mobile (< 400ms)
        if (Date.now() - openTimeRef.current < 400) {
            return;
        }
        const lockInfo = getBuildingUniversityLock(building.id, universityTechs, hasSiegeWorkshop);
        if (lockInfo) {
            setLockedHint({
                name: constructionBuildingName(language, building),
                hint: lockInfo.hint,
            });
            return;
        }
        setLockedHint(null);
        const isFree = Boolean(getIsBuildingFree?.(building.id));
        const needsGold = !isFree && Number(building.price || 0) > 0 && playerGold < Number(building.price || 0);
        const needsRubies = !isFree && Number((building as any).rubyPrice || 0) > 0 && playerRubies < Number((building as any).rubyPrice || 0);
        if (needsGold || needsRubies) {
            onNotifyNotEnoughMoney?.(building);
        }
        onSelectBuilding(building);
    };

    const normalizedActiveBuildTab = repairMojibakeCp1251Utf8(activeBuildTab);
    const normalizedBuildMenuSearch = repairMojibakeCp1251Utf8(buildMenuSearch).trim().toLowerCase();

    const buildingsInCurrentTab = useMemo(() => {
        return buildingData.filter(b => {
            if (BUILD_MENU_UNAVAILABLE_IDS.has(Number(b.id))) return false;
            if (normalizedBuildMenuSearch && BUILD_SEARCH_EXCLUDED_IDS.has(Number(b.id))) return false;
            if (TOWN_HALL_IDS.includes(Number(b.id))) {
                if (hasTownHall !== false) return false;
                if (Number(b.id) !== 301) return false;
            }
            if (b.buildable === false) return false;
            const normalizedCategory = repairMojibakeCp1251Utf8(String(b.category || ''));
            if (normalizedActiveBuildTab === 'Грядки' && normalizedCategory !== 'Грядки') return false;
            if (normalizedBuildMenuSearch) {
                const normalizedBuildingName = repairMojibakeCp1251Utf8(String(b.name || '')).toLowerCase();
                const normalizedId = String(b.id || '');
                return normalizedBuildingName.includes(normalizedBuildMenuSearch) ||
                    constructionBuildingName(language, b).toLowerCase().includes(normalizedBuildMenuSearch) ||
                    normalizedId.includes(normalizedBuildMenuSearch);
            }
            const allowedCategories = buildTabCategoryAliases[normalizedActiveBuildTab] || [normalizedActiveBuildTab];
            if (!allowedCategories.includes(normalizedCategory)) return false;
            if (normalizedActiveBuildTab === 'Дороги и стены' && Number(b.id) === 50004) return false;

            // Filter by letter sub-tab if in Letters category
            if (normalizedActiveBuildTab === 'Буквы') {
                const letterSubCategory = (b as any).letterSubCategory;
                if (letterSubTab === 'english' && letterSubCategory !== 'english') return false;
                if (letterSubTab === 'russian' && letterSubCategory !== 'russian') return false;
                if (letterSubTab === 'numbers' && letterSubCategory !== 'numbers') return false;
            }

            // Filter by gift sub-tab if in Gifts category
            if (normalizedActiveBuildTab === 'Подарки') {
                const giftSubCategory = (b as any).giftSubCategory;
                if (giftSubTab === 'main' && (giftSubCategory === 'castles' || giftSubCategory === 'babies' || giftSubCategory === 'march8' || giftSubCategory === 'halloween' || giftSubCategory === 'valentine' || giftSubCategory === 'spring')) return false;
                if (giftSubTab === 'castles' && giftSubCategory !== 'castles') return false;
                if (giftSubTab === 'babies' && giftSubCategory !== 'babies') return false;
                if (giftSubTab === 'march8' && giftSubCategory !== 'march8') return false;
                if (giftSubTab === 'halloween' && giftSubCategory !== 'halloween') return false;
                if (giftSubTab === 'valentine' && giftSubCategory !== 'valentine') return false;
                if (giftSubTab === 'spring' && giftSubCategory !== 'spring') return false;
            }

            // Filter by decor sub-tab if in Decor category
            if (normalizedActiveBuildTab === 'Декор') {
                const decorSubCategory = (b as any).decorSubCategory;
                if (decorSubTab === 'flags' && decorSubCategory !== 'flags') return false;
                if (decorSubTab === 'other' && decorSubCategory === 'flags') return false;
            }
            return true;
        }).sort((a, b) => {
            const compareByPriceAsc = (x: Building, y: Building) => {
                const xr = Number((x as any).rubyPrice || 0);
                const yr = Number((y as any).rubyPrice || 0);
                const xp = Number(x.price || 0);
                const yp = Number(y.price || 0);
                const xOnlyRuby = xr > 0 && xp === 0 ? 1 : 0;
                const yOnlyRuby = yr > 0 && yp === 0 ? 1 : 0;
                if (xOnlyRuby !== yOnlyRuby) return xOnlyRuby - yOnlyRuby;
                if (xOnlyRuby === 1) return xr - yr || x.id - y.id;
                if (xp !== yp) return xp - yp;
                return xr - yr || x.id - y.id;
            };

            if (normalizedActiveBuildTab === 'Грядки') {
                const ai = gryadkiSortOrder.indexOf(a.id);
                const bi = gryadkiSortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Заводы') {
                const ai = zavodySortOrder.indexOf(a.id);
                const bi = zavodySortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Жилье') {
                const ai = zhilyeSortOrder.indexOf(a.id);
                const bi = zhilyeSortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Бизнес') {
                const ai = biznesSortOrder.indexOf(a.id);
                const bi = biznesSortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Защита') {
                const ai = zashchitaSortOrder.indexOf(a.id);
                const bi = zashchitaSortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Дороги и стены') {
                const ai = dorogiSortOrder.indexOf(a.id);
                const bi = dorogiSortOrder.indexOf(b.id);
                if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                return compareByPriceAsc(a, b);
            }
            if (normalizedActiveBuildTab === 'Статуи') {
                if (a.id === 773 && b.id !== 773) return -1;
                if (b.id === 773 && a.id !== 773) return 1;
                return compareByPriceAsc(a, b);
            }
            if (
                normalizedActiveBuildTab === 'Спецальное' ||
                normalizedActiveBuildTab === 'Монстры' ||
                normalizedActiveBuildTab === 'Подарки' ||
                normalizedActiveBuildTab === 'Декор' ||
                normalizedActiveBuildTab === 'Античность'
            ) {
                return compareByPriceAsc(a, b);
            }
            return 0;
        });
    }, [
        buildingData,
        normalizedActiveBuildTab,
        normalizedBuildMenuSearch,
        language,
        letterSubTab,
        giftSubTab,
        decorSubTab,
        hasTownHall
    ]);

    // Lazy-preload only the building cards for the currently opened build tab.
    useEffect(() => {
        if (!isOpen) return;

        const currentTabImageUrls = buildingsInCurrentTab
            .map(building => building.imageUrl)
            .filter(Boolean) as string[];

        enqueueImagePreload?.(currentTabImageUrls, { batchSize: 12 });
    }, [isOpen, buildingsInCurrentTab, enqueueImagePreload]);

    if (!isOpen) return null;

    return (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center z-50" onClick={handleBackdropClick}>
            <div className="relative flex flex-col" onClick={e => e.stopPropagation()} style={{ backgroundImage: 'url(/Gui/build_menu_bg.webp)', backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat', width: 'min(var(--ui-modal-width), calc(100vw - 20px))', height: 'min(var(--ui-modal-height), calc(100vh - 12px))', padding: 'var(--ui-modal-padding-top) var(--ui-modal-padding-right) var(--ui-modal-padding-bottom) var(--ui-modal-padding-left)' }}>
                {/* Title centered + close button */}
                <div className="flex items-center justify-center relative build-menu-header" style={{ padding: '0 8px', marginTop: '10px', marginBottom: '4px' }}>
                    <div className="build-menu-title-wrap" style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', padding: '7px 28px', boxShadow: '0 2px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
                        <h2 className="build-menu-title" style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: '15px', color: '#e0e8f0', letterSpacing: '1px', textShadow: '0 2px 8px rgba(0,0,0,0.5)', margin: 0 }}>{t("Меню строительства")}</h2>
                    </div>
                    <div className="absolute build-menu-search-wrap" style={{ right: '42px', top: '1px', width: '220px' }}>
                        <input
                            type="text"
                            value={buildMenuSearch}
                            onChange={(e) => setBuildMenuSearch(e.target.value)}
                            placeholder={t("Поиск...")}
                            className="build-menu-search"
                            style={{
                                width: '100%',
                                height: '34px',
                                borderRadius: '8px',
                                border: '1px solid rgba(96,165,250,0.35)',
                                background: 'rgba(8,18,32,0.78)',
                                color: '#e5eef8',
                                padding: '0 12px',
                                fontFamily: 'Nunito, sans-serif',
                                fontSize: '11px',
                                fontWeight: 700,
                                outline: 'none',
                                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 0 12px rgba(0,0,0,0.18)'
                            }}
                        />
                    </div>
                    <button onClick={handleClose} aria-label={t("Закрыть")} className="absolute build-menu-close-btn" style={{ right: '-19.5px', top: '7.5px', width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)', boxShadow: '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)', border: '1px solid rgba(96,165,250,0.4)', color: 'rgba(200,225,255,0.9)', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 0 18px 6px rgba(96,165,250,0.55), 0 0 36px 12px rgba(96,165,250,0.25), inset 0 0 12px rgba(150,200,255,0.35)'; e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.4) 0%, rgba(60,130,220,0.2) 60%, transparent 100%)'; e.currentTarget.style.color = '#fff'; }}
                      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)'; e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)'; e.currentTarget.style.color = 'rgba(200,225,255,0.9)'; }}
                    >
                    </button>
                </div>
                <div className="flex flex-grow overflow-hidden" style={{ minHeight: 0 }}>
                    {/* Left sidebar tabs */}
                    <div className="build-menu-scroll build-menu-sidebar" style={{ width: '120px', paddingRight: '4px', overflowY: 'auto', flexShrink: 0, WebkitOverflowScrolling: 'touch' }}>
                        {buildTabs.map(tab => (
                            <button
                                key={tab.name}
                                onClick={() => { setActiveBuildTab(tab.name); setBuildMenuSearch(''); }}
                                className="w-full flex items-center space-x-2 transition-colors build-menu-tab-btn"
                                style={{
                                    padding: '7px 10px',
                                    marginBottom: '3px',
                                    borderRadius: '8px',
                                    fontSize: '11px',
                                    fontFamily: 'Nunito, sans-serif',
                                    fontWeight: activeBuildTab === tab.name ? 800 : 600,
                                    background: activeBuildTab === tab.name ? 'rgba(59, 130, 246, 0.7)' : 'rgba(255,255,255,0.05)',
                                    color: activeBuildTab === tab.name ? '#fff' : 'rgba(200,210,220,0.8)',
                                    border: activeBuildTab === tab.name ? '1px solid rgba(96,165,250,0.5)' : '1px solid transparent',
                                }}
                            >
                                {tab.icon}
                                <span>{t(tab.label || tab.name)}</span>
                            </button>
                        ))}
                    </div>
                    {/* Right content area */}
                    <div className="build-menu-scroll build-menu-content" style={{ flex: 1, paddingLeft: '12px', overflowY: 'auto', minHeight: 0, WebkitOverflowScrolling: 'touch' }}>
                        {/* Letter sub-tabs */}
                        {activeBuildTab === 'Буквы' && (
                            <div className="flex space-x-2 mb-4">
                                <button
                                    onClick={() => setLetterSubTab('english')}
                                    style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: letterSubTab === 'english' ? 700 : 500, background: letterSubTab === 'english' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: letterSubTab === 'english' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Английские (A-Z)")}
                                </button>
                                <button
                                    onClick={() => setLetterSubTab('russian')}
                                    style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: letterSubTab === 'russian' ? 700 : 500, background: letterSubTab === 'russian' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: letterSubTab === 'russian' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Русские (А-Я)")}
                                </button>
                                <button
                                    onClick={() => setLetterSubTab('numbers')}
                                    style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: letterSubTab === 'numbers' ? 700 : 500, background: letterSubTab === 'numbers' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: letterSubTab === 'numbers' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Цифры (0-9)")}
                                </button>
                            </div>
                        )}
                        {/* Gift sub-tabs */}
                        {activeBuildTab === 'Подарки' && (
                            <div className="flex space-x-2 mb-4">
                                <button
                                    onClick={() => setGiftSubTab('main')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'main' ? 700 : 500, background: giftSubTab === 'main' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'main' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Основные")}
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('castles')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'castles' ? 700 : 500, background: giftSubTab === 'castles' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'castles' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Замки")}
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('babies')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'babies' ? 700 : 500, background: giftSubTab === 'babies' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'babies' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Малыши")}
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('march8')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'march8' ? 700 : 500, background: giftSubTab === 'march8' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'march8' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("8 марта")}
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('halloween')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'halloween' ? 700 : 500, background: giftSubTab === 'halloween' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'halloween' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    Halloween
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('valentine')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'valentine' ? 700 : 500, background: giftSubTab === 'valentine' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'valentine' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("14 февраля")}
                                </button>
                                <button
                                    onClick={() => setGiftSubTab('spring')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: giftSubTab === 'spring' ? 700 : 500, background: giftSubTab === 'spring' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: giftSubTab === 'spring' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Весеннее обновление")}
                                </button>
                            </div>
                        )}
                        {/* Decor sub-tabs */}
                        {activeBuildTab === 'Декор' && (
                            <div className="flex space-x-2 mb-4">
                                <button
                                    onClick={() => setDecorSubTab('other')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: decorSubTab === 'other' ? 700 : 500, background: decorSubTab === 'other' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: decorSubTab === 'other' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Декор")}
                                </button>
                                <button
                                    onClick={() => setDecorSubTab('flags')}
                                    className={`px-3 py-1 rounded-md text-sm font-medium`} style={{ fontFamily: 'Nunito, sans-serif', borderRadius: '6px', padding: '4px 12px', fontSize: '11px', fontWeight: decorSubTab === 'flags' ? 700 : 500, background: decorSubTab === 'flags' ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.08)', color: decorSubTab === 'flags' ? '#fff' : 'rgba(200,210,220,0.8)' }}
                                >
                                    {t("Флаги")}
                                </button>
                            </div>
                        )}
                        {lockedHint && (
                            <div className="mb-3 rounded-xl border border-amber-400/50 bg-slate-900/95 px-3 py-2.5 text-left shadow-lg flex items-start justify-between gap-2">
                                <div className="text-xs text-amber-100 leading-snug">
                                    <div className="font-extrabold text-amber-300 mb-0.5">🔒 {lockedHint.name} — заблокировано</div>
                                    <div>{lockedHint.hint}</div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setLockedHint(null)}
                                    className="shrink-0 text-slate-400 hover:text-white text-xs font-bold px-1.5 py-0.5 rounded bg-white/5 cursor-pointer"
                                >
                                    ✕
                                </button>
                            </div>
                        )}
                        <style>{`
                            @keyframes bmCoinRubLeft {
                                0%, 100% { transform: translate(0px, 0px) rotate(-10deg); }
                                50% { transform: translate(2.5px, -1px) rotate(8deg); }
                            }
                            @keyframes bmCoinRubRight {
                                0%, 100% { transform: translate(0px, 0px) rotate(10deg); }
                                50% { transform: translate(-2.5px, 1px) rotate(-8deg); }
                            }
                        `}</style>
                        <div className="grid grid-cols-3 gap-2">
                            {buildingsInCurrentTab.map(building => {
                                const lockInfo = getBuildingUniversityLock(building.id, universityTechs, hasSiegeWorkshop);
                                const isFree = Boolean(getIsBuildingFree?.(building.id));
                                const needsGold = !isFree && Number(building.price || 0) > 0 && playerGold < Number(building.price || 0);
                                const needsRubies = !isFree && Number((building as any).rubyPrice || 0) > 0 && playerRubies < Number((building as any).rubyPrice || 0);
                                const lacksMoney = !lockInfo && (needsGold || needsRubies);
                                const isDimmed = Boolean(lockInfo || lacksMoney);
                                return (
                                <div
                                    key={building.id}
                                    onClick={() => handleBuildingSelect(building)}
                                    className="cursor-pointer transition-all building-card-item relative"
                                    style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '8px', padding: '4px 4px 3px 4px', border: '2px solid rgba(255,255,255,0.07)', textAlign: 'center' }}
                                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.10)'; e.currentTarget.style.borderColor = isDimmed ? 'rgba(251,191,36,0.5)' : 'rgba(96,165,250,0.4)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.25)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'; }}
                                >
                                    {lockInfo && (
                                        <span className="absolute top-1 right-1 z-10 text-[11px] bg-black/75 rounded-full px-1 py-0.5 leading-none border border-amber-400/40" title={lockInfo.hint}>
                                            🔒
                                        </span>
                                    )}
                                    {lacksMoney && (
                                        <span
                                            className="absolute top-1 right-1 z-10 inline-flex items-center gap-0.5 pointer-events-none select-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
                                            title={t("У вас недостаточно денег")}
                                        >
                                            <span className="relative inline-flex items-center w-[18px] h-[14px]">
                                                <img
                                                    src={needsRubies && !needsGold ? rubyImageUrl : coinImageUrl}
                                                    alt=""
                                                    className="w-[12px] h-[12px] object-contain absolute left-0 top-0"
                                                    style={{ animation: 'bmCoinRubLeft 1.1s ease-in-out infinite' }}
                                                />
                                                <img
                                                    src={needsRubies && !needsGold ? rubyImageUrl : coinImageUrl}
                                                    alt=""
                                                    className="w-[12px] h-[12px] object-contain absolute right-0 bottom-0"
                                                    style={{ animation: 'bmCoinRubRight 1.1s ease-in-out infinite' }}
                                                />
                                            </span>
                                            <span className="text-[11px] leading-none">🔒</span>
                                        </span>
                                    )}
                                    <div className={isDimmed ? 'grayscale opacity-60 transition-all' : ''}>
                                    <div className="building-card-img-wrap" style={{ width: '100%', height: '68px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '3px' }}>
                                        <img src={building.imageUrl} alt={constructionBuildingName(language, building)} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', padding: '2px' }} />
                                    </div>
                                    <p className="building-title-shimmer building-card-title" style={{ fontFamily: 'Nunito, sans-serif', fontSize: '11px', fontWeight: 800, marginBottom: '2px', lineHeight: 1.2 }}>{constructionBuildingName(language, building)}{bridgeAxis(building.id) === 'x' ? ' ↖' : bridgeAxis(building.id) === 'y' ? ' ↗' : ''}</p>
                                    <div className="building-card-cost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', marginBottom: '1px' }}>
                                        {getIsBuildingFree?.(building.id) ? (
                                            <>
                                                <img src={coinImageUrl} alt="Gold" style={{ width: '14px', height: '14px', marginRight: '4px', objectFit: 'contain' }} />
                                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, color: '#34d399' }}>{t("0 (Бесплатно)")}</span>
                                            </>
                                        ) : canBuyMonsterWithCoins(building.id) ? (
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.25 }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', color: '#f472b6' }}>
                                                    <img src={rubyImageUrl} alt="Ruby" style={{ width: '14px', height: '14px', marginRight: '4px', objectFit: 'contain' }} />
                                                    <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800 }}>{building.rubyPrice}</span>
                                                </span>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', color: '#fbbf24' }}>
                                                    <img src={coinImageUrl} alt="Gold" style={{ width: '14px', height: '14px', marginRight: '4px', objectFit: 'contain' }} />
                                                    <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800 }}>{building.price?.toLocaleString() || 0}</span>
                                                </span>
                                            </div>
                                        ) : building.rubyPrice ? (
                                            <>
                                                <img src={rubyImageUrl} alt="Ruby" style={{ width: '14px', height: '14px', marginRight: '4px', objectFit: 'contain' }} />
                                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, color: '#f472b6' }}>{building.rubyPrice}</span>
                                            </>
                                        ) : (
                                            <>
                                                <img src={coinImageUrl} alt="Gold" style={{ width: '14px', height: '14px', marginRight: '4px', objectFit: 'contain' }} />
                                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, color: '#fbbf24' }}>{building.price?.toLocaleString() || 0}</span>
                                            </>
                                        )}
                                    </div>
                                    </div>
                                </div>
                                );
                            })}
                            {buildingsInCurrentTab.length === 0 && <p style={{ fontFamily: 'Nunito, sans-serif', color: 'rgba(200,210,220,0.5)', gridColumn: 'span 3', textAlign: 'center', marginTop: '32px', fontSize: '14px' }}>{normalizedBuildMenuSearch ? t("Ничего не найдено по этому названию.") : t("Здания для этой категории еще не добавлены.")}</p>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const BuildMenuModal = memo(BuildMenuModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen || prev.language !== next.language) return false;
    if (prev.buildingData !== next.buildingData) return false;
    if (prev.rubyImageUrl !== next.rubyImageUrl) return false;
    if (prev.coinImageUrl !== next.coinImageUrl) return false;
    if (prev.getIsBuildingFree !== next.getIsBuildingFree) return false;
    if (prev.hasTownHall !== next.hasTownHall) return false;
    if (prev.universityTechs !== next.universityTechs) return false;
    if (prev.hasSiegeWorkshop !== next.hasSiegeWorkshop) return false;
    if (prev.playerGold !== next.playerGold) return false;
    if (prev.playerRubies !== next.playerRubies) return false;
    return true;
});
