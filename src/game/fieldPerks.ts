import type { FieldPerkDef, FieldPerkId } from './types';

export const FIELD_PERKS: FieldPerkDef[] = [
  {
    id: 'vampire',
    title: 'Vampire Rounds',
    short: 'HEAL',
    desc: 'Every 4th kill restores +1 HP (or armor shield at full HP).',
    accent: '#ef4444',
  },
  {
    id: 'explosive_reload',
    title: 'Explosive Reload',
    short: 'BLAST',
    desc: 'Starting a reload blasts nearby enemies with shockwave damage.',
    accent: '#f97316',
  },
  {
    id: 'twin_drone',
    title: 'Overclocked Drone',
    short: 'DRONE+',
    desc: 'Drone lasts 50% longer, recharges faster, and fires hotter bolts.',
    accent: '#34d399',
  },
  {
    id: 'ricochet_kit',
    title: 'Ricochet Kit',
    short: 'BOUNCE',
    desc: 'All standard weapon rounds bounce once off walls and floors.',
    accent: '#38bdf8',
  },
  {
    id: 'adrenaline',
    title: 'Adrenaline Finisher',
    short: 'SURGE',
    desc: 'Close-range finishers restore +30% Focus and grant brief Overdrive.',
    accent: '#facc15',
  },
  {
    id: 'heavy_belt',
    title: 'Tactical Belt',
    short: 'AMMO+',
    desc: '+40% weapon pickup ammo and extra tactical gadgets every wave.',
    accent: '#a78bfa',
  },
  {
    id: 'shield_plating',
    title: 'Reactive Plating',
    short: 'ARMOR',
    desc: 'Immediately grants an energy shield and re-plates on every wave clear.',
    accent: '#22d3ee',
  },
  {
    id: 'crit_scope',
    title: 'Deadeye Optics',
    short: 'CRIT+',
    desc: '+18% critical hit chance and wider bullet-parry kick window.',
    accent: '#fb7185',
  },
];

export const FIELD_PERK_MAP: Record<FieldPerkId, FieldPerkDef> = Object.fromEntries(
  FIELD_PERKS.map((p) => [p.id, p])
) as Record<FieldPerkId, FieldPerkDef>;

export function rollPerkChoices(owned: FieldPerkId[], count = 3): FieldPerkDef[] {
  const pool = FIELD_PERKS.filter((p) => !owned.includes(p.id));
  if (pool.length === 0) return [];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
