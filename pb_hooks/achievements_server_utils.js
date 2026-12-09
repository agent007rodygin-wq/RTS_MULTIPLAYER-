/// <reference path="../pb_data/types.d.ts" />

var ACHIEVEMENTS_DATA = [
  {
    id: "woodcutter",
    statKey: "treesChopped",
    tiers: [
      { tier: 1, id: "woodcutter_1", name: "Первый сруб", target: 15, rubies: 1 },
      { tier: 2, id: "woodcutter_2", name: "Старший лесоруб", target: 100, rubies: 1 },
      { tier: 3, id: "woodcutter_3", name: "Лесоруб со стажем", target: 500, rubies: 1 }
    ]
  },
  {
    id: "builder",
    statKey: "buildingsBuilt",
    tiers: [
      { tier: 1, id: "builder_1", name: "Первый дом", target: 1, rubies: 1 },
      { tier: 2, id: "builder_2", name: "Опытный строитель", target: 10, rubies: 1 },
      { tier: 3, id: "builder_3", name: "Великий архитектор", target: 50, rubies: 1 }
    ]
  },
  {
    id: "millionaire",
    statKey: "gold",
    tiers: [
      { tier: 1, id: "millionaire_1", name: "Первый капитал", target: 10000, rubies: 1 },
      { tier: 2, id: "millionaire_2", name: "Золотой мешок", target: 100000, rubies: 1 },
      { tier: 3, id: "millionaire_3", name: "Миллионер", target: 1000000, rubies: 1 }
    ]
  },
  {
    id: "monster_hunter",
    statKey: "monstersDestroyed",
    tiers: [
      { tier: 1, id: "monster_hunter_1", name: "Первая охота", target: 1, rubies: 1 },
      { tier: 2, id: "monster_hunter_2", name: "Убийца чудовищ", target: 10, rubies: 1 },
      { tier: 3, id: "monster_hunter_3", name: "Гроза монстров", target: 50, rubies: 1 }
    ]
  },
  {
    id: "pioneer",
    statKey: "pioneerRank",
    tiers: [
      { tier: 1, id: "pioneer_1", name: "В числе 1000 первых", target: 1000, rubies: 1 },
      { tier: 2, id: "pioneer_2", name: "В числе 500 первых", target: 500, rubies: 1 },
      { tier: 3, id: "pioneer_3", name: "Первый среди первых", target: 100, rubies: 1 }
    ]
  },
  {
    id: "active_citizen",
    statKey: "playTimeTodayHours",
    tiers: [
      { tier: 1, id: "active_citizen_1", name: "Час в городе", target: 1, rubies: 1 },
      { tier: 2, id: "active_citizen_2", name: "Полдня на ногах", target: 3, rubies: 1 },
      { tier: 3, id: "active_citizen_3", name: "Неутомимый житель", target: 8, rubies: 1 }
    ]
  },
  {
    id: "veteran",
    statKey: "totalLoginDays",
    tiers: [
      { tier: 1, id: "login_days_1", name: "Первый визит", target: 1, rubies: 1 },
      { tier: 2, id: "login_days_2", name: "Неделя в строю", target: 7, rubies: 1 },
      { tier: 3, id: "login_days_3", name: "Месяц свершений", target: 30, rubies: 1 }
    ]
  },
  {
    id: "demolisher",
    statKey: "buildingsDestroyed",
    tiers: [
      { tier: 1, id: "demolisher_1", name: "Снос ветхости", target: 1, rubies: 1 },
      { tier: 2, id: "demolisher_2", name: "Мастер сноса", target: 5, rubies: 1 },
      { tier: 3, id: "demolisher_3", name: "Тотальное разрушение", target: 25, rubies: 1 }
    ]
  },
  {
    id: "thief",
    statKey: "theftsCommitted",
    tiers: [
      { tier: 1, id: "thief_1", name: "Первая вылазка", target: 1, rubies: 1 },
      { tier: 2, id: "thief_2", name: "Теневой вор", target: 10, rubies: 1 },
      { tier: 3, id: "thief_3", name: "Король теней", target: 50, rubies: 1 }
    ]
  },
  {
    id: "hero_level",
    statKey: "level",
    tiers: [
      { tier: 1, id: "hero_level_1", name: "Основы мастерства", target: 5, rubies: 1 },
      { tier: 2, id: "hero_level_2", name: "Мастер города", target: 10, rubies: 1 },
      { tier: 3, id: "hero_level_3", name: "Герой Басингсе", target: 20, rubies: 1 }
    ]
  },
  {
    id: "glory_master",
    statKey: "glory",
    tiers: [
      { tier: 1, id: "glory_master_1", name: "Первая слава", target: 100, rubies: 1 },
      { tier: 2, id: "glory_master_2", name: "Знаменитость", target: 1000, rubies: 1 },
      { tier: 3, id: "glory_master_3", name: "Легенда эпохи", target: 10000, rubies: 1 }
    ]
  },
  {
    id: "reputation_keeper",
    statKey: "reputation",
    tiers: [
      { tier: 1, id: "reputation_keeper_1", name: "Уважаемый житель", target: 10, rubies: 1 },
      { tier: 2, id: "reputation_keeper_2", name: "Народный любимец", target: 50, rubies: 1 },
      { tier: 3, id: "reputation_keeper_3", name: "Столп общества", target: 200, rubies: 1 }
    ]
  },
  {
    id: "social_butterfly",
    statKey: "friendsCount",
    tiers: [
      { tier: 1, id: "social_butterfly_1", name: "Первый союзник", target: 1, rubies: 1 },
      { tier: 2, id: "social_butterfly_2", name: "Компания единомышленников", target: 5, rubies: 1 },
      { tier: 3, id: "social_butterfly_3", name: "Широкий круг", target: 20, rubies: 1 }
    ]
  },
  {
    id: "trader",
    statKey: "marketTrades",
    tiers: [
      { tier: 1, id: "trader_1", name: "Первая сделка", target: 1, rubies: 1 },
      { tier: 2, id: "trader_2", name: "Торговый агент", target: 10, rubies: 1 },
      { tier: 3, id: "trader_3", name: "Купец первой гильдии", target: 50, rubies: 1 }
    ]
  },
  {
    id: "clan_warrior",
    statKey: "clanRankLevel",
    tiers: [
      { tier: 1, id: "clan_warrior_1", name: "Рекрут клана", target: 1, rubies: 1 },
      { tier: 2, id: "clan_warrior_2", name: "Офицер гильдии", target: 2, rubies: 1 },
      { tier: 3, id: "clan_warrior_3", name: "Владыка клана", target: 3, rubies: 1 }
    ]
  }
];

