import { useMainMenuLanguage } from './mainMenu/language';
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LuckyWheelIcon } from './LuckyWheel';

const townHallTutorialImageUrl = '/Gui/GUI_Tutorial/TH.webp';
const introTutorialImageUrl = '/Gui/GUI_Tutorial/firsttutorial.webp';
const houseTutorialImageUrl = '/Gui/GUI_Tutorial/House.webp';
const houseTutorialCompleteImageUrl = '/Gui/GUI_Tutorial/Houseend.webp';
const lilyPondTutorialImageUrl = '/Gui/GUI_Tutorial/laik.webp';
const lilyPondTutorialCompleteImageUrl = '/Gui/GUI_Tutorial/laikend.webp';
const monsterTutorialImageUrl = '/Gui/GUI_Tutorial/monster1.webp';
const monsterTutorialImageUrl2 = '/Gui/GUI_Tutorial/monster2.webp';
const firecrackerTutorialImageUrl = '/Gui/GUI_Tutorial/tutorialend1.webp';
const tutorialEndImageUrl = '/Gui/GUI_Tutorial/tutorialend.webp';

const guiMenuPoliceMoralsImageUrl = '/Gui/GUI_Menu/icons/police.webp';
const guiMenuTopImageUrl = '/Gui/GUI_Menu/icons/top.webp';
const guiMenuWheelImageUrl = '/Gui/GUI_Menu/icons/wheel.webp';
const guiMenuRoyalElectionsImageUrl = '/Gui/GUI_Menu/icons/elections.webp';
const guiMenuMapImageUrl = '/Gui/GUI_Menu/icons/map.webp';
const guiMenuInventoryImageUrl = '/Gui/GUI_Menu/icons/inventory.webp';
const guiMenuBonusImageUrl = '/Gui/GUI_Menu/icons/bonus.webp';
const guiMenuShopImageUrl = '/Gui/GUI_Menu/icons/shop.webp';
const guiMenuTownImageUrl = '/Gui/GUI_Menu/icons/town.webp';

export interface TabletMenuModalProps {
    isOpen: boolean;
    activeTabletTutorial: string | null;
    onClose: () => void;
    onCompleteTutorial: () => void;
    onCompleteTownHallTutorial: () => void;
    onOpenPoliceMorals: () => void;
    onOpenTopPlayers: () => void;
    onOpenRoyalElections: () => void;
    onOpenShop: () => void;
    onOpenMap: () => void;
    onTeleportToTownHall: () => void;
    onOpenInventory: () => void;
    onOpenDailyReward?: () => void;
    hasDailyRewardAvailable?: boolean;
    onOpenLuckyWheel?: () => void;
    hasLuckyWheelAvailable?: boolean;
    interfaceMode?: 'tablet' | 'medieval' | 'medieval_plus';
}

interface ProceduralTutorialTabletProps {
    activeTabletTutorial: string;
    onClose: () => void;
    onCompleteTutorial: () => void;
    onCompleteTownHallTutorial: () => void;
}

/**
 * Procedural CSS Tablet designed after GUIBUILDINGmenu/5327.html.
 * Renders instantly (0ms network delay), scales identically and responsively
 * for both desktop and mobile devices without text wrapping differences.
 */
