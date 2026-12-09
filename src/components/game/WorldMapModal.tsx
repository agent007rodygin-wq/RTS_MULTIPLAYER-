import { useMainMenuLanguage } from './mainMenu/language';
import React, { memo, useState, useEffect, useMemo } from 'react';
import { ClanIcon } from '../../../components/IconComponents';
import { ZONES_X, ZONES_Y, ZONE_SIZE } from '../../world.js';
import type { Building, PlacedBuilding, Clan } from '../../../types';
import { db, collection, query, where, getDocs } from '../../pocketbase';

export interface WorldMapModalProps {
    isOpen: boolean;
    onClose: () => void;
    townHallLocation: { x: number; y: number } | null;
    placedBuildings: PlacedBuilding[];
    buildingData: Building[];
    playCloseSound: () => void;
    clans?: Clan[];
    allUsers?: Record<string, any>;
    currentClan?: Clan | null;
    currentUserUid?: string;
    playerEnergy?: number;
    playerGold?: number;
    onTeleportToSector?: (col: number, row: number, targetX?: number, targetY?: number, buildingName?: string) => void;
    coinImageUrl?: string;
    currentSector?: { col: number; row: number } | null;
}

const WATCHTOWER_IDS = [801, 214, 215, 216];
const BANDIT_CASTLE_IDS = [800, 373, 374, 375, 376, 377, 378, 379, 380, 386, 387, 388, 389, 415, 416, 451];

interface PendingTeleportSector {
    col: number;
    row: number;
    clanName?: string;
    hasTownHall?: boolean;
    targetX?: number;
    targetY?: number;
    buildingName?: string;
}