var TIER_LOOKUP = {};
for (var c = 0; c < ACHIEVEMENTS_DATA.length; c++) {
  var cat = ACHIEVEMENTS_DATA[c];
  for (var t = 0; t < cat.tiers.length; t++) {
    var tier = cat.tiers[t];
    TIER_LOOKUP[tier.id] = {
      category: cat,
      tier: tier
    };
  }
}

function parseUserData(record) {
  if (!record) return {};
  var raw = typeof record.getString === "function" ? record.getString("data") : record.get("data");
  if (!raw) return {};

  if (Array.isArray(raw)) {
    try {
      var decoded = "";
      for (var i = 0; i < raw.length; i++) decoded += String.fromCharCode(Number(raw[i]));
      var pb = JSON.parse(decoded);
      if (pb && typeof pb === "object" && !Array.isArray(pb)) return pb;
    } catch (_e) {}
  }

  if (typeof raw === "string") {
    try {
      var ps = JSON.parse(raw);
      if (ps && typeof ps === "object" && !Array.isArray(ps)) return ps;
    } catch (_e) {}
  }

  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  return {};
}

function countUserBuildings(app, userId) {
  try {
    var records = app.findRecordsByFilter("buildings", "ownerId = {:uid}", "", 200, 0, { uid: userId });
    return records ? records.length : 0;
  } catch (_e) {
    return 0;
  }
}

function getStatValue(statKey, userRecord, uData, app) {
  switch (statKey) {
    case "treesChopped":
      return Math.max(Number(userRecord.get("treesChopped") || 0), Number(uData.treesChopped || 0));
    case "buildingsBuilt":
      var builtCount = Math.max(Number(userRecord.get("buildingsBuilt") || 0), Number(uData.buildingsBuilt || 0));
      var placedCount = countUserBuildings(app, userRecord.id);
      return Math.max(builtCount, placedCount);
    case "gold":
      return Math.max(Number(userRecord.get("gold") || 0), Number(uData.peakGold || 0));
    case "monstersDestroyed":
      return Math.max(Number(userRecord.get("monstersDestroyed") || 0), Number(uData.monstersDestroyed || 0));
    case "pioneerRank":
      return Number(uData.joinNumber || 0);
    case "playTimeTodayHours":
      return Math.floor((Number(uData.playTimeTodaySeconds || 0) || 0) / 3600);
    case "totalLoginDays":
      return Math.max(1, Number(uData.totalLoginDays || 1));
    case "buildingsDestroyed":
      return Math.max(Number(userRecord.get("buildingsDestroyed") || 0), Number(uData.buildingsDestroyed || 0));
    case "theftsCommitted":
      return Math.max(Number(userRecord.get("theftsCommitted") || 0), Number(uData.theftsCommitted || 0));
    case "level":
      return Math.max(1, Number(userRecord.get("level") || 1), Number(uData.level || 1));
    case "glory":
      return Math.max(Number(userRecord.get("glory") || 0), Number(uData.glory || 0));
    case "reputation":
      return Math.max(Number(userRecord.get("reputation") || 0), Number(uData.reputation || 0));
    case "friendsCount":
      var friends = typeof userRecord.getString === "function" ? userRecord.getString("friends") : userRecord.get("friends");
      if (typeof friends === "string") {
        try { friends = JSON.parse(friends); } catch (_e) { friends = null; }
      }
      if (Array.isArray(friends)) return friends.length;
      if (Array.isArray(uData.friends)) return uData.friends.length;
      return 0;
    case "marketTrades":
      return Number(uData.marketTrades || 0);
    case "clanRankLevel":
      var clanId = String(userRecord.get("clanId") || uData.clanId || "").trim();
      if (!clanId) return 0;
      try {
        var clanRecord = app.findRecordById("clans", clanId);
        if (clanRecord && String(clanRecord.get("leaderId") || "") === userRecord.id) {
          return 3;
        }
      } catch (_e) {}
      var perms = uData.clanPermissions;
      if (perms && (perms.canInvite || perms.canGrantStars)) return 2;
      return 1;
    default:
      return 0;
  }
}

