import { BIOMES, MUTATORS, createEnemy } from './levels';
import type {
  Barrel,
  Boss,
  BossPart,
  CapsulePayload,
  Enemy,
  EnemyType,
  LevelData,
  PowerupType,
  WeaponId,
} from './types';

export const SURVIVAL_ARENA_WIDTH = 1760;

export interface SurvivalWaveConfig {
  wave: number;
  label: string;
  diff: number;
  maxConcurrent: number;
  spawnInterval: number;
  enemies: EnemyType[];
  bossArchetype: 'ironjaw' | 'matriarch' | 'dreadwarden' | null;
  grantSupplyDrop: boolean;
  grantCapsule: boolean;
  restockBarrels: boolean;
}

const MUTANT_POOL: EnemyType[] = ['shambler', 'sprinter', 'spitter', 'jumper', 'flyer', 'brute'];
const CYBORG_POOL: EnemyType[] = ['spiker', 'shield', 'sniper', 'walker'];

export function buildSurvivalLevel(): LevelData {
  const platforms = [
    { x: -240, y: 620, w: 2240, h: 120, type: 'earth' as const, baseX: -240, baseY: 620 },
    // Tier 1 defensive side decks & central command bridge
    { x: 160, y: 482, w: 260, h: 24, type: 'stone' as const, baseX: 160, baseY: 482 },
    { x: 700, y: 465, w: 360, h: 24, type: 'stone' as const, baseX: 700, baseY: 465 },
    { x: 1340, y: 482, w: 260, h: 24, type: 'stone' as const, baseX: 1340, baseY: 482 },
    // Tier 2 elevated sniper/flank perches & high command catwalk
    { x: 450, y: 348, w: 220, h: 24, type: 'stone' as const, baseX: 450, baseY: 348 },
    { x: 1090, y: 348, w: 220, h: 24, type: 'stone' as const, baseX: 1090, baseY: 348 },
    { x: 790, y: 256, w: 180, h: 22, type: 'stone' as const, baseX: 790, baseY: 256 },
  ];

  const props = [
    { kind: 'bunker' as const, x: 54, y: 620, w: 104, h: 62, isCover: true, coverH: 48 },
    { kind: 'sandbag' as const, x: 365, y: 620, w: 74, h: 36, isCover: true, coverH: 38 },
    { kind: 'car' as const, x: 820, y: 620, w: 120, h: 50, isCover: true, coverH: 46, variant: 1 },
    { kind: 'sandbag' as const, x: 844, y: 465, w: 72, h: 34, isCover: true, coverH: 36 },
    { kind: 'sandbag' as const, x: 1320, y: 620, w: 74, h: 36, isCover: true, coverH: 38 },
    { kind: 'bunker' as const, x: 1600, y: 620, w: 104, h: 62, isCover: true, coverH: 48 },
  ];

  const barrels: Barrel[] = createSurvivalBarrels();

  return {
    id: 0,
    isSurvival: true,
    name: 'Omega Horde Arena',
    biome: 'scrapyard',
    biomeIndex: 1,
    levelInBiome: 0,
    bossLevel: false,
    mutator: MUTATORS.standard,
    width: SURVIVAL_ARENA_WIDTH,
    spawn: { x: 860, y: 550 },
    exit: -999,
    platforms,
    props,
    coins: [],
    springs: [
      { x: 122, y: 620 },
      { x: 1638, y: 620 },
    ],
    spikes: [],
    barrels,
    blocks: [],
    weaponPickups: [
      { x: 290, y: 442, weaponId: 'smg', taken: false, phase: 0 },
      { x: 1470, y: 442, weaponId: 'shotgun', taken: false, phase: 2.2 },
    ],
    powerups: [],
    checkpoints: [],
    signs: [],
    key: null,
    gate: null,
    enemies: [],
    boss: null,
    secret: null,
    supplyDrops: [],
    ambushZones: [],
    capsules: [],
    turrets: [],
    exitCore: null,
    overheadBeams: [],
    setPiece: null,
    totalCoins: 0,
  };
}

export function createSurvivalBarrels(): Barrel[] {
  return [
    { x: 540, y: 572, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 },
    { x: 1185, y: 572, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 },
    { x: 863, y: 417, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 },
  ];
}