const ProceduralTutorialTablet: React.FC<ProceduralTutorialTabletProps> = ({
    activeTabletTutorial,
    onClose,
    onCompleteTutorial,
    onCompleteTownHallTutorial,
}) => {
    const { language, t } = useMainMenuLanguage();
    const [scale, setScale] = useState(1);

    // Responsive scaling: locks proportions and elements identical on desktop and mobile
    useEffect(() => {
        const updateScale = () => {
            if (typeof window === 'undefined') return;
            const vpW = window.visualViewport?.width ?? window.innerWidth;
            const vpH = window.visualViewport?.height ?? window.innerHeight;
            const availableW = vpW - 28;
            const availableH = vpH - 24;
            const baseW = 660;
            const baseH = 430;
            const s = Math.min(1, availableW / baseW, availableH / baseH);
            setScale(Math.max(0.38, s));
        };
        updateScale();
        window.addEventListener('resize', updateScale);
        window.visualViewport?.addEventListener('resize', updateScale);
        return () => {
            window.removeEventListener('resize', updateScale);
            window.visualViewport?.removeEventListener('resize', updateScale);
        };
    }, []);

    const isIntro = activeTabletTutorial === 'intro';
    const isTownHallBuilt = activeTabletTutorial === 'townHallBuilt';
    const isHousePrompt = activeTabletTutorial === 'housePrompt';
    const isHouseBuilt = activeTabletTutorial === 'houseBuilt';
    const isPondPrompt = activeTabletTutorial === 'pondPrompt';
    const isPondBuilt = activeTabletTutorial === 'pondBuilt';
    const isMonsterWarning = activeTabletTutorial === 'monsterWarning';
    const isFirecrackerWarning = activeTabletTutorial === 'firecrackerWarning';

    const buildLabelPosition = isIntro ? { left: '50.5%', top: '65.5%' }
        : isHousePrompt ? { left: '46%', top: '83%' }
        : isPondPrompt ? { left: '74%', top: '73%' }
        : null;

    const handleActionClick = isIntro ? onCompleteTutorial : onCompleteTownHallTutorial;

    const actionButtonLabel = isIntro
        ? t('Начать играть!')
        : isPondPrompt
            ? t('Начать игру')
        : isMonsterWarning
            ? t('Дальше')
        : isFirecrackerWarning
            ? t('Играть')
        : isPondBuilt
            ? t('Дальше')
        : t('Продолжить');

    return (
        <div
            className="relative flex items-center justify-center select-none"
            onClick={(e) => e.stopPropagation()}
            style={{
                width: `${Math.round(660 * scale)}px`,
                height: `${Math.round(430 * scale)}px`,
                flexShrink: 0,
            }}
        >
            {/* Tablet Outer Metallic Bezel (Gradients and shadows from 5327.html) */}
            <div
                id="tutorial-tablet"
                style={{
                    position: 'absolute',
                    width: '660px',
                    height: '430px',
                    transform: `scale(${scale})`,
                    transformOrigin: 'center center',
                    padding: '13px',
                    borderRadius: '28px',
                    background: 'linear-gradient(145deg, #a8a9b0, #42434d 7%, #20212a 13%, #777983 17%, #292a33 23%, #14151c 75%, #777983 94%, #252630)',
                    boxShadow: 'inset 0 2px 2px rgba(255, 255, 255, 0.6), inset 0 -3px 4px #000, 0 16px 40px rgba(0, 0, 0, 0.85)',
                    boxSizing: 'border-box',
                }}
            >
                {/* Metallic Highlight Ring */}
                <div
                    style={{
                        position: 'absolute',
                        inset: '3px',
                        border: '1px solid rgba(255, 255, 255, 0.16)',
                        borderRadius: '25px',
                        pointerEvents: 'none',
                    }}
                />

                {/* Left Hardware Camera / Sensor Notch */}
                <div
                    style={{
                        position: 'absolute',
                        left: '0px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '4px',
                        height: '36px',
                        background: '#191a22',
                        borderRadius: '0 3px 3px 0',
                        border: '1px solid #3c3d47',
                        borderLeft: 'none',
                        pointerEvents: 'none',
                    }}
                />

                {/* Inner Screen with Blueprint Grid & Sci-Fi Glow */}
                <div
                    id="tutorial-screen"
                    style={{
                        position: 'relative',
                        width: '100%',
                        height: '100%',
                        borderRadius: '18px',
                        border: '1px solid #29384a',
                        backgroundColor: '#07182a',
                        backgroundImage: `
                            radial-gradient(ellipse at 90% 8%, rgba(52, 123, 180, 0.36), transparent 32%),
                            radial-gradient(ellipse at 5% 55%, rgba(27, 86, 129, 0.23), transparent 40%),
                            repeating-linear-gradient(0deg, transparent 0 31px, rgba(112, 185, 255, 0.043) 32px),
                            repeating-linear-gradient(90deg, transparent 0 31px, rgba(112, 185, 255, 0.043) 32px),
                            linear-gradient(135deg, #102b49, #061629 58%, #0c2741)
                        `,
                        boxShadow: 'inset 0 0 0 2px rgba(0, 0, 0, 0.5), inset 0 0 28px rgba(0, 0, 0, 0.6)',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px 28px',
                        boxSizing: 'border-box',
                    }}
                >
                    {/* Close (X) button */}
                    <button
                        onClick={onClose}
                        className="absolute top-3.5 right-3.5 z-20 flex items-center justify-center rounded-full transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer"
                        style={{
                            width: '34px',
                            height: '34px',
                            background: 'radial-gradient(circle, rgba(52, 123, 180, 0.4) 0%, rgba(16, 43, 73, 0.7) 100%)',
                            border: '1.5px solid rgba(112, 185, 255, 0.5)',
                            boxShadow: '0 0 12px rgba(56, 189, 248, 0.4), inset 0 1px 2px rgba(255, 255, 255, 0.3)',
                            color: '#e0f2fe',
                        }}
                        title={t("Закрыть")}
                        aria-label={t("Закрыть")}
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>

                    {/* Tutorial Illustration Container (Gold border) */}
                    <div
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: '3px solid #d4af37',
                            borderRadius: '12px',
                            boxShadow: '0 0 0 2px rgba(255, 215, 0, 0.25), 0 6px 18px rgba(0, 0, 0, 0.5)',
                            overflow: 'hidden',
                            marginBottom: '6px',
                            background: (isMonsterWarning || isFirecrackerWarning)
                                ? 'rgba(7, 24, 52, 0.55)'
                                : 'transparent',
                        }}
                    >
                        {isMonsterWarning ? (
                            <div className="flex items-center justify-center gap-4" style={{ width: '290px', height: '135px', padding: '4px 12px' }}>
                                <img src={monsterTutorialImageUrl} alt="Monster warning 1" style={{ width: '125px', height: '125px', objectFit: 'contain' }} />
                                <img src={monsterTutorialImageUrl2} alt="Monster warning 2" style={{ width: '125px', height: '125px', objectFit: 'contain' }} />
                            </div>
                        ) : isFirecrackerWarning ? (
                            <div className="flex items-center justify-center gap-4" style={{ width: '290px', height: '135px', padding: '4px 12px' }}>
                                <img src={firecrackerTutorialImageUrl} alt={t("Петарды")} style={{ width: '115px', height: '125px', objectFit: 'contain' }} />
                                <img src={tutorialEndImageUrl} alt="Tutorial end" style={{ width: '135px', height: '125px', objectFit: 'contain' }} />
                            </div>
                        ) : (
                            <div className="relative">
                            <img
                                src={
                                    isIntro
                                        ? introTutorialImageUrl
                                        : isTownHallBuilt
                                            ? townHallTutorialImageUrl
                                            : isHousePrompt
                                                ? houseTutorialImageUrl
                                                : isHouseBuilt
                                                    ? houseTutorialCompleteImageUrl
                                                    : isPondPrompt
                                                        ? lilyPondTutorialImageUrl
                                                        : lilyPondTutorialCompleteImageUrl
                                }
                                alt="Tutorial step"
                                style={
                                    isIntro
                                        ? {
                                            width: '290px',
                                            height: '135px',
                                            objectFit: 'cover',
                                            display: 'block',
                                        }
                                        : {
                                            height: '135px',
                                            width: 'auto',
                                            maxWidth: '240px',
                                            objectFit: 'contain',
                                            display: 'block',
                                        }
                                }
                            />
                            {language === 'en' && buildLabelPosition && (
                                <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-sm bg-[#47571d] text-center font-black leading-none text-white"
                                    style={{ ...buildLabelPosition, width: isIntro ? 74 : 40, fontSize: isIntro ? 13 : 8, paddingBlock: 1 }}>
                                    {t("Построить")}
                                </span>
                            )}
                            </div>
                        )}
                    </div>

                    {/* Tutorial Titles & Descriptions */}
                    {isIntro ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '19px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Найди свободное место, и кликни по нему чтобы построить дом!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '10px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Еще ты можешь искать клады, грабить, взрывать дома конкурентов, торговать на рынке и даже вступать в клан')}
                            </p>
                        </>
                    ) : isTownHallBuilt ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textTransform: 'uppercase', textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('«Главное здание» построено!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '10px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13.5px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('«Главное здание» нужно вам для управления городом.')}<br />{t('Чем выше его уровень, тем больше домов вы сможете построить')}
                            </p>
                        </>
                    ) : isHousePrompt ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Построй дом!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '10px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13.5px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Щелкни по пустому месту рядом с «Главным зданием», чтобы построить дом.')}<br />{t('Ведь рабочим нужно где-то жить!')}
                            </p>
                        </>
                    ) : isHouseBuilt ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Отлично! Дом построен!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '10px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Количество рабочих в вашем городе зависит от количества «домов».')}<br />{t('Рабочие нужны вам для строительства домов и работы на фабриках')}
                            </p>
                        </>
                    ) : isPondPrompt ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Ура! Мы можем начать зарабатывать монеты!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '10px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Нажмите на свободное место рядом с «Главным зданием»,')}<br />{t('чтобы построить «Пруд с лилиями»')}
                            </p>
                        </>
                    ) : isMonsterWarning ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Эй Друг! Хочу тебя предупредить!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '8px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Вокруг твоего города бродят монстры, они часто нападают на города. Будь осторожен!')}
                            </p>
                        </>
                    ) : isFirecrackerWarning ? (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Помни, у тебя есть петарды!')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '8px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12.5px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('С их помощью можно взрывать монстров и постройки. Мы дали тебе несколько петард на первое время!')}
                            </p>
                        </>
                    ) : (
                        <>
                            <p style={{ margin: 0, textAlign: 'center', color: '#38bdf8', fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: '20px', lineHeight: 1.2, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '560px' }}>
                                {t('Прекрасно! Построен Пруд с лилиями')}
                            </p>
                            <p style={{ margin: 0, marginTop: '5px', marginBottom: '8px', textAlign: 'center', color: '#e9edf5', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12.5px', lineHeight: 1.3, textShadow: '0 2px 6px rgba(0,0,0,0.7)', maxWidth: '540px' }}>
                                {t('Теперь для рабочих есть работа! Кликая по постройке, можно отправлять их на работу и получать за это монеты.')}
                            </p>
                        </>
                    )}

                    {/* Action Button */}
                    <button
                        onClick={handleActionClick}
                        style={{
                            background: 'linear-gradient(180deg, #4ade80 0%, #16a34a 100%)',
                            color: '#ffffff',
                            border: '2px solid #14532d',
                            borderRadius: '14px',
                            padding: '8px 34px',
                            marginTop: '2px',
                            fontFamily: 'Nunito, sans-serif',
                            fontWeight: 900,
                            fontSize: '17px',
                            boxShadow: '0 4px 14px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.4)',
                            textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 1px 0 #000',
                            WebkitTextStroke: '1px black',
                            paintOrder: 'stroke fill',
                        }}
                        className="hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    >
                        {actionButtonLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

const TabletMenuModalComponent: React.FC<TabletMenuModalProps> = ({
    isOpen,
    activeTabletTutorial,
    onClose,
    onCompleteTutorial,
    onCompleteTownHallTutorial,
    onOpenPoliceMorals,
    onOpenTopPlayers,
    onOpenRoyalElections,
    onOpenShop,
    onOpenMap,
    onTeleportToTownHall,
    onOpenInventory,
    onOpenDailyReward,
    hasDailyRewardAvailable,
    onOpenLuckyWheel,
    hasLuckyWheelAvailable,
    interfaceMode = 'medieval_plus',
}) => {
    const { language, t } = useMainMenuLanguage();
    if (!isOpen) return null;

    // Fast-loading procedural CSS tablet exclusively for the tutorial
    if (activeTabletTutorial) {
        return (
            <div className="game-menu-scrollbars absolute inset-0 bg-black/75 flex items-center justify-center z-50 p-3" onClick={onClose}>
                <ProceduralTutorialTablet
                    activeTabletTutorial={activeTabletTutorial}
                    onClose={onClose}
                    onCompleteTutorial={onCompleteTutorial}
                    onCompleteTownHallTutorial={onCompleteTownHallTutorial}
                />
            </div>
        );
    }

    // 1) Classic Tablet mode
    if (interfaceMode === 'tablet') {
        return (
            <div className="game-menu-scrollbars absolute inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
                <div className="relative flex items-center justify-center" onClick={(e) => e.stopPropagation()} style={{ width: 'min(660px, calc(100vw - 32px))', aspectRatio: '1256 / 897', maxHeight: 'calc(100vh - 32px)' }}>
                    <img src="/Gui/tablet_menu_bg.webp" alt="Tablet" className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t("Закрыть")}
                        className="absolute z-10 cursor-pointer"
                        style={{ right: '7.06%', top: '8.91%', transform: 'translate(50%, -50%)', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)', boxShadow: '0 0 12px 4px rgba(96,165,250,0.35)', border: '1px solid rgba(96,165,250,0.4)', color: 'rgba(200,225,255,0.9)', transition: 'all 0.2s ease' }}
                    >
                        <X className="w-4 h-4" />
                    </button>
                    <div className="relative z-[1] flex flex-col items-center justify-center" style={{ width: '88%', height: '84%', padding: '8px 24px' }}>
                        <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', padding: '7px 28px', boxShadow: '0 2px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)', marginBottom: '6px' }}>
                            <h2 style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: '20px', color: '#e0e8f0', letterSpacing: '1px', textShadow: '0 2px 8px rgba(0,0,0,0.5)', margin: 0 }}>{t("Меню (Основное)")}</h2>
                        </div>
                        <div className="flex justify-center gap-4 mb-3">
                            {[
                                { onClick: onOpenPoliceMorals, img: guiMenuPoliceMoralsImageUrl, label: t("Полиция нравов") },
                                { onClick: onOpenRoyalElections, img: guiMenuRoyalElectionsImageUrl, label: t("Королевские выборы") },
                                { onClick: onOpenTopPlayers, img: guiMenuTopImageUrl, label: t("Топ") },
                            ].map((item, i) => (
                                <button key={i} type="button" onClick={item.onClick} className="flex flex-col items-center cursor-pointer hover:scale-110 transition-transform" style={{ width: '116px' }}>
                                    <div style={{ width: '82px', height: '82px', background: 'rgba(0,0,0,0.3)', borderRadius: '16px', border: '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                                        <img src={item.img} alt={item.label} style={{ width: '66px', height: '66px', objectFit: 'contain' }} />
                                    </div>
                                    <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12px', color: '#d0d8e0', textShadow: '0 1px 4px rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.1 }}>{item.label}</span>
                                </button>
                            ))}
                        </div>
                        <div className="flex justify-center gap-4 mb-3">
                            <button type="button" onClick={onOpenLuckyWheel} className="flex flex-col items-center cursor-pointer hover:scale-110 transition-transform" style={{ width: '116px' }}>
                                <div style={{ width: '82px', height: '82px', background: 'rgba(0,0,0,0.3)', borderRadius: '16px', border: hasLuckyWheelAvailable ? '2px solid rgba(251,191,36,0.6)' : '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px', position: 'relative' }}>
                                    <img src={guiMenuWheelImageUrl} alt="Wheel" style={{ width: '66px', height: '66px', objectFit: 'contain' }} />
                                    {hasLuckyWheelAvailable && <div className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-red-600 to-amber-500 border border-white text-[9px] text-white font-black animate-pulse">{language === 'en' ? 'FREE' : 'БЕСПЛ.'}</div>}
                                </div>
                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12px', color: hasLuckyWheelAvailable ? '#fbbf24' : '#d0d8e0', textShadow: '0 1px 4px rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.1 }}>{t("Колесо Фортуны")}</span>
                            </button>
                            <button type="button" onClick={onOpenMap} className="flex flex-col items-center cursor-pointer hover:scale-110 transition-transform" style={{ width: '116px' }}>
                                <div style={{ width: '82px', height: '82px', background: 'rgba(0,0,0,0.3)', borderRadius: '16px', border: '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                                    <img src={guiMenuMapImageUrl} alt="Map" style={{ width: '66px', height: '66px', objectFit: 'contain' }} />
                                </div>
                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12px', color: '#d0d8e0', textShadow: '0 1px 4px rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.1 }}>{t("Карта")}</span>
                            </button>
                            <button type="button" onClick={onOpenDailyReward} className="flex flex-col items-center cursor-pointer hover:scale-110 transition-transform" style={{ width: '116px' }}>
                                <div style={{ width: '82px', height: '82px', background: 'rgba(0,0,0,0.3)', borderRadius: '16px', border: hasDailyRewardAvailable ? '2px solid rgba(251,191,36,0.6)' : '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px', position: 'relative' }}>
                                    <img src={guiMenuBonusImageUrl} alt="Bonus" style={{ width: '66px', height: '66px', objectFit: 'contain' }} />
                                    {hasDailyRewardAvailable && <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 border-2 border-white flex items-center justify-center text-[10px] text-white font-extrabold animate-pulse">!</div>}
                                </div>
                                <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12px', color: hasDailyRewardAvailable ? '#fbbf24' : '#d0d8e0', textShadow: '0 1px 4px rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.1 }}>{t("Бонус")}</span>
                            </button>
                        </div>
                        <div className="flex justify-center gap-4">
                            {[
                                { onClick: onOpenShop, img: guiMenuShopImageUrl, label: t("Магазин") },
                                { onClick: onOpenInventory, img: guiMenuInventoryImageUrl, label: t("Инвентарь") },
                                { onClick: onTeleportToTownHall, img: guiMenuTownImageUrl, label: t("Город") },
                            ].map((item, i) => (
                                <button key={i} type="button" onClick={item.onClick} className="flex flex-col items-center cursor-pointer hover:scale-110 transition-transform" style={{ width: '116px' }}>
                                    <div style={{ width: '82px', height: '82px', background: 'rgba(0,0,0,0.3)', borderRadius: '16px', border: '2px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                                        <img src={item.img} alt={item.label} style={{ width: '66px', height: '66px', objectFit: 'contain' }} />
                                    </div>
                                    <span style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '12px', color: '#d0d8e0', textShadow: '0 1px 4px rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.1 }}>{item.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // 2) Medieval Plus mode (new royal purple & gold menu from new menu(2))
    if (interfaceMode === 'medieval_plus') {
        const plusCards: Array<{
            id: string;
            img: string;
            label: string;
            onClick?: () => void;
            style: React.CSSProperties;
            isWheel?: boolean;
            isBonus?: boolean;
        }> = [
            { id: 'elections', img: '/Gui/GUI_Menu/new_menu_plus/elections.webp', label: t("Королевские выборы"), onClick: onOpenRoyalElections, style: { left: '8.06%', top: '30.99%', width: '12.54%', height: '56.25%' } },
            { id: 'town',      img: '/Gui/GUI_Menu/new_menu_plus/town.webp',      label: t("Город"),              onClick: onTeleportToTownHall, style: { left: '21.50%', top: '30.21%', width: '12.39%', height: '28.12%' } },
            { id: 'police',    img: '/Gui/GUI_Menu/new_menu_plus/police.webp',    label: t("Полиция нравов"),     onClick: onOpenPoliceMorals,   style: { left: '21.50%', top: '59.90%', width: '12.39%', height: '26.56%' } },
            { id: 'inventory', img: '/Gui/GUI_Menu/new_menu_plus/inventory.webp', label: t("Инвентарь"),          onClick: onOpenInventory,      style: { left: '36.58%', top: '30.73%', width: '25.98%', height: '27.60%' } },
            { id: 'map',       img: '/Gui/GUI_Menu/new_menu_plus/map.webp',       label: t("Карта"),              onClick: onOpenMap,            style: { left: '36.58%', top: '59.90%', width: '12.54%', height: '26.56%' } },
            { id: 'shop',      img: '/Gui/GUI_Menu/new_menu_plus/shop.webp',      label: t("Магазин"),            onClick: onOpenShop,           style: { left: '50.02%', top: '59.90%', width: '12.54%', height: '26.56%' } },
            { id: 'wheel',     img: '/Gui/GUI_Menu/new_menu_plus/wheel.webp',     label: t("Колесо Фортуны"),     onClick: onOpenLuckyWheel,     style: { left: '65.25%', top: '30.73%', width: '25.83%', height: '27.60%' }, isWheel: true },
            { id: 'bonus',     img: '/Gui/GUI_Menu/new_menu_plus/bonus_clean.webp', label: t("Бонус"),            onClick: onOpenDailyReward,    style: { left: '65.25%', top: '59.90%', width: '12.54%', height: '26.56%' }, isBonus: true },
            { id: 'top',       img: '/Gui/GUI_Menu/new_menu_plus/top.webp',       label: t("Топ"),                onClick: onOpenTopPlayers,     style: { left: '78.54%', top: '59.90%', width: '12.54%', height: '26.56%' } },
        ];
        return (
            <div className="game-menu-scrollbars absolute inset-0 bg-black/75 flex items-center justify-center z-50 p-2 sm:p-4" onClick={onClose}>
                <style>{`
                    @keyframes newMenuWheelSweep {
                        0% { transform: translateX(-130%) skewX(-20deg); }
                        55%, 100% { transform: translateX(210%) skewX(-20deg); }
                    }
                    @keyframes newMenuBonusBlink {
                        0%, 100% { transform: scale(1); filter: drop-shadow(0 0 6px rgba(251,191,36,0.75)); opacity: 1; }
                        50% { transform: scale(1.16); filter: drop-shadow(0 0 14px rgba(253,224,71,1)); opacity: 0.82; }
                    }
                `}</style>
                <div
                    className="relative flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        width: 'min(980px, calc(100vw - 16px))',
                        aspectRatio: '2679 / 1536',
                        maxHeight: 'calc(100vh - 16px)',
                    }}
                >
                    {/* Interior dark purple background with section headers */}
                    <img
                        src="/Gui/GUI_Menu/new_menu_plus/bg.webp"
                        alt=""
                        className="absolute inset-0 w-full h-full object-fill pointer-events-none z-0"
                    />

                    {/* Interactive card buttons */}
                    {plusCards.map((card) => (
                        <button
                            key={card.id}
                            type="button"
                            onClick={card.onClick}
                            aria-label={card.label}
                            title={card.label}
                            style={card.style}
                            className="group absolute z-10 cursor-pointer transition-transform duration-200 ease-out hover:scale-[1.045] active:scale-[0.97] hover:z-30 focus:outline-none"
                        >
                            {/* Back glow on hover/press */}
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -inset-1.5 rounded-xl bg-gradient-to-br from-purple-500/55 via-fuchsia-500/35 to-amber-400/55 blur-md opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-200"
                            />
                            <img
                                src={card.img}
                                alt={card.label}
                                className="relative z-10 w-full h-full object-fill pointer-events-none transition-all duration-200 group-hover:drop-shadow-[0_0_16px_rgba(192,132,252,0.75)]"
                            />

                            {/* Wheel of Fortune: juicy "Можно сыграть!" badge above the wheel */}
                            {card.isWheel && hasLuckyWheelAvailable && (
                                <div
                                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 overflow-hidden px-3 py-0.5 sm:px-4 sm:py-1 rounded-full border border-amber-200/90 bg-gradient-to-r from-amber-500 via-orange-500 to-fuchsia-600 shadow-[0_0_20px_rgba(251,191,36,0.9),0_0_8px_rgba(217,70,239,0.8)] animate-pulse"
                                    style={{ top: '-8%' }}
                                >
                                    <span
                                        aria-hidden="true"
                                        className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                                        style={{ animation: 'newMenuWheelSweep 2.4s ease-in-out infinite' }}
                                    />
                                    <span className="relative z-10 text-[9px] sm:text-xs font-black uppercase tracking-wider text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] whitespace-nowrap">
                                        {language === 'en' ? 'Play Free!' : 'Можно сыграть!'}
                                    </span>
                                </div>
                            )}

                            {/* Bonus: blinking golden (!) badge only when reward is unclaimed */}
                            {card.isBonus && hasDailyRewardAvailable && (
                                <img
                                    src="/Gui/GUI_Menu/new_menu_plus/bonus_badge.webp"
                                    alt="!"
                                    className="pointer-events-none absolute z-30 w-[22%] aspect-square object-contain"
                                    style={{
                                        right: '-5%',
                                        top: '-7%',
                                        animation: 'newMenuBonusBlink 1.3s ease-in-out infinite',
                                    }}
                                />
                            )}
                        </button>
                    ))}

                    {/* Outer ornate gold & amethyst frame overlay */}
                    <img
                        src="/Gui/GUI_Menu/new_menu_plus/frame.webp"
                        alt="Main Menu Frame"
                        className="absolute inset-0 w-full h-full object-fill pointer-events-none z-20 drop-shadow-[0_12px_36px_rgba(0,0,0,0.85)]"
                    />

                    {/* Close button aligned right over the drawn X in top-right frame corner */}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t("Закрыть")}
                        title={t("Закрыть")}
                        className="absolute z-40 -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-all hover:bg-amber-300/20 hover:shadow-[0_0_16px_rgba(251,191,36,0.75)] active:scale-90"
                        style={{ left: '91.10%', top: '13.14%', width: '3.2%', aspectRatio: '1 / 1' }}
                    />
                </div>
            </div>
        );
    }

    // 3) Medieval mode (ornate amethyst/gold frame + animated arcane energy background)
    return (
        <div className="game-menu-scrollbars absolute inset-0 bg-black/75 flex items-center justify-center z-50" onClick={onClose}>
            <style>{`
                @keyframes mainMenuTitleShimmer {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
            `}</style>
            <div className="relative flex items-center justify-center" onClick={(e) => e.stopPropagation()} style={{ width: 'min(700px, calc(100vw - 24px))', aspectRatio: '4 / 3', maxHeight: 'calc(100vh - 24px)' }}>
                {/* Purple magical runes fog background masked 1:1 to frame interior */}
                <img
                    src="/Gui/GUI_Menu/main_menu_bg_runes.webp?v=2"
                    alt=""
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none z-0"
                />

                {/* Ornate gold & amethyst frame overlay (above content so frame is always dominant) */}
                <img
                    src="/Gui/GUI_Menu/main_menu_frame.webp"
                    alt="Main Menu Frame"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none z-[10] drop-shadow-[0_12px_36px_rgba(0,0,0,0.8)]"
                />

                {/* Close button outside the top-right corner, touching the outer frame edge */}
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("Закрыть")}
                    title={t("Закрыть")}
                    className="absolute z-20 flex items-center justify-center rounded-full bg-slate-950/90 hover:bg-red-600/90 border border-amber-300/70 hover:border-red-400 text-amber-100 hover:text-white shadow-[0_0_14px_rgba(168,85,247,0.55)] transition-all cursor-pointer"
                    style={{ right: '0.6%', top: '0.6%', transform: 'translate(22%, -22%)', width: '34px', height: '34px' }}
                >
                    <X className="w-4 h-4" />
                </button>

                {/* Title shifted down 15px below the top crystal tip */}
                <div className="absolute left-1/2 -translate-x-1/2 z-[5]" style={{
                    top: 'calc(7.5% + 21px)',
                    background: 'linear-gradient(180deg, rgba(28, 12, 52, 0.92) 0%, rgba(15, 7, 30, 0.94) 100%)',
                    borderRadius: '9999px',
                    border: '1.5px solid rgba(217, 169, 98, 0.65)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    padding: '4px 24px',
                    boxShadow: '0 4px 18px rgba(0,0,0,0.6), inset 0 1px 0 rgba(253, 230, 138, 0.25)',
                }}>
                    <h2 style={{
                        fontFamily: 'Nunito, sans-serif',
                        fontWeight: 900,
                        fontSize: '19px',
                        letterSpacing: '0.8px',
                        margin: 0,
                        whiteSpace: 'nowrap',
                        backgroundImage: 'linear-gradient(90deg, #fde68a 0%, #f472b6 25%, #c084fc 50%, #38bdf8 75%, #fde68a 100%)',
                        backgroundSize: '220% auto',
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        color: 'transparent',
                        animation: 'mainMenuTitleShimmer 4.5s ease-in-out infinite',
                        filter: 'drop-shadow(0 2px 8px rgba(168,85,247,0.45))',
                    }}>{t("Основное меню")}</h2>
                </div>

                {/* Content overlay tightly fitted inside frame with large ornate emblems */}
                <div className="relative z-[3] flex flex-col items-center justify-center gap-1.5 sm:gap-2" style={{ width: '85%', height: '80%', paddingTop: '14px' }}>
                    {/* Top row: Police centered between Col 1 & 2, Top centered between Col 4 & 5 */}
                    <div className="grid grid-cols-10 gap-1 sm:gap-2 w-full items-start">
                        <button
                            onClick={onOpenPoliceMorals}
                            className="col-start-2 col-span-2 flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuPoliceMoralsImageUrl} alt="Police Morals" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight whitespace-nowrap">{t("Полиция нравов")}</span>
                        </button>
                        <button
                            onClick={onOpenTopPlayers}
                            className="col-start-8 col-span-2 flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuTopImageUrl} alt="Top Players" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight whitespace-nowrap">{t("Топ")}</span>
                        </button>
                    </div>

                    {/* Middle row: Wheel, Shop, Map, Inventory, Bonus */}
                    <div className="grid grid-cols-5 gap-1 sm:gap-2 w-full items-start">
                        <button
                            onClick={onOpenLuckyWheel}
                            className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform relative"
                        >
                            <div className="relative">
                                <img src={guiMenuWheelImageUrl} alt="Wheel of Fortune" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                                {hasLuckyWheelAvailable && (
                                    <div className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-red-600 to-amber-500 border border-white flex items-center justify-center text-[9px] text-white font-black animate-pulse shadow-md">
                                        {language === 'en' ? 'FREE' : 'БЕСПЛ.'}
                                    </div>
                                )}
                            </div>
                            <span className={`-mt-1 px-2 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold shadow-md text-center leading-tight ${hasLuckyWheelAvailable ? 'text-amber-300' : 'text-amber-100'}`}>{t("Колесо Фортуны")}</span>
                        </button>
                        <button
                            onClick={onOpenShop}
                            className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuShopImageUrl} alt="Shop" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight">{t("Магазин")}</span>
                        </button>
                        <button
                            onClick={onOpenMap}
                            className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuMapImageUrl} alt="Map" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight">{t("Карта")}</span>
                        </button>
                        <button
                            onClick={onOpenInventory}
                            className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuInventoryImageUrl} alt="Inventory" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight">{t("Инвентарь")}</span>
                        </button>
                        <button
                            onClick={onOpenDailyReward}
                            className="flex flex-col items-center cursor-pointer hover:scale-105 transition-transform relative"
                        >
                            <div className="relative">
                                <img src={guiMenuBonusImageUrl} alt="Daily Reward" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                                {hasDailyRewardAvailable && (
                                    <div className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-red-500 border-2 border-white flex items-center justify-center text-[10px] text-white font-extrabold animate-pulse shadow-md">
                                        !
                                    </div>
                                )}
                            </div>
                            <span className={`-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold shadow-md text-center leading-tight ${hasDailyRewardAvailable ? 'text-amber-300' : 'text-amber-100'}`}>{t("Бонус")}</span>
                        </button>
                    </div>

                    {/* Bottom row: Royal Elections centered between Col 1 & 2, My City centered between Col 4 & 5 */}
                    <div className="grid grid-cols-10 gap-1 sm:gap-2 w-full items-start">
                        <button
                            onClick={onOpenRoyalElections}
                            className="col-start-2 col-span-2 flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuRoyalElectionsImageUrl} alt="Royal Elections" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight">{t("Королевские выборы")}</span>
                        </button>
                        <button
                            onClick={onTeleportToTownHall}
                            className="col-start-8 col-span-2 flex flex-col items-center cursor-pointer hover:scale-105 transition-transform"
                        >
                            <img src={guiMenuTownImageUrl} alt="My City" className="w-[74px] h-[74px] sm:w-[90px] sm:h-[90px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]" />
                            <span className="-mt-1 px-2.5 py-0.5 rounded-full bg-[#190a2e]/90 border border-amber-400/50 text-[10px] sm:text-[11px] font-bold text-amber-100 shadow-md text-center leading-tight whitespace-nowrap">{t("Город")}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const TabletMenuModal = React.memo(TabletMenuModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    return (
        prev.isOpen === next.isOpen &&
        prev.activeTabletTutorial === next.activeTabletTutorial &&
        prev.hasDailyRewardAvailable === next.hasDailyRewardAvailable &&
        prev.hasLuckyWheelAvailable === next.hasLuckyWheelAvailable &&
        prev.interfaceMode === next.interfaceMode
    );
});