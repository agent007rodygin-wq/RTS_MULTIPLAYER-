import { profileTranslator } from './profile/profileLanguage';
import { LanguageSelector, type GameLanguage } from './LanguageSelector';
import type {
    GraphicsSettings,
    GraphicsQualityPreset,
    GraphicsBooleanSettingKey,
    MapTimersMode,
    RenderScaleValue,
} from '../../game/settings/graphicsSettings';
import { chatSoundLabels, type ChatSoundChannel, type ChatSoundPreferences } from '../../game/chat/chatSoundPreferences';
import {
    HOTKEY_ACTION_META,
    eventToHotkeyKey,
    type HotkeyActionId,
    type HotkeyBindings,
} from '../../game/settings/hotkeys';
import {
    getNotificationSoundLabel,
    NOTIFICATION_SOUND_CATALOG,
    NOTIFICATION_SOUND_DEFAULT,
    NOTIFICATION_SOUND_EVENT_KEYS,
    NOTIFICATION_SOUND_EVENT_LABELS,
    NOTIFICATION_SOUND_NONE,
} from '../../game/chat/notificationSoundSettings.js';
import React from 'react';
import { pb } from '../../pocketbase';
import { ChatDraftInput, type ChatDraftStore } from './ChatDraftInput';
import type { Clan, PlacedBuilding, HistoryEntry, PrivateMessage, Friend } from '../../../types';
import {
    CloseIcon,
    UserIcon,
    LettersIcon
} from '../../../components/IconComponents';
import {
    Bell,
    Check,
    ChevronLeft,
    ChevronRight,
    Pause,
    Play,
    SkipBack,
    SkipForward,
    LogOut,
    RefreshCw,
    Volume2,
    VolumeX
} from 'lucide-react';
import { ClanTab, type ClanSettingsState } from './profile/ClanTab';
import { AchievementsView } from './AchievementsView';
import { AdminTab } from './AdminTab';
import { ModalAppearanceSettings } from './profile/ModalAppearanceSettings';

import { historyCategories, historyCategory } from '../../game/history/historyFilters.js';

export type ProfileTab = 'info' | 'clan' | 'history' | 'friends' | 'mail' | 'private' | 'settings' | 'admin' | 'police_elections' | 'achievements';

export interface ProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    activeProfileTab: ProfileTab;
    setActiveProfileTab: (tab: ProfileTab) => void;
    playerJoinNumber?: number | null;
    // Achievements tab props
    completedAchievements?: string[];
    claimedAchievements?: string[];
    selectedTitle?: string | null;
    achievementStats?: any;
    achievementPercentages?: Record<string, number>;
    onClaimAchievementReward?: (tierId: string, rubies: number) => void;
    onClaimAllAchievementRewards?: () => void;
    claimableAchievementIds?: string[];
    isClaimingAchievements?: boolean;
    onSelectTitle?: (title: string | null) => void;
    // Info tab props
    playerAvatar: string | null;
    profileNameDraftStore: ChatDraftStore;
    setTempPlayerName: (name: string) => void;
    onAvatarChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onNameChange: () => void;
    playerGender: 'male' | 'female';
    onGenderSelect: (gender: 'male' | 'female') => void;
    playerBuildingsCount: number;
    maxBuildings: number;
    baseBuildingPermits: number;
    extraBuildingPermits: number;
    isAdmin: boolean;
    playerName: string;
    onResetMap: () => void;
    // Clan tab props
    isInClan: boolean;
    currentClan: Clan | null;
    playerClanId: number | null;
    pendingClanInvite?: {
        clanId: number;
        clanName: string;
        inviterId: string;
        inviterName: string;
        createdAt: number;
    } | null;
    onAcceptClanInvite?: () => void | Promise<void>;
    onDeclineClanInvite?: () => void;
    clanMembers: any[];
    clanMembersLoading: boolean;
    clanMembersError: string | null;
    placedBuildings: PlacedBuilding[];
    user: any;
    allUsers: Record<string, any>;
    hasClanCastle: boolean;
    recommendedClans: Clan[];
    openClanCatalog: Clan[];
    browseOpenClans: Clan[];
    isClanDirectoryLoading: boolean;
    onJoinClan: (clanId: number) => void;
    onConfirmLeaveClan: () => void;
    onCreateClan: (name: string, desc: string, avatar: string | null) => Promise<boolean | void>;
    onSaveClanSettings: (settings: ClanSettingsState, newAvatar: string | null, coverUrl?: string) => Promise<boolean>;
    onUpdateClanDescription: (desc: string) => void;
    onAddClanSlot: () => Promise<void>;
    onSetClanRank: (memberUid: string, rank: number) => Promise<void>;
    onLoadClanSettingsDoc?: (clanId: string | number) => Promise<Partial<ClanSettingsState> | null>;
    // History tab props
    historyLoadState: 'loading' | 'ready' | 'empty' | 'error';
    playerHistory: HistoryEntry[];
    onLoadHistoryDay: (day: string, through?: string) => Promise<HistoryEntry[]>;
    historyClearing: boolean;
    onClearHistory: () => void;
    onTeleportToCoords?: (x: number, y: number) => void;
    // Friends tab props
    friends: Friend[];
    isUserOnline: (name: string) => boolean;
    getUserLevel: (name: string) => number;
    getUserGlory: (name: string) => number;
    onRemoveFriend: (name: string) => void;
    onSelectChatUser: (name: string, uid: string, e: React.MouseEvent) => void;
    // Mail and Private tabs props
    privateHistoryReady?: boolean;
    mailChats?: { otherUserId: string; lastMessage: PrivateMessage; unreadCount: number }[];
    privateChats: { otherUserId: string; lastMessage: PrivateMessage; unreadCount: number }[];
    onOpenChat: (otherUserId: string, chatId: string, isAnon: boolean, initialMode?: 'mail' | 'private') => void;
    // Settings tab props
    musicEnabled: boolean;
    setMusicEnabled: (enabled: boolean) => void;
    musicVolume: number;
    setMusicVolume: (vol: number) => void;
    currentTrackIndex: number;
    setCurrentTrackIndex: (idx: number | ((prev: number) => number)) => void;
    musicTracksCount: number;
    language: GameLanguage;
    onLanguageChange: (language: GameLanguage) => void;
    gameSoundsVolume: number;
    setGameSoundsVolume: (vol: number) => void;
    chatSoundPreferences: ChatSoundPreferences;
    onToggleChatSound: (channel: ChatSoundChannel, enabled: boolean) => void;
    notificationSoundSelections: Record<string, string>;
    onSelectNotificationSound: (channel: string, soundId: string) => void;
    onPreviewNotificationSound: (soundId: string) => void;
    showZoneDebugButton: boolean;
    setShowZoneDebugButton: (show: boolean) => void;
    chatFontSize?: 'small' | 'normal' | 'large' | 'xlarge';
    onSetChatFontSize?: (size: 'small' | 'normal' | 'large' | 'xlarge') => void;
    interfacePreset?: 'tablet' | 'medieval' | 'medieval_plus';
    onInterfacePresetChange?: (preset: 'tablet' | 'medieval' | 'medieval_plus') => void;
    chatGuiStyle?: 'old' | 'medieval';
    onChatGuiStyleChange?: (style: 'old' | 'medieval') => void;
    menuButtonStyle?: 'old' | 'new';
    onMenuButtonStyleChange?: (style: 'old' | 'new') => void;
    resourceTextureQuality?: 'low' | 'high';
    onResourceTextureQualityChange?: (quality: 'low' | 'high') => void;
    snowVisible: boolean;
    onSnowVisibleChange: (enabled: boolean) => void;
    residentsVisible: boolean;
    onResidentsVisibleChange: (enabled: boolean) => void;
    trafficVisible: boolean;
    onTrafficVisibleChange: (enabled: boolean) => void;
    graphicsSettings?: GraphicsSettings;
    onGraphicsPresetChange?: (preset: Exclude<GraphicsQualityPreset, 'custom'>) => void;
    onGraphicsSettingToggle?: (key: GraphicsBooleanSettingKey, enabled: boolean) => void;
    onMapTimersModeChange?: (mode: MapTimersMode) => void;
    onRenderScaleChange?: (scale: RenderScaleValue) => void;
    perfOverlayEnabled?: boolean;
    onPerfOverlayToggle?: (enabled: boolean) => void;
    solidHudControls: boolean;
    onSolidHudControlsChange: (enabled: boolean) => void;
    separateMonsters: boolean;
    onSeparateMonstersChange: (enabled: boolean) => void;
    theftNoticesEnabled: boolean;
    onTheftNoticesChange: (enabled: boolean) => void;
    ownBombNoticesEnabled: boolean;
    onOwnBombNoticesChange: (enabled: boolean) => void;
    muteBuildingDamage: boolean;
    onMuteBuildingDamage: (muted: boolean) => void;
    hasBrushHarvestResearch?: boolean;
    showBrushHarvestButton?: boolean;
    onShowBrushHarvestButtonChange?: (visible: boolean) => void;
    showTownButton?: boolean;
    onShowTownButtonChange?: (visible: boolean) => void;
    hotkeys?: HotkeyBindings;
    onHotkeyChange?: (actionId: HotkeyActionId, newKey: string) => void;
    onResetHotkeys?: () => void;
    onLogout: () => void;
    // Police Elections tab props
    policeBadgeImageUrl: string;
    sheriffId: string | null;
    sheriffName: string | null;
    deputies: string[];
    policeElectionEndTime: number;
    firstElectionCompleted: boolean;
    policeCandidates: Record<string, { votes: number; bank: number }>;
    kingId: string | null;
    queenId: string | null;
    policeSearchTerm: string;
    setPoliceSearchTerm: (term: string) => void;
    onOpenPoliceVotingModal: (candidateUid: string) => void;
    onBecomePoliceCandidate: () => void;
    onAddDeputy: (uid: string) => void;
    onRemoveDeputy: (uid: string) => void;
    onRoyalPardon?: () => void;
    onClaimPoliceStipend?: () => Promise<boolean>;
}

export const FONT_SIZE_PX_MAP: Record<string, string> = {
    small: '12px',
    normal: '14px',
    large: '16px',
    xlarge: '18px',
};

