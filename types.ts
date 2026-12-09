
export interface ResourceInfo {
  id: number;
  name: string;
  amount?: number;
  chance?: number;
  frequency?: 'часто' | 'редко';
}

export interface Item {
  id: number;
  name: string;
  englishName?: string;
  description: string;
  category: 'Ресурсы' | 'Расходники';
  requiredFor?: ResourceInfo[];
  usedInWork?: ResourceInfo[];
  producedBy?: ResourceInfo[];
  sometimesProducedBy?: ResourceInfo[];
  dropsFrom?: ResourceInfo[];
  imageUrl: string;
  rubyPackQuantity?: number; // Amount of items received for 1 ruby
}

export interface DestructionInfo {
  resourceId: number; // ID of the weapon item (e.g. Firecracker)
  weaponName: string;
  amount: number;
  goldCost: number;
  energyCost: number;
  timeSeconds: number;
  damage?: number; // Damage dealt to the building
}

export enum BuildingType {
  Default = 'default',
  Storage = 'storage',
  TownHall = 'town_hall',
  Residential = 'residential'
}

export interface Building {
  id: number;
  name: string;
  englishName?: string;
  category: string;
  letterSubCategory?: 'english' | 'russian' | 'numbers';
  giftSubCategory?: 'main' | 'castles' | 'babies' | 'march8' | 'halloween' | 'valentine' | 'spring';
  decorSubCategory?: 'flags' | 'other';
  type?: BuildingType;
  price?: number;
  rubyPrice?: number;
  blackMarketRubyPrice?: number;
  buildable?: boolean;
  constructionRequirements: {
    resources?: ResourceInfo[];
    population?: number;
  };
  stats: {
    populationBonus?: number;
    constructionTimeSeconds?: number;
    takesPopulation?: number;
    accelerationCost?: number;
    durability: number;
    gloryOnExplosion: number;
    capacity?: string;
    workTime?: string;
    workTimeWithStatue?: string;
    produces?: ResourceInfo[];
    sometimesProduces?: ResourceInfo[];
    consumes?: ResourceInfo[];
    damage?: string;
    damageWithStatue?: string;
    monsterDamage?: string;
    monsterDamageWithStatue?: string;
    repair?: string;
    repairWithStatue?: string;
    hates?: string;
    loves?: string;
    permits?: number;
    bandCapacity?: number;
    chanceToCatchThief?: number;
    chanceForSuperResource?: number;
    givesCoins?: number;
    increasesGoldCapacity?: number;
    increasesEnergyCapacity?: number;
    workTimeSeconds?: number;
    workYieldGold?: number;
    isMonster?: boolean;
    moveIntervalSeconds?: number;
  };
  drops: {
    frequent?: ResourceInfo[];
    rare?: ResourceInfo[];
  };
  upgradesTo?: number;
  upgradeCost?: number;
  destructionInfo?: DestructionInfo[];
  description: string;
  englishDescription?: string;
  imageUrl: string;
  imagePrompt?: string;
}

export interface KotofeySettings {
  walkRoads: boolean;
  repairClan: boolean;
  repairClanGifts: boolean;
  repairFriends: boolean;
  repairFriendGifts: boolean;
  walkFriendRoads: boolean;
}

export interface TrollSettings {
  attackEnabled: boolean;
  walkRoads: boolean;
  walkFriendRoads: boolean;
  attackClan: boolean;
  attackFriends: boolean;
  attackNeutralMonsters: boolean;
  attackPlayerMonsters: boolean;
  boostOwnProduction: boolean;
}

export type GameEntity = Item | Building;

export interface DroppedItem {
  source?: 'destruction';
  id: string;
  x: number;
  y: number;
  zoneId?: string;
  itemId: number;
  amount: number;
  ownerId?: string; // Optional: if only specific player can pick it up
  ownerName?: string;
}

export interface ChestShareMeta {
  finderId?: string;
  finderName?: string;
  foundAt?: number;
  collectors?: string[];
}

export interface MapResource {
  id?: string;
  gameId?: string;
  x: number;
  y: number;
  zoneId?: string;
  hp: number;
  maxHp?: number;
  type: 'tree' | 'oil' | 'chest' | 'quarry' | 'arcade';
  /** Server-side chest share state (merged from the map_resources data JSON column). */
  data?: { chest?: ChestShareMeta };
  /** Convenience mirror of data.chest produced by the pocketbase adapter merge. */
  chest?: ChestShareMeta;
}

