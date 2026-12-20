import type {
  BountyMetric,
  DailyMissionDef,
  DailyMissionProgress,
  DailySaveState,
  SaveData,
  WeaponSkinDef,
  WeaponSkinId,
} from './types';
import { WEAPON_SKINS, getWeaponSkin } from './weapons';

export const SWEEP_BONUS_COINS = 250;

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr: string): () => number {
  let state = hashSeed(seedStr) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

const RECON_POOL: Omit<DailyMissionDef, 'id' | 'tier'>[] = [
  {
    metric: 'enemy_kills',
    title: 'Frontier Sweep',
    hint: 'Eliminate hostiles across any campaign or custom sector.',
    target: 14,
    rewardCoins: 75,
  },
  {
    metric: 'crit_hits',
    title: 'Precision Marksman',
    hint: 'Land headshots, weak-spot hits, or airborne critical strikes.',
    target: 5,
    rewardCoins: 85,
  },
  {
    metric: 'sector_clears',
    title: 'Breach & Extract',
    hint: 'Clear any campaign sector and reach the extraction flag.',
    target: 1,
    rewardCoins: 80,
  },
];

const TACTICAL_POOL: Array<Omit<DailyMissionDef, 'id' | 'tier' | 'rewardSkin'>> = [
  {
    metric: 'ambush_hits',
    title: 'Ghost Ambush',
    hint: 'Break sight behind cover until Hidden, then fire ambush hits.',
    target: 4,
    rewardCoins: 130,
  },
  {
    metric: 'blast_kills',
    title: 'Demolition Expert',
    hint: 'Eliminate enemies or turrets using explosive barrels or Thumper GL.',
    target: 4,
    rewardCoins: 135,
  },
  {
    metric: 'combo_peak',
    title: 'Relentless Momentum',
    hint: 'Chain eliminations quickly to reach an ×8 Style Combo.',
    target: 8,
    rewardCoins: 125,
  },
];

const ELITE_POOL: Array<Omit<DailyMissionDef, 'id' | 'tier' | 'rewardSkin'>> = [
  {
    metric: 'crit_hits',
    title: 'Deadeye Vanguard',
    hint: 'Score 12 critical headshots, weak-spot, or aerial strikes.',
    target: 12,
    rewardCoins: 185,
  },
  {
    metric: 'enemy_kills',
    title: 'Syndicate Purge',
    hint: 'Eliminate 28 Syndicate troops, walkers, or automated turrets.',
    target: 28,
    rewardCoins: 190,
  },
  {
    metric: 'boss_kills',
    title: 'Command Decapitation',
    hint: 'Destroy a Sector Boss (Stage 5, 10, 15) or Bunker Core.',
    target: 1,
    rewardCoins: 210,
  },
];

const TACTICAL_SKINS: WeaponSkinId[] = ['gold_horizon', 'crimson_syndicate', 'emerald_viper'];
const ELITE_SKINS: WeaponSkinId[] = ['arctic_cryo', 'obsidian_royal', 'crimson_syndicate'];

export function generateDailyMissions(dateKey = getTodayDateKey()): DailyMissionDef[] {
  const rng = makeRng(`rionation-bounties-${dateKey}`);
  const rPick = RECON_POOL[Math.floor(rng() * RECON_POOL.length)];
  const tPick = TACTICAL_POOL[Math.floor(rng() * TACTICAL_POOL.length)];
  const ePick = ELITE_POOL[Math.floor(rng() * ELITE_POOL.length)];

  // Ensure mission 1 and 3 never share the exact same metric so every daily feels varied
  const eliteAlt =
    ePick.metric === rPick.metric
      ? ELITE_POOL[(ELITE_POOL.indexOf(ePick) + 1) % ELITE_POOL.length]
      : ePick;

  const tSkin = TACTICAL_SKINS[Math.floor(rng() * TACTICAL_SKINS.length)];
  const eSkinPool = ELITE_SKINS.filter((s) => s !== tSkin);
  const eSkin = eSkinPool[Math.floor(rng() * eSkinPool.length)] || 'arctic_cryo';

  return [
    {
      ...rPick,
      id: `${dateKey}-recon`,
      tier: 'recon',
    },
    {
      ...tPick,
      id: `${dateKey}-tactical`,
      tier: 'tactical',
      rewardSkin: tSkin,
    },
    {
      ...eliteAlt,
      id: `${dateKey}-elite`,
      tier: 'elite',
      rewardSkin: eSkin,
    },
  ];
}

export function createDailyState(dateKey = getTodayDateKey(), completedDays = 0): DailySaveState {
  const defs = generateDailyMissions(dateKey);
  return {
    dateKey,
    missions: defs.map((d) => ({ id: d.id, current: 0, claimed: false })),
    fullClearClaimed: false,
    completedDays,
  };
}

export function ensureDailyState(
  save: SaveData,
  dateKey = getTodayDateKey()
): { save: SaveData; changed: boolean } {
  const cur = save.daily;
  const defs = generateDailyMissions(dateKey);
  if (!cur || cur.dateKey !== dateKey || !Array.isArray(cur.missions) || cur.missions.length !== defs.length) {
    const fresh = createDailyState(dateKey, Math.max(0, Number(cur?.completedDays) || 0));
    return {
      save: {
        ...save,
        daily: fresh,
      },
      changed: true,
    };
  }

  // Ensure mission IDs match deterministic defs for today
  const byId = new Map(cur.missions.map((m) => [m.id, m]));
  let mismatch = false;
  const synced: DailyMissionProgress[] = defs.map((d) => {
    const existing = byId.get(d.id);
    if (!existing) {
      mismatch = true;
      return { id: d.id, current: 0, claimed: false };
    }
    return {
      id: d.id,
      current: Math.max(0, Math.min(d.target, Math.floor(existing.current || 0))),
      claimed: !!existing.claimed,
    };
  });
  if (!mismatch) return { save, changed: false };
  return {
    save: {
      ...save,
      daily: {
        dateKey,
        missions: synced,
        fullClearClaimed: !!cur.fullClearClaimed,
        completedDays: Math.max(0, Number(cur.completedDays) || 0),
      },
    },
    changed: true,
  };
}

export type BountyEventPatch = Partial<Record<BountyMetric, number>>;

export function recordBountyProgress(
  save: SaveData,
  events: BountyEventPatch,
  dateKey = getTodayDateKey()
): { nextSave: SaveData; changed: boolean; newlyCompleted: DailyMissionDef[] } {
  const ensured = ensureDailyState(save, dateKey);
  const working = ensured.save;
  const defs = generateDailyMissions(dateKey);
  const newlyCompleted: DailyMissionDef[] = [];
  let anyChanged = ensured.changed;

  const nextMissions = working.daily.missions.map((prog) => {
    const def = defs.find((d) => d.id === prog.id);
    if (!def) return prog;
    const val = events[def.metric];
    if (!val || val <= 0) return prog;

    const prev = prog.current;
    const nextVal =
      def.metric === 'combo_peak'
        ? Math.min(def.target, Math.max(prev, Math.floor(val)))
        : Math.min(def.target, prev + Math.floor(val));

    if (nextVal !== prev) {
      anyChanged = true;
      if (prev < def.target && nextVal >= def.target) {
        newlyCompleted.push(def);
      }
      return { ...prog, current: nextVal };
    }
    return prog;
  });

  if (!anyChanged) {
    return { nextSave: working, changed: false, newlyCompleted };
  }

  return {
    nextSave: {
      ...working,
      daily: {
        ...working.daily,
        missions: nextMissions,
      },
    },
    changed: true,
    newlyCompleted,
  };
}

export function getNextLockedEliteSkin(weaponSkins: Record<string, boolean>): WeaponSkinDef | null {
  for (const sk of WEAPON_SKINS) {
    if (sk.id !== 'standard' && !weaponSkins[sk.id]) {
      return sk;
    }
  }
  return null;
}

export interface BountyClaimResult {
  nextSave: SaveData;
  coinsGranted: number;
  unlockedSkin: WeaponSkinDef | null;
  duplicateBonusCoins: number;
}

export function claimDailyMission(
  save: SaveData,
  missionId: string,
  dateKey = getTodayDateKey()
): BountyClaimResult | null {
  const ensured = ensureDailyState(save, dateKey).save;
  const defs = generateDailyMissions(dateKey);
  const def = defs.find((d) => d.id === missionId);
  const prog = ensured.daily.missions.find((m) => m.id === missionId);
  if (!def || !prog || prog.claimed || prog.current < def.target) {
    return null;
  }

  let unlockedSkin: WeaponSkinDef | null = null;
  let duplicateBonusCoins = 0;
  const nextWeaponSkins = { ...ensured.weaponSkins };
  let nextWeaponSkin = ensured.weaponSkin;

  if (def.rewardSkin) {
    if (!nextWeaponSkins[def.rewardSkin]) {
      nextWeaponSkins[def.rewardSkin] = true;
      unlockedSkin = getWeaponSkin(def.rewardSkin);
      nextWeaponSkin = unlockedSkin.id;
    } else {
      duplicateBonusCoins = 95;
    }
  }

  const coinsGranted = def.rewardCoins + duplicateBonusCoins;
  const nextMissions = ensured.daily.missions.map((m) =>
    m.id === missionId ? { ...m, claimed: true } : m
  );

  return {
    nextSave: {
      ...ensured,
      coins: ensured.coins + coinsGranted,
      weaponSkins: nextWeaponSkins,
      weaponSkin: nextWeaponSkin,
      daily: {
        ...ensured.daily,
        missions: nextMissions,
      },
    },
    coinsGranted,
    unlockedSkin,
    duplicateBonusCoins,
  };
}

export function claimDailySweep(
  save: SaveData,
  dateKey = getTodayDateKey()
): BountyClaimResult | null {
  const ensured = ensureDailyState(save, dateKey).save;
  const defs = generateDailyMissions(dateKey);
  if (ensured.daily.fullClearClaimed) return null;

  const allCompleteAndClaimed = defs.every((d) => {
    const p = ensured.daily.missions.find((m) => m.id === d.id);
    return !!p && p.current >= d.target && p.claimed;
  });
  if (!allCompleteAndClaimed) return null;

  const nextWeaponSkins = { ...ensured.weaponSkins };
  const unlockedSkin = getNextLockedEliteSkin(nextWeaponSkins);
  let duplicateBonusCoins = 0;
  let nextWeaponSkin = ensured.weaponSkin;
  if (unlockedSkin) {
    nextWeaponSkins[unlockedSkin.id] = true;
    nextWeaponSkin = unlockedSkin.id;
  } else {
    duplicateBonusCoins = 180;
  }

  const coinsGranted = SWEEP_BONUS_COINS + duplicateBonusCoins;

  return {
    nextSave: {
      ...ensured,
      coins: ensured.coins + coinsGranted,
      weaponSkins: nextWeaponSkins,
      weaponSkin: nextWeaponSkin,
      daily: {
        ...ensured.daily,
        fullClearClaimed: true,
        completedDays: (ensured.daily.completedDays || 0) + 1,
      },
    },
    coinsGranted,
    unlockedSkin,
    duplicateBonusCoins,
  };
}

export function countClaimableBounties(save: SaveData, dateKey = getTodayDateKey()): number {
  const ensured = ensureDailyState(save, dateKey).save;
  const defs = generateDailyMissions(dateKey);
  let count = 0;
  let claimedCount = 0;
  for (const d of defs) {
    const p = ensured.daily.missions.find((m) => m.id === d.id);
    if (p && p.current >= d.target && !p.claimed) count++;
    if (p && p.claimed) claimedCount++;
  }
  if (!ensured.daily.fullClearClaimed && claimedCount === defs.length) {
    count++;
  }
  return count;
}