export function getSurvivalWaveConfig(waveNum: number): SurvivalWaveConfig {
  const wave = Math.max(1, Math.floor(waveNum));
  const diff = Math.round(Math.min(2.8, (wave - 1) * 0.14) * 100) / 100;
  const isBossWave = wave % 5 === 0;
  const bossCycle = Math.floor((wave / 5 - 1) % 3);
  const bossArchetype: SurvivalWaveConfig['bossArchetype'] = isBossWave
    ? bossCycle === 0
      ? 'ironjaw'
      : bossCycle === 1
      ? 'matriarch'
      : 'dreadwarden'
    : null;

  const totalEnemies = isBossWave
    ? Math.min(14, 4 + Math.floor(wave * 0.6))
    : Math.min(28, 5 + wave * 2 + Math.floor(wave / 3));

  const maxConcurrent = Math.min(11, 5 + Math.floor(wave * 0.75));
  const spawnInterval = Math.round(Math.max(0.55, 1.35 - wave * 0.045) * 100) / 100;

  // Progressive enemy roster blending mutant & cyborg squads
  const unlockedPool: EnemyType[] = ['shambler', 'sprinter', 'spitter'];
  if (wave >= 2) unlockedPool.push('flyer', 'spiker', 'grenadier');
  if (wave >= 3) unlockedPool.push('shield', 'jumper');
  if (wave >= 4) unlockedPool.push('sniper', 'brute');
  if (wave >= 5) unlockedPool.push('walker');

  const enemies: EnemyType[] = [];
  const stride = unlockedPool.length % 2 === 0 ? 3 : 2;
  // Guarantee debut appearances for newly unlocked enemies on milestone waves
  const debut: EnemyType[] =
    wave === 2
      ? ['flyer', 'grenadier']
      : wave === 3
      ? ['shield', 'jumper']
      : wave === 4
      ? ['sniper', 'brute']
      : wave === 5
      ? ['walker']
      : [];

  for (let i = 0; i < totalEnemies; i++) {
    if (i < debut.length) {
      enemies.push(debut[i]);
      continue;
    }
    const pickIdx =
      wave >= 6 && i % 4 === 0
        ? Math.max(0, unlockedPool.length - 1 - (i % 3))
        : (i * stride + wave) % unlockedPool.length;
    let type = unlockedPool[pickIdx];
    // Guarantee mix of mutant + cyborg from Wave 2+
    if (wave >= 2 && i === totalEnemies - 1) {
      type = wave % 2 === 0 ? CYBORG_POOL[wave % CYBORG_POOL.length] : MUTANT_POOL[wave % MUTANT_POOL.length];
    }
    enemies.push(type);
  }

  let label = 'Mutant Vanguard';
  if (isBossWave) {
    label =
      bossArchetype === 'ironjaw'
        ? 'Boss Surge · Iron Jaw'
        : bossArchetype === 'matriarch'
        ? 'Boss Surge · Matriarch'
        : 'Boss Surge · Dreadwarden';
  } else if (wave === 2) {
    label = 'Aerial & Spiker Sweep';
  } else if (wave === 3) {
    label = 'Riot Cyborg Phalanx';
  } else if (wave === 4) {
    label = 'Sniper & Brute Push';
  } else if (wave >= 6) {
    const cycleLabels = [
      'Bio-Mech Crossfire',
      'Cyborg Siege Line',
      'Mutant Frenzy',
      'Heavy Walker Assault',
    ];
    label = cycleLabels[(wave - 6) % cycleLabels.length];
  }

  return {
    wave,
    label,
    diff,
    maxConcurrent,
    spawnInterval,
    enemies,
    bossArchetype,
    grantSupplyDrop: wave === 1 || wave % 2 === 0 || isBossWave,
    grantCapsule: wave >= 3 && wave % 2 === 1,
    restockBarrels: wave > 1 && wave % 3 === 1,
  };
}

export function createSurvivalEnemy(type: EnemyType, playerX: number, diff: number): Enemy {
  // Spawn at opposite flank or elevated side deck at least 260px clear of player
  const preferRight = playerX < SURVIVAL_ARENA_WIDTH * 0.5;
  const jitter = Math.random() * 140;
  let spawnX = preferRight ? SURVIVAL_ARENA_WIDTH - 130 - jitter : 90 + jitter;
  if (Math.random() < 0.35) {
    spawnX = preferRight ? 90 + jitter : SURVIVAL_ARENA_WIDTH - 130 - jitter;
  }

  let groundY = 620;
  let left = 36;
  let right = SURVIVAL_ARENA_WIDTH - 36;

  if (type === 'sniper') {
    const useLeft = spawnX < SURVIVAL_ARENA_WIDTH * 0.5;
    if (Math.random() < 0.5) {
      groundY = 348;
      left = useLeft ? 454 : 1094;
      right = useLeft ? 666 : 1306;
      spawnX = (left + right) * 0.5 - 16;
    } else {
      groundY = 482;
      left = useLeft ? 164 : 1344;
      right = useLeft ? 416 : 1596;
      spawnX = (left + right) * 0.5 - 16;
    }
  } else if (type === 'flyer') {
    groundY = 480 + Math.random() * 90;
    left = 60;
    right = SURVIVAL_ARENA_WIDTH - 60;
  } else if (Math.random() < 0.22 && type !== 'walker') {
    // Drop onto Tier 1 side ledge occasionally for vertical pressure
    const useLeft = spawnX < SURVIVAL_ARENA_WIDTH * 0.5;
    groundY = 482;
    spawnX = useLeft ? 260 : 1440;
  }

  const enemy = createEnemy(type, spawnX, groundY, left, right, diff, true);
  enemy.dir = playerX >= spawnX ? 1 : -1;
  enemy.alertT = 3.0;
  return enemy;
}