const WorldMapModalComponent: React.FC<WorldMapModalProps> = ({
    isOpen,
    onClose,
    townHallLocation,
    placedBuildings,
    buildingData,
    playCloseSound,
    clans = [],
    allUsers = {},
    currentClan = null,
    currentUserUid,
    playerEnergy = 0,
    playerGold = 0,
    onTeleportToSector,
    coinImageUrl,
    currentSector
}) => {
    const { t } = useMainMenuLanguage();
    const [pendingTeleport, setPendingTeleport] = useState<PendingTeleportSector | null>(null);
    const [remoteClanBuildings, setRemoteClanBuildings] = useState<PlacedBuilding[]>([]);
    const [showMyBuildings, setShowMyBuildings] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState('Жильё');
    const [selectedOwnedBuildingId, setSelectedOwnedBuildingId] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) {
            setPendingTeleport(null);
            return;
        }

        let cancelled = false;
        const fetchClanBuildings = async () => {
            try {
                const buildingsCol = collection(db, 'buildings');
                const clanBuildingIdStrings = Array.from(new Set([
                    ...buildingData
                        .filter(b => b.category === 'Клан' || (b.name && (b.name.includes('Бандитский замок') || b.name.includes('Сторожевая башня'))))
                        .map(b => String(b.id)),
                    ...BANDIT_CASTLE_IDS.map(String),
                    ...WATCHTOWER_IDS.map(String)
                ]));
                const q = query(buildingsCol, where('buildingId', 'in', clanBuildingIdStrings));
                const snap = await getDocs(q);
                if (cancelled) return;
                const fetched: PlacedBuilding[] = [];
                snap.docs.forEach(d => {
                    const data = d.data() as PlacedBuilding;
                    fetched.push({ ...data, id: String(d.id) });
                });
                setRemoteClanBuildings(fetched);
            } catch (e) {
                console.warn('[WorldMapModal] Failed to fetch clan buildings directly:', e);
            }
        };
        fetchClanBuildings();
        return () => { cancelled = true; };
    }, [isOpen, buildingData]);

    const allMapBuildings = useMemo(() => {
        if (remoteClanBuildings.length === 0) return placedBuildings;
        const map = new Map<string, PlacedBuilding>();
        placedBuildings.forEach(b => map.set(String(b.id), b));
        remoteClanBuildings.forEach(b => {
            const id = String(b.id);
            if (!map.has(id)) {
                map.set(id, b);
            }
        });
        return Array.from(map.values());
    }, [placedBuildings, remoteClanBuildings]);

    const ownedBuildings = useMemo(() => placedBuildings
        .filter(building => currentUserUid
            ? building.ownerId === currentUserUid
            : building.ownerId === '0' || building.isLocal)
        .filter(building => !building.isDestroying && (building.hp === undefined || building.hp > 0))
        .map(building => ({ building, info: buildingData.find(item => Number(item.id) === Number(building.buildingId)) }))
        .filter((entry): entry is { building: PlacedBuilding; info: Building } => Boolean(entry.info))
        .sort((a, b) => a.info.name.localeCompare(b.info.name, 'ru')),
    [placedBuildings, currentUserUid, buildingData]);

    const buildingCategories = useMemo(() => {
        const canonical = ['Жильё', 'Грядки', 'Производство', 'Дороги', 'Бизнес', 'Декор', 'Буквы', 'Защита', 'Монстры', 'Клан', 'Подарки', 'Статуи', 'Специальное', 'Остальные'];
        const categoryFor = (category: string) => {
            if (category === 'Жилые' || category === 'Центр города') return 'Жильё';
            if (category === 'Заводы' || category === 'Хранилище') return 'Производство';
            if (category === 'Дороги и стены') return 'Дороги';
            if (category === 'Спецальное' || category === 'Специальные') return 'Специальное';
            return canonical.includes(category) ? category : 'Остальные';
        };
        return canonical.map(category => ({
            name: category,
            entries: ownedBuildings.filter(entry => categoryFor(entry.info.category) === category)
        })).filter(category => category.entries.length > 0);
    }, [ownedBuildings]);

    const selectedBuildingEntry = useMemo(() => ownedBuildings.find(entry => String(entry.building.id) === selectedOwnedBuildingId) || null, [ownedBuildings, selectedOwnedBuildingId]);
    const visibleCategory = buildingCategories.some(category => category.name === selectedCategory)
        ? selectedCategory
        : buildingCategories[0]?.name || selectedCategory;
    const visibleCategoryEntries = buildingCategories.find(category => category.name === visibleCategory)?.entries || [];
    const categoryBuildingsBySector = useMemo(() => {
        const grouped = new Map<string, typeof visibleCategoryEntries>();
        visibleCategoryEntries.forEach(entry => {
            const col = Math.floor(entry.building.x / ZONE_SIZE);
            const row = Math.floor(entry.building.y / ZONE_SIZE);
            const key = `${col}_${row}`;
            const entries = grouped.get(key);
            if (entries) entries.push(entry);
            else grouped.set(key, [entry]);
        });
        return grouped;
    }, [visibleCategoryEntries]);

    if (!isOpen) return null;

    const handleClose = () => {
        setPendingTeleport(null);
        playCloseSound();
        onClose();
    };

    const TELEPORT_ENERGY_COST = 1;
    const TELEPORT_GOLD_COST = 500;
    const hasEnoughEnergy = playerEnergy >= TELEPORT_ENERGY_COST;
    const hasEnoughGold = playerGold >= TELEPORT_GOLD_COST;
    const canAfford = hasEnoughEnergy && hasEnoughGold;

    return (
        <div className="absolute inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm" onClick={handleClose}>
            <div className="relative flex flex-col" onClick={(e) => e.stopPropagation()} style={{ backgroundImage: 'url(/Gui/build_menu_bg.webp)', backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat', width: 'min(var(--ui-modal-width), calc(100vw - 32px))', height: 'min(var(--ui-modal-height), calc(100vh - 32px))', padding: 'var(--ui-modal-padding-top) var(--ui-modal-padding-right) var(--ui-modal-padding-bottom) var(--ui-modal-padding-left)', overflow: 'hidden' }}>
                {/* Title centered + close button */}
                <div className="flex items-center justify-center relative" style={{ padding: '0 8px', marginTop: '10px', marginBottom: '4px' }}>
                    <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', padding: '7px 28px', boxShadow: '0 2px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)' }}>
                        <h2 style={{ fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: '15px', color: '#e0e8f0', letterSpacing: '1px', textShadow: '0 2px 8px rgba(0,0,0,0.5)', margin: 0 }}>{t("Карта мира")}</h2>
                    </div>
                    <button type="button" onClick={() => setShowMyBuildings(value => !value)} style={{ position: 'absolute', right: '42px', top: 'calc(50% + 28px)', transform: 'translateY(-50%)', zIndex: 12, border: '1px solid rgba(96,165,250,0.65)', borderRadius: '9px', padding: '8px 12px', color: '#e5f1ff', background: showMyBuildings ? 'rgba(37,99,180,0.92)' : 'rgba(15,35,58,0.96)', font: '800 12px Nunito, sans-serif', cursor: 'pointer', boxShadow: '0 2px 12px rgba(0,0,0,0.5), 0 0 10px rgba(96,165,250,0.2)', whiteSpace: 'nowrap' }}>
                        {showMyBuildings ? '← Карта' : `Мои постройки${ownedBuildings.length ? ` · ${ownedBuildings.length}` : ''}`}
                    </button>
                    <button onClick={handleClose} className="absolute" style={{ right: '-19.5px', top: '7.5px', width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)', boxShadow: '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)', border: '1px solid rgba(96,165,250,0.4)', color: 'rgba(200,225,255,0.9)', transition: 'all 0.2s ease' }}
                      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 0 18px 6px rgba(96,165,250,0.55), 0 0 36px 12px rgba(96,165,250,0.25), inset 0 0 12px rgba(150,200,255,0.35)'; e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.4) 0%, rgba(60,130,220,0.2) 60%, transparent 100%)'; e.currentTarget.style.color = '#fff'; }}
                      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 0 12px 4px rgba(96,165,250,0.35), 0 0 24px 8px rgba(96,165,250,0.15), inset 0 0 8px rgba(150,200,255,0.2)'; e.currentTarget.style.background = 'radial-gradient(circle, rgba(100,180,255,0.25) 0%, rgba(60,130,220,0.10) 60%, transparent 100%)'; e.currentTarget.style.color = 'rgba(200,225,255,0.9)'; }}
                    >
                    </button>
                </div>
                <div className="build-menu-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '8px', display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: showMyBuildings ? '12px' : '0' }}>
                    {showMyBuildings && <div style={{ width: 'min(220px, 28vw)', height: 'min(500px, 68vh)', flexShrink: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '7px', padding: '8px', borderRadius: '12px', background: 'rgba(3,14,27,0.72)', border: '1px solid rgba(130,185,235,0.2)' }}>
                        <div className="build-menu-scroll" style={{ maxHeight: '42%', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {buildingCategories.map(category => (
                                <button key={category.name} type="button" onClick={() => { setSelectedCategory(category.name); setSelectedOwnedBuildingId(null); }} style={{ flexShrink: 0, textAlign: 'left', borderRadius: '8px', border: visibleCategory === category.name ? '1px solid rgba(110,180,255,0.75)' : '1px solid transparent', padding: '7px 9px', color: visibleCategory === category.name ? '#fff' : 'rgba(220,235,250,0.72)', background: visibleCategory === category.name ? 'rgba(45,105,180,0.72)' : 'rgba(65,100,135,0.16)', font: '700 11px Nunito, sans-serif', cursor: 'pointer' }}>
                                    {category.name} <span style={{ opacity: 0.72 }}>({category.entries.length})</span>
                                </button>
                            ))}
                        </div>
                        <div style={{ height: '1px', flexShrink: 0, background: 'rgba(160,200,235,0.16)' }} />
                        <div className="build-menu-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {visibleCategoryEntries.map(({ building, info }) => {
                                const col = Math.floor(building.x / ZONE_SIZE);
                                const row = Math.floor(building.y / ZONE_SIZE);
                                const isSelected = selectedOwnedBuildingId === String(building.id);
                                return <button key={String(building.id)} type="button" onClick={() => setSelectedOwnedBuildingId(String(building.id))} style={{ display: 'flex', alignItems: 'center', gap: '7px', width: '100%', minHeight: '44px', padding: '4px 6px', borderRadius: '8px', border: isSelected ? '1px solid rgba(52,211,153,0.85)' : '1px solid rgba(255,255,255,0.08)', color: '#e7f0fa', background: isSelected ? 'rgba(16,120,91,0.28)' : 'rgba(255,255,255,0.035)', textAlign: 'left', cursor: 'pointer' }}>
                                    <img src={info.imageUrl} alt="" style={{ width: '32px', height: '32px', objectFit: 'contain', flexShrink: 0, borderRadius: '5px', background: 'rgba(0,0,0,0.25)' }} />
                                    <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                        <span style={{ font: '700 11px Nunito, sans-serif', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{info.name}</span>
                                        <span style={{ font: '600 9px Nunito, sans-serif', color: 'rgba(200,220,240,0.65)' }}>Сектор {col + 1}-{row + 1}</span>
                                    </span>
                                </button>;
                            })}
                            {visibleCategoryEntries.length === 0 && <div style={{ padding: '14px 8px', color: 'rgba(220,235,250,0.55)', font: '600 11px Nunito, sans-serif', textAlign: 'center' }}>В этой категории пока нет построек</div>}
                        </div>
                    </div>}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${ZONES_X}, 1fr)` }}>
                        {Array.from({ length: ZONES_X * ZONES_Y }).map((_, index) => {
                            const row = Math.floor(index / ZONES_X);
                            const col = index % ZONES_X;

                            const hasTownHall = townHallLocation &&
                                Math.floor(townHallLocation.x / ZONE_SIZE) === col &&
                                Math.floor(townHallLocation.y / ZONE_SIZE) === row;

                            // Find all clan buildings in this zone/sector
                            const sectorClanBuildings = allMapBuildings.filter(b => {
                                const bCol = Math.floor(b.x / ZONE_SIZE);
                                const bRow = Math.floor(b.y / ZONE_SIZE);
                                if (bCol !== col || bRow !== row) return false;
                                if (typeof b.hp === 'number' && b.hp <= 0) return false;
                                const numBid = Number(b.buildingId);
                                const info = buildingData.find(i => Number(i.id) === numBid);
                                return (
                                    info?.category === 'Клан' ||
                                    WATCHTOWER_IDS.includes(numBid) ||
                                    BANDIT_CASTLE_IDS.includes(numBid) ||
                                    (info?.name && (info.name.includes('Бандитский замок') || info.name.includes('Сторожевая башня')))
                                );
                            });

                            // Primary clan building: prefer Bandit Castle, then Watchtower, then first clan building
                            const primaryClanBuilding = sectorClanBuildings.find(b => {
                                const numBid = Number(b.buildingId);
                                const info = buildingData.find(i => Number(i.id) === numBid);
                                return BANDIT_CASTLE_IDS.includes(numBid) || (info?.name && info.name.includes('Бандитский замок'));
                            }) || sectorClanBuildings.find(b => WATCHTOWER_IDS.includes(Number(b.buildingId))) || sectorClanBuildings[0];

                            // Resolve clan occupying this sector
                            let sectorClan: Clan | null = null;
                            if (primaryClanBuilding && clans && clans.length > 0) {
                                const ownerIdStr = String(primaryClanBuilding.ownerId || '');
                                if (currentUserUid && (ownerIdStr === currentUserUid || ownerIdStr === '0')) {
                                    sectorClan = currentClan || clans.find(c => c.leaderUid === currentUserUid || (c as any).leaderId === currentUserUid) || null;
                                }
                                if (!sectorClan && ownerIdStr && ownerIdStr !== '0') {
                                    sectorClan = clans.find(c => c.leaderUid === ownerIdStr || (c as any).leaderId === ownerIdStr) || null;
                                    if (!sectorClan && allUsers && allUsers[ownerIdStr]?.clanId) {
                                        const uClanId = Number(allUsers[ownerIdStr].clanId);
                                        sectorClan = clans.find(c => Number(c.id) === uClanId) || null;
                                    }
                                }
                                if (!sectorClan && (primaryClanBuilding as any).clanId) {
                                    const bClanId = Number((primaryClanBuilding as any).clanId);
                                    sectorClan = clans.find(c => Number(c.id) === bClanId) || null;
                                }
                                // Fallback: try other clan buildings in this zone
                                if (!sectorClan) {
                                    for (const b of sectorClanBuildings) {
                                        const oId = String(b.ownerId || '');
                                        if (oId && oId !== '0') {
                                            const found = clans.find(c => c.leaderUid === oId || (c as any).leaderId === oId) ||
                                                (allUsers && allUsers[oId]?.clanId ? clans.find(c => Number(c.id) === Number(allUsers[oId].clanId)) : null);
                                            if (found) {
                                                sectorClan = found;
                                                break;
                                            }
                                        }
                                        if ((b as any).clanId) {
                                            const bClanId = Number((b as any).clanId);
                                            const found = clans.find(c => Number(c.id) === bClanId);
                                            if (found) {
                                                sectorClan = found;
                                                break;
                                            }
                                        }
                                    }
                                }
                            }

                            const isOccupiedByClan = Boolean(sectorClan || primaryClanBuilding);
                            const isCurrentPlayerSector = Boolean(currentSector && currentSector.col === col && currentSector.row === row);
                            const isSelectedBuildingSector = Boolean(selectedBuildingEntry && Math.floor(selectedBuildingEntry.building.x / ZONE_SIZE) === col && Math.floor(selectedBuildingEntry.building.y / ZONE_SIZE) === row);
                            const sectorCategoryBuildings = categoryBuildingsBySector.get(`${col}_${row}`) || [];

                            return (
                                <div
                                    key={index}
                                    onClick={() => {
                                        setPendingTeleport({
                                            col,
                                            row,
                                            clanName: sectorClan?.name,
                                            hasTownHall: Boolean(hasTownHall)
                                        });
                                    }}
                                    style={{
                                        width: '96px',
                                        height: '96px',
                                        border: isSelectedBuildingSector ? '3px solid #34d399' : isCurrentPlayerSector ? '2px solid #34d399' : '1px solid rgba(255,255,255,0.12)',
                                        borderRadius: '6px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        position: 'relative',
                                        background: isCurrentPlayerSector
                                            ? 'rgba(16,185,129,0.18)'
                                            : isOccupiedByClan ? 'rgba(180,40,40,0.25)' : 'rgba(0,0,0,0.25)',
                                        boxShadow: isCurrentPlayerSector
                                            ? '0 0 16px rgba(16,185,129,0.5), inset 0 0 14px rgba(16,185,129,0.25)'
                                            : 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        overflow: 'hidden',
                                        padding: '4px'
                                    }}
                                    title={t("Сектор {0}-{1}{2}{3}{4} • Нажмите для телепортации", col + 1, row + 1, isCurrentPlayerSector ? t(" • (ВЫ ЗДЕСЬ)") : '', sectorClan ? t(" • Клан: {0}", sectorClan.name) : primaryClanBuilding ? t(" • Владения клана") : '', hasTownHall ? t(" • Ваш город") : '')}
                                    onMouseEnter={e => {
                                        e.currentTarget.style.borderColor = isCurrentPlayerSector ? '#6ee7b7' : 'rgba(96,165,250,0.7)';
                                        e.currentTarget.style.boxShadow = isCurrentPlayerSector
                                            ? '0 0 22px rgba(16,185,129,0.75), inset 0 0 18px rgba(16,185,129,0.35)'
                                            : '0 0 10px rgba(96,165,250,0.3)';
                                        e.currentTarget.style.background = isCurrentPlayerSector
                                            ? 'rgba(16,185,129,0.28)'
                                            : isOccupiedByClan ? 'rgba(180,40,40,0.4)' : 'rgba(96,165,250,0.15)';
                                    }}
                                    onMouseLeave={e => {
                                        e.currentTarget.style.borderColor = isCurrentPlayerSector ? '#34d399' : 'rgba(255,255,255,0.12)';
                                        e.currentTarget.style.boxShadow = isCurrentPlayerSector
                                            ? '0 0 16px rgba(16,185,129,0.5), inset 0 0 14px rgba(16,185,129,0.25)'
                                            : 'none';
                                        e.currentTarget.style.background = isCurrentPlayerSector
                                            ? 'rgba(16,185,129,0.18)'
                                            : isOccupiedByClan ? 'rgba(180,40,40,0.25)' : 'rgba(0,0,0,0.25)';
                                    }}
                                >
                                    {/* Current Player Animated Glowing Point ("Вы здесь") */}
                                    {isCurrentPlayerSector && (
                                        <div
                                            className="absolute z-20 flex items-center gap-1 pointer-events-none"
                                            style={{
                                                bottom: '4px',
                                                left: '4px',
                                                background: 'rgba(6, 78, 59, 0.75)',
                                                backdropFilter: 'blur(4px)',
                                                padding: '2px 5px',
                                                borderRadius: '9999px',
                                                border: '1px solid rgba(52, 211, 153, 0.7)',
                                                boxShadow: '0 2px 6px rgba(0,0,0,0.6)'
                                            }}
                                            title={t("Вы находитесь здесь")}
                                        >
                                            <div className="relative flex items-center justify-center" style={{ width: '12px', height: '12px' }}>
                                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                                                <span className="relative inline-flex rounded-full bg-emerald-400" style={{ width: '8px', height: '8px', boxShadow: '0 0 8px #34d399' }} />
                                            </div>
                                            <span style={{ fontFamily: 'Nunito, sans-serif', fontSize: '8px', fontWeight: 900, color: '#a7f3d0', letterSpacing: '0.3px', lineHeight: 1 }}>

                                                {t("ВЫ ЗДЕСЬ")}
                                            </span>
                                        </div>
                                    )}
                                    {/* Sector label in top-left */}
                                    <span style={{ position: 'absolute', top: '3px', left: '4px', fontFamily: 'Nunito, sans-serif', fontSize: '9px', fontWeight: 700, color: 'rgba(255,255,255,0.45)', zIndex: 2 }}>
                                        {col + 1}-{row + 1}
                                    </span>

                                    {/* Town Hall Star badge */}
                                    {hasTownHall && (
                                        <span
                                            className="animate-pulse"
                                            style={
                                                isOccupiedByClan
                                                    ? { position: 'absolute', top: '2px', right: '4px', fontSize: '18px', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.7))', zIndex: 3 }
                                                    : { fontSize: '26px', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.7))' }
                                            }
                                            title={t("Ваш город")}
                                        >
                                            ⭐
                                        </span>
                                    )}

                                    {/* Clan Emblem in the center of the sector */}
                                    {isOccupiedByClan && (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', marginTop: hasTownHall ? '6px' : '0' }}>
                                            {sectorClan?.avatarUrl ? (
                                                <div style={{
                                                    width: '42px',
                                                    height: '42px',
                                                    borderRadius: '8px',
                                                    overflow: 'hidden',
                                                    border: '1.5px solid rgba(248, 113, 113, 0.85)',
                                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.6), 0 0 10px rgba(239, 68, 68, 0.35)',
                                                    background: 'rgba(0, 0, 0, 0.5)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0
                                                }}>
                                                    <img
                                                        src={sectorClan.avatarUrl}
                                                        alt={sectorClan.name}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    />
                                                </div>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#f87171' }}>
                                                    <ClanIcon className="w-6 h-6" />
                                                </div>
                                            )}

                                            {sectorClan?.name && (
                                                <span style={{
                                                    marginTop: '2px',
                                                    fontSize: '9px',
                                                    fontWeight: 700,
                                                    color: '#fca5a5',
                                                    fontFamily: 'Nunito, sans-serif',
                                                    maxWidth: '86px',
                                                    whiteSpace: 'nowrap',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    textAlign: 'center',
                                                    textShadow: '0 1px 3px rgba(0,0,0,0.9)'
                                                }}>
                                                    {sectorClan.name}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    {showMyBuildings && sectorCategoryBuildings.map(({ building, info }) => {
                                        const localX = ((building.x % ZONE_SIZE) + ZONE_SIZE) % ZONE_SIZE;
                                        const localY = ((building.y % ZONE_SIZE) + ZONE_SIZE) % ZONE_SIZE;
                                        const markerX = Math.max(6, Math.min(94, 6 + (localX / ZONE_SIZE) * 82));
                                        const markerY = Math.max(8, Math.min(92, 8 + (localY / ZONE_SIZE) * 78));
                                        const isSelectedMarker = selectedOwnedBuildingId === String(building.id);
                                        return <button
                                            key={`building-marker-${building.id}`}
                                            type="button"
                                            aria-label={`${info.name}, сектор ${col + 1}-${row + 1}`}
                                            title={`${info.name} • сектор ${col + 1}-${row + 1} • нажмите для телепортации`}
                                            onClick={event => {
                                                event.stopPropagation();
                                                setSelectedOwnedBuildingId(String(building.id));
                                                setPendingTeleport({
                                                    col,
                                                    row,
                                                    targetX: building.x,
                                                    targetY: building.y,
                                                    buildingName: info.name,
                                                    hasTownHall: Boolean(hasTownHall)
                                                });
                                            }}
                                            style={{ position: 'absolute', left: `${markerX}%`, top: `${markerY}%`, transform: 'translate(-50%, -50%)', zIndex: 8, width: isSelectedMarker ? '16px' : '12px', height: isSelectedMarker ? '16px' : '12px', padding: 0, borderRadius: '50%', border: '2px solid rgba(220,255,245,0.95)', background: isSelectedMarker ? '#fbbf24' : '#34d399', boxShadow: isSelectedMarker ? '0 0 12px 4px rgba(251,191,36,0.7)' : '0 0 9px 3px rgba(52,211,153,0.62)', cursor: 'pointer' }}
                                        />;
                                    })}
                                </div>
                            );
                        })}
                    </div>
                    <div style={{ marginTop: '12px', textAlign: 'center', fontFamily: 'Nunito, sans-serif', fontSize: '11px', fontWeight: 600, color: 'rgba(255,255,255,0.45)' }}>

                        {t("Звездочкой отмечено ваше главное здание. Зеленой точкой — ваше текущее положение. Эмблемы и замки обозначают владения кланов.")}
                    </div>
                    {selectedBuildingEntry && showMyBuildings && (() => {
                        const col = Math.floor(selectedBuildingEntry.building.x / ZONE_SIZE);
                        const row = Math.floor(selectedBuildingEntry.building.y / ZONE_SIZE);
                        return <div style={{ marginTop: '8px', color: '#c7f9e8', font: '700 11px Nunito, sans-serif', textAlign: 'center' }}>{selectedBuildingEntry.info.name} · сектор {col + 1}-{row + 1}</div>;
                    })()}
                    </div>
                </div>

                {/* Teleport Confirmation Modal */}
                {pendingTeleport && (
                    <div
                        className="absolute inset-0 z-30 flex items-center justify-center p-4"
                        style={{
                            background: 'rgba(5, 10, 20, 0.78)',
                            backdropFilter: 'blur(8px)',
                            WebkitBackdropFilter: 'blur(8px)'
                        }}
                        onClick={() => setPendingTeleport(null)}
                    >
                        <div
                            className="relative w-full max-w-sm rounded-2xl p-5 text-white flex flex-col items-center text-center shadow-2xl"
                            onClick={e => e.stopPropagation()}
                            style={{
                                background: 'linear-gradient(180deg, #182234 0%, #0e1522 100%)',
                                border: '1.5px solid rgba(96, 165, 250, 0.45)',
                                boxShadow: '0 12px 40px rgba(0, 0, 0, 0.8), 0 0 24px rgba(59, 130, 246, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.15)',
                                fontFamily: 'Nunito, sans-serif'
                            }}
                        >
                            {/* Close button X */}
                            <button
                                type="button"
                                onClick={() => setPendingTeleport(null)}
                                style={{
                                    position: 'absolute',
                                    top: '12px',
                                    right: '12px',
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    background: 'rgba(255, 255, 255, 0.08)',
                                    border: '1px solid rgba(255, 255, 255, 0.15)',
                                    color: 'rgba(255, 255, 255, 0.7)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    fontSize: '14px',
                                    fontWeight: 700,
                                    transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={e => {
                                    e.currentTarget.style.background = 'rgba(239, 68, 68, 0.3)';
                                    e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.6)';
                                    e.currentTarget.style.color = '#fff';
                                }}
                                onMouseLeave={e => {
                                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
                                    e.currentTarget.style.color = 'rgba(255, 255, 255, 0.7)';
                                }}
                                title={t("Отмена")}
                            >
                                ✕
                            </button>

                            {/* Icon badge */}
                            <div
                                style={{
                                    width: '56px',
                                    height: '56px',
                                    borderRadius: '50%',
                                    background: 'radial-gradient(circle, rgba(59, 130, 246, 0.35) 0%, rgba(37, 99, 235, 0.1) 70%, transparent 100%)',
                                    border: '1.5px solid rgba(96, 165, 250, 0.55)',
                                    boxShadow: '0 0 16px rgba(59, 130, 246, 0.45), inset 0 0 10px rgba(96, 165, 250, 0.25)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '28px',
                                    marginBottom: '12px'
                                }}
                            >
                                🌀
                            </div>

                            {/* Title & confirmation text */}
                            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#f8fafc', letterSpacing: '0.3px', lineHeight: 1.25 }}>

                                {pendingTeleport.buildingName ? t("Подтвердить телепорт к постройке?") : t("Подтвердить телепорт в этот сектор?")}
                            </h3>

                            <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 700, color: '#93c5fd' }}>

                                {t("Сектор") + " "}{pendingTeleport.col + 1}-{pendingTeleport.row + 1}
                                {pendingTeleport.buildingName ? ` • ${pendingTeleport.buildingName}` : ''}
                                {pendingTeleport.hasTownHall ? t(" • ⭐ Ваш город") : pendingTeleport.clanName ? t(" • ⚔️ Клан: {0}", pendingTeleport.clanName) : ''}
                            </div>

                            {/* Cost Box */}
                            <div
                                style={{
                                    width: '100%',
                                    background: 'rgba(0, 0, 0, 0.35)',
                                    border: '1px solid rgba(255, 255, 255, 0.08)',
                                    borderRadius: '12px',
                                    padding: '12px 14px',
                                    marginTop: '14px',
                                    marginBottom: '16px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '8px',
                                    boxSizing: 'border-box'
                                }}
                            >
                                <div style={{ fontSize: '11px', fontWeight: 800, color: 'rgba(255, 255, 255, 0.5)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>

                                    {t("Стоимость телепорта:")}
                                </div>

                                <div style={{
                                    display: 'flex',
                                    alignItems: 'stretch',
                                    justifyContent: 'center',
                                    gap: 0,
                                    padding: '4px',
                                    borderRadius: '9px',
                                    border: `1px solid ${canAfford ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.45)'}`,
                                    background: 'rgba(2, 6, 23, 0.28)',
                                }}>
                                    {/* Energy cost */}
                                    <div
                                        style={{
                                            flex: 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            padding: '7px 10px',
                                            borderRight: '1px solid rgba(148, 163, 184, 0.2)',
                                        }}
                                    >
                                        <span style={{ fontSize: '16px' }}>⚡</span>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                            <span style={{ fontSize: '13px', fontWeight: 800, color: hasEnoughEnergy ? '#4ade80' : '#f87171' }}>

                                                {t("1 энергия")}
                                            </span>
                                            <span style={{ fontSize: '10px', color: 'rgba(255, 255, 255, 0.45)' }}>

                                                {t("у вас:") + " "}{playerEnergy}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Gold cost */}
                                    <div
                                        style={{
                                            flex: 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            padding: '7px 10px',
                                        }}
                                    >
                                        {coinImageUrl ? (
                                            <img src={coinImageUrl} alt={t("Монеты")} style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                                        ) : (
                                            <span style={{ fontSize: '16px' }}>🪙</span>
                                        )}
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                            <span style={{ fontSize: '13px', fontWeight: 800, color: hasEnoughGold ? '#4ade80' : '#f87171' }}>

                                                {t("500 монет")}
                                            </span>
                                            <span style={{ fontSize: '10px', color: 'rgba(255, 255, 255, 0.45)' }}>

                                                {t("у вас:") + " "}{playerGold.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {!canAfford && (
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#f87171', marginTop: '2px' }}>

                                        {t("⚠️ Недостаточно ресурсов для телепортации!")}
                                    </div>
                                )}
                            </div>

                            {/* Buttons Да / Нет */}
                            <div style={{ display: 'flex', width: '100%', gap: '10px', justifyContent: 'center' }}>
                                {/* Кнопка Нет */}
                                <button
                                    type="button"
                                    onClick={() => setPendingTeleport(null)}
                                    style={{
                                        flex: 1,
                                        padding: '10px 16px',
                                        borderRadius: '10px',
                                        fontWeight: 700,
                                        fontSize: '14px',
                                        color: '#cbd5e1',
                                        background: 'rgba(255, 255, 255, 0.08)',
                                        border: '1px solid rgba(255, 255, 255, 0.15)',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => {
                                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)';
                                        e.currentTarget.style.color = '#fff';
                                    }}
                                    onMouseLeave={e => {
                                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                                        e.currentTarget.style.color = '#cbd5e1';
                                    }}
                                >

                                    {t("Нет")}
                                </button>

                                {/* Кнопка Да */}
                                <button
                                    type="button"
                                    disabled={!canAfford}
                                    onClick={() => {
                                        if (!canAfford) {
                                            if (!hasEnoughEnergy) {
                                                alert(t("Недостаточно энергии! Требуется 1 энергия."));
                                            } else {
                                                alert(t("Недостаточно монет! Требуется 500 монет."));
                                            }
                                            return;
                                        }
                                        const col = pendingTeleport.col;
                                        const row = pendingTeleport.row;
                                        setPendingTeleport(null);
                                        onTeleportToSector?.(col, row, pendingTeleport.targetX, pendingTeleport.targetY, pendingTeleport.buildingName);
                                    }}
                                    style={{
                                        flex: 1,
                                        padding: '10px 16px',
                                        borderRadius: '10px',
                                        fontWeight: 800,
                                        fontSize: '14px',
                                        color: '#ffffff',
                                        background: canAfford
                                            ? 'linear-gradient(180deg, #16a34a 0%, #15803d 100%)'
                                            : 'rgba(75, 85, 99, 0.4)',
                                        border: canAfford ? '1px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.1)',
                                        boxShadow: canAfford
                                            ? '0 0 16px rgba(34, 197, 94, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3)'
                                            : 'none',
                                        cursor: canAfford ? 'pointer' : 'not-allowed',
                                        opacity: canAfford ? 1 : 0.5,
                                        transition: 'all 0.15s ease'
                                    }}
                                    onMouseEnter={e => {
                                        if (canAfford) {
                                            e.currentTarget.style.background = 'linear-gradient(180deg, #22c55e 0%, #16a34a 100%)';
                                            e.currentTarget.style.boxShadow = '0 0 20px rgba(34, 197, 94, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.4)';
                                        }
                                    }}
                                    onMouseLeave={e => {
                                        if (canAfford) {
                                            e.currentTarget.style.background = 'linear-gradient(180deg, #16a34a 0%, #15803d 100%)';
                                            e.currentTarget.style.boxShadow = '0 0 16px rgba(34, 197, 94, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3)';
                                        }
                                    }}
                                >

                                    {t("Да")}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export const WorldMapModal = memo(WorldMapModalComponent, (prev, next) => {
    if (!prev.isOpen && !next.isOpen) return true;
    if (prev.isOpen !== next.isOpen) return false;
    if (prev.townHallLocation?.x !== next.townHallLocation?.x || prev.townHallLocation?.y !== next.townHallLocation?.y) return false;
    if (prev.placedBuildings !== next.placedBuildings) return false;
    if (prev.buildingData !== next.buildingData) return false;
    if (prev.clans !== next.clans) return false;
    if (prev.currentClan !== next.currentClan) return false;
    if (prev.allUsers !== next.allUsers) return false;
    if (prev.currentUserUid !== next.currentUserUid) return false;
    if (prev.currentSector?.col !== next.currentSector?.col || prev.currentSector?.row !== next.currentSector?.row) return false;
    if (prev.playerEnergy !== next.playerEnergy) return false;
    if (prev.playerGold !== next.playerGold) return false;
    if (prev.coinImageUrl !== next.coinImageUrl) return false;
    if (prev.onTeleportToSector !== next.onTeleportToSector) return false;
    return true;
});
