(function(global){
  "use strict";

  var TRANSFER_CONFIG = {
    supportedSpecies: {
      goldfish: {
        spId: 0,
        visualKey: "baby_fish",
        defaultName: "Малёк золотой рыбки",
        defaultRarity: "common",
        defaultTintProfile: "golden",
        startGrowth: 0,
        startSatiety: 70,
        startMood: 70
      }
    }
  };

  function ensureTransferHistory(s){
    if(!s || typeof s !== "object") return { fishIds: {}, operationIds: {} };
    if(!s.transferHistory || typeof s.transferHistory !== "object"){
      s.transferHistory = { fishIds: {}, operationIds: {} };
    }
    if(!s.transferHistory.fishIds || typeof s.transferHistory.fishIds !== "object"){
      s.transferHistory.fishIds = {};
    }
    if(!s.transferHistory.operationIds || typeof s.transferHistory.operationIds !== "object"){
      s.transferHistory.operationIds = {};
    }
    return s.transferHistory;
  }

  function getActivePets(s){
    if(!s || !Array.isArray(s.pets)) return [];
    return s.pets.filter(function(p){ return p && !p._legacyHidden; });
  }

  function getCapacity(s){
    if(global.AquariumLevelSystem && typeof global.AquariumLevelSystem.getCapacity === "function"){
      return global.AquariumLevelSystem.getCapacity(s);
    }
    return (s && typeof s.slots === "number") ? s.slots : 6;
  }

  function getAvailableCapacity(s){
    return Math.max(0, getCapacity(s) - getActivePets(s).length);
  }

  function isDuplicate(s, fishId, operationId){
    var hist = ensureTransferHistory(s);
    if(fishId && hist.fishIds[String(fishId)]) return true;
    if(operationId && hist.operationIds[String(operationId)]) return true;
    if(s && Array.isArray(s.pets) && fishId){
      for(var i = 0; i < s.pets.length; i++){
        var p = s.pets[i];
        if(p && !p._legacyHidden && p.sourceFishId && String(p.sourceFishId) === String(fishId)) return true;
      }
    }
    return false;
  }

  function canReceiveFish(s, payload){
    if(!s || typeof s !== "object"){
      return { ok: false, code: "INVALID_STATE", reason: "Состояние океанариума не инициализировано" };
    }
    if(!payload || typeof payload !== "object"){
      return { ok: false, code: "INVALID_PAYLOAD", reason: "Некорректные данные передачи" };
    }
    var speciesKey = String(payload.speciesKey || "");
    var spec = TRANSFER_CONFIG.supportedSpecies[speciesKey];
    if(!spec){
      return { ok: false, code: "UNSUPPORTED_SPECIES", reason: "Вид «" + speciesKey + "» пока не поддерживается в океанариуме" };
    }
    var fishId = payload.fishId ? String(payload.fishId) : "";
    var operationId = payload.operationId ? String(payload.operationId) : "";
    if(!fishId || !operationId){
      return { ok: false, code: "MISSING_IDS", reason: "Требуются fishId и operationId" };
    }
    if(isDuplicate(s, fishId, operationId)){
      return { ok: false, code: "DUPLICATE_TRANSFER", reason: "Эта рыбка или операция уже была передана" };
    }
    if(getAvailableCapacity(s) <= 0){
      return { ok: false, code: "AQUARIUM_FULL", reason: "В океанариуме нет свободных мест" };
    }
    return { ok: true, code: "OK", reason: "" };
  }

  function receiveFishFromMainGame(s, payload, opts){
    var check = canReceiveFish(s, payload);
    if(!check.ok){
      return { ok: false, code: check.code, reason: check.reason, pet: null };
    }
    opts = opts || {};
    var speciesKey = String(payload.speciesKey);
    var spec = TRANSFER_CONFIG.supportedSpecies[speciesKey];
    var fishId = String(payload.fishId);
    var operationId = String(payload.operationId);
    var nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
    var cleanName = (typeof payload.name === "string" && payload.name.trim()) ? payload.name.trim() : spec.defaultName;

    var pet = {
      uid: Math.random().toString(36).slice(2) + nowMs.toString(36),
      id: "tr_" + fishId,
      sourceFishId: fishId,
      transferOpId: operationId,
      sp: spec.spId,
      speciesKey: speciesKey,
      visualKey: spec.visualKey,
      lifeStage: "juvenile",
      tintProfile: payload.tintProfile || spec.defaultTintProfile,
      tint: null,
      rarity: payload.rarity || spec.defaultRarity,
      name: cleanName,
      born: nowMs,
      arrivedAt: nowMs,
      growth: spec.startGrowth,
      sat: spec.startSatiety,
      mood: spec.startMood,
      golden: false,
      lastTick: nowMs,
      lastUpdated: nowMs,
      petCd: 0,
      coinAcc: 0,
      depth: 0.35 + Math.random() * 0.35
    };

    var hist = ensureTransferHistory(s);
    hist.fishIds[fishId] = nowMs;
    hist.operationIds[operationId] = nowMs;

    if(!Array.isArray(s.pets)) s.pets = [];
    s.pets.push(pet);

    if(typeof opts.onPetCreated === "function"){
      opts.onPetCreated(pet);
    }

    return { ok: true, code: "OK", reason: "", pet: pet };
  }

  global.TRANSFER_CONFIG = TRANSFER_CONFIG;
  global.AquariumTransferSystem = {
    TRANSFER_CONFIG: TRANSFER_CONFIG,
    ensureTransferHistory: ensureTransferHistory,
    getAvailableCapacity: getAvailableCapacity,
    isDuplicate: isDuplicate,
    canReceiveFish: canReceiveFish,
    receiveFishFromMainGame: receiveFishFromMainGame
  };
})(window);