export function createSurvivalBoss(
  wave: number,
  archetype: 'ironjaw' | 'matriarch' | 'dreadwarden',
  diff: number,
  playerX: number
): Boss {
  const waveScale = 1 + Math.max(0, Math.floor(wave / 5) - 1) * 0.35 + diff * 0.12;
  const baseHp = archetype === 'ironjaw' ? 46 : archetype === 'matriarch' ? 62 : 76;
  const maxHp = Math.round(baseHp * waveScale);
  const w = archetype === 'dreadwarden' ? 106 : archetype === 'matriarch' ? 98 : 96;
  const h = archetype === 'dreadwarden' ? 124 : archetype === 'matriarch' ? 102 : 108;
  const baseY = archetype === 'matriarch' ? 330 : 620 - h;
  const partHp = Math.round((10 + Math.floor(wave / 5) * 4) * (1 + diff * 0.1));
  const spawnX = playerX < SURVIVAL_ARENA_WIDTH * 0.5 ? 1360 : 280;

  const parts: BossPart[] = [
    {
      id: 1,
      label: 'L-MISSILE POD',
      offsetX: -24,
      offsetY: 16,
      w: 28,
      h: 32,
      hp: partHp,
      maxHp: partHp,
      alive: true,
      flash: 0,
      weapon: 'missile',
      cooldown: 1.5,
    },
    {
      id: 2,
      label: 'R-PLASMA CANNON',
      offsetX: w - 4,
      offsetY: 16,
      w: 28,
      h: 32,
      hp: partHp,
      maxHp: partHp,
      alive: true,
      flash: 0,
      weapon: 'plasma',
      cooldown: 2.0,
    },
    {
      id: 3,
      label: 'MORTAR TURRET',
      offsetX: Math.round(w / 2 - 16),
      offsetY: -18,
      w: 32,
      h: 22,
      hp: Math.round(partHp * 0.85),
      maxHp: Math.round(partHp * 0.85),
      alive: true,
      flash: 0,
      weapon: 'mortar',
      cooldown: 2.4,
    },
  ];

  const name =
    archetype === 'ironjaw'
      ? `IRON JAW MK.${Math.max(1, Math.floor(wave / 5))}`
      : archetype === 'matriarch'
      ? `PLAGUE MATRIARCH MK.${Math.max(1, Math.floor(wave / 5))}`
      : `DREADWARDEN MK.${Math.max(1, Math.floor(wave / 5))}`;

  return {
    x: spawnX,
    y: baseY,
    w,
    h,
    name: name || BIOMES.scrapyard.bossName,
    archetype,
    hp: maxHp,
    maxHp,
    vx: 0,
    vy: 0,
    dir: playerX >= spawnX ? 1 : -1,
    state: 'stalk',
    timer: 1.2,
    alive: true,
    flash: 0,
    grounded: archetype !== 'matriarch',
    phase: 1,
    baseY,
    burnT: 0,
    parts,
    coreExposed: false,
  };
}

export function pickSurvivalSupplyPayload(wave: number): {
  weaponId: WeaponId;
  powerupType: PowerupType;
} {
  const weapons: WeaponId[] = ['spread', 'shotgun', 'smg', 'rail', 'grenade', 'flamer'];
  const powerups: PowerupType[] = ['heart', 'shield', 'overdrive', 'feather', 'magnet'];
  return {
    weaponId: weapons[(wave + Math.floor(Math.random() * weapons.length)) % weapons.length],
    powerupType:
      wave % 5 === 0
        ? 'overdrive'
        : wave % 2 === 0
        ? 'heart'
        : powerups[(wave + Math.floor(Math.random() * 2)) % powerups.length],
  };
}

export function pickSurvivalCapsulePayload(wave: number): CapsulePayload {
  const payloads: CapsulePayload[] = ['spread', 'drone', 'rail', 'barrier', 'grenade', 'flamer', 'rapid'];
  return payloads[wave % payloads.length];
}