export interface PlacedBuilding {
  id: string | number;
  gameId?: string;
  tempId?: string;
  clientBuildTraceId?: string;
  x: number;
  y: number;
  zoneId?: string;
  buildingId: number;
  ownerId: string; // "0" for local player, or UID
  ownerName?: string;
  giftSenderName?: string;
  status?: 'pending' | 'normal' | 'error';
  syncState?: 'creating' | 'synced' | 'error';
  isConstructing: boolean;
  constructionEndTime: number;
  type?: BuildingType;
  isLocal?: boolean;
  workState?: 'idle' | 'working' | 'finished';
  gardenHarvestPhase?: 'claimed' | 'resetting' | null;
  gardenWorkerId?: string | null;
  workEndTime?: number;
  isDestroying?: boolean;
  destructionEndTime?: number;
  destructionStartedAt?: number;
  destructionExpiresAt?: number;
  destructionDurationMs?: number;
  destructionMaxLifetimeMs?: number;
  destructionStatus?: 'active' | 'finished';
  hp?: number;
  maxHp?: number;
  pendingDamage?: number;
  destructionCharge?: { resourceId: number; startedAt: number; commandId?: string };
  shieldHp?: number;
  shieldMaxHp?: number;
  taxRate?: number; // 0-50 percentage
  bank?: number; // Gold stored in building
  initiatorId?: string; // UID of the player who started an action
  lastMoveTime?: number;
  lastAttackTime?: number;
  protectionEndTime?: number; // Timestamp when protection expires
  isActive?: boolean;
  hostId?: string; // UID of the client responsible for AI logic
  timestamp?: number; // Legacy or explicit creation timestamp
  updated?: string; // PocketBase record revision time
  monsterWalkBridges?: boolean;
  monsterMode?: 'stand' | 'patrol' | 'guard'; // 'stand' = hold position, 'patrol' = roam and attack, 'guard' = hold position and attack in range
  kotofeySettings?: KotofeySettings;
  trollSettings?: TrollSettings;
  lastTrollBoostAt?: number;
  direction?: { dx: number; dy: number };
  attackDir?: { dx: number; dy: number };
  trebuchetChargingUntil?: number; // 5-second loading countdown end timestamp
  trebuchetAnimStart?: number; // Timestamp when trebuchet loading animation starts
  trebuchetLoaded?: boolean; // True when trebuchet is in loaded state (shows frame 16)
  trebuchetTargetX?: number; // Target tile X coordinate
  trebuchetTargetY?: number; // Target tile Y coordinate
  trebuchetTargetEntityId?: string | number; // Target entity (building or monster) ID
  trebuchetFireAt?: number; // 10-second countdown end timestamp when trebuchet fires
  trebuchetLaunchAnimStart?: number; // Timestamp when launch animation starts (16 frames over 2.5s)
  trebuchetMoveStartX?: number; // Starting tile X coordinate when moving
  trebuchetMoveStartY?: number; // Starting tile Y coordinate when moving
  trebuchetMoveTargetX?: number; // Target tile X coordinate when moving
  trebuchetMoveTargetY?: number; // Target tile Y coordinate when moving
  trebuchetMoveStartTime?: number; // Timestamp when trebuchet movement started
  trebuchetMoveDuration?: number; // Total duration in ms for the movement
  trebuchetMoveUntil?: number; // Timestamp when trebuchet movement completes
  trebuchetFacing?: 'up_right' | 'up_left' | 'down_left' | 'down_right' | 'right' | 'left'; // Current facing direction ('up_right', 'up_left', 'down_left', 'down_right')
  trebuchetMovePath?: Array<{ x: number; y: number }>; // Multi-step waypoint path for zigzag & obstacle navigation
  mortarFireAt?: number; // Timestamp when mortar starts firing animation
  mortarTargetX?: number; // Target tile X coordinate for mortar shell
  mortarTargetY?: number; // Target tile Y coordinate for mortar shell
  mortarTargetEntityId?: string | number; // Target monster entity ID
}

export interface VisualEffect {
  id: number;
  x: number;
  y: number;
  type: 'upgrade' | 'explosion' | 'shot' | 'flash';
  startTime: number;
  duration: number;
  createdAt: number;
  expiresAt: number;
  durationMs: number;
  maxLifetimeMs: number;
  status: 'active' | 'finished';
  targetX?: number;
  targetY?: number;
  isTrebuchetRock?: boolean;
  isMortarShell?: boolean;
  damage?: number;
  text?: string;
}

export interface MarketListing {
  id: number;
  sellerName: string;
  sellerId: string;
  resourceId: number;
  amount: number;
  price: number;
  currency: 'coins' | 'rubies';
}

export interface Clan {
  id: number;
  name: string;
  description: string;
  avatarUrl: string | null;
  coverUrl?: string;
  memberCapacity?: number;
  leaderName: string;
  leaderUid: string;
  membersCount: number;
  isPublic: boolean;
  allowInvites: boolean;
  invitePermissionLevel: number;
  starGrantPermissionLevel: number;
}

export interface HistoryEntry {
  id: string;
  message: string;
  timestamp: number;
  type: 'build' | 'move' | 'destroy' | 'economy' | 'social' | 'combat' | 'system' | 'attack' | 'movement' | 'defense' | 'achievement' | 'monster';
  teleportCoordinates?: { x: number; y: number };
}

export interface PrivateMessage {
  hiddenFor?: string[];
  id: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  recipientId?: string;
  recipientName?: string;
  text: string;
  imageUrl?: string;
  imageExpiresAt?: number;
  voiceUrl?: string;
  voiceDuration?: number;
  voiceExpiresAt?: number;
  teleportCoordinates?: { x: number; y: number };
  timestamp: number;
  read: boolean;
  participants: string[];
  senderName?: string;
  senderAvatar?: string;
  isAnonymous?: boolean;
  messageType?: 'mail' | 'private';
  reactions?: Record<string, string[]>;
  replyToId?: string;
  replyToText?: string;
  replyToSenderName?: string;
}

export interface Friend {
  name: string;
  uid?: string;
  addedAt: number;
}
