import type {
  CombatBonuses,
  PerkBranchId,
  PerkDef,
  PerkId,
  SaveData,
  WeaponDef,
  WeaponId,
} from './types';
import { WEAPONS } from './weapons';

export const PERK_BRANCHES: Array<{
  id: PerkBranchId;
  title: string;
  subtitle: string;
  accentHex: string;
}> = [
  {
    id: 'armor',
    title: 'Armor & Survivability',
    subtitle: 'Reinforced plating, deployable shielding, and impact recovery.',
    accentHex: '#38bdf8',
  },
  {
    id: 'ammo',
    title: 'Ordnance & Logistics',
    subtitle: 'Expanded magazines, reserve ammo capacity, and scavenging.',
    accentHex: '#f59e0b',
  },
  {
    id: 'crit',
    title: 'Precision & Lethality',
    subtitle: 'Higher critical hit odds, sharper headshots, and focus surge.',
    accentHex: '#f43f5e',
  },
];

export const PERKS: PerkDef[] = [
  {
    id: 'armor_1',
    branch: 'armor',
    tier: 1,
    name: 'Ceramic Plate',
    effect: '+1 Max Armor HP on deployment.',
    cost: 60,
  },
  {
    id: 'armor_2',
    branch: 'armor',
    tier: 2,
    name: 'Reactive Recovery',
    effect: '+0.4s invulnerability frames after taking damage.',
    cost: 120,
    prereq: 'armor_1',
  },
  {
    id: 'armor_3',
    branch: 'armor',
    tier: 3,
    name: 'Aegis Deploy',
    effect: '+1 Max Armor HP and start every stage with an energy shield.',
    cost: 220,
    prereq: 'armor_2',
  },
  {
    id: 'ammo_1',
    branch: 'ammo',
    tier: 1,
    name: 'Extended Mags',
    effect: '+20% magazine size and reserve ammo capacity.',
    cost: 60,
  },
  {
    id: 'ammo_2',
    branch: 'ammo',
    tier: 2,
    name: 'Quick Rig',
    effect: '15% faster reload speed across all weapons.',
    cost: 120,
    prereq: 'ammo_1',
  },
  {
    id: 'ammo_3',
    branch: 'ammo',
    tier: 3,
    name: 'Field Scavenger',
    effect: '+25% extra ammo capacity and auto-scavenge on every 4th kill.',
    cost: 220,
    prereq: 'ammo_2',
  },
  {
    id: 'crit_1',
    branch: 'crit',
    tier: 1,
    name: 'Optic Calibration',
    effect: '+10% critical hit chance on all weapon fire.',
    cost: 60,
  },
  {
    id: 'crit_2',
    branch: 'crit',
    tier: 2,
    name: 'Focus Feed',
    effect: 'Critical hits restore +10 Focus energy and build Overdrive.',
    cost: 120,
    prereq: 'crit_1',
  },
  {
    id: 'crit_3',
    branch: 'crit',
    tier: 3,
    name: 'Hollow Point',
    effect: '+10% critical chance and +0.35× critical damage multiplier.',
    cost: 220,
    prereq: 'crit_2',
  },
];

const VALID_PERK_IDS = new Set<string>(PERKS.map((p) => p.id));

export function sanitizePerks(raw: unknown): Partial<Record<PerkId, boolean>> {
  const clean: Partial<Record<PerkId, boolean>> = {};
  if (raw && typeof raw === 'object') {
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
      if (VALID_PERK_IDS.has(key) && val === true) {
        clean[key as PerkId] = true;
      }
    }
  }
  return clean;
}

export function canUnlockPerk(
  save: SaveData,
  perkId: PerkId
): { ok: boolean; reason?: string } {
  const def = PERKS.find((p) => p.id === perkId);
  if (!def) return { ok: false, reason: 'Unknown perk' };
  if (save.perks?.[perkId]) return { ok: false, reason: 'Already unlocked' };
  if (def.prereq && !save.perks?.[def.prereq]) {
    return { ok: false, reason: `Requires Tier ${def.tier - 1}` };
  }
  if (save.coins < def.cost) return { ok: false, reason: 'Not enough credits' };
  return { ok: true };
}

export function computeCombatBonuses(
  perks?: Partial<Record<PerkId, boolean>>
): CombatBonuses {
  const p = perks || {};
  return {
    bonusMaxHp: (p.armor_1 ? 1 : 0) + (p.armor_3 ? 1 : 0),
    startShield: !!p.armor_3,
    invulnBonus: p.armor_2 ? 0.4 : 0,
    ammoCapMult: 1 + (p.ammo_1 ? 0.2 : 0) + (p.ammo_3 ? 0.25 : 0),
    magMult: 1 + (p.ammo_1 ? 0.2 : 0),
    reloadSpeedMult: p.ammo_2 ? 0.85 : 1,
    autoScavengeOn4thKill: !!p.ammo_3,
    critChance: (p.crit_1 ? 0.1 : 0) + (p.crit_3 ? 0.1 : 0),
    critDmgBonus: p.crit_3 ? 0.35 : 0,
    critFocusRestore: p.crit_2 ? 10 : 0,
  };
}

export function purchasePerk(save: SaveData, perkId: PerkId): SaveData | null {
  const check = canUnlockPerk(save, perkId);
  if (!check.ok) return null;
  const def = PERKS.find((p) => p.id === perkId);
  if (!def) return null;
  return {
    ...save,
    coins: save.coins - def.cost,
    perks: {
      ...(save.perks || {}),
      [perkId]: true,
    },
  };
}

export function getScaledWeaponStats(
  weaponId: WeaponId,
  bonuses: CombatBonuses
): WeaponDef {
  const base = WEAPONS[weaponId];
  return {
    ...base,
    magSize: Math.max(1, Math.round(base.magSize * bonuses.magMult)),
    ammoMax: base.ammoMax > 0 ? Math.round(base.ammoMax * bonuses.ammoCapMult) : base.ammoMax,
    pickupAmmo:
      base.pickupAmmo > 0
        ? Math.round(base.pickupAmmo * bonuses.ammoCapMult)
        : base.pickupAmmo,
    reloadTime: Math.max(0.28, base.reloadTime * bonuses.reloadSpeedMult),
  };
}