const ProfileModalComponent: React.FC<ProfileModalProps> = ({
    isOpen,
    onClose,
    activeProfileTab,
    setActiveProfileTab,
    playerJoinNumber,
    // Achievements tab props
    completedAchievements = [],
    claimedAchievements = [],
    selectedTitle = null,
    achievementStats = {},
    achievementPercentages = {},
    onClaimAchievementReward,
    onClaimAllAchievementRewards,
    claimableAchievementIds,
    isClaimingAchievements,
    onSelectTitle,
    // Info tab props
    playerAvatar,
    profileNameDraftStore,
    setTempPlayerName,
    onAvatarChange,
    onNameChange,
    playerGender,
    onGenderSelect,
    playerBuildingsCount,
    maxBuildings,
    baseBuildingPermits,
    extraBuildingPermits,
    isAdmin,
    playerName,
    onResetMap,
    // Clan tab props
    isInClan,
    currentClan,
    playerClanId,
    pendingClanInvite = null,
    onAcceptClanInvite,
    onDeclineClanInvite,
    clanMembers,
    clanMembersLoading,
    clanMembersError,
    placedBuildings,
    user,
    allUsers,
    hasClanCastle,
    recommendedClans,
    openClanCatalog,
    browseOpenClans,
    isClanDirectoryLoading,
    onJoinClan,
    onConfirmLeaveClan,
    onCreateClan,
    onSaveClanSettings,
    onUpdateClanDescription,
    onAddClanSlot,
    onSetClanRank,
    onLoadClanSettingsDoc,
    // History tab props
    historyLoadState,
    playerHistory,
    onLoadHistoryDay,
    historyClearing,
    onClearHistory,
    onTeleportToCoords,
    // Friends tab props
    friends,
    isUserOnline,
    getUserLevel,
    getUserGlory,
    onRemoveFriend,
    onSelectChatUser,
    // Mail and Private tabs props
    mailChats,
    privateHistoryReady = true,
    privateChats,
    onOpenChat,
    // Settings tab props
    musicEnabled,
    setMusicEnabled,
    musicVolume,
    setMusicVolume,
    currentTrackIndex,
    setCurrentTrackIndex,
    musicTracksCount,
    language,
    onLanguageChange,
    gameSoundsVolume,
    setGameSoundsVolume,
    chatSoundPreferences,
    onToggleChatSound,
    notificationSoundSelections,
    onSelectNotificationSound,
    onPreviewNotificationSound,
    showZoneDebugButton,
    setShowZoneDebugButton,
    chatFontSize = 'normal',
    onSetChatFontSize,
    interfacePreset = 'medieval_plus',
    onInterfacePresetChange,
    chatGuiStyle = 'medieval',
    onChatGuiStyleChange,
    menuButtonStyle = 'new',
    onMenuButtonStyleChange,
    resourceTextureQuality = 'high',
    onResourceTextureQualityChange,
    snowVisible,
    onSnowVisibleChange,
    residentsVisible,
    onResidentsVisibleChange,
    trafficVisible,
    onTrafficVisibleChange,
    graphicsSettings,
    onGraphicsPresetChange,
    onGraphicsSettingToggle,
    onMapTimersModeChange,
    onRenderScaleChange,
    perfOverlayEnabled,
    onPerfOverlayToggle,
    solidHudControls,
    onSolidHudControlsChange,
    separateMonsters,
    onSeparateMonstersChange,
    theftNoticesEnabled,
    onTheftNoticesChange,
    ownBombNoticesEnabled,
    onOwnBombNoticesChange,
    muteBuildingDamage,
    onMuteBuildingDamage,
    hasBrushHarvestResearch = false,
    showBrushHarvestButton = true,
    onShowBrushHarvestButtonChange,
    showTownButton = true,
    onShowTownButtonChange,
    hotkeys,
    onHotkeyChange,
    onResetHotkeys,
    onLogout,
    // Police Elections tab props
    policeBadgeImageUrl,
    sheriffId,
    sheriffName,
    deputies,
    policeElectionEndTime,
    firstElectionCompleted,
    policeCandidates,
    kingId,
    queenId,
    policeSearchTerm,
    setPoliceSearchTerm,
    onOpenPoliceVotingModal,
    onBecomePoliceCandidate,
    onAddDeputy,
    onRemoveDeputy,
    onRoyalPardon,
    onClaimPoliceStipend
}) => {
    const [historyDay, setHistoryDay] = React.useState('');
    const [historyThrough, setHistoryThrough] = React.useState('');
    const [historySearch, setHistorySearch] = React.useState('');
    const [historyRefresh, setHistoryRefresh] = React.useState(0);
    const [historyVisibleCount, setHistoryVisibleCount] = React.useState(100);
    const [historyFilter, setHistoryFilter] = React.useState('all');
    React.useEffect(() => setHistoryVisibleCount(100), [historyDay, historyThrough, historySearch, historyFilter]);
    const [dayResult, setDayResult] = React.useState<{ day: string; through: string; entries: HistoryEntry[]; failed?: boolean } | null>(null);
    const [activeRingtoneEventKey, setActiveRingtoneEventKey] = React.useState<string | null>(null);
    const [showInviteFriendsModal, setShowInviteFriendsModal] = React.useState(false);
    const [referralsLoading, setReferralsLoading] = React.useState(false);
    const [referralsList, setReferralsList] = React.useState<Array<{
        id: string;
        name: string;
        level: number;
        tutorialCompleted: boolean;
        referralRewardGranted: boolean;
        created: string;
    }>>([]);
    const [referralsCount, setReferralsCount] = React.useState(0);
    const [inviteLinkCopied, setInviteLinkCopied] = React.useState(false);
    const [policeStipendOnlineSec, setPoliceStipendOnlineSec] = React.useState(0);
    const [claimingPoliceStipend, setClaimingPoliceStipend] = React.useState(false);

    React.useEffect(() => {
        if (!isOpen || activeProfileTab !== 'police_elections' || !user?.uid) return;
        const readSec = () => {
            try {
                const val = Number(localStorage.getItem(`basingse_police_stipend_sec:${user.uid}`) || 0);
                setPoliceStipendOnlineSec(Number.isFinite(val) && val >= 0 ? val : 0);
            } catch {
                setPoliceStipendOnlineSec(0);
            }
        };
        readSec();
        const id = window.setInterval(readSec, 1000);
        return () => window.clearInterval(id);
    }, [isOpen, activeProfileTab, user?.uid]);

    React.useEffect(() => {
        if (!isOpen || !user?.uid) return;
        let cancelled = false;
        setReferralsLoading(true);
        fetch(`${pb.baseUrl || 'http://127.0.0.1:8090'}/api/basingse/my-referrals`, {
            headers: {
                ...(pb.authStore.token ? { Authorization: `Bearer ${pb.authStore.token}` } : {})
            }
        })
            .then(res => res.json())
            .then(data => {
                if (cancelled || !data?.success) return;
                const list = Array.isArray(data.referrals) ? data.referrals : [];
                setReferralsList(list);
                setReferralsCount(typeof data.count === 'number' ? data.count : list.length);
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setReferralsLoading(false);
            });
        return () => { cancelled = true; };
    }, [isOpen, user?.uid, showInviteFriendsModal]);

    React.useEffect(() => {
        if (!isOpen || activeProfileTab !== 'settings') {
            setActiveRingtoneEventKey(null);
        }
        if (!isOpen) {
            setShowInviteFriendsModal(false);
        }
    }, [isOpen, activeProfileTab]);
    React.useEffect(() => {
        setHistoryDay('');
        setHistoryThrough('');
        setHistorySearch('');
        setHistoryFilter('all');
        setDayResult(null);
    }, [user?.uid]);
    React.useEffect(() => {
        if (!isOpen || activeProfileTab !== 'history' || !historyDay || !historyThrough || historyDay > historyThrough || historyClearing) return;
        let active = true;
        setDayResult(null);
        onLoadHistoryDay(historyDay, historyThrough).then(
            entries => { if (active) setDayResult({ day: historyDay, through: historyThrough, entries }); },
            () => { if (active) setDayResult({ day: historyDay, through: historyThrough, entries: [], failed: true }); },
        );
        return () => { active = false; };
    }, [activeProfileTab, historyClearing, historyDay, historyThrough, historyRefresh, isOpen, onLoadHistoryDay]);
    if (!isOpen) return null;
    const t = profileTranslator(language);
    const selectedDay = dayResult?.day === historyDay && dayResult?.through === historyThrough ? dayResult : null;
    const historyEntries = historyDay ? selectedDay?.entries || [] : playerHistory;
    const invalidHistoryRange = Boolean(historyDay && historyThrough && historyDay > historyThrough);
    const displayedHistory = historyEntries.filter(entry =>
        (historyFilter === 'all' || historyCategory(entry) === historyFilter) &&
        entry.message.toLocaleLowerCase().includes(historySearch.trim().toLocaleLowerCase()));


    const isKingOrQueen = kingId === user?.uid || queenId === user?.uid;
    const activeChatFontSize = FONT_SIZE_PX_MAP[chatFontSize || 'normal'] || '14px';

    return (
        <div data-modal-appearance="profile" className="absolute inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
            <div
                className="relative flex flex-col game-menu-scrollbars"
                onClick={(e) => e.stopPropagation()}
                style={{
                    backgroundImage: 'url(/Gui/build_menu_bg.webp)',
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    width: 'min(var(--ui-modal-width), calc(100vw - 20px))',
                    height: 'min(var(--ui-modal-height), calc(100vh - 12px))',
                    padding: 'var(--ui-modal-padding-top) var(--ui-modal-padding-right) var(--ui-modal-padding-bottom) var(--ui-modal-padding-left)',
                    overflow: 'hidden'
                }}
            >
                {/* Close button aligned with background texture X */}
                <button
                    onClick={onClose}
                    className="absolute z-10 cursor-pointer profile-modal-close-btn"
                    style={{
                        right: '6.8%',
                        top: '8.8%',
                        transform: 'translate(50%, -50%)',
                        width: '36px',
                        height: '36px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '50%',
                        background: 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)',
                        boxShadow: '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)',
                        border: '1px solid rgba(96,165,250,0.4)',
                        color: 'rgba(200,225,255,0.9)',
                        transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={e => {
                        e.currentTarget.style.boxShadow = '0 0 18px 6px rgba(96,165,250,0.55), 0 0 36px 12px rgba(96,165,250,0.25), inset 0 0 12px rgba(150,200,255,0.35)';
                        e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.4) 0%, rgba(60,130,220,0.2) 60%, transparent 100%)';
                        e.currentTarget.style.color = '#fff';
                    }}
                    onMouseLeave={e => {
                        e.currentTarget.style.boxShadow = '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)';
                        e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)';
                        e.currentTarget.style.color = 'rgba(200,225,255,0.9)';
                    }}
                />

                {/* Title centered */}
                <div className="flex items-center justify-center relative profile-modal-header" style={{ padding: '0 8px', marginTop: '10px', marginBottom: '4px' }}>
                    <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', padding: '7px 28px', boxShadow: '0 2px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
                        <h2 style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: '15px', color: '#e0e8f0', letterSpacing: '1px', textShadow: '0 2px 8px rgba(0,0,0,0.5)', margin: 0 }}>

                            {t("Личный кабинет")}
                        </h2>
                    </div>
                </div>

                {/* Navigation Tabs */}
                {(() => {
                    const effectiveMailChats = mailChats || privateChats.filter(chat => !chat.lastMessage.messageType || chat.lastMessage.messageType === 'mail');
                    const effectivePrivateChats = privateChats;
                    const unreadMailCount = effectiveMailChats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
                    const unreadPrivateCount = effectivePrivateChats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

                    return (
                        <div className="flex space-x-1 mb-4 overflow-x-auto pb-2 profile-tabs-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', WebkitOverflowScrolling: 'touch' }}>
                            {[
                                { id: 'info', label: t("Информация") },
                                { id: 'clan', label: t("Клан") },
                                { id: 'history', label: t("История") },
                                { id: 'friends', label: t("Друзья") },
                                { id: 'mail', label: unreadMailCount > 0 ? t("Письма ({0})", unreadMailCount) : t("Письма") },
                                { id: 'private', label: unreadPrivateCount > 0 ? t("Приватные ({0})", unreadPrivateCount) : t("Приватные") },
                                ...(isAdmin ? [{ id: 'admin', label: t("Админ") }] : []),
                                { id: 'police_elections', label: t("Выборы в полиции") },
                                { id: 'achievements', label: t("Очивки") },
                                { id: 'settings', label: t("Настройки") }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    data-tab={tab.id}
                                    onClick={() => setActiveProfileTab(tab.id as ProfileTab)}
                                    className="transition-colors whitespace-nowrap profile-tab-btn"
                                    style={{
                                        padding: '7px 14px',
                                        borderRadius: '8px',
                                        fontSize: '12px',
                                        fontFamily: 'Nunito, sans-serif',
                                        fontWeight: activeProfileTab === tab.id ? 800 : 600,
                                        background: activeProfileTab === tab.id ? 'rgba(59, 130, 246, 0.7)' : 'rgba(255,255,255,0.05)',
                                        color: activeProfileTab === tab.id ? '#fff' : 'rgba(200,210,220,0.8)',
                                        border: activeProfileTab === tab.id ? '1px solid rgba(96,165,250,0.5)' : '1px solid transparent',
                                    }}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    );
                })()}

                {/* Tab Content */}
                <div className={`build-menu-scroll profile-content-scroll ${activeProfileTab === "clan" ? "profile-clan-scroll" : ""}`} style={{ flex: 1, overflowY: 'auto', padding: '8px', minHeight: 0, WebkitOverflowScrolling: 'touch' }}>
                    {activeProfileTab === 'info' && (() => {
                        const effectiveStaticId = playerJoinNumber || achievementStats?.joinNumber || (user?.uid && allUsers?.[user.uid]?.joinNumber) || 1;
                        return (
                        <div className="flex flex-col items-center max-w-md mx-auto relative w-full">
                            {/* Passport / Static ID at top-right under the Achievements tab */}
                            <div className="w-full flex justify-end items-center mb-2 -mt-1 pr-1">
                                <div
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border shadow-sm select-none"
                                    style={{
                                        background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.75) 0%, rgba(15, 23, 42, 0.9) 100%)',
                                        borderColor: 'rgba(250, 204, 21, 0.4)',
                                        backdropFilter: 'blur(8px)',
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)'
                                    }}
                                    title={t("Паспорт жителя (статик: #{0})", effectiveStaticId)}
                                >
                                    <span className="text-[13px]">🪪</span>
                                    <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 600, fontFamily: 'Nunito, sans-serif' }}>{t("Паспорт:")}</span>
                                    <span style={{ fontSize: '13px', color: '#facc15', fontWeight: 800, fontFamily: 'monospace', letterSpacing: '0.5px' }}>
                                        #{effectiveStaticId}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-col items-center mb-4">
                                <div className="relative">
                                    <input type="file" id="avatarUpload" className="hidden" accept="image/*,.gif,.webp" onChange={onAvatarChange} />
                                    <label htmlFor="avatarUpload" className="cursor-pointer group">
                                        <div className="w-24 h-24 rounded-full bg-gray-700 flex items-center justify-center border-2 border-gray-600 overflow-hidden group-hover:border-blue-500 transition-all">
                                            {playerAvatar ? (
                                                <img src={playerAvatar} alt="Player Avatar" className="w-full h-full object-cover" />
                                            ) : (
                                                <UserIcon className="w-16 h-16 text-gray-500" />
                                            )}
                                        </div>
                                        <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                            <span className="text-white text-xs font-bold">{t("Сменить")}</span>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            <div className="mb-5 w-full flex justify-center">
                                <button
                                    type="button"
                                    onClick={() => setShowInviteFriendsModal(true)}
                                    className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border border-amber-400/45 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 text-amber-200 font-bold text-sm shadow-sm transition-all cursor-pointer"
                                >
                                    <span>🤝 {t("Пригласить друга")}</span>
                                    <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-amber-500/30 border border-amber-400/50 text-amber-100 text-xs font-extrabold font-mono">
                                        {referralsCount}
                                    </span>
                                </button>
                            </div>

                            <div className="mb-6 w-full">
                                <label className="block text-sm font-medium text-gray-300 mb-2">{t("Сменить имя (стоимость: 500 золота)")}</label>
                                <p className="mb-2 text-xs text-gray-400">{t("Меняется только ник. Для входа используй прежний email и пароль — создавать новый аккаунт не нужно.")}</p>
                                <div className="flex space-x-2">
                                    <ChatDraftInput
                                        draftStore={profileNameDraftStore}
                                        type="text"
                                        className="flex-grow bg-gray-900 border border-gray-700 rounded-md py-2 px-3 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                    <button onClick={onNameChange} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-semibold transition-colors disabled:bg-blue-800 disabled:cursor-not-allowed">

                                        {t("Сменить")}
                                    </button>
                                </div>
                            </div>

                            <div className="mb-6 w-full">
                                <label className="block text-sm font-medium text-gray-300 mb-2">{t("Пол")}</label>
                                {isKingOrQueen ? (
                                    <p className="text-yellow-400 text-sm">{t("Вы не можете изменить пол, пока являетесь королем или королевой!")}</p>
                                ) : (
                                    <div className="flex space-x-4">
                                        <button
                                            onClick={() => onGenderSelect('male')}
                                            className={`flex-1 py-2 px-4 rounded-md font-semibold transition-all flex items-center justify-center space-x-2 ${playerGender === 'male' ? 'bg-blue-600 text-white ring-2 ring-blue-300' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                                        >
                                            <span>{t("Парень")}</span>
                                        </button>
                                        <button
                                            onClick={() => onGenderSelect('female')}
                                            className={`flex-1 py-2 px-4 rounded-md font-semibold transition-all flex items-center justify-center space-x-2 ${playerGender === 'female' ? 'bg-pink-600 text-white ring-2 ring-pink-300' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                                        >
                                            <span>{t("Девушка")}</span>
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="text-center text-gray-400 bg-gray-900/50 p-3 rounded-lg w-full">
                                <p className="font-bold text-lg">{t("Лимит зданий")}</p>
                                <p className="text-2xl">{playerBuildingsCount} / {maxBuildings}</p>
                                <p className="text-xs text-gray-400 mt-1">base: {baseBuildingPermits} + bonus: {extraBuildingPermits} = {maxBuildings}</p>
                            </div>

                            {queenId === user?.uid && onRoyalPardon && (
                                <div className="mb-6 w-full bg-yellow-900/30 border border-yellow-500/40 rounded-lg p-3">
                                    <p className="font-bold text-yellow-300 text-sm mb-1">{t("👑 Королевская привилегия")}</p>
                                    <p className="text-xs text-yellow-200/80 mb-2">{t("Один раз в день вы можете помиловать свой бан.")}</p>
                                    <button
                                        onClick={onRoyalPardon}
                                        className="w-full py-2 px-3 bg-gradient-to-r from-yellow-600 to-amber-700 hover:from-yellow-500 hover:to-amber-600 text-white rounded-md font-bold text-sm transition-all"
                                    >

                                        {t("Помиловать бан")}
                                    </button>
                                </div>
                            )}

                            <div className="mt-8 pt-6 border-t border-gray-700 w-full flex flex-col space-y-3">
                                {user && (
                                    <>
                                        {isAdmin && (
                                            <button
                                                onClick={onResetMap}
                                                className="w-full py-3 mt-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold flex items-center justify-center space-x-2 transition-all shadow-lg shadow-red-900/20"
                                            >
                                                <RefreshCw className="w-5 h-5" />
                                                <span>{t("Сбросить карту")}</span>
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                        );
                    })()}

                    {activeProfileTab === 'clan' && (
                        <ClanTab
                            language={language}
                            isInClan={isInClan}
                            currentClan={currentClan}
                            playerClanId={playerClanId}
                            clanMembers={clanMembers}
                            clanMembersLoading={clanMembersLoading}
                            clanMembersError={clanMembersError}
                            placedBuildings={placedBuildings}
                            user={user}
                            allUsers={allUsers}
                            hasClanCastle={hasClanCastle}
                            recommendedClans={recommendedClans}
                            openClanCatalog={openClanCatalog}
                            browseOpenClans={browseOpenClans}
                            isClanDirectoryLoading={isClanDirectoryLoading}
                            onJoinClan={onJoinClan}
                            onConfirmLeaveClan={onConfirmLeaveClan}
                            onCreateClan={onCreateClan}
                            onSaveClanSettings={onSaveClanSettings}
                            onUpdateClanDescription={onUpdateClanDescription}
                            onAddClanSlot={onAddClanSlot}
                            onSetClanRank={onSetClanRank}
                            playerAvatar={playerAvatar}
                            onLoadClanSettingsDoc={onLoadClanSettingsDoc}
                            pendingClanInvite={pendingClanInvite}
                            onAcceptClanInvite={onAcceptClanInvite}
                            onDeclineClanInvite={onDeclineClanInvite}
                        />
                    )}

                    {activeProfileTab === 'history' && (
                        <div className="flex flex-col h-full">
                            <div className="flex flex-wrap items-end gap-2 mb-3">
                                <label className="flex flex-col gap-1 text-xs text-gray-300">
                                    {t("С даты")}
                                    <input type="date" value={historyDay} onChange={event => {
                                        setDayResult(null);
                                        setHistoryDay(event.target.value);
                                        if (!historyThrough) setHistoryThrough(event.target.value);
                                    }} className="rounded bg-gray-800 px-2 py-1.5 text-white [color-scheme:dark]" />
                                </label>
                                <label className="flex flex-col gap-1 text-xs text-gray-300">
                                    {t("По дату включительно")}
                                    <input type="date" value={historyThrough} onChange={event => {
                                        setDayResult(null); setHistoryThrough(event.target.value);
                                        if (!historyDay) setHistoryDay(event.target.value);
                                    }} className="rounded bg-gray-800 px-2 py-1.5 text-white [color-scheme:dark]" />
                                </label>
                                <label className="flex flex-col gap-1 text-xs text-gray-300">
                                    {t("Ник или текст события")}
                                    <input type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)}
                                        className="rounded bg-gray-800 px-2 py-1.5 text-white" />
                                </label>
                                {historyDay && historyThrough && !invalidHistoryRange && <button type="button"
                                    onClick={() => setHistoryRefresh(value => value+1)}
                                    className="rounded bg-gray-700 px-2 py-1.5 text-sm text-white">{t("Обновить")}</button>}
                                {historyDay && <button type="button" onClick={() => { setHistoryDay(''); setHistoryThrough(''); setHistoryFilter('all'); }}
                                    className="rounded bg-gray-700 px-2 py-1.5 text-sm text-white">{t("Недавние события")}</button>}
                                <label className="flex flex-col gap-1 text-xs text-gray-300">
                                    {t("Категория")}
                                    <select value={historyFilter} onChange={event => setHistoryFilter(event.target.value)} className="rounded bg-gray-800 px-2 py-1.5 text-white">
                                        <option value="all">{t("Все события")}</option>
                                        {Object.entries(historyCategories).map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
                                    </select>
                                </label>
                            </div>
                            <p className="text-xs text-gray-400 mb-2">{t(historyDay ? "Даты и время — по часовому поясу устройства." : "Последние 100 записей. Для поиска старых событий выберите период.")}</p>
                            <p className="text-xs text-gray-400 mb-2">{t("Нефатальные взрывы хранятся до ежедневного рестарта; уничтожения и кражи сохраняются.")}</p>
                            {invalidHistoryRange || Boolean(historyDay) !== Boolean(historyThrough) ? (
                                <p className="text-amber-300">{t("Укажите обе даты; начало периода должно быть не позже конца.")}</p>
                            ) : (historyDay ? !selectedDay : historyLoadState === 'loading') ? (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <p>{t("Загрузка истории...")}</p>
                                </div>
                            ) : (historyDay ? selectedDay?.failed : historyLoadState === 'error') ? (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <p>{t("Не удалось загрузить историю.")}</p>
                                </div>
                            ) : historyEntries.length > 0 ? (
                                <>
                                    <div className="flex justify-end mb-2">
                                        <button
                                            onClick={onClearHistory}
                                            disabled={historyClearing}
                                            className="bg-red-600/80 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {historyClearing ? t("Удаление...") : t("Очистить историю")}
                                        </button>
                                    </div>
                                    <div className="space-y-3 pr-2">
                                        {displayedHistory.length === 0 && <p className="text-gray-400">{t("Нет событий в этой категории.")}</p>}
                                        {displayedHistory.slice(0,historyVisibleCount).map(entry => (
                                            <div key={entry.id} className="bg-gray-700/30 p-3 rounded border-l-4 border-blue-500 text-sm">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className={`text-xs uppercase font-bold px-2 py-0.5 rounded ${
                                                        entry.type === 'build' ? 'bg-green-900/50 text-green-300' :
                                                        entry.type === 'move' ? 'bg-purple-900/50 text-purple-300' :
                                                        entry.type === 'destroy' ? 'bg-red-900/50 text-red-300' :
                                                        historyCategory(entry) === 'achievement' ? 'bg-amber-950/70 text-amber-200' :
                                                        historyCategory(entry) === 'monster' ? 'bg-rose-950/70 text-rose-200' :
                                                        entry.type === 'economy' ? 'bg-yellow-900/50 text-yellow-300' :
                                                        'bg-gray-600/50 text-gray-300'
                                                    }`}>
                                                        {t(historyCategories[historyCategory(entry)] || "Действие")}
                                                    </span>
                                                    <span className="text-gray-500 text-xs">{new Date(entry.timestamp).toLocaleString(language === 'en' ? 'en-US' : 'ru-RU')}</span>
                                                </div>
                                                {(() => {
                                                    const coords = entry.teleportCoordinates || (() => {
                                                        const m = entry.message?.match(/\[(\d+),\s*(\d+)\]/);
                                                        return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
                                                    })();

                                                    return (
                                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                                            <p className="text-gray-200 leading-relaxed">{entry.message}</p>
                                                            {coords && onTeleportToCoords && (
                                                                <button
                                                                    onClick={() => {
                                                                        onClose();
                                                                        onTeleportToCoords(coords.x, coords.y);
                                                                    }}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-extrabold text-xs shadow-md border border-emerald-400/40 transition-all cursor-pointer flex-shrink-0"
                                                                    title={t("Телепортироваться к координатам [{0}, {1}]", coords.x, coords.y)}
                                                                >
                                                                    <span>🧭</span>
                                                                    <span>{t("ТУТ [")}{coords.x}, {coords.y}]</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        ))}
                                        {displayedHistory.length > historyVisibleCount && <button type="button"
                                            className="rounded bg-gray-700 px-3 py-2 text-white"
                                            onClick={() => setHistoryVisibleCount(count => count+100)}>
                                            {t("Показать ещё")} ({displayedHistory.length-historyVisibleCount})
                                        </button>}
                                    </div>
                                </>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <p>{t(historyDay ? "За выбранный период событий нет." : "История действий пуста.")}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeProfileTab === 'friends' && (
                        <div className="flex flex-col h-full">
                            {friends.length > 0 ? (
                                <div className="space-y-2 overflow-y-auto pr-1">
                                    {friends.map((friend, idx) => {
                                        const isOnline = isUserOnline(friend.name);
                                        return (
                                            <div key={idx} className="bg-gray-700/50 p-3 rounded flex items-center justify-between border border-gray-600">
                                                <div className="flex items-center space-x-3">
                                                    <div
                                                        className="w-10 h-10 bg-gray-800 rounded-full flex items-center justify-center overflow-hidden border border-gray-600 relative cursor-pointer"
                                                        onClick={(e) => { onSelectChatUser(friend.name, friend.uid || '', e); onClose(); }}
                                                    >
                                                        {friend.uid && allUsers[friend.uid]?.avatar ? (
                                                            <img src={allUsers[friend.uid].avatar} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <UserIcon className="w-6 h-6 text-gray-400" />
                                                        )}
                                                        <div className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border border-gray-800 ${isOnline ? 'bg-green-500' : 'bg-gray-500'}`}></div>
                                                    </div>
                                                    <div
                                                        className="cursor-pointer group"
                                                        onClick={(e) => { onSelectChatUser(friend.name, friend.uid || '', e); onClose(); }}
                                                    >
                                                        <p className="font-bold text-white group-hover:underline">{friend.name}</p>
                                                        <p className={`text-xs ${isOnline ? 'text-green-400' : 'text-gray-500'}`}>
                                                            {isOnline ? t("В сети") : t("Был(а) недавно")}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center">
                                                    <span
                                                        className="text-sm text-yellow-500 mr-4 font-medium cursor-pointer hover:underline"
                                                        onClick={(e) => { onSelectChatUser(friend.name, friend.uid || '', e); onClose(); }}
                                                    >

                                                        {t("Уровень") + " "}{getUserLevel(friend.name)} ({getUserGlory(friend.name)} {" " + t("славы)")}
                                                    </span>
                                                    <button
                                                        onClick={() => onRemoveFriend(friend.name)}
                                                        className="text-red-400 hover:text-red-300 p-2 hover:bg-gray-700/50 rounded transition-colors"
                                                        title={t("Удалить из друзей")}
                                                    >
                                                        <CloseIcon className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <UserIcon className="w-16 h-16 mb-4 opacity-30" />
                                    <p>{t("У вас пока нет друзей.")}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeProfileTab === 'mail' && (() => {
                        const effectiveMailChats = mailChats || privateChats.filter(chat => !chat.lastMessage.messageType || chat.lastMessage.messageType === 'mail');
                        return (
                        <div
                            className="h-full flex flex-col overflow-y-auto bg-[#efe1bd] text-black border-4 border-[#8b5a2b] shadow-inner relative p-4 rounded-sm"
                            style={{
                                backgroundImage: "url('https://www.transparenttextures.com/patterns/aged-paper.png')",
                                boxShadow: "inset 0 0 50px rgba(0,0,0,0.5), 0 10px 15px rgba(0,0,0,0.5)"
                            }}
                        >
                            <h2 className="text-2xl font-bold mb-4 font-serif text-[#5c3a21] border-b border-[#a88a6d] pb-2 uppercase tracking-wider pl-2 w-3/4">

                                {t("Королевская почта (Письма)")}
                            </h2>

                            {effectiveMailChats.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-[#8b6a4b]">
                                    <LettersIcon className="w-16 h-16 mb-4 opacity-50" />
                                    <p className="font-serif italic font-bold">{t(privateHistoryReady ? "Ваш почтовый ящик пуст." : "Загружаем сообщения…")}</p>
                                </div>
                            ) : (
                                <div className="space-y-4 pt-2 px-2 pb-10">
                                    {effectiveMailChats.map(chat => {
                                        const otherUser = Object.values(allUsers).find(u => u.uid === chat.otherUserId);
                                        const computedChatId = chat.lastMessage.chatId || [user?.uid || '', otherUser?.uid || ''].sort().join('_');
                                        return (
                                            <div
                                                key={computedChatId || Math.random().toString()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onOpenChat(chat.otherUserId, computedChatId, chat.lastMessage.chatId?.endsWith('_anon') || false, 'mail');
                                                }}
                                                className="relative bg-[#fdf6e3] p-4 rounded-sm cursor-pointer hover:bg-[#fff9ed] transition-colors flex items-center gap-4 group shadow-md border border-[#c2b280]"
                                                style={{
                                                    backgroundImage: "url('https://www.transparenttextures.com/patterns/cream-paper.png')",
                                                    boxShadow: "2px 2px 8px rgba(0,0,0,0.2)"
                                                }}
                                            >
                                                {/* Scroll End Effects */}
                                                <div className="absolute left-[-10px] top-1/2 -translate-y-1/2 w-4 h-[110%] bg-gradient-to-r from-[#d4bc8b] to-[#fdf6e3] rounded-l-full shadow-md border-y border-l border-[#8b5a2b]"></div>
                                                <div className="absolute right-[-10px] top-1/2 -translate-y-1/2 w-4 h-[110%] bg-gradient-to-l from-[#d4bc8b] to-[#fdf6e3] rounded-r-full shadow-md border-y border-r border-[#8b5a2b]"></div>

                                                {/* Left Side: Avatar & Stats */}
                                                <div className="flex flex-col items-center min-w-[80px] z-10">
                                                    {chat.otherUserId === 'anonymous' ? (
                                                        <div className="w-12 h-12 rounded-full flex items-center justify-center border-2 border-[#8b5a2b] bg-[#d4c399]">
                                                            <span className="text-3xl">???</span>
                                                        </div>
                                                    ) : otherUser?.avatar ? (
                                                        <img src={otherUser.avatar} alt="avatar" className="w-12 h-12 rounded-full object-cover border-2 border-[#8b5a2b]" referrerPolicy="no-referrer" />
                                                    ) : (
                                                        <div className="w-12 h-12 rounded-full bg-[#d4c399] flex items-center justify-center border-2 border-[#8b5a2b]">
                                                            <UserIcon className="w-7 h-7 text-[#5c3a21]" />
                                                        </div>
                                                    )}

                                                    {chat.otherUserId !== 'anonymous' && (
                                                        <div className="mt-1 flex items-center bg-[#5c3a21] px-1 rounded text-white text-[10px] font-bold shadow-inner" aria-label={t("Уровень {0}", otherUser?.level || 1)}>
                                                            <span>{t("Ур.") + " "}{otherUser?.level || 1}</span>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Right Side: Msg Text Block */}
                                                <div className="flex-1 min-w-0 pl-2 z-10">
                                                    <div className="flex justify-between items-baseline mb-1">
                                                        <span
                                                            className="font-bold text-[#5c3a21] truncate font-serif text-lg group-hover:underline decoration-dashed decoration-2 underline-offset-4 cursor-pointer"
                                                            onClick={(e) => {
                                                                if (chat.otherUserId !== 'anonymous' && otherUser) {
                                                                    e.stopPropagation();
                                                                    onClose();
                                                                    onSelectChatUser(otherUser.name, otherUser.uid, e as any);
                                                                }
                                                            }}
                                                        >
                                                            {chat.otherUserId === 'anonymous' ? t("Аноним") : (otherUser?.name || t("Неизвестный"))}
                                                        </span>

                                                        {/* Optional Stats */}
                                                        {chat.otherUserId !== 'anonymous' && otherUser && (
                                                            <div className="flex text-[11px] space-x-3 text-[#7a5938] font-bold bg-[#e8d5a5] px-2 rounded-full border border-[#d4bc8b]">
                                                                <span title={t("Слава")}>🏆 {otherUser.glory || 0}</span>
                                                                <span title={t("Репутация")}>⭐ {otherUser.reputation || 0}</span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div
                                                        className="bg-[#e8d5a5] p-2 rounded border border-[#d4bc8b] text-[#3a200e] overflow-hidden text-ellipsis shadow-inner whitespace-nowrap italic font-serif"
                                                        style={{ fontSize: activeChatFontSize, lineHeight: 1.35 }}
                                                    >
                                                        <span className="font-bold text-[#8b5a2b]">{chat.lastMessage.senderId === user?.uid ? t("Вы: ") : ''}</span>
                                                        {chat.lastMessage.text || (chat.lastMessage as any).message}
                                                    </div>
                                                    <div className="flex justify-between items-center mt-1">
                                                        <span className="text-[10px] text-[#8b6a4b] font-bold italic pl-1">{t("Свиток получен...")}</span>
                                                        <span className="text-[10px] text-[#8b6a4b] font-bold px-1">{new Date(chat.lastMessage.timestamp).toLocaleString()}</span>
                                                    </div>
                                                </div>
                                                {chat.unreadCount > 0 && (
                                                    <div className="absolute top-[-8px] right-2 bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-full shadow-md border border-white z-20">
                                                        {chat.unreadCount} {" " + t("новых")}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                        );
                    })()}

                    {activeProfileTab === 'private' && (() => {
                        const effectivePrivateChats = privateChats;
                        return (
                        <div
                            className="h-full flex flex-col overflow-y-auto bg-[#efe1bd] text-black border-4 border-[#8b5a2b] shadow-inner relative p-4 rounded-sm"
                            style={{
                                backgroundImage: "url('https://www.transparenttextures.com/patterns/aged-paper.png')",
                                boxShadow: "inset 0 0 50px rgba(0,0,0,0.5), 0 10px 15px rgba(0,0,0,0.5)"
                            }}
                        >
                            <h2 className="text-2xl font-bold mb-4 font-serif text-[#5c3a21] border-b border-[#a88a6d] pb-2 uppercase tracking-wider pl-2 w-3/4">

                                {t("Приватные сообщения")}
                            </h2>

                            {effectivePrivateChats.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-[#8b6a4b]">
                                    <LettersIcon className="w-16 h-16 mb-4 opacity-50" />
                                    <p className="font-serif italic font-bold">{t(privateHistoryReady ? "Нет приватных сообщений." : "Загружаем сообщения…")}</p>
                                </div>
                            ) : (
                                <div className="space-y-4 pt-2 px-2 pb-10">
                                    {effectivePrivateChats.map(chat => {
                                        const otherUser = Object.values(allUsers).find(u => u.uid === chat.otherUserId);
                                        const computedChatId = chat.lastMessage.chatId || [user?.uid || '', otherUser?.uid || ''].sort().join('_') + '_anon';
                                        return (
                                            <div
                                                key={computedChatId || Math.random().toString()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onOpenChat(chat.otherUserId, computedChatId, true, 'private');
                                                }}
                                                className="relative bg-[#fdf6e3] p-4 rounded-sm cursor-pointer hover:bg-[#fff9ed] transition-colors flex items-center gap-4 group shadow-md border border-[#c2b280]"
                                                style={{
                                                    backgroundImage: "url('https://www.transparenttextures.com/patterns/cream-paper.png')",
                                                    boxShadow: "2px 2px 8px rgba(0,0,0,0.2)"
                                                }}
                                            >
                                                {/* Scroll End Effects */}
                                                <div className="absolute left-[-10px] top-1/2 -translate-y-1/2 w-4 h-[110%] bg-gradient-to-r from-[#d4bc8b] to-[#fdf6e3] rounded-l-full shadow-md border-y border-l border-[#8b5a2b]"></div>
                                                <div className="absolute right-[-10px] top-1/2 -translate-y-1/2 w-4 h-[110%] bg-gradient-to-l from-[#d4bc8b] to-[#fdf6e3] rounded-r-full shadow-md border-y border-r border-[#8b5a2b]"></div>

                                                {/* Left Side: Default icon only (no avatar) */}
                                                <div className="flex flex-col items-center min-w-[60px] z-10">
                                                    <div className="w-12 h-12 rounded-full bg-[#d4c399] flex items-center justify-center border-2 border-[#8b5a2b]">
                                                        <UserIcon className="w-7 h-7 text-[#5c3a21]" />
                                                    </div>
                                                </div>

                                                {/* Right Side: Only message preview (no username) */}
                                                <div className="flex-1 z-10 min-w-0">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <p className="text-sm text-[#8b6a4b] font-serif italic">
                                                            {chat.lastMessage.timestamp ? new Date(chat.lastMessage.timestamp).toLocaleString() : ''}
                                                        </p>
                                                    </div>
                                                    <p
                                                        className="text-[#5c3a21] font-serif truncate"
                                                        style={{ fontSize: activeChatFontSize, lineHeight: 1.35 }}
                                                    >
                                                        {chat.lastMessage.text}
                                                    </p>
                                                </div>

                                                {/* Unread Badge */}
                                                {chat.unreadCount > 0 && (
                                                    <div className="absolute -top-2 -right-2 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded-full shadow-md z-20 border-2 border-[#8b5a2b]">
                                                        {chat.unreadCount}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                        );
                    })()}

                    {activeProfileTab === 'settings' && (
                        <div className="flex flex-col min-h-0 space-y-4">
                            <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)', padding: '8px 16px' }}>
                                <h3 style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '15px', color: '#e0e8f0', margin: 0 }}>{t("Настройки")}</h3>
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <h4 className="text-md font-medium text-gray-200">{t("Язык интерфейса")}</h4>
                                <LanguageSelector language={language} onChange={onLanguageChange} />
                            </div>

                            <ModalAppearanceSettings owner={user?.uid} language={language} />

                            {/* HUD Buttons Visibility */}
                            <div className="rounded-[10px] border border-white/10 bg-black/25 p-4 space-y-3">
                                <h4 className="text-md font-medium text-gray-200">{language === 'en' ? 'Interface buttons' : 'Кнопки интерфейса'}</h4>
                                {onShowTownButtonChange && (
                                    <label className="flex cursor-pointer items-center justify-between gap-3">
                                        <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Show "City" button' : 'Показывать кнопку «Город»'}</span>
                                        <input
                                            type="checkbox"
                                            role="switch"
                                            className="h-5 w-5 shrink-0 accent-blue-600"
                                            checked={showTownButton}
                                            onChange={e => onShowTownButtonChange(e.target.checked)}
                                        />
                                    </label>
                                )}
                                {onShowBrushHarvestButtonChange && (
                                    <label className="flex cursor-pointer items-center justify-between gap-3 has-[:disabled]:opacity-50 has-[:disabled]:cursor-default">
                                        <span>
                                            <span className="block text-sm font-medium text-gray-200">
                                                {language === 'en' ? 'Show "Brush Harvest" button' : 'Показывать кнопку «Сбор кистью»'}
                                            </span>
                                            {!hasBrushHarvestResearch && (
                                                <span className="block text-xs text-amber-300/80">
                                                    {language === 'en' ? 'Unlock in Science Center first' : 'Сначала изучите «Сбор кистью» в Научном центре'}
                                                </span>
                                            )}
                                        </span>
                                        <input
                                            type="checkbox"
                                            role="switch"
                                            className="h-5 w-5 shrink-0 accent-blue-600"
                                            disabled={!hasBrushHarvestResearch}
                                            checked={hasBrushHarvestResearch ? showBrushHarvestButton : false}
                                            onChange={e => onShowBrushHarvestButtonChange(e.target.checked)}
                                        />
                                    </label>
                                )}
                            </div>

                            {/* Custom Hotkeys */}
                            {hotkeys && onHotkeyChange && (
                                <ProfileHotkeysEditor
                                    language={language}
                                    hotkeys={hotkeys}
                                    onHotkeyChange={onHotkeyChange}
                                    onResetHotkeys={onResetHotkeys}
                                />
                            )}

                            <div className="rounded-[10px] border border-white/10 bg-black/25 p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h4 className="text-md font-medium text-gray-200">{language === 'en' ? 'Graphics & Optimization' : 'Графика и оптимизация'}</h4>
                                        <p className="text-xs text-gray-400">
                                            {language === 'en'
                                                ? 'Lower quality boosts FPS and reduces stutter on weaker devices.'
                                                : 'Выбор качества повышает FPS и убирает подлагивания на слабых устройствах.'}
                                        </p>
                                    </div>
                                    {graphicsSettings?.preset === 'custom' && (
                                        <span className="rounded-md bg-blue-500/20 px-2 py-0.5 text-xs font-semibold text-blue-300 border border-blue-400/30">
                                            {language === 'en' ? 'Custom' : 'Своё'}
                                        </span>
                                    )}
                                </div>

                                {graphicsSettings && onGraphicsPresetChange && (
                                    <div className="grid grid-cols-3 gap-2">
                                        {([
                                            { id: 'low', ru: 'Слабый ПК', en: 'Low PC', hintRu: 'Меньше нагрузки на карту', hintEn: 'Lighter map rendering' },
                                            { id: 'medium', ru: 'Средний ПК', en: 'Medium PC', hintRu: 'Баланс', hintEn: 'Balanced' },
                                            { id: 'ultra', ru: 'Ультра ПК', en: 'Ultra PC', hintRu: 'Все эффекты', hintEn: 'All effects' },
                                        ] as const).map(item => {
                                            const active = graphicsSettings.preset === item.id;
                                            return (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={() => onGraphicsPresetChange(item.id)}
                                                    className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                                                        active
                                                            ? 'border-blue-500 bg-blue-600/25 text-white'
                                                            : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
                                                    }`}
                                                >
                                                    <div className="text-sm font-semibold">{language === 'en' ? item.en : item.ru}</div>
                                                    <div className="text-[11px] text-gray-400">{language === 'en' ? item.hintEn : item.hintRu}</div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
                                    <span className="font-medium text-gray-200">{language === 'en' ? 'Show residents' : 'Показывать жителей'}</span>
                                    <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                        checked={residentsVisible} onChange={event => onResidentsVisibleChange(event.target.checked)} />
                                </label>

                                <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
                                    <span className="font-medium text-gray-200">{language === 'en' ? 'Show road traffic' : 'Показывать дорожный трафик'}</span>
                                    <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                        checked={trafficVisible} onChange={event => onTrafficVisibleChange(event.target.checked)} />
                                </label>

                                <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
                                    <span className="font-medium text-gray-200">{language === 'en' ? 'Show snowfall' : 'Показывать снегопад'}</span>
                                    <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                        checked={snowVisible} onChange={event => onSnowVisibleChange(event.target.checked)} />
                                </label>

                                {graphicsSettings && onGraphicsSettingToggle && (
                                    <>
                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Building & monster animations' : 'Анимации построек и монстров'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.animationsEnabled}
                                                onChange={event => onGraphicsSettingToggle('animationsEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3 has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
                                            <span>
                                                <span className="block text-sm font-medium text-gray-200">{language === 'en' ? 'Animations at maximum zoom-out' : 'Анимации при максимальном отдалении'}</span>
                                                <span className="block text-xs text-gray-400">{language === 'en' ? 'Buildings, coins and production timers' : 'Постройки, монетки и таймеры производства'}</span>
                                            </span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.distantAnimationsEnabled}
                                                disabled={!graphicsSettings.animationsEnabled}
                                                onChange={event => onGraphicsSettingToggle('distantAnimationsEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3 has-[:disabled]:cursor-default has-[:disabled]:opacity-50">
                                            <span>
                                                <span className="block text-sm font-medium text-gray-200">{language === 'en' ? 'Boat animations at maximum zoom-out' : 'Анимация кораблей на максимальном отдалении'}</span>
                                                <span className="block text-xs text-gray-400">{language === 'en' ? 'Sailing, waves and fishing nets' : 'Плавание, волны и рыболовные сети'}</span>
                                            </span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.distantBoatAnimationsEnabled}
                                                onChange={event => onGraphicsSettingToggle('distantBoatAnimationsEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Map shadows & glow' : 'Тени и свечение на карте'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.shadowsEnabled}
                                                onChange={event => onGraphicsSettingToggle('shadowsEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'UI background blur' : 'Размытие фона интерфейса (Blur)'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.uiBlurEnabled}
                                                onChange={event => onGraphicsSettingToggle('uiBlurEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Combo & confetti effects' : 'Эффекты комбо и конфетти'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.effectsEnabled}
                                                onChange={event => onGraphicsSettingToggle('effectsEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Lightweight texture scaling' : 'Облегчённые текстуры (кэш под зум)'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.reducedTextures}
                                                onChange={event => onGraphicsSettingToggle('reducedTextures', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Player nameplates on map' : 'Имена игроков на карте'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                checked={graphicsSettings.nameplatesEnabled}
                                                onChange={event => onGraphicsSettingToggle('nameplatesEnabled', event.target.checked)} />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-3">
                                            <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Server CPU indicator' : 'Индикатор CPU сервера'}</span>
                                            <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                defaultChecked={(() => {
                                                    try {
                                                        const v = localStorage.getItem('basingse_show_server_cpu');
                                                        if (v === '1') return true;
                                                        if (v === '0') return false;
                                                    } catch {}
                                                    return Boolean(user && (user.username === 'borisburda' || user.name === 'borisburda' || (user as any).isAdmin));
                                                })()}
                                                onChange={event => {
                                                    const checked = event.target.checked;
                                                    try { localStorage.setItem('basingse_show_server_cpu', checked ? '1' : '0'); } catch {}
                                                    window.dispatchEvent(new CustomEvent('basingse-server-cpu-toggle', { detail: checked }));
                                                }} />
                                        </label>

                                        <div className="border-t border-white/10 pt-3 space-y-3">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                                                {language === 'en' ? 'Other players’ production' : 'Чужие заводы и грядки'}
                                            </p>
                                            <label className="flex cursor-pointer items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Coins above their ready buildings' : 'Монетки над их готовыми постройками'}</span>
                                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                    checked={graphicsSettings.showForeignProductionCoins}
                                                    onChange={event => onGraphicsSettingToggle('showForeignProductionCoins', event.target.checked)} />
                                            </label>
                                            <label className="flex cursor-pointer items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Worker animations' : 'Анимации рабочих'}</span>
                                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                    checked={graphicsSettings.showForeignProductionAnimations}
                                                    onChange={event => onGraphicsSettingToggle('showForeignProductionAnimations', event.target.checked)} />
                                            </label>
                                            <label className="flex cursor-pointer items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Production timers' : 'Время работы грядок и заводов'}</span>
                                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                    checked={graphicsSettings.showForeignWorkTimers}
                                                    onChange={event => onGraphicsSettingToggle('showForeignWorkTimers', event.target.checked)} />
                                            </label>
                                            <label className="flex cursor-pointer items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Residents of other cities' : 'Видеть жителей других городов'}</span>
                                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                                    checked={graphicsSettings.showForeignResidents}
                                                    onChange={event => onGraphicsSettingToggle('showForeignResidents', event.target.checked)} />
                                            </label>
                                        </div>

                                        {onRenderScaleChange && (
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Map render resolution' : 'Разрешение рендера карты'}</span>
                                                <select
                                                    value={String(graphicsSettings.renderScale)}
                                                    onChange={event => onRenderScaleChange(Number(event.target.value) as RenderScaleValue)}
                                                    className="rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-sm text-gray-200"
                                                >
                                                    <option value="0.5">{language === 'en' ? '50% (Weak PC)' : '50% (Слабый ПК)'}</option>
                                                    <option value="0.75">{language === 'en' ? '75% (Faster)' : '75% (Быстрее)'}</option>
                                                    <option value="1">{language === 'en' ? '100% (Native)' : '100% (Чёткое)'}</option>
                                                </select>
                                            </div>
                                        )}

                                        {onMapTimersModeChange && (
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-sm font-medium text-gray-200">{language === 'en' ? 'Map timers density' : 'Таймеры над грядками'}</span>
                                                <select
                                                    value={graphicsSettings.mapTimersMode}
                                                    onChange={event => onMapTimersModeChange(event.target.value as MapTimersMode)}
                                                    className="rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-sm text-gray-200"
                                                >
                                                    <option value="minimal">{language === 'en' ? 'Minimal (hover only)' : 'Минимум (при наведении)'}</option>
                                                    <option value="capped">{language === 'en' ? 'Balanced (all crops)' : 'Баланс (все грядки)'}</option>
                                                    <option value="full">{language === 'en' ? 'All timers' : 'Все таймеры'}</option>
                                                </select>
                                            </div>
                                        )}
                                    </>
                                )}

                                {onPerfOverlayToggle && (
                                    <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-white/10 pt-3">
                                        <span className="text-sm font-medium text-gray-300">{language === 'en' ? 'Show FPS monitor (F9)' : 'Монитор FPS и производительности (F9)'}</span>
                                        <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                            checked={Boolean(perfOverlayEnabled)}
                                            onChange={event => onPerfOverlayToggle(event.target.checked)} />
                                    </label>
                                )}
                            </div>

                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <span className="font-medium text-gray-200">{language === 'en' ? 'Solid zoom and fullscreen buttons' : 'Антипрозрачность +, − и «Расширить»'}</span>
                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={solidHudControls} onChange={event => onSolidHudControlsChange(event.target.checked)} />
                            </label>

                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <span className="font-medium text-gray-200">{language === 'en' ? 'Separate monsters sharing a tile' : 'Расталкивать монстров на одной клетке'}</span>
                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={separateMonsters} onChange={event => onSeparateMonstersChange(event.target.checked)} />
                            </label>

                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <span className="font-medium text-gray-200">{language === 'en' ? 'Theft notifications' : 'Уведомления о кражах'}</span>
                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={theftNoticesEnabled} onChange={event => onTheftNoticesChange(event.target.checked)} />
                            </label>

                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <span className="font-medium text-gray-200">{language === 'en' ? 'Own bomb explosion notifications' : 'Уведомления при взрыве своими бомбами'}</span>
                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={ownBombNoticesEnabled} onChange={event => onOwnBombNoticesChange(event.target.checked)} />
                            </label>

                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-black/25 p-4">
                                <span className="min-w-0">
                                    <span className="block font-medium text-gray-200">{t("Не уведомлять об уроне своим постройкам")}</span>
                                    <span className="mt-1 block text-sm text-gray-300">{t("Скрывает уведомления об атаках, в том числе когда Тролль бьёт грядку.")}</span>
                                </span>
                                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={muteBuildingDamage} onChange={event => onMuteBuildingDamage(event.target.checked)} />
                            </label>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <h4 className="text-md font-medium text-gray-200 mb-3">{t("Музыка")}</h4>
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-sm text-gray-300">{t("Включить фоновую музыку")}</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input type="checkbox" className="sr-only peer" checked={musicEnabled} onChange={(e) => setMusicEnabled(e.target.checked)} />
                                        <div className="w-11 h-6 bg-gray-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                    </label>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm text-gray-300">
                                        <span>{t("Громкость")}</span>
                                        <span>{Math.round(musicVolume * 100)}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        value={musicVolume}
                                        onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                                        className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer"
                                    />
                                </div>
                                <div className="flex flex-col items-center mt-6">
                                    <div className="flex items-center justify-center space-x-4">
                                        <button
                                            onClick={() => setCurrentTrackIndex(i => (i - 1 + musicTracksCount) % musicTracksCount)}
                                            className="p-2 bg-gray-600 rounded-full hover:bg-gray-500 transition-colors"
                                        >
                                            <SkipBack className="w-5 h-5 text-white" />
                                        </button>
                                        <button
                                            onClick={() => setMusicEnabled(!musicEnabled)}
                                            className="p-3 bg-blue-600 rounded-full hover:bg-blue-500 transition-colors"
                                        >
                                            {musicEnabled ? (
                                                <Pause className="w-6 h-6 text-white" />
                                            ) : (
                                                <Play className="w-6 h-6 text-white ml-1" />
                                            )}
                                        </button>
                                        <button
                                            onClick={() => setCurrentTrackIndex(i => (i + 1) % musicTracksCount)}
                                            className="p-2 bg-gray-600 rounded-full hover:bg-gray-500 transition-colors"
                                        >
                                            <SkipForward className="w-5 h-5 text-white" />
                                        </button>
                                    </div>
                                    <div className="text-xs text-gray-400 mt-3">

                                        {t("Трек") + " "}{currentTrackIndex + 1} {" " + t("из") + " "}{musicTracksCount}
                                    </div>
                                </div>
                            </div>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <h4 className="text-md font-medium text-gray-200 mb-3">{t("Звуки игры")}</h4>
                                <div className="space-y-2">
                                    <div className="flex justify-between text-sm text-gray-300">
                                        <span>{t("Громкость")}</span>
                                        <span>{Math.round(gameSoundsVolume * 100)}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        value={gameSoundsVolume}
                                        onChange={(e) => setGameSoundsVolume(parseFloat(e.target.value))}
                                        className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer"
                                    />
                                </div>
                                <fieldset className="mt-4 space-y-2 text-sm text-gray-200">
                                    <legend className="mb-2 font-medium">{t("Звуки уведомлений")}</legend>
                                    {(Object.keys(chatSoundLabels) as ChatSoundChannel[]).map(channel => (
                                        <label key={channel} className="flex items-center justify-between gap-4">
                                            {t(chatSoundLabels[channel])}
                                            <input type="checkbox" role="switch" checked={chatSoundPreferences[channel]}
                                                onChange={event => onToggleChatSound(channel, event.target.checked)}
                                                className="h-4 w-4 accent-purple-500" />
                                        </label>
                                    ))}
                                </fieldset>
                            </div>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                {activeRingtoneEventKey === null ? (
                                    <>
                                        <div className="mb-3 flex items-center gap-2">
                                            <Bell className="w-4 h-4 text-blue-400 shrink-0" />
                                            <div>
                                                <h4 className="text-md font-medium text-gray-200">{t("Настройка звука на уведомления")}</h4>
                                                <p className="text-xs text-gray-400 mt-0.5">
                                                    {t("Выберите событие, чтобы подобрать рингтон как на телефоне")}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-black/35">
                                            {NOTIFICATION_SOUND_EVENT_KEYS.map(eventKey => {
                                                const selected = notificationSoundSelections[eventKey] || NOTIFICATION_SOUND_NONE;
                                                const currentLabel = getNotificationSoundLabel(selected);
                                                return (
                                                    <button
                                                        key={eventKey}
                                                        type="button"
                                                        onClick={() => setActiveRingtoneEventKey(eventKey)}
                                                        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
                                                    >
                                                        <span className="text-sm font-medium text-gray-100">
                                                            {t(NOTIFICATION_SOUND_EVENT_LABELS[eventKey])}
                                                        </span>
                                                        <span className="flex items-center gap-1.5 text-xs text-blue-300 shrink-0 max-w-[48%]">
                                                            <span className="truncate">{t(currentLabel)}</span>
                                                            <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </>
                                ) : (
                                    <div>
                                        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                                            <button
                                                type="button"
                                                onClick={() => setActiveRingtoneEventKey(null)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 text-gray-100 border border-white/10 cursor-pointer"
                                            >
                                                <ChevronLeft className="w-4 h-4" />
                                                <span>{t("Назад")}</span>
                                            </button>
                                            <div className="min-w-0 flex-1 text-center">
                                                <div className="text-[11px] uppercase tracking-wide text-gray-400">{t("Рингтон")}</div>
                                                <div className="text-sm font-semibold text-gray-100 truncate">
                                                    {t(NOTIFICATION_SOUND_EVENT_LABELS[activeRingtoneEventKey] || activeRingtoneEventKey)}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setActiveRingtoneEventKey(null)}
                                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                                            >
                                                {t("Готово")}
                                            </button>
                                        </div>

                                        <div className="max-h-72 overflow-y-auto divide-y divide-white/10 rounded-xl border border-white/10 bg-black/35">
                                            {[
                                                { id: NOTIFICATION_SOUND_NONE, label: t("Без звука"), isMuted: true },
                                                { id: NOTIFICATION_SOUND_DEFAULT, label: t("Стандартный сигнал"), isMuted: false },
                                                ...NOTIFICATION_SOUND_CATALOG.map(sound => ({ id: sound.id, label: sound.label, isMuted: false })),
                                            ].map(option => {
                                                const currentSelected = notificationSoundSelections[activeRingtoneEventKey] || NOTIFICATION_SOUND_NONE;
                                                const isActive = currentSelected === option.id;
                                                return (
                                                    <button
                                                        key={option.id}
                                                        type="button"
                                                        onClick={() => {
                                                            onSelectNotificationSound(activeRingtoneEventKey, option.id);
                                                            onPreviewNotificationSound(option.id);
                                                        }}
                                                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                                            isActive ? 'bg-blue-600/25 text-white' : 'hover:bg-white/10 text-gray-200'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-2.5 min-w-0">
                                                            {option.isMuted ? (
                                                                <VolumeX className="w-4 h-4 text-gray-400 shrink-0" />
                                                            ) : (
                                                                <Volume2 className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-gray-400'}`} />
                                                            )}
                                                            <span className="text-sm truncate">{option.label}</span>
                                                        </span>
                                                        <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                                                            isActive ? 'bg-blue-600 border-blue-400 text-white' : 'border-white/25'
                                                        }`}>
                                                            {isActive && <Check className="w-3.5 h-3.5" />}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-md font-medium text-gray-200">{language === 'en' ? 'Chat and info window text size' : 'Размер текста чата и информационных окон'}</h4>
                                    <span className="text-xs text-cyan-300 font-bold bg-cyan-900/30 px-2 py-0.5 rounded border border-cyan-500/30">
                                        {chatFontSize === 'small' ? t("Мелкий (12px)") : chatFontSize === 'large' ? t("Крупный (16px)") : chatFontSize === 'xlarge' ? t("Огромный (18px)") : t("Обычный (14px)")}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-400 mb-3">{t("Настройте удобный размер текста для сообщений общего и кланового чата")}</p>

                                <div className="grid grid-cols-4 gap-2">
                                    {[
                                        { id: 'small', label: t("Мелкий"), size: '12px' },
                                        { id: 'normal', label: t("Обычный"), size: '14px' },
                                        { id: 'large', label: t("Крупный"), size: '16px' },
                                        { id: 'xlarge', label: t("Огромный"), size: '18px' },
                                    ].map((opt) => {
                                        const isSelected = (chatFontSize || 'normal') === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => onSetChatFontSize && onSetChatFontSize(opt.id as any)}
                                                className={`py-2 px-1 rounded-xl text-center transition-all cursor-pointer border ${
                                                    isSelected
                                                        ? 'bg-blue-600 text-white border-blue-400 font-black shadow-[0_0_12px_rgba(59,130,246,0.4)] scale-102'
                                                        : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:text-white font-medium'
                                                }`}
                                            >
                                                <div style={{ fontSize: opt.size }} className="font-bold leading-tight">Aa</div>
                                                <div className="text-[11px] mt-1 opacity-90">{opt.label}</div>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="mt-3 p-2.5 rounded-lg bg-black/40 border border-white/10 flex flex-col gap-1">
                                    <div className="text-[10px] text-gray-400 uppercase tracking-wider">{t("Предпросмотр чата:")}</div>
                                    <div style={{ fontSize: chatFontSize === 'small' ? '12px' : chatFontSize === 'large' ? '16px' : chatFontSize === 'xlarge' ? '18px' : '14px', lineHeight: 1.35 }} className="text-gray-200">
                                        <span className="text-blue-400 font-bold mr-1">{t("Игрок:")}</span>
                                        <span className="text-cyan-300 font-bold mr-1">{t("[для вас]")}</span>

                                        {t("Привет! Вот так отображается текст в чате.")}
                                    </div>
                                </div>
                            </div>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-md font-medium text-gray-200">{language === 'en' ? 'Interface' : 'Интерфейс'}</h4>
                                    <span className="text-xs text-purple-300 font-bold bg-purple-900/35 px-2 py-0.5 rounded border border-purple-500/35">
                                        {interfacePreset === 'tablet'
                                            ? (language === 'en' ? 'Tablet' : 'Планшет')
                                            : interfacePreset === 'medieval'
                                                ? (language === 'en' ? 'Medieval' : 'Средневековый вид')
                                                : (language === 'en' ? 'Medieval Plus' : 'Средневековье плюс')}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-400 mb-3">
                                    {language === 'en'
                                        ? 'Choose the main menu style, game frame, chat theme, and main menu button'
                                        : 'Выберите стиль основного меню, рамки игры, чата и кнопки меню'}
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
                                    {[
                                        { id: 'tablet' as const, title: language === 'en' ? 'Tablet' : 'Планшет', desc: language === 'en' ? 'Classic tablet & old chat without frame' : 'Классический планшет и старый чат без рамки' },
                                        { id: 'medieval' as const, title: language === 'en' ? 'Medieval' : 'Средневековый вид', desc: language === 'en' ? 'Ornate medieval menu & frame' : 'Средневековое меню, чат и рамка' },
                                        { id: 'medieval_plus' as const, title: language === 'en' ? 'Medieval Plus' : 'Средневековье плюс', desc: language === 'en' ? 'New rich royal menu & frame' : 'Новое королевское меню и рамка' },
                                    ].map((opt) => {
                                        const active = interfacePreset === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => onInterfacePresetChange?.(opt.id)}
                                                className={`p-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                                                    active
                                                        ? 'bg-purple-600/80 text-white border-purple-300 shadow-[0_0_14px_rgba(168,85,247,0.45)]'
                                                        : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:text-white'
                                                }`}
                                            >
                                                <div className="text-xs font-extrabold leading-tight">{opt.title}</div>
                                                <div className="text-[10px] mt-1 opacity-80 leading-snug">{opt.desc}</div>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="pt-3 border-t border-white/10 space-y-3">
                                    <div>
                                        <div className="text-xs font-semibold text-gray-200 mb-1.5">
                                            {language === 'en' ? 'Chat GUI Setting' : 'Настройка GUI чата'}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { id: 'old' as const, label: language === 'en' ? 'Old chat' : 'Старый чат' },
                                                { id: 'medieval' as const, label: language === 'en' ? 'Medieval chat' : 'Чат под средневековье' },
                                            ].map((opt) => {
                                                const active = chatGuiStyle === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => onChatGuiStyleChange?.(opt.id)}
                                                        className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                                            active
                                                                ? 'bg-blue-600 text-white border-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.4)]'
                                                                : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:text-white'
                                                        }`}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="text-xs font-semibold text-gray-200 mb-1.5">
                                            {language === 'en' ? 'Main Menu Button GUI' : 'GUI основного меню'}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { id: 'old' as const, label: language === 'en' ? 'Old (Tablet)' : 'Старая (Планшет)' },
                                                { id: 'new' as const, label: language === 'en' ? 'New (Castle)' : 'Новая (Замок)' },
                                            ].map((opt) => {
                                                const active = menuButtonStyle === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => onMenuButtonStyleChange?.(opt.id)}
                                                        className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                                            active
                                                                ? 'bg-amber-600 text-white border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                                                                : 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:text-white'
                                                        }`}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <span className="text-xs font-semibold text-gray-200">
                                                {language === 'en' ? 'Resource Rendering' : 'Отображение ресурсов'}
                                            </span>
                                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                                resourceTextureQuality === 'high'
                                                    ? 'text-emerald-300 bg-emerald-900/35 border-emerald-500/35'
                                                    : 'text-amber-300 bg-amber-900/35 border-amber-500/35'
                                            }`}>
                                                {resourceTextureQuality === 'high'
                                                    ? (language === 'en' ? 'High (HD)' : 'High (HD качество)')
                                                    : (language === 'en' ? 'Low (Classic)' : 'Low (Старые текстуры)')}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-black/35 border border-white/10">
                                            <button
                                                type="button"
                                                onClick={() => onResourceTextureQualityChange?.('low')}
                                                className={`text-xs font-bold cursor-pointer transition ${resourceTextureQuality === 'low' ? 'text-amber-300' : 'text-gray-400 hover:text-gray-200'}`}
                                            >
                                                Low
                                            </button>
                                            <input
                                                type="range"
                                                min={0}
                                                max={1}
                                                step={1}
                                                aria-label={language === 'en' ? 'Resource Rendering' : 'Отображение ресурсов'}
                                                value={resourceTextureQuality === 'high' ? 1 : 0}
                                                onChange={(e) => onResourceTextureQualityChange?.(Number(e.target.value) === 1 ? 'high' : 'low')}
                                                className="flex-1 accent-emerald-400 cursor-pointer"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => onResourceTextureQualityChange?.('high')}
                                                className={`text-xs font-bold cursor-pointer transition ${resourceTextureQuality === 'high' ? 'text-emerald-300' : 'text-gray-400 hover:text-gray-200'}`}
                                            >
                                                High
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                <h4 className="text-md font-medium text-gray-200 mb-3">{t("Отладка")}</h4>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-gray-300">Show Zone Debug</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input type="checkbox" className="sr-only peer" checked={showZoneDebugButton} onChange={(e) => setShowZoneDebugButton(e.target.checked)} />
                                        <div className="w-11 h-6 bg-gray-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                    </label>
                                </div>
                            </div>

                            {/* Logout button */}
                            {user && (
                                <div className="mt-6 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                                    <div className="flex items-center justify-between p-3 rounded-lg" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.08)' }}>
                                        <div className="flex items-center space-x-3">
                                            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center overflow-hidden">
                                                {user.photoURL ? <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" /> : <UserIcon className="w-6 h-6 text-white" />}
                                            </div>
                                            <div className="text-left">
                                                <p className="text-sm font-bold text-white leading-tight" style={{ fontFamily: 'Nunito, sans-serif' }}>{user.displayName}</p>
                                                <p className="text-xs" style={{ color: 'rgba(200,210,220,0.6)', fontFamily: 'Nunito, sans-serif' }}>{user.email}</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={onLogout}
                                            className="transition-colors"
                                            style={{ padding: '8px 16px', borderRadius: '8px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                            title={t("Выйти")}
                                        >
                                            <LogOut className="w-4 h-4" />
                                            <span>{t("Выйти")}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {activeProfileTab === 'admin' && isAdmin && user?.uid && (
                        <AdminTab language={language} playerName={playerName} userId={user.uid} initialToken={typeof window !== 'undefined' ? window.sessionStorage.getItem('basingse-admin-token') || '' : ''} />
                    )}

                    {/* Police Elections Tab */}
                    {activeProfileTab === 'police_elections' && (() => {
                        const isSheriffOrDeputy = Boolean(user?.uid && (sheriffId === user.uid || deputies.includes(user.uid)));
                        const remainSec = Math.max(0, 3600 - Math.floor(policeStipendOnlineSec));
                        const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
                        const ss = String(remainSec % 60).padStart(2, '0');
                        const canClaimStipend = isSheriffOrDeputy && remainSec === 0 && !claimingPoliceStipend;
                        return (
                        <div className="flex flex-col h-full space-y-4 overflow-y-auto">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-700 pb-2">
                                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                                    <img src={policeBadgeImageUrl} alt="Badge" className="w-6 h-6" />
                                    {t("Выборы в полиции")}
                                </h3>
                                {isSheriffOrDeputy && (
                                    <button
                                        type="button"
                                        disabled={!canClaimStipend}
                                        onClick={async () => {
                                            if (!onClaimPoliceStipend || !canClaimStipend) return;
                                            setClaimingPoliceStipend(true);
                                            try {
                                                const ok = await onClaimPoliceStipend();
                                                if (ok) setPoliceStipendOnlineSec(0);
                                            } finally {
                                                setClaimingPoliceStipend(false);
                                            }
                                        }}
                                        title={remainSec > 0 ? t("Таймер идёт только пока вы в онлайне") : t("Получить 1 рекомендацию")}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 border ${
                                            canClaimStipend
                                                ? 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white border-emerald-300/60 shadow-lg cursor-pointer'
                                                : 'bg-slate-800/80 text-slate-300 border-slate-600/60 cursor-not-allowed opacity-85'
                                        }`}
                                    >
                                        <span>🎖️</span>
                                        <span>{t("Оформить выплату от шерифского департамента")}</span>
                                        {remainSec > 0 && (
                                            <span className="ml-1 px-1.5 py-0.5 rounded bg-black/40 font-mono text-amber-300">
                                                {mm}:{ss}
                                            </span>
                                        )}
                                    </button>
                                )}
                            </div>

                            {/* Current Sheriff Info */}
                            <div className="bg-blue-900/30 p-3 rounded-lg border border-blue-500/50">
                                <h4 className="text-blue-300 font-medium mb-2">{t("Текущий шериф")}</h4>
                                {sheriffId ? (
                                    <div className="flex items-center gap-2">
                                        <img src="/last_appx/polise/16.webp" alt="Sheriff" className="w-10 h-10 rounded" />
                                        <div>
                                            <p className="text-white font-bold">{sheriffName || t("Шериф")}</p>
                                            <p className="text-xs text-gray-400">{t("Помощники:") + " "}{deputies.length}/6</p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-gray-400 text-sm">{t("В городе еще нет шерифа. Постройте полицейский участок, чтобы выдвинуть свою кандидатуру.")}</p>
                                )}
                            </div>

                            {/* Time until next elections */}
                            {(() => {
                                if (policeElectionEndTime > 0) {
                                    const timeLeft = Math.max(0, policeElectionEndTime - Date.now());
                                    if (timeLeft > 0) {
                                        const days = Math.floor(timeLeft / 86400000);
                                        const hours = Math.floor((timeLeft % 86400000) / 3600000);
                                        const minutes = Math.floor((timeLeft % 3600000) / 60000);
                                        const seconds = Math.floor((timeLeft % 60000) / 1000);

                                        let timeStr = '';
                                        if (days > 0) {
                                            timeStr = t("{0}д {1}ч", days, hours);
                                        } else {
                                            timeStr = t("{0}ч {1}м {2}с", hours, minutes, seconds);
                                        }

                                        const isOngoingElection = Object.keys(policeCandidates).length > 0;

                                        if (isOngoingElection) {
                                            return (
                                                <div className="bg-yellow-900/30 p-3 rounded-lg border border-yellow-500/50">
                                                    <p className="text-yellow-300 text-sm font-bold">

                                                        {t("До окончания выборов:") + " "}{timeStr}
                                                    </p>
                                                </div>
                                            );
                                        }
                                    }
                                }

                                if (sheriffId && firstElectionCompleted && policeElectionEndTime > Date.now()) {
                                    const timeLeft = policeElectionEndTime - Date.now();
                                    const days = Math.floor(timeLeft / 86400000);
                                    const hours = Math.floor((timeLeft % 86400000) / 3600000);
                                    return (
                                        <div className="bg-blue-900/30 p-3 rounded-lg border border-blue-500/50">
                                            <p className="text-blue-300 text-sm font-bold">

                                                {t("До следующих выборов на пост шерифа:") + " "}{days}{t("д") + " "}{hours}{t("ч")}
                                            </p>
                                        </div>
                                    );
                                }
                                return null;
                            })()}

                            {/* Candidates List */}
                            <div className="bg-gray-700/50 p-3 rounded-lg border border-gray-600">
                                <h4 className="text-gray-200 font-medium mb-3">{t("Претенденты на пост шерифа")}</h4>
                                {Object.keys(policeCandidates).length === 0 ? (
                                    <p className="text-gray-400 text-sm text-center py-4">{t("Пока нет кандидатов")}</p>
                                ) : (
                                    <div className="space-y-2 max-h-40 overflow-y-auto">
                                        {Object.entries(policeCandidates)
                                            .sort(([, a], [, b]) => b.votes - a.votes)
                                            .slice(0, 10)
                                            .map(([uid, data]) => {
                                                const playerInfo = allUsers[uid];
                                                return (
                                                    <div
                                                        key={uid}
                                                        className={`flex items-center justify-between p-2 rounded ${uid === user?.uid ? 'bg-blue-900/50 border border-blue-500' : 'bg-gray-800/50'}`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-gray-300 text-sm">{playerInfo?.name || t("Игрок")}</span>
                                                            <span className="text-xs text-gray-500">{t("Голоса:") + " "}{data.votes}</span>
                                                            <span className="text-xs text-yellow-500">{t("Банк:") + " "}{data.bank.toLocaleString()}</span>
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                onClick={() => onOpenPoliceVotingModal(uid)}
                                                                className="p-1 bg-green-600 hover:bg-green-500 rounded text-white text-sm"
                                                                title={t("Голосовать (1000 монет, 100 энергии)")}
                                                            >
                                                                V
                                                            </button>
                                                            <button
                                                                className="p-1 bg-red-600 hover:bg-red-500 rounded text-white text-sm opacity-50 cursor-not-allowed"
                                                                title={t("Против (не реализовано)")}
                                                            >
                                                                X
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                )}
                            </div>

                            {/* Become Candidate Button */}
                            {(() => {
                                const hasPoliceStation = placedBuildings.some(b => b.buildingId === 308 && b.ownerId === user?.uid && !b.isConstructing);
                                const isAlreadyCandidate = policeCandidates[user?.uid || ''] !== undefined;
                                if (!hasPoliceStation) return null;
                                if (isKingOrQueen) return <p className="text-red-400 text-center">{t("Вы не можете быть кандидатом в шерифы, так как вы король или королева!")}</p>;
                                if (isAlreadyCandidate) return <p className="text-green-400 text-center">{t("Вы уже кандидат!")}</p>;
                                return (
                                    <button
                                        onClick={onBecomePoliceCandidate}
                                        className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg"
                                    >

                                        {t("Выдвинуть кандидатуру (10,000 монет)")}
                                    </button>
                                );
                            })()}

                            {/* Sheriff: Manage Deputies */}
                            {sheriffId === user?.uid && (
                                <div className="bg-green-900/30 p-3 rounded-lg border border-green-500/50">
                                    <h4 className="text-green-300 font-medium mb-3">{t("Управление помощниками (")}{deputies.length}/6)</h4>

                                    <div className="flex gap-2 mb-3">
                                        <input
                                            type="text"
                                            placeholder={t("Поиск игрока...")}
                                            value={policeSearchTerm}
                                            onChange={(e) => setPoliceSearchTerm(e.target.value)}
                                            className="flex-1 bg-gray-700 border border-gray-600 rounded px-3 py-2 text-sm text-white"
                                        />
                                    </div>

                                    {policeSearchTerm && (
                                        <div className="space-y-1 max-h-32 overflow-y-auto">
                                            {Object.entries(allUsers)
                                                .filter(([uid, p]) =>
                                                    p.name?.toLowerCase().includes(policeSearchTerm.toLowerCase()) &&
                                                    uid !== user?.uid &&
                                                    !deputies.includes(uid)
                                                )
                                                .slice(0, 5)
                                                .map(([uid, player]) => (
                                                    <div key={uid} className="flex items-center justify-between bg-gray-800/50 p-2 rounded">
                                                        <span className="text-sm text-gray-300">{player.name}</span>
                                                        <button
                                                            onClick={() => onAddDeputy(uid)}
                                                            disabled={deputies.length >= 6}
                                                            className="p-1 bg-green-600 hover:bg-green-500 rounded text-white text-sm"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                ))}
                                        </div>
                                    )}

                                    {deputies.length > 0 && (
                                        <div className="mt-3 space-y-1">
                                            <p className="text-xs text-gray-400">{t("Текущие помощники:")}</p>
                                            {deputies.map(depUid => {
                                                const depInfo = allUsers[depUid];
                                                return (
                                                    <div key={depUid} className="flex items-center justify-between bg-gray-800/50 p-2 rounded">
                                                        <span className="text-sm text-gray-300">{depInfo?.name || t("Игрок")}</span>
                                                        <button
                                                            onClick={() => onRemoveDeputy(depUid)}
                                                            className="p-1 bg-red-600 hover:bg-red-500 rounded text-white text-xs"
                                                        >

                                                            {t("Снять")}
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        );
                    })()}

                    {/* Achievements Tab */}
                    {activeProfileTab === 'achievements' && (
                        <div className="flex flex-col h-full overflow-hidden">
                            <AchievementsView
                                language={language}
                                isOwnProfile={true}
                                playerName={playerName || t("Игрок")}
                                playerAvatar={playerAvatar}
                                completedAchievements={completedAchievements}
                                claimedAchievements={claimedAchievements}
                                selectedTitle={selectedTitle}
                                stats={achievementStats}
                                percentages={achievementPercentages}
                                onClaimReward={onClaimAchievementReward}
                                onClaimAllRewards={onClaimAllAchievementRewards}
                                claimableIds={claimableAchievementIds}
                                isClaiming={isClaimingAchievements}
                                onSelectTitle={onSelectTitle}
                            />
                        </div>
                    )}
                </div>
            </div>

            {showInviteFriendsModal && (
                <div
                    className="fixed inset-0 z-[10060] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                    onClick={() => setShowInviteFriendsModal(false)}
                >
                    <div
                        className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-slate-900 p-5 text-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-lg font-extrabold text-amber-300 flex items-center gap-2">
                                <span>🤝</span>
                                <span>{t("Пригласить друга")}</span>
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/40 text-xs font-mono text-amber-100">
                                    {referralsCount}
                                </span>
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowInviteFriendsModal(false)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                            >
                                <CloseIcon className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-slate-300 mb-3 leading-relaxed">
                            {t("Отправьте ссылку другу. Когда он перейдёт по ней, ваш ник автоматически подставится в промокод при регистрации. После прохождения обучения вы получите +10 💎 и +2000 🪙!")}
                        </p>

                        <div className="rounded-xl bg-slate-950/80 border border-slate-700/80 p-3 mb-4 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                {t("Ваша ссылка-приглашение")}
                            </div>
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    readOnly
                                    value={`${typeof window !== 'undefined' ? window.location.origin : ''}/?ref=${encodeURIComponent(playerName || user?.uid || '')}`}
                                    onFocus={(e) => e.currentTarget.select()}
                                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-amber-200 font-mono focus:outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        const url = `${window.location.origin}/?ref=${encodeURIComponent(playerName || user?.uid || '')}`;
                                        navigator.clipboard?.writeText(url);
                                        setInviteLinkCopied(true);
                                        setTimeout(() => setInviteLinkCopied(false), 2000);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                                >
                                    {inviteLinkCopied ? t("✔ Скопировано") : t("📋 Копировать")}
                                </button>
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {t("Промокод:")} <code className="text-yellow-400 font-bold">{playerName || user?.uid || ''}</code>
                            </div>
                        </div>

                        <div>
                            <div className="text-xs font-bold text-slate-300 mb-2">
                                {t("Приглашённые друзья")} ({referralsCount})
                            </div>
                            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                                {referralsLoading ? (
                                    <div className="text-xs text-slate-400 py-4 text-center">{t("Загрузка...")}</div>
                                ) : referralsList.length === 0 ? (
                                    <div className="text-xs text-slate-400 py-4 text-center rounded-xl bg-slate-800/40 border border-slate-700/50">
                                        {t("Пока нет приглашённых друзей")}
                                    </div>
                                ) : (
                                    referralsList.map((refUser) => (
                                        <div
                                            key={refUser.id}
                                            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/60"
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-white">{refUser.name}</div>
                                                <div className="text-[11px] text-slate-400">{t("Уровень")}: {refUser.level}</div>
                                            </div>
                                            <div className={`text-[11px] font-bold px-2 py-1 rounded-lg ${
                                                refUser.referralRewardGranted
                                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                            }`}>
                                                {refUser.referralRewardGranted ? t("✔ +10 💎 получено") : t("⏳ Проходит обучение")}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const arePropsEqual = (prevProps: ProfileModalProps, nextProps: ProfileModalProps): boolean => {
    if (!prevProps.isOpen && !nextProps.isOpen) return true;
    if (prevProps.isOpen !== nextProps.isOpen) return false;
    if (prevProps.activeProfileTab !== nextProps.activeProfileTab) return false;

    if (
        prevProps.completedAchievements !== nextProps.completedAchievements ||
        prevProps.claimedAchievements !== nextProps.claimedAchievements ||
        prevProps.selectedTitle !== nextProps.selectedTitle ||
        prevProps.claimableAchievementIds !== nextProps.claimableAchievementIds ||
        prevProps.isClaimingAchievements !== nextProps.isClaimingAchievements ||
        prevProps.achievementStats !== nextProps.achievementStats ||
        prevProps.achievementPercentages !== nextProps.achievementPercentages ||
        prevProps.playerAvatar !== nextProps.playerAvatar ||
        prevProps.profileNameDraftStore !== nextProps.profileNameDraftStore ||
        prevProps.playerGender !== nextProps.playerGender ||
        prevProps.playerBuildingsCount !== nextProps.playerBuildingsCount ||
        prevProps.maxBuildings !== nextProps.maxBuildings ||
        prevProps.isAdmin !== nextProps.isAdmin ||
        prevProps.playerName !== nextProps.playerName ||
        prevProps.user?.uid !== nextProps.user?.uid ||
        prevProps.isInClan !== nextProps.isInClan ||
        prevProps.currentClan !== nextProps.currentClan ||
        prevProps.playerClanId !== nextProps.playerClanId ||
        prevProps.pendingClanInvite !== nextProps.pendingClanInvite ||
        prevProps.clanMembers !== nextProps.clanMembers ||
        prevProps.onLoadHistoryDay !== nextProps.onLoadHistoryDay ||
        prevProps.historyLoadState !== nextProps.historyLoadState ||
        prevProps.playerHistory !== nextProps.playerHistory ||
        prevProps.onTeleportToCoords !== nextProps.onTeleportToCoords ||
        prevProps.historyClearing !== nextProps.historyClearing ||
        prevProps.friends !== nextProps.friends ||
        prevProps.privateHistoryReady !== nextProps.privateHistoryReady ||
        prevProps.mailChats !== nextProps.mailChats ||
        prevProps.privateChats !== nextProps.privateChats ||
        prevProps.musicEnabled !== nextProps.musicEnabled ||
        prevProps.musicVolume !== nextProps.musicVolume ||
        prevProps.currentTrackIndex !== nextProps.currentTrackIndex ||
        prevProps.language !== nextProps.language ||
        prevProps.onLanguageChange !== nextProps.onLanguageChange ||
        prevProps.gameSoundsVolume !== nextProps.gameSoundsVolume ||
        prevProps.chatSoundPreferences !== nextProps.chatSoundPreferences ||
        prevProps.onToggleChatSound !== nextProps.onToggleChatSound ||
        prevProps.notificationSoundSelections !== nextProps.notificationSoundSelections ||
        prevProps.onSelectNotificationSound !== nextProps.onSelectNotificationSound ||
        prevProps.onPreviewNotificationSound !== nextProps.onPreviewNotificationSound ||
        prevProps.ownBombNoticesEnabled !== nextProps.ownBombNoticesEnabled ||
        prevProps.onOwnBombNoticesChange !== nextProps.onOwnBombNoticesChange ||
        prevProps.showZoneDebugButton !== nextProps.showZoneDebugButton ||
        prevProps.sheriffId !== nextProps.sheriffId ||
        prevProps.sheriffName !== nextProps.sheriffName ||
        prevProps.deputies !== nextProps.deputies ||
        prevProps.policeCandidates !== nextProps.policeCandidates ||
        prevProps.policeSearchTerm !== nextProps.policeSearchTerm ||
        prevProps.allUsers !== nextProps.allUsers ||
        prevProps.chatFontSize !== nextProps.chatFontSize ||
        prevProps.onSetChatFontSize !== nextProps.onSetChatFontSize ||
        prevProps.interfacePreset !== nextProps.interfacePreset ||
        prevProps.chatGuiStyle !== nextProps.chatGuiStyle ||
        prevProps.menuButtonStyle !== nextProps.menuButtonStyle ||
        prevProps.resourceTextureQuality !== nextProps.resourceTextureQuality ||
        prevProps.snowVisible !== nextProps.snowVisible ||
        prevProps.onSnowVisibleChange !== nextProps.onSnowVisibleChange ||
        prevProps.residentsVisible !== nextProps.residentsVisible ||
        prevProps.onResidentsVisibleChange !== nextProps.onResidentsVisibleChange ||
        prevProps.trafficVisible !== nextProps.trafficVisible ||
        prevProps.onTrafficVisibleChange !== nextProps.onTrafficVisibleChange ||
        prevProps.graphicsSettings !== nextProps.graphicsSettings ||
        prevProps.onGraphicsPresetChange !== nextProps.onGraphicsPresetChange ||
        prevProps.onGraphicsSettingToggle !== nextProps.onGraphicsSettingToggle ||
        prevProps.onMapTimersModeChange !== nextProps.onMapTimersModeChange ||
        prevProps.onRenderScaleChange !== nextProps.onRenderScaleChange ||
        prevProps.perfOverlayEnabled !== nextProps.perfOverlayEnabled ||
        prevProps.onPerfOverlayToggle !== nextProps.onPerfOverlayToggle ||
        prevProps.solidHudControls !== nextProps.solidHudControls ||
        prevProps.onSolidHudControlsChange !== nextProps.onSolidHudControlsChange ||
        prevProps.separateMonsters !== nextProps.separateMonsters ||
        prevProps.onSeparateMonstersChange !== nextProps.onSeparateMonstersChange ||
        prevProps.theftNoticesEnabled !== nextProps.theftNoticesEnabled ||
        prevProps.onTheftNoticesChange !== nextProps.onTheftNoticesChange ||
        prevProps.muteBuildingDamage !== nextProps.muteBuildingDamage ||
        prevProps.onMuteBuildingDamage !== nextProps.onMuteBuildingDamage ||
        prevProps.hasBrushHarvestResearch !== nextProps.hasBrushHarvestResearch ||
        prevProps.showBrushHarvestButton !== nextProps.showBrushHarvestButton ||
        prevProps.showTownButton !== nextProps.showTownButton ||
        prevProps.hotkeys !== nextProps.hotkeys
    ) {
        return false;
    }

    return true;
};

const ProfileHotkeysEditor: React.FC<{
    language: GameLanguage;
    hotkeys: HotkeyBindings;
    onHotkeyChange: (actionId: HotkeyActionId, newKey: string) => void;
    onResetHotkeys?: () => void;
}> = ({ language, hotkeys, onHotkeyChange, onResetHotkeys }) => {
    const [capturingId, setCapturingId] = React.useState<HotkeyActionId | null>(null);

    React.useEffect(() => {
        if (!capturingId) return;
        const onKeyDown = (event: KeyboardEvent) => {
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Escape') {
                setCapturingId(null);
                return;
            }
            const nextKey = eventToHotkeyKey(event);
            if (!nextKey) return;
            onHotkeyChange(capturingId, nextKey);
            setCapturingId(null);
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [capturingId, onHotkeyChange]);

    return (
        <div
            data-hotkey-capturing={capturingId ? 'true' : undefined}
            className="rounded-[10px] border border-white/10 bg-black/25 p-4 space-y-2.5"
        >
            <div className="flex items-center justify-between gap-2">
                <div>
                    <h4 className="text-md font-medium text-gray-200">
                        {language === 'en' ? 'Hotkeys' : 'Горячие клавиши'}
                    </h4>
                    <p className="text-xs text-gray-400">
                        {language === 'en'
                            ? 'Click a key button and press any letter/digit to rebind.'
                            : 'Нажмите на кнопку клавиши и нажмите нужную букву или цифру для переназначения.'}
                    </p>
                </div>
                {onResetHotkeys && (
                    <button
                        type="button"
                        onClick={() => {
                            setCapturingId(null);
                            onResetHotkeys();
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-white/15 bg-white/5 hover:bg-white/15 text-gray-200 cursor-pointer shrink-0"
                    >
                        {language === 'en' ? 'Reset' : 'Сбросить'}
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {HOTKEY_ACTION_META.map((item) => {
                    const isCapturing = capturingId === item.id;
                    return (
                        <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900/60 px-3 py-1.5"
                        >
                            <span className="text-xs sm:text-sm text-gray-200 truncate">
                                {language === 'en' ? item.labelEn : item.labelRu}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCapturingId(isCapturing ? null : item.id)}
                                className={`min-w-[54px] px-2.5 py-1 rounded-md text-xs font-black border transition cursor-pointer shrink-0 ${
                                    isCapturing
                                        ? 'border-amber-400 bg-amber-500/25 text-amber-200 animate-pulse'
                                        : 'border-white/20 bg-slate-800 hover:bg-slate-700 text-white'
                                }`}
                            >
                                {isCapturing ? '...' : hotkeys[item.id]}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export const ProfileModal = React.memo(ProfileModalComponent, arePropsEqual);