function checkTierCompletion(cat, tier, stats) {
  var val = stats[cat.statKey] !== undefined ? stats[cat.statKey] : 0;
  if (cat.statKey === "pioneerRank") {
    return val > 0 && val <= tier.target;
  }
  return val >= tier.target;
}

function claimAchievementRewards(txApp, authRecord, requestedTierId, claimAll, preview) {
  var userRecord = null;
  try {
    userRecord = txApp.findRecordById("users", authRecord.id);
  } catch (_e) {
    return { status: 404, body: { success: false, error: "USER_NOT_FOUND", message: "Пользователь не найден" } };
  }

  var uData = parseUserData(userRecord);
  var claimedList = Array.isArray(uData.claimedAchievements) ? uData.claimedAchievements.slice() : [];
  var claimedSet = {};
  for (var i = 0; i < claimedList.length; i++) {
    claimedSet[claimedList[i]] = true;
  }

  // Pre-calculate user stats
  var stats = {};
  for (var c = 0; c < ACHIEVEMENTS_DATA.length; c++) {
    var sk = ACHIEVEMENTS_DATA[c].statKey;
    if (stats[sk] === undefined) {
      stats[sk] = getStatValue(sk, userRecord, uData, txApp);
    }
  }

  // Find all fulfilled tiers and which ones are newly claimable
  var allCompleted = [];
  var eligibleTiers = [];
  var claimableIds = [];

  for (var c2 = 0; c2 < ACHIEVEMENTS_DATA.length; c2++) {
    var category = ACHIEVEMENTS_DATA[c2];
    for (var t = 0; t < category.tiers.length; t++) {
      var tier = category.tiers[t];
      if (checkTierCompletion(category, tier, stats)) {
        allCompleted.push(tier.id);
        if (!claimedSet[tier.id]) {
          claimableIds.push(tier.id);
          if (claimAll || tier.id === requestedTierId) {
            eligibleTiers.push(tier);
          }
        }
      }
    }
  }

  if (preview) {
    return {status: 200, body: {
      success: true, claimableIds: claimableIds, claimedAchievements: claimedList, achievements: allCompleted
    }};
  }

  if (eligibleTiers.length === 0) {
    return {
      status: 400,
      body: {
        success: false,
        error: "ALREADY_CLAIMED",
        message: "Награды за эти очивки уже получены или условия не выполнены.",
        claimableIds: claimableIds,
        claimedAchievements: claimedList,
        achievements: allCompleted,
        currentRubies: Number(userRecord.get("rubies") || 0)
      }
    };
  }

  var totalRubies = 0;
  var newlyClaimedIds = [];
  for (var k = 0; k < eligibleTiers.length; k++) {
    var elTier = eligibleTiers[k];
    totalRubies += elTier.rubies;
    newlyClaimedIds.push(elTier.id);
    claimedList.push(elTier.id);
    claimedSet[elTier.id] = true;
  }

  var currentRubies = Number(userRecord.get("rubies") || 0);
  var nextRubies = currentRubies + totalRubies;

  // Update user record atomically
  userRecord.set("rubies", nextRubies);
  uData.claimedAchievements = claimedList;
  uData.achievements = allCompleted;
  uData.rubies = nextRubies;
  userRecord.set("data", JSON.stringify(uData));
  txApp.save(userRecord);

  // Write history entry
  try {
    var histCol = txApp.findCollectionByNameOrId("history");
    var histRec = new Record(histCol);
    histRec.set("userId", userRecord.id);
    histRec.set("message", "Забраны награды за очивки: +" + totalRubies + " рубинов!");
    histRec.set("type", "achievement");
    histRec.set("timestamp", Date.now());
    txApp.save(histRec);
  } catch (_histErr) {}

  return {
    status: 200,
    body: {
      success: true,
      addedRubies: totalRubies,
      currentRubies: nextRubies,
      claimedAchievements: claimedList,
      achievements: allCompleted,
      claimableIds: claimableIds.filter(function(id) { return !claimedSet[id]; }),
      newlyClaimed: newlyClaimedIds
    }
  };
}

module.exports = {
  ACHIEVEMENTS_DATA: ACHIEVEMENTS_DATA,
  parseUserData: parseUserData,
  getStatValue: getStatValue,
  checkTierCompletion: checkTierCompletion,
  claimAchievementRewards: claimAchievementRewards
};
