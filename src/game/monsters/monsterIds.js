// @ts-check
// Leaf module: zero dependencies. Canonical monster type identifiers.

export const KILLING_HUT_ID = 70001;
export const KIND_SANTA_ID = 70002;
export const GORYNYCH_ID = 70003;
export const KOLOBOK_ID = 70004;
export const BABA_YAGA_ID = 70005;
export const BRONEKUR_ID = 70006;
export const KOTOFEY_ID = 70007;
export const TROLL_ID = 70008;
export const AIBOLIT_ID = 70009;
export const BIG_AIBOLIT_ID = 70010;

export const DRAGON_FOREMAN_ID = 70011;

export const BONE_STEWARD_ID = 70012;
export const isProductionHelper = id => [DRAGON_FOREMAN_ID, BONE_STEWARD_ID].includes(Number(id));
