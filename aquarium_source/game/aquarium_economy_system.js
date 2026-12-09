(function(global){
  "use strict";

  var RARITY_ALIAS = {
    c: "common",
    u: "uncommon",
    r: "rare",
    e: "epic",
    l: "legendary",
    common: "common",
    uncommon: "uncommon",
    rare: "rare",
    epic: "epic",
    legendary: "legendary"
  };

  var ECONOMY_CONFIG = {
    incomePerHour: {
      common: 5,
      uncommon: 10,
      rare: 20,
      epic: 40,
      legendary: 80
    },
    incomeMinSatiety: 50,
    incomeMinMood: 40,
    satietyDecayPerHour: 4,
    moodDecayPerHour: 2,
    growthMinSatiety: 50,
    growthMinMood: 40,
    defaultGrowthDurationSec: 7200,
    maxOfflineHours: 8,
    maxOfflineSimHours: 24,
    offlineStepSec: 10,
    dailyFreeFood: {
      foodId: "worms",
      amount: 4,
      cooldownMs: 24 * 3600 * 1000
    },
    releaseCrystals: {
      adult: 2,
      juvenile: 0
    },
    ageSellBonus: {
      default: {
        coinsPerDay: 2,
        maxMultiplier: 1.0
      },
      species: {
        goldfish: {
          coinsPerDay: 2,
          maxMultiplier: 1.0
        }
      }
    }
  };

  function clamp(v, a, b){
    return v < a ? a : (v > b ? b : v);
  }

  function toSafeNonNeg(val, fallback){
    var n = Number(val);
    if(!Number.isFinite(n) || n < 0) return fallback;
    return n;
  }

  function getHourlyIncomeRate(rarity){
    var key = RARITY_ALIAS[String(rarity || "c").toLowerCase()] || "common";
    var rate = ECONOMY_CONFIG.incomePerHour[key];
    return Number.isFinite(rate) ? rate : ECONOMY_CONFIG.incomePerHour.common;
  }

  function isAdult(pet){
    return !!pet && (pet.lifeStage === "adult" || pet.growth >= 100);
  }

  function canEarnIncome(pet){
    if(!pet || pet._legacyHidden) return false;
    if(!isAdult(pet)) return false;
    return pet.sat > ECONOMY_CONFIG.incomeMinSatiety && pet.mood > ECONOMY_CONFIG.incomeMinMood;
  }

  function getPetRarity(pet, speciesList){
    if(pet && pet.rarity) return pet.rarity;
    if(pet && speciesList && speciesList[pet.sp] && speciesList[pet.sp].rarity){
      return speciesList[pet.sp].rarity;
    }
    return "c";
  }

  function getPetHourlyIncome(pet, speciesList){
    if(!canEarnIncome(pet)) return 0;
    return getHourlyIncomeRate(getPetRarity(pet, speciesList));
  }

  function ensureState(s){
    if(!s || typeof s !== "object") return s;
    s.coins = toSafeNonNeg(s.coins, 0);
    s.pearls = toSafeNonNeg(s.pearls, 0);
    if(!s.inv || typeof s.inv !== "object"){
      s.inv = { worms: 0, brine: 0, algae: 0, fry: 0 };
    }
    if(!s.economy || typeof s.economy !== "object"){
      s.economy = { lastDailyFreeFoodAt: 0, totalOfflineCoins: 0 };
    }
    s.economy.lastDailyFreeFoodAt = toSafeNonNeg(s.economy.lastDailyFreeFoodAt, 0);
    s.economy.totalOfflineCoins = toSafeNonNeg(s.economy.totalOfflineCoins, 0);

    if(Array.isArray(s.pets)){
      for(var i = 0; i < s.pets.length; i++){
        var p = s.pets[i];
        if(!p) continue;
        p.sat = clamp(toSafeNonNeg(p.sat, 70), 0, 100);
        p.mood = clamp(toSafeNonNeg(p.mood, 85), 0, 100);
        p.growth = clamp(toSafeNonNeg(p.growth, isAdult(p) ? 100 : 0), 0, 100);
        p.coinAcc = toSafeNonNeg(p.coinAcc, 0);
      }
    }
    return s;
  }

  function stepPetStats(pet, dtRealSec, opts){
    if(!pet || pet._legacyHidden) return;
    var dt = toSafeNonNeg(dtRealSec, 0);
    if(dt <= 0) return;

    var hours = dt / 3600;
    pet.sat = clamp(pet.sat - ECONOMY_CONFIG.satietyDecayPerHour * hours, 0, 100);
    pet.mood = clamp(pet.mood - ECONOMY_CONFIG.moodDecayPerHour * hours, 0, 100);

    if(!isAdult(pet) && pet.growth < 100){
      if(pet.sat > ECONOMY_CONFIG.growthMinSatiety && pet.mood > ECONOMY_CONFIG.growthMinMood){
        var dur = (opts && opts.durationSec) ? opts.durationSec : ECONOMY_CONFIG.defaultGrowthDurationSec;
        pet.growth = clamp(pet.growth + (dt / Math.max(1, dur)) * 100, 0, 100);
        if(pet.growth >= 100 - 1e-6) pet.growth = 100;
      }
    }
    pet.lastUpdated = Date.now();
  }

  function stepPetIncome(s, pet, dtRealSec, speciesList){
    if(!s || !pet) return 0;
    var dt = toSafeNonNeg(dtRealSec, 0);
    if(dt <= 0) return 0;

    var rate = getPetHourlyIncome(pet, speciesList);
    if(rate <= 0) return 0;

    pet.coinAcc = toSafeNonNeg(pet.coinAcc, 0) + rate * (dt / 3600);
    if(pet.coinAcc >= 1 - 1e-9){
      var whole = Math.floor(pet.coinAcc + 1e-9);
      pet.coinAcc = Math.max(0, pet.coinAcc - whole);
      s.coins = toSafeNonNeg(s.coins, 0) + whole;
      return whole;
    }
    return 0;
  }

  function simulateOffline(s, elapsedRealSec, opts){
    ensureState(s);
    opts = opts || {};
    var speciesList = opts.speciesList || null;
    var getGrowthDuration = opts.getGrowthDuration || null;
    var getAdultVisualKey = opts.getAdultVisualKey || null;
    var levelSystem = opts.levelSystem || global.AquariumLevelSystem || null;

    var rawElapsed = toSafeNonNeg(elapsedRealSec, 0);
    var maxSimSec = ECONOMY_CONFIG.maxOfflineSimHours * 3600;
    var maxIncomeSec = ECONOMY_CONFIG.maxOfflineHours * 3600;
    var simTotalSec = Math.min(rawElapsed, maxSimSec);

    var result = {
      rawElapsedSec: rawElapsed,
      elapsedSimSec: simTotalSec,
      incomeSimSec: Math.min(simTotalSec, maxIncomeSec),
      coinsEarned: 0,
      maturedPets: [],
      xpEarned: 0,
      levelsGained: [],
      coinsFromLevels: 0,
      capacityGained: 0
    };

    if(simTotalSec <= 0 || !Array.isArray(s.pets) || !s.pets.length){
      return result;
    }

    var step = ECONOMY_CONFIG.offlineStepSec;
    var simTime = 0;

    while(simTime < simTotalSec){
      var chunk = Math.min(step, simTotalSec - simTime);
      var incomeChunk = 0;
      if(simTime < maxIncomeSec){
        incomeChunk = Math.min(chunk, maxIncomeSec - simTime);
      }

      for(var i = 0; i < s.pets.length; i++){
        var p = s.pets[i];
        if(!p || p._legacyHidden) continue;

        var dur = getGrowthDuration ? getGrowthDuration(p) : ECONOMY_CONFIG.defaultGrowthDurationSec;
        stepPetStats(p, chunk, { durationSec: dur });

        if(p.lifeStage !== "adult" && p.growth >= 100){
          p.lifeStage = "adult";
          p.visualKey = getAdultVisualKey ? getAdultVisualKey(p) : (p.visualKey || "goldfish");
          p.tintProfile = null;
          p.growth = 100;
          p._maturationVfxPlayed = true;
          result.maturedPets.push(p.id || p.name || ("pet_" + i));

          if(levelSystem && typeof levelSystem.awardBabyMaturation === "function"){
            var mRes = levelSystem.awardBabyMaturation(s, p, { silent: true });
            if(mRes && mRes.added > 0){
              result.xpEarned += mRes.added;
              if(mRes.levelsGained && mRes.levelsGained.length){
                result.levelsGained = result.levelsGained.concat(mRes.levelsGained);
              }
              result.coinsFromLevels += (mRes.coinsGained || 0);
              result.capacityGained += (mRes.capacityGained || 0);
            }
          }
        }

        if(incomeChunk > 0){
          result.coinsEarned += stepPetIncome(s, p, incomeChunk, speciesList);
        }
      }

      simTime += chunk;
    }

    if(result.coinsEarned > 0){
      s.economy.totalOfflineCoins = toSafeNonNeg(s.economy.totalOfflineCoins, 0) + result.coinsEarned;
    }

    return result;
  }

  function getDailyFreeFoodRemainingMs(s, nowMs){
    ensureState(s);
    var now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    var last = s.economy.lastDailyFreeFoodAt || 0;
    if(last <= 0) return 0;
    var elapsed = now - last;
    if(elapsed < 0) return 0;
    return Math.max(0, ECONOMY_CONFIG.dailyFreeFood.cooldownMs - elapsed);
  }

  function canClaimDailyFreeFood(s, nowMs){
    return getDailyFreeFoodRemainingMs(s, nowMs) <= 0;
  }

  function claimDailyFreeFood(s, nowMs){
    ensureState(s);
    var now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    var rem = getDailyFreeFoodRemainingMs(s, now);
    if(rem > 0){
      return { claimed: false, remainingMs: rem };
    }
    var cfg = ECONOMY_CONFIG.dailyFreeFood;
    s.economy.lastDailyFreeFoodAt = now;
    s.inv[cfg.foodId] = toSafeNonNeg(s.inv[cfg.foodId], 0) + cfg.amount;
    return {
      claimed: true,
      foodId: cfg.foodId,
      amount: cfg.amount,
      nextClaimAt: now + cfg.cooldownMs
    };
  }

  function formatCooldown(ms){
    var totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var pad = function(n){ return n < 10 ? "0" + n : String(n); };
    return pad(h) + ":" + pad(m);
  }

  function getPetAgeMs(pet, nowMs){
    if(!pet) return 0;
    var now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    var origin = Number.isFinite(Number(pet.arrivedAt)) ? Number(pet.arrivedAt) :
      (Number.isFinite(Number(pet.born)) ? Number(pet.born) : now);
    return Math.max(0, now - origin);
  }

  function formatPetAge(pet, nowMs){
    var ms = getPetAgeMs(pet, nowMs);
    var totalMin = Math.floor(ms / 60000);
    if(totalMin < 60){
      return totalMin + " мин";
    }
    var totalHours = Math.floor(totalMin / 60);
    var mins = totalMin % 60;
    if(totalHours < 24){
      return totalHours + " ч " + mins + " мин";
    }
    var days = Math.floor(totalHours / 24);
    var hours = totalHours % 24;
    return days + " д " + hours + " ч";
  }

  function getAgeSellBonus(pet, baseAdultPrice, nowMs){
    if(!pet || !isAdult(pet)) return 0;
    var base = toSafeNonNeg(baseAdultPrice, 0);
    if(base <= 0) return 0;
    var spKey = pet.speciesKey || "goldfish";
    var cfg = (ECONOMY_CONFIG.ageSellBonus && ECONOMY_CONFIG.ageSellBonus.species && ECONOMY_CONFIG.ageSellBonus.species[spKey])
      || (ECONOMY_CONFIG.ageSellBonus && ECONOMY_CONFIG.ageSellBonus.default)
      || { coinsPerDay: 2, maxMultiplier: 1.0 };
    var fullDays = Math.floor(getPetAgeMs(pet, nowMs) / (24 * 3600 * 1000));
    if(fullDays <= 0) return 0;
    var rawBonus = fullDays * (Number(cfg.coinsPerDay) || 0);
    var maxBonus = Math.round(base * (Number(cfg.maxMultiplier) || 1.0));
    return Math.max(0, Math.min(rawBonus, maxBonus));
  }

  function getReleaseCrystalReward(pet){
    if(!pet) return 0;
    return isAdult(pet) ? ECONOMY_CONFIG.releaseCrystals.adult : ECONOMY_CONFIG.releaseCrystals.juvenile;
  }

  global.ECONOMY_CONFIG = ECONOMY_CONFIG;
  global.AquariumEconomySystem = {
    ECONOMY_CONFIG: ECONOMY_CONFIG,
    ensureState: ensureState,
    getHourlyIncomeRate: getHourlyIncomeRate,
    canEarnIncome: canEarnIncome,
    getPetHourlyIncome: getPetHourlyIncome,
    stepPetStats: stepPetStats,
    stepPetIncome: stepPetIncome,
    simulateOffline: simulateOffline,
    getDailyFreeFoodRemainingMs: getDailyFreeFoodRemainingMs,
    canClaimDailyFreeFood: canClaimDailyFreeFood,
    claimDailyFreeFood: claimDailyFreeFood,
    formatCooldown: formatCooldown,
    getPetAgeMs: getPetAgeMs,
    formatPetAge: formatPetAge,
    getAgeSellBonus: getAgeSellBonus,
    getReleaseCrystalReward: getReleaseCrystalReward
  };
})(window);
