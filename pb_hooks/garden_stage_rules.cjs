var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/game/farming/gardenTheft.ts
var gardenTheft_exports = {};
__export(gardenTheft_exports, {
  FINAL_GARDEN_STAGES: () => FINAL_GARDEN_STAGES,
  GARDEN_SKILL_COSTS: () => GARDEN_SKILL_COSTS,
  finalHarvestStage: () => finalHarvestStage,
  isSupportedGarden: () => isSupportedGarden
});
module.exports = __toCommonJS(gardenTheft_exports);

// src/game/farming/gardenBedLogic.ts
function getNextGardenBedStage(bid) {
  if (bid === 70) return 71;
  if (bid === 71) return 72;
  if (bid === 72) return 73;
  if (bid === 77) return 78;
  if (bid === 78) return 80;
  if (bid === 82) return 83;
  if (bid === 83) return 84;
  if (bid === 84) return 85;
  if (bid === 85) return 86;
  if (bid === 86) return 87;
  if (bid === 89) return 90;
  if (bid === 90) return 91;
  if (bid === 91) return 92;
  if (bid === 92) return 93;
  if (bid === 93) return 94;
  if (bid === 102) return 103;
  if (bid === 103) return 104;
  if (bid === 104) return 105;
  if (bid === 105) return 106;
  if (bid === 106) return 107;
  if (bid === 109) return 110;
  if (bid === 110) return 111;
  if (bid === 111) return 112;
  if (bid >= 240 && bid < 249) return bid + 1;
  if (bid >= 251 && bid < 259) return bid + 1;
  if (bid >= 274 && bid < 285) return bid + 1;
  if (bid >= 286 && bid < 295) return bid + 1;
  if (bid >= 313 && bid < 318) return bid + 1;
  if (bid >= 320 && bid < 323) return bid + 1;
  if (bid === 400) return 402;
  if (bid === 402) return 403;
  if (bid === 403) return 404;
  if (bid === 404) return 405;
  if (bid === 401) return 406;
  if (bid === 406) return 407;
  if (bid === 407) return 408;
  if (bid === 408) return 409;
  if (bid === 600) return 617;
  if (bid === 617) return 618;
  if (bid === 618) return 636;
  if (bid === 636) return 620;
  if (bid === 620) return 621;
  if (bid === 621) return 622;
  if (bid === 622) return 623;
  if (bid === 623) return 624;
  if (bid === 624) return 625;
  if (bid === 625) return 626;
  if (bid === 626) return 627;
  if (bid >= 628 && bid < 635) return bid + 1;
  return null;
}
function getGardenBedBaseStage(bid) {
  if (bid >= 70 && bid <= 73 || bid >= 77 && bid <= 80) return 70;
  if (bid >= 82 && bid <= 87 || bid >= 89 && bid <= 94) return 82;
  if (bid >= 102 && bid <= 107 || bid >= 109 && bid <= 112) return 102;
  if (bid >= 240 && bid <= 249 || bid >= 251 && bid <= 259) return 240;
  if (bid >= 274 && bid <= 285 || bid >= 286 && bid <= 295) return 274;
  if (bid >= 313 && bid <= 318 || bid >= 320 && bid <= 323) return 313;
  if (bid >= 400 && bid <= 409) return 400;
  if (bid === 600 || bid === 617 || bid === 618 || bid === 636 || bid >= 620 && bid <= 635) return 600;
  return null;
}

// src/game/farming/gardenTheft.ts
var GARDEN_SKILL_COSTS = { master: 1e5, help: 25e4, defense: 1e5 };
var FINAL_GARDEN_STAGES = /* @__PURE__ */ new Set([73, 80, 87, 94, 107, 112, 249, 259, 285, 295, 318, 323, 405, 409, 627, 635]);
var SUPER_BRANCHES = {
  73: [77, 0.2],
  87: [89, 0.013],
  107: [109, 0.013],
  249: [251, 0.013],
  285: [286, 0.013],
  318: [320, 0.013],
  405: [401, 0.2],
  627: [628, 0.45]
};
function isSupportedGarden(id) {
  return getGardenBedBaseStage(id) !== null && (FINAL_GARDEN_STAGES.has(id) || getNextGardenBedStage(id) !== null || id === 79);
}
function finalHarvestStage(id, roll) {
  const branch = SUPER_BRANCHES[id];
  return branch && roll < branch[1] ? branch[0] : null;
}
