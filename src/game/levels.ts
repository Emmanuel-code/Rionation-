import type {
  AmbushZone,
  Barrel,
  BiomeId,
  BiomePalette,
  Boss,
  BossPart,
  CapsulePayload,
  Checkpoint,
  Coin,
  CrateBlock,
  CustomLevelJSON,
  Enemy,
  EnemyType,
  ExitCore,
  Gate,
  KeyItem,
  LevelData,
  MutatorId,
  OverheadBeam,
  Platform,
  Powerup,
  SignPost,
  Spike,
  Spring,
  StageMutator,
  SupplyDrop,
  Turret,
  WeaponCapsule,
  WeaponId,
  WeaponPickup,
  WorldProp,
} from './types';

export const MUTATORS: Record<MutatorId, StageMutator> = {
  standard: { id: 'standard', label: 'STANDARD OP', desc: 'Balanced tactical run', color: '#38bdf8' },
  barrels: { id: 'barrels', label: 'BARREL BONANZA', desc: 'Extra explosive fuel drums', color: '#f97316' },
  lowgrav: { id: 'lowgrav', label: 'LOW GRAVITY', desc: 'Floaty jumps & air crits', color: '#a855f7' },
  headhunter: { id: 'headhunter', label: 'HEADHUNTER', desc: '2× air crit & bounty coins', color: '#ef4444' },
  overclock: { id: 'overclock', label: 'OVERCLOCK', desc: 'Bonus weapons & fast fire', color: '#facc15' },
  ambush: { id: 'ambush', label: 'AMBUSH ZONE', desc: 'Surprise waves & airdrops', color: '#22c55e' },
};

const MUTATOR_ROTATION: MutatorId[] = [
  'standard',
  'barrels',
  'ambush',
  'overclock',
  'barrels',
  'headhunter',
  'lowgrav',
  'ambush',
  'overclock',
  'headhunter',
  'lowgrav',
  'ambush',
  'barrels',
  'overclock',
  'headhunter',
];

export const BIOMES: Record<BiomeId, BiomePalette> = {
  frontier: {
    id: 'frontier',
    name: 'Overcast Frontier',
    subtitle: 'Golden-hour ridges & Z-outposts',
    skyTop: '#2c4257',
    skyMid: '#566f7d',
    skyBottom: '#c9b38c',
    sunColor: '#ffebc2',
    sunRing: '#d99a4e',
    hillFar: '#3f524a',
    hillMid: '#2a3832',
    dirt: '#574e44',
    dirtDark: '#36302a',
    top: '#4f6642',
    topHighlight: '#7c9466',
    accent: '#f59e0b',
    bossName: 'IRON JAW',
  },
  scrapyard: {
    id: 'scrapyard',
    name: 'Amber Scrapyard',
    subtitle: 'Dust-storm mesas & fuel depots',
    skyTop: '#4a2c24',
    skyMid: '#8a4c32',
    skyBottom: '#d99b66',
    sunColor: '#ffe8b8',
    sunRing: '#d96b27',
    hillFar: '#5c382c',
    hillMid: '#3d241c',
    dirt: '#594238',
    dirtDark: '#382720',
    top: '#9c5d33',
    topHighlight: '#d18e54',
    accent: '#fb923c',
    wind: true,
    bossName: 'PLAGUE MATRIARCH',
  },
  citadel: {
    id: 'citadel',
    name: 'Crimson Citadel',
    subtitle: 'Midnight spires & low gravity',
    skyTop: '#0f1629',
    skyMid: '#262447',
    skyBottom: '#8c3b4a',
    sunColor: '#ffd4a3',
    sunRing: '#e04f4f',
    hillFar: '#22213d',
    hillMid: '#151426',
    dirt: '#373e54',
    dirtDark: '#1f2433',
    top: '#596582',
    topHighlight: '#8e9ec2',
    accent: '#38bdf8',
    lowGrav: true,
    bossName: 'DREADWARDEN',
  },
};

export const BIOME_ORDER: BiomeId[] = ['frontier', 'scrapyard', 'citadel'];

export const TOTAL_LEVELS = 15;

const LEVEL_NAMES: string[] = [
  'Base Breach',
  'Barrel Crossing',
  'Highland Ambush',
  'Iron Convoy',
  'IRON JAW — Boss',
  'Scrapyard Run',
  'Acid Ascent',
  'Fuel Lockdown',
  'Sky Conveyor',
  'PLAGUE MATRIARCH — Boss',
  'Twilight Gate',
  'Bio-Bunker Breach',
  'Walker Gauntlet',
  'Neon Rooftops',
  'DREADWARDEN — Final',
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextEnemyId = 1;
function enemyHpFor(type: EnemyType, diff: number): number {
  const base: Record<EnemyType, number> = {
    shambler: 5.5,
    sprinter: 4.5,
    spitter: 6.5,
    flyer: 4.2,
    brute: 11.5,
    spiker: 6.0,
    jumper: 5.5,
    shield: 9.5,
    sniper: 6.5,
    grenadier: 7.5,
    walker: 15.0,
  };
  return Math.round(base[type] + diff * 4.5);
}

export function createEnemy(
  type: EnemyType,
  x: number,
  groundY: number,
  left: number,
  right: number,
  diff = 0,
  spawnedByBoss = false
): Enemy {
  const w = type === 'walker' ? 54 : type === 'brute' || type === 'shield' ? 46 : type === 'flyer' ? 36 : 34;
  const h = type === 'walker' ? 62 : type === 'brute' || type === 'shield' ? 50 : type === 'flyer' ? 30 : 40;
  const baseY = type === 'flyer' ? groundY - 125 : groundY - h;
  const hp = enemyHpFor(type, diff);
  const speedMap: Record<EnemyType, number> = {
    shambler: 68,
    sprinter: 142,
    spitter: 44,
    flyer: 118,
    brute: 58,
    spiker: 78,
    jumper: 94,
    shield: 52,
    sniper: 0,
    grenadier: 46,
    walker: 46,
  };
  return {
    id: nextEnemyId++,
    x,
    y: baseY,
    w,
    h,
    type,
    hp,
    maxHp: hp,
    speed: speedMap[type] * (1 + diff * 0.35),
    dir: -1,
    left,
    right,
    baseY,
    alive: true,
    phase: Math.random() * Math.PI * 2,
    vy: 0,
    flash: 0,
    shielded: type === 'brute' || type === 'shield',
    windup: 0,
    attackCd: 0.75 + Math.random() * 0.9,
    burnT: 0,
    knockVx: 0,
    spawnedByBoss,
  };
}

export function buildCampaignLevel(levelNum: number): LevelData {
  nextEnemyId = 1;
  const id = Math.max(1, Math.min(TOTAL_LEVELS, levelNum));
  const biomeIndex = Math.floor((id - 1) / 5);
  const levelInBiome = (id - 1) % 5;
  const biome = BIOME_ORDER[biomeIndex];
  const bossLevel = levelInBiome === 4;
  const diff = (id - 1) / (TOTAL_LEVELS - 1);
  const rng = mulberry32(0x5a17d9b3 ^ Math.imul(id, 2654435761));

  const platforms: Platform[] = [];
  const coins: Coin[] = [];
  const springs: Spring[] = [];
  const spikes: Spike[] = [];
  const barrels: Barrel[] = [];
  const blocks: CrateBlock[] = [];
  const weaponPickups: WeaponPickup[] = [];
  const powerups: Powerup[] = [];
  const checkpoints: Checkpoint[] = [];
  const signs: SignPost[] = [];
  const enemies: Enemy[] = [];
  const supplyDrops: SupplyDrop[] = [];
  const ambushZones: AmbushZone[] = [];
  const capsules: WeaponCapsule[] = [];
  const turrets: Turret[] = [];
  const props: WorldProp[] = [];
  let nextTurretId = 1;
  const mutator = MUTATORS[MUTATOR_ROTATION[(id - 1) % MUTATOR_ROTATION.length]];
  let key: KeyItem | null = null;
  let gate: Gate | null = null;
  let secret: { x: number; y: number; taken: boolean } | null = null;
  let boss: Boss | null = null;
  const overheadBeams: OverheadBeam[] = [];

  const plat = (
    x: number,
    y: number,
    w: number,
    h = 28,
    type: Platform['type'] = 'stone',
    extra: Partial<Platform> = {}
  ) => {
    const p: Platform = { x, y, w, h, type, baseX: x, baseY: y, ...extra };
    platforms.push(p);
    return p;
  };

  const coin = (x: number, y: number, big = false) => {
    coins.push({ x, y, taken: false, phase: rng() * 6, big });
  };

  const coinArc = (x1: number, y1: number, x2: number, y2: number, n = 4) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      coin(x1 + (x2 - x1) * t, Math.min(y1, y2) - 68 - Math.sin(t * Math.PI) * 52);
    }
  };

  // --- BOSS ARENAS (Levels 5, 10, 15) ---
  if (bossLevel) {
    plat(-240, 620, 2180, 120, 'earth');
    plat(220, 470, 210, 24, 'stone');
    plat(740, 390, 240, 24, 'stone');
    plat(1280, 470, 210, 24, 'stone');
    plat(800, 240, 120, 20, 'secret');
    secret = { x: 860, y: 196, taken: false };

    // Weapon cache across the arena so bosses feel explosive & tactical
    const bossWeapons: WeaponId[] =
      biomeIndex === 0
        ? ['shotgun', 'smg']
        : biomeIndex === 1
        ? ['shotgun', 'grenade', 'flamer']
        : ['rail', 'grenade', 'smg'];
    weaponPickups.push({ x: 325, y: 430, weaponId: bossWeapons[0], taken: false, phase: 0 });
    weaponPickups.push({ x: 1385, y: 430, weaponId: bossWeapons[1], taken: false, phase: 2 });
    if (bossWeapons[2]) {
      weaponPickups.push({ x: 860, y: 350, weaponId: bossWeapons[2], taken: false, phase: 4 });
    }
    blocks.push({ x: 640, y: 470, w: 42, h: 42, hit: false, bump: 0, loot: 'powerup', powerupType: 'heart' });
    blocks.push({ x: 1020, y: 470, w: 42, h: 42, hit: false, bump: 0, loot: 'powerup', powerupType: 'shield' });
    barrels.push({ x: 540, y: 572, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 });
    barrels.push({ x: 1180, y: 572, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 });
    // Tactical cover positions across boss arena (sandbags & armored truck/car)
    props.push({ kind: 'sandbag', x: 390, y: 620, w: 72, h: 36, isCover: true, coverH: 38 });
    props.push({ kind: 'car', x: 790, y: 620, w: 122, h: 52, isCover: true, coverH: 48, variant: biomeIndex });
    props.push({ kind: 'sandbag', x: 1320, y: 620, w: 72, h: 36, isCover: true, coverH: 38 });
    props.push({ kind: 'bunker', x: 60, y: 620, w: 116, h: 66, isCover: true, coverH: 52 });
    springs.push({ x: 165, y: 620 });
    springs.push({ x: 1560, y: 620 });
    for (let i = 0; i < 8; i++) coin(280 + i * 160, 560 - (i % 2) * 145);

    const archetype = biomeIndex === 0 ? 'ironjaw' : biomeIndex === 1 ? 'matriarch' : 'dreadwarden';
    const maxHp = biomeIndex === 0 ? 52 : biomeIndex === 1 ? 74 : 98;
    const h = archetype === 'dreadwarden' ? 124 : archetype === 'matriarch' ? 102 : 108;
    const w = archetype === 'dreadwarden' ? 106 : archetype === 'matriarch' ? 98 : 96;
    const baseY = archetype === 'matriarch' ? 340 : 620 - h;
    const partHp = Math.round(12 + biomeIndex * 7);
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
        cooldown: 1.4,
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
        cooldown: 1.9,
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
        cooldown: 2.3,
      },
    ];
    boss = {
      x: 1140,
      y: baseY,
      w,
      h,
      name: BIOMES[biome].bossName,
      archetype,
      hp: maxHp,
      maxHp,
      vx: 0,
      vy: 0,
      dir: -1,
      state: 'stalk',
      timer: 1.1,
      alive: true,
      flash: 0,
      grounded: archetype !== 'matriarch',
      phase: 1,
      baseY,
      burnT: 0,
      parts,
      coreExposed: false,
    };
    signs.push({ x: 185, y: 620, text: 'DESTROY WEAPON PODS FIRST!' });

    // Add flanking Contra bunker turrets & a flying Spread capsule in boss arenas
    turrets.push({ id: nextTurretId++, x: 265, y: 470, hp: 6, maxHp: 6, alive: true, angle: 0, cooldown: 1.6, windup: 0, flash: 0 });
    turrets.push({ id: nextTurretId++, x: 1430, y: 470, hp: 6, maxHp: 6, alive: true, angle: Math.PI, cooldown: 2.1, windup: 0, flash: 0 });
    capsules.push({
      x: 1120,
      y: 260,
      baseY: 260,
      vx: -115,
      phase: 0,
      payload: 'spread',
      triggerX: 60,
      active: false,
      broken: false,
      badgeVy: 0,
      badgeGrounded: false,
      taken: false,
    });
    capsules.push({
      x: 1580,
      y: 220,
      baseY: 220,
      vx: -125,
      phase: 2.1,
      payload: 'rail',
      triggerX: 420,
      active: false,
      broken: false,
      badgeVy: 0,
      badgeGrounded: false,
      taken: false,
    });
    capsules.push({
      x: 1760,
      y: 280,
      baseY: 280,
      vx: -110,
      phase: 3.6,
      payload: 'drone',
      triggerX: 260,
      active: false,
      broken: false,
      badgeVy: 0,
      badgeGrounded: false,
      taken: false,
    });

    return {
      id,
      name: LEVEL_NAMES[id - 1],
      biome,
      biomeIndex,
      levelInBiome,
      bossLevel: true,
      mutator,
      width: 1920,
      spawn: { x: 100, y: 565 },
      exit: 1660,
      platforms,
      props,
      coins,
      springs,
      spikes,
      barrels,
      blocks,
      weaponPickups,
      powerups,
      checkpoints,
      signs,
      key: null,
      gate: null,
      enemies,
      boss,
      secret,
      supplyDrops,
      ambushZones,
      capsules,
      turrets,
      totalCoins: coins.length + 1,
    };
  }

  // --- STANDARD HANDCRAFTED-SEEDED CAMPAIGN LEVELS ---
  const segCount = 9 + biomeIndex * 2 + levelInBiome;
  const start = plat(-260, 620, 820, 120, 'earth');
  const mainNodes: Platform[] = [start];

  // Give player an early weapon taste on Level 1 & exciting crates in every level!
  const starterWeaponPool: WeaponId[] =
    id === 1
      ? ['shotgun']
      : id === 2
      ? ['smg', 'shotgun']
      : id === 3
      ? ['rail', 'shotgun', 'smg']
      : id === 4
      ? ['grenade', 'smg', 'shotgun']
      : biomeIndex === 1
      ? ['shotgun', 'grenade', 'flamer', 'smg']
      : ['rail', 'grenade', 'flamer', 'shotgun', 'smg'];

  weaponPickups.push({
    x: 340,
    y: 576,
    weaponId: starterWeaponPool[0],
    taken: false,
    phase: 0,
  });
  blocks.push({
    x: 455,
    y: 485,
    w: 42,
    h: 42,
    hit: false,
    bump: 0,
    loot: id % 2 === 0 ? 'powerup' : 'coin',
    powerupType: id % 2 === 0 ? 'shield' : undefined,
  });
    // Classic Contra winged 'S' Spread Gun capsule flies in near start!
    capsules.push({
      x: 780,
      y: 350,
      baseY: 350,
      vx: -115,
      phase: 0,
      payload: 'spread',
      triggerX: 120,
      active: false,
      broken: false,
      badgeVy: 0,
      badgeGrounded: false,
      taken: false,
    });
    // Realistic tactical environment right out of spawn: house/bunker, parked car, and sandbag cover
    props.push({
      kind: biomeIndex === 0 ? 'house' : biomeIndex === 1 ? 'building' : 'bunker',
      x: 195,
      y: 620,
      w: biomeIndex === 0 ? 156 : 148,
      h: biomeIndex === 0 ? 114 : 124,
      isCover: true,
      coverH: 52,
      variant: id % 3,
    });
    if (biomeIndex === 0) {
      plat(195, 620 - 114, 156, 18, 'stone');
    } else {
      plat(195, 620 - 124, 148, 18, 'stone');
    }
    props.push({ kind: 'car', x: 520, y: 620, w: 118, h: 50, isCover: true, coverH: 46, variant: id % 3 });
    props.push({ kind: 'sandbag', x: 385, y: 620, w: 68, h: 34, isCover: true, coverH: 36 });

    if (id === 1) {
      signs.push({ x: 155, y: 620, text: 'CROUCH TO HIDE · R RELOAD · Z ZOOM' });
      signs.push({ x: 560, y: 620, text: 'TAKE COVER BEHIND CARS!' });
      barrels.push({ x: 760, y: 572, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 });
      enemies.push(createEnemy('shambler', 705, 620, 560, 810, diff));
      capsules.push({
        x: 1420,
        y: 310,
        baseY: 310,
        vx: -120,
        phase: 1.8,
        payload: 'drone',
        triggerX: 620,
        active: false,
        broken: false,
        badgeVy: 0,
        badgeGrounded: false,
        taken: false,
      });
    }

  let cy = 620;
  const needKeyGate = id === 8 || id === 11 || id === 13;
  const keyMinSeg = Math.floor(segCount * 0.32);
  const gateMinSeg = Math.floor(segCount * 0.64);
  const bridgeAt = Math.max(2, Math.floor(segCount * 0.56));

  let lastKind: 'flat' | 'gap' | 'stairs' | 'spring' | 'moving' | 'crumble' | 'bridge' = 'flat';
  for (let s = 0; s < segCount; s++) {
    const prev = mainNodes[mainNodes.length - 1];
    const prevRight = prev.x + prev.w;
    const prevTop = prev.y;
    const roll = rng();

    let kind: 'flat' | 'gap' | 'stairs' | 'spring' | 'moving' | 'crumble' | 'bridge' = 'gap';
    const highIntensity = lastKind === 'spring' || lastKind === 'moving' || lastKind === 'crumble' || lastKind === 'bridge';
    if (s === 0) kind = 'flat';
    else if (s === bridgeAt) kind = 'bridge';
    else if (highIntensity) kind = roll < 0.72 ? 'flat' : 'stairs';
    else if (biomeIndex >= 1 && roll < 0.16) kind = 'moving';
    else if (roll < 0.30) kind = 'spring';
    else if (roll < 0.48) kind = 'stairs';
    else if (biomeIndex >= 1 && roll < 0.62) kind = 'crumble';
    else if (roll < 0.76) kind = 'flat';
    lastKind = kind;

    if (kind === 'bridge') {
      // Iconic Contra Exploding Bridge sequence! 5 connected blast tiles across a gap
      const bridgeY = Math.min(620, Math.max(460, cy));
      let bx = prevRight + 48;
      signs.push({ x: Math.max(120, prevRight - 40), y: prevTop, text: 'SPRINT BRIDGE!' });
      for (let bi = 0; bi < 5; bi++) {
        const bp = plat(bx, bridgeY, 84, 24, 'bridge', {
          state: 'idle',
          standT: 0,
          respawn: 0,
        });
        if (bi % 2 === 1) coin(bx + 42, bridgeY - 46);
        mainNodes.push(bp);
        bx += 86;
      }
      const land = plat(bx + 24, bridgeY, 300, bridgeY >= 620 ? 120 : 28, bridgeY >= 620 ? 'earth' : 'stone');
      mainNodes.push(land);
      cy = bridgeY;
    } else if (kind === 'flat') {
      const w = 360 + rng() * 190;
      const y = Math.max(430, Math.min(620, cy + (rng() < 0.5 ? 0 : rng() < 0.5 ? -56 : 56)));
      const gap = y === cy ? 0 : 75 + rng() * 48;
      const type: Platform['type'] =
        biomeIndex >= 1 && rng() < 0.25 && y < 620 ? 'conveyor' : y >= 620 ? 'earth' : 'stone';
      const p = plat(
        prevRight + gap,
        y,
        w,
        y >= 620 ? 120 : 28,
        type,
        type === 'conveyor' ? { dir: rng() < 0.5 ? 1 : -1 } : {}
      );
      if (gap > 0) coinArc(prevRight, prevTop, p.x, y, 3);
      for (let i = 0; i < 3; i++) coin(p.x + 80 + (i * (w - 160)) / 2, y - 48);
      mainNodes.push(p);
      cy = y;
    } else if (kind === 'stairs') {
      const up = cy > 440;
      let sx = prevRight + 64;
      let sy = prevTop;
      for (let i = 0; i < 3; i++) {
        sy = Math.max(330, Math.min(620, sy + (up ? -60 : 54)));
        const p = plat(sx, sy, 138, 24, 'stone');
        coin(sx + 68, sy - 46);
        mainNodes.push(p);
        sx += 196;
      }
      cy = sy;
    } else if (kind === 'spring') {
      const gap = 115 + rng() * 55;
      const y = Math.max(310, Math.min(500, prevTop - 165 - rng() * 50));
      const w = 340 + rng() * 140;
      springs.push({ x: prevRight - 64, y: prevTop });
      const p = plat(prevRight + gap, y, w, 28, 'stone');
      coinArc(prevRight - 30, prevTop, p.x + 80, y, 4);
      mainNodes.push(p);
      cy = y;
      if (s === segCount - 1) {
        const endP = plat(p.x + p.w + 90, 620, 460, 120, 'earth');
        mainNodes.push(endP);
        cy = 620;
      }
    } else if (kind === 'moving') {
      const gap = 310 + rng() * 65;
      const y = Math.max(410, Math.min(600, prevTop + (rng() - 0.5) * 60));
      const w = 320 + rng() * 110;
      const mp = plat(prevRight + gap / 2 - 68, prevTop - 8, 136, 22, 'moving', {
        axis: rng() < 0.72 ? 'x' : 'y',
        range: 70,
        speed: 1.05 + rng() * 0.45,
        phase: rng() * 6,
      });
      const p = plat(prevRight + gap, y, w, y >= 620 ? 120 : 28, y >= 620 ? 'earth' : 'stone');
      coin(prevRight + gap / 2, Math.min(prevTop, y) - 96);
      mainNodes.push(mp, p);
      cy = y;
    } else if (kind === 'crumble') {
      let cx2 = prevRight + 70;
      for (let i = 0; i < 2; i++) {
        const cp = plat(cx2, cy, 120, 22, 'crumble', { state: 'idle', standT: 0, respawn: 0 });
        coin(cx2 + 60, cy - 48);
        mainNodes.push(cp);
        cx2 += 188;
      }
      const p = plat(cx2, cy, 320, cy >= 620 ? 120 : 28, cy >= 620 ? 'earth' : 'stone');
      mainNodes.push(p);
    } else {
      const gap = 76 + rng() * (56 + diff * 28);
      const y = Math.max(390, Math.min(620, prevTop + (rng() - 0.5) * 105));
      const w = 310 + rng() * 160;
      const p = plat(prevRight + gap, y, w, y >= 620 ? 120 : 28, y >= 620 ? 'earth' : 'stone');
      coinArc(prevRight, prevTop, p.x, y, 3);
      mainNodes.push(p);
      cy = y;
    }

    const node = mainNodes[mainNodes.length - 1];

    // Checkpoints
    if (s === Math.floor(segCount * 0.34) || s === Math.floor(segCount * 0.68)) {
      checkpoints.push({ x: node.x + 56, y: node.y - 52, active: false });
    }

    // Key & Gate on solid earth ground with armored overhead bulkhead so locked gates cannot be jumped over
    if (needKeyGate && !key && s >= keyMinSeg && node.type === 'earth' && node.w >= 220) {
      key = { x: node.x + node.w * 0.5, y: node.y - 68, taken: false };
      signs.push({ x: Math.max(200, node.x + 40), y: node.y, text: 'GRAB KEY!' });
    }
    if (
      needKeyGate &&
      key &&
      !gate &&
      s >= gateMinSeg &&
      node.type === 'earth' &&
      node.y >= 440 &&
      node.w >= 320 &&
      !ambushZones.some((az) => Math.abs(az.x - (node.x + node.w - 92)) < 160)
    ) {
      gate = { x: node.x + node.w - 92, y: node.y - 168, w: 36, h: 168, open: false };
      overheadBeams.push({ x: gate.x - 16, y: 0, w: gate.w + 32, h: Math.max(80, gate.y) });
    }

    // Populate wide platforms with `?` crates, barrels, weapon drops, and Z-enemies
    if (node.w >= 280 && node.type !== 'moving' && node.type !== 'crumble') {
      if (s % 2 === 1) {
        const wId = starterWeaponPool[Math.floor(rng() * starterWeaponPool.length)];
        blocks.push({
          x: node.x + node.w * 0.42,
          y: node.y - 134,
          w: 42,
          h: 42,
          hit: false,
          bump: 0,
          loot: rng() < 0.52 ? 'weapon' : 'coin',
          weaponId: wId,
        });
      }
      if (rng() < (mutator.id === 'barrels' ? 0.92 : 0.62)) {
        barrels.push({
          x: node.x + node.w * 0.64,
          y: node.y - 48,
          w: 34,
          h: 48,
          hp: 2,
          alive: true,
          flash: 0,
          fuse: 0,
        });
        if (mutator.id === 'barrels' && node.w >= 340) {
          barrels.push({
            x: node.x + node.w * 0.64 + 42,
            y: node.y - 48,
            w: 34,
            h: 48,
            hp: 2,
            alive: true,
            flash: 0,
            fuse: 0,
          });
        }
      }
      if (mutator.id === 'overclock' && rng() < 0.65) {
        const bonusW = starterWeaponPool[Math.floor(rng() * starterWeaponPool.length)];
        weaponPickups.push({
          x: node.x + node.w * 0.25,
          y: node.y - 40,
          weaponId: bonusW,
          taken: false,
          phase: rng() * 6,
        });
      }

      // MULTI-ROUTE ADVENTURE: High-road tactical catwalks & vertical elevators!
      if (s >= 1 && s % 3 === 1 && node.y >= 460 && (!gate || Math.abs(node.x - gate.x) > 150)) {
        const highY = Math.max(250, node.y - 178);
        const highW = Math.min(280, Math.max(170, node.w * 0.62));
        const highX = node.x + (node.w - highW) * 0.5;
        plat(highX, highY, highW, 22, rng() < 0.45 ? 'conveyor' : 'stone', { dir: 1 });
        // Vertical lift elevator linking low road to high road
        if (rng() < 0.55) {
          plat(node.x + 18, node.y - 84, 72, 18, 'moving', {
            axis: 'y',
            range: 64,
            speed: 1.25,
            phase: rng() * 6,
          });
        } else {
          springs.push({ x: node.x + 38, y: node.y });
        }
        // High-road reward: coins + top-tier weapon or barrel sniper spot
        for (let ci = 0; ci < 3; ci++) {
          coin(highX + 36 + (ci * (highW - 72)) / 2, highY - 40);
        }
        const highWeapon: WeaponId = rng() < 0.35 ? 'rail' : rng() < 0.68 ? 'grenade' : 'flamer';
        weaponPickups.push({
          x: highX + highW * 0.5,
          y: highY - 36,
          weaponId: highWeapon,
          taken: false,
          phase: rng() * 6,
        });
        if (rng() < 0.7) {
          enemies.push(createEnemy(rng() < 0.5 ? 'spitter' : 'flyer', highX + highW - 55, highY, highX + 10, highX + highW - 10, diff));
        }
      }

      // Sector Containment Arenas — laser doors slam down until local defenders & wave are cleared!
      const wantZones = mutator.id === 'ambush' || id === 12 ? 3 : 2;
      const zoneThreshold =
        ambushZones.length === 0
          ? Math.floor(segCount * 0.28)
          : ambushZones.length === 1
          ? Math.floor(segCount * 0.58)
          : Math.floor(segCount * 0.8);
      const nearGate = gate && Math.abs(node.x - gate.x) < 220;
      if (
        ambushZones.length < wantZones &&
        s >= zoneThreshold &&
        !nearGate &&
        node.y >= 440 &&
        node.w >= 300 &&
        node.type === 'earth'
      ) {
        const azX = node.x + node.w * 0.45;
        const lockLeft = Math.max(0, azX - 380);
        const lockRight = azX + 420;
        const isFirstZone = ambushZones.length === 0;
        ambushZones.push({
          x: azX,
          y: node.y,
          triggered: false,
          spawned: 0,
          lockLeft,
          lockRight,
          active: false,
          cleared: false,
          wave: 0,
          maxWaves: isFirstZone && diff < 0.25 && mutator.id !== 'ambush' ? 1 : 2,
          spawnTimer: 0,
        });
        signs.push({ x: azX, y: node.y, text: 'CONTAINMENT ZONE · CLEAR HOSTILES' });
      }

      // Flying Contra Weapon Capsules every few segments
      if (s % 4 === 2 && capsules.length < 5) {
        const capPool: CapsulePayload[] = [
          'spread',
          'rail',
          'flamer',
          'grenade',
          'smg',
          'rapid',
          'drone',
          'barrier',
        ];
        const payload = capPool[Math.floor(rng() * capPool.length)];
        capsules.push({
          x: node.x + node.w + 360,
          y: Math.max(190, node.y - 210),
          baseY: Math.max(190, node.y - 210),
          vx: -118 - rng() * 35,
          phase: rng() * 6,
          payload,
          triggerX: Math.max(0, node.x - 180),
          active: false,
          broken: false,
          badgeVy: 0,
          badgeGrounded: false,
          taken: false,
        });
      }

      // Armored rotating gun turret emplacements
      if (rng() < (0.34 + diff * 0.25) && node.w >= 300 && node.type !== 'bridge') {
        turrets.push({
          id: nextTurretId++,
          x: node.x + node.w - 72,
          y: node.y,
          hp: 4 + Math.round(diff * 4),
          maxHp: 4 + Math.round(diff * 4),
          alive: true,
          angle: Math.PI,
          cooldown: 1.4 + rng() * 1.1,
          windup: 0,
          flash: 0,
        });
      }

      if (biomeIndex >= 1 && rng() < 0.28 && (!gate || Math.abs(node.x - gate.x) > 120)) {
        spikes.push({ x: node.x + node.w * 0.35, y: node.y, w: 72, h: 20 });
      }

      // Realistic structures & tactical cover: Trains, Buildings, Houses, Bunkers, Cars, Trucks & Sandbags!
      if (node.w >= 320 && node.type !== 'bridge') {
        const hasGateNear = gate && Math.abs(node.x - gate.x) < 180;
        const propRoll = rng();
        if (!hasGateNear && node.w >= 410 && (s % 4 === 1 || (id === 4 && s % 2 === 0))) {
          // Multi-car Armored Rail Train with climbable steel roofs & cover bogies!
          const engX = node.x + 28;
          props.push({
            kind: 'train_engine',
            x: engX,
            y: node.y,
            w: 162,
            h: 102,
            isCover: true,
            coverH: 54,
            variant: biomeIndex,
          });
          plat(engX + 8, node.y - 102, 146, 18, 'stone');
          const carX = engX + 172;
          if (carX + 150 < node.x + node.w - 20) {
            props.push({
              kind: 'train_car',
              x: carX,
              y: node.y,
              w: 158,
              h: 92,
              isCover: true,
              coverH: 52,
              variant: (s + biomeIndex) % 3,
            });
            plat(carX + 6, node.y - 92, 146, 18, 'stone');
          }
          // Sniper or Trooper guarding top of train!
          enemies.push(createEnemy('sniper', engX + 62, node.y - 102, engX + 12, engX + 148, diff));
        } else if (!hasGateNear && propRoll < 0.34) {
          // Residential House or Multi-Story Concrete Building with rooftop deck + doorway cover
          const isHouse = biomeIndex === 0 ? rng() < 0.65 : rng() < 0.35;
          const bw = isHouse ? 156 : 168;
          const bh = isHouse ? 116 : 156;
          const bx = node.x + 36;
          props.push({
            kind: isHouse ? 'house' : 'building',
            x: bx,
            y: node.y,
            w: bw,
            h: bh,
            isCover: true,
            coverH: 54,
            variant: (s + id) % 3,
          });
          plat(bx + 4, node.y - bh, bw - 8, 18, 'stone');
          if (!isHouse && bh >= 150) {
            plat(bx - 16, node.y - 78, 44, 16, 'stone'); // Exterior fire-escape step
          }
          props.push({
            kind: rng() < 0.5 ? 'car' : 'sandbag',
            x: Math.min(node.x + node.w - 135, bx + bw + 24),
            y: node.y,
            w: 112,
            h: 48,
            isCover: true,
            coverH: 44,
            variant: s % 3,
          });
        } else if (!hasGateNear && propRoll < 0.68) {
          // Military Truck or Sedan Car + Sandbag fighting position
          const isTruck = rng() < 0.45;
          const vx = node.x + node.w * 0.22;
          props.push({
            kind: isTruck ? 'truck' : 'car',
            x: vx,
            y: node.y,
            w: isTruck ? 148 : 118,
            h: isTruck ? 68 : 50,
            isCover: true,
            coverH: isTruck ? 52 : 46,
            variant: (s + biomeIndex) % 3,
          });
          if (isTruck) {
            plat(vx + 4, node.y - 68, 100, 16, 'stone');
          }
          props.push({
            kind: 'sandbag',
            x: Math.min(node.x + node.w - 92, vx + 168),
            y: node.y,
            w: 72,
            h: 36,
            isCover: true,
            coverH: 38,
          });
        } else if (!hasGateNear) {
          // Concrete Pillbox Bunker + Sandbags
          const bkx = node.x + node.w * 0.28;
          props.push({
            kind: 'bunker',
            x: bkx,
            y: node.y,
            w: 124,
            h: 68,
            isCover: true,
            coverH: 52,
            variant: biomeIndex,
          });
          plat(bkx + 6, node.y - 68, 112, 16, 'stone');
        }
      }

      // Enemies tailored to biome progression + elite Contra roles
      const pool: EnemyType[] = ['shambler'];
      if (id >= 1) pool.push('sprinter', 'sniper');
      if (id >= 2) pool.push('shield', 'flyer');
      if (id >= 3) pool.push('spitter', 'walker');
      if (id >= 4) pool.push('brute');
      if (id >= 6) pool.push('spiker');
      if (id >= 7) pool.push('jumper');

      const count = 1 + (node.w > 370 ? 1 : 0) + (diff > 0.35 && rng() < 0.65 ? 1 : 0);
      for (let eIdx = 0; eIdx < count; eIdx++) {
        const et = pool[Math.floor(rng() * pool.length)];
        const ex = node.x + 80 + ((eIdx + 0.5) * (node.w - 160)) / count;
        if (checkpoints.some((c) => Math.abs(c.x - ex) < 90)) continue;
        if (spikes.some((sp) => ex > sp.x - 45 && ex < sp.x + sp.w + 45)) continue;
        enemies.push(createEnemy(et, ex, node.y, node.x + 14, node.x + node.w - 14, diff));
      }
    }
  }

  let last = mainNodes[mainNodes.length - 1];
  if (last.w < 380 || last.y < 520) {
    const endP = plat(last.x + last.w + 80, 620, 520, 120, 'earth');
    coinArc(last.x + last.w, last.y, endP.x, 620, 3);
    mainNodes.push(endP);
    last = endP;
  }

  // Fallback guarantee: if a stage spawned a key, guarantee a locked gate with bulkhead precedes the exit
  if (needKeyGate && key && !gate) {
    const gx = Math.max(last.x + 70, last.x + last.w * 0.32);
    gate = { x: gx, y: last.y - 168, w: 36, h: 168, open: false };
    overheadBeams.push({ x: gate.x - 16, y: 0, w: gate.w + 32, h: Math.max(80, gate.y) });
  }

  // Secret high vault shelf with bonus overdrive crate
  const mid = mainNodes[Math.floor(mainNodes.length * 0.52)];
  plat(mid.x + mid.w / 2 - 70, mid.y - 175, 140, 20, 'secret');
  secret = { x: mid.x + mid.w / 2, y: mid.y - 216, taken: false };
  powerups.push({
    x: mid.x + mid.w / 2 + 42,
    y: mid.y - 210,
    type: 'overdrive',
    taken: false,
    phase: 2.1,
  });

  // Bonus powerups
  const puNode1 = mainNodes[Math.floor(mainNodes.length * 0.35)];
  const puNode2 = mainNodes[Math.floor(mainNodes.length * 0.72)];
  if (puNode1) {
    powerups.push({
      x: puNode1.x + puNode1.w * 0.5,
      y: puNode1.y - 68,
      type: rng() < 0.5 ? 'shield' : 'heart',
      taken: false,
      phase: 1,
    });
  }
  if (puNode2) {
    powerups.push({
      x: puNode2.x + puNode2.w * 0.5,
      y: puNode2.y - 68,
      type: rng() < 0.4 ? 'overdrive' : rng() < 0.5 ? 'feather' : 'magnet',
      taken: false,
      phase: 3,
    });
  }

  const exit = last.x + last.w - 110;
  const width = last.x + last.w + 260;

  // Destructible armored Exit Bunker Core guarding every campaign stage exit!
  const coreMaxHp = Math.round(18 + id * 3.2);
  const exitCore: ExitCore = {
    x: exit - 118,
    y: last.y - 126,
    w: 58,
    h: 126,
    hp: coreMaxHp,
    maxHp: coreMaxHp,
    alive: true,
    flash: 0,
    turretCd: 1.4,
  };
  signs.push({ x: Math.max(120, exit - 220), y: last.y, text: 'DESTROY CORE TO EXTRACT!' });

  // Guarantee iconic signature set-piece features on showcase stages
  let setPiece: LevelData['setPiece'] = id === 1 ? 'breach' : null;
  let risingHazardY: number | undefined;
  let risingHazardSpeed: number | undefined;

  if (id === 1) {
    // Stage 1 Base Breach: introduce Riot Shield + Armored Freight Train near mid-stage
    const introNode = mainNodes[Math.min(2, mainNodes.length - 1)];
    if (introNode && introNode.w >= 280) {
      enemies.push(createEnemy('shield', introNode.x + introNode.w * 0.55, introNode.y, introNode.x + 16, introNode.x + introNode.w - 16, diff));
    }
  } else if (id === 4) {
    // Stage 4 Iron Convoy: Armored Train Yard & low overhead steel girders (no backward pull!)
    setPiece = 'convoy';
    signs.push({ x: 240, y: 620, text: 'HOLD DUCK UNDER GIRDERS!' });
    for (let i = 1; i < mainNodes.length - 1; i += 2) {
      const n = mainNodes[i];
      if (n.w >= 240 && n.type !== 'bridge') {
        overheadBeams.push({ x: n.x + n.w * 0.25, y: n.y - 118, w: Math.min(180, n.w * 0.5), h: 80 });
      }
    }
  } else if (id === 7) {
    // Stage 7 Acid Ascent: rising toxic flood chasing the player across tiers!
    setPiece = 'ascent';
    risingHazardY = 760;
    risingHazardSpeed = 14;
    signs.push({ x: 260, y: 620, text: 'RISING ACID · CLIMB FAST!' });
    for (const n of mainNodes) {
      if (n.y > 540 && n.type !== 'bridge') {
        plat(n.x + n.w * 0.2, Math.max(300, n.y - 115), 140, 22, 'stone');
        plat(n.x + n.w * 0.58, Math.max(240, n.y - 210), 130, 22, 'stone');
      }
    }
  } else if (id === 12) {
    // Stage 12 Bio-Bunker Breach: reinforced Mortar Walkers & overhead steel ceiling
    setPiece = 'bunker';
    for (let i = 2; i < mainNodes.length - 1; i += 3) {
      const n = mainNodes[i];
      if (n.w >= 280 && n.type !== 'bridge') {
        enemies.push(createEnemy('walker', n.x + n.w * 0.6, n.y, n.x + 14, n.x + n.w - 14, diff));
        overheadBeams.push({ x: n.x + 20, y: 0, w: n.w - 40, h: 175 });
      }
    }
  }

  return {
    id,
    name: LEVEL_NAMES[id - 1],
    biome,
    biomeIndex,
    levelInBiome,
    bossLevel: false,
    mutator,
    width,
    spawn: { x: 95, y: 565 },
    exit,
    platforms,
    props,
    coins,
    springs,
    spikes,
    barrels,
    blocks,
    weaponPickups,
    powerups,
    checkpoints,
    signs,
    key,
    gate,
    enemies,
    boss: null,
    secret,
    supplyDrops,
    ambushZones,
    capsules,
    turrets,
    exitCore,
    overheadBeams,
    setPiece,
    risingHazardY,
    risingHazardSpeed,
    totalCoins: coins.length + 1,
  };
}

export function buildLevelFromCustom(json: CustomLevelJSON): LevelData {
  nextEnemyId = 1;
  const biomeIndex = Math.max(0, BIOME_ORDER.indexOf(json.biome));
  const platforms: Platform[] = [];
  const coins: Coin[] = [];
  const springs: Spring[] = [];
  const spikes: Spike[] = [];
  const barrels: Barrel[] = [];
  const blocks: CrateBlock[] = [];
  const weaponPickups: WeaponPickup[] = [];
  const powerups: Powerup[] = [];
  const checkpoints: Checkpoint[] = [];
  const enemies: Enemy[] = [];
  const capsules: WeaponCapsule[] = [];
  const turrets: Turret[] = [];
  const props: WorldProp[] = [];
  let key: KeyItem | null = null;
  let gate: Gate | null = null;
  const overheadBeams: OverheadBeam[] = [];
  let spawn = { x: 96, y: 552 };
  let exit = Math.max(1200, json.width - 180);

  for (const item of json.items) {
    const x = item.x;
    const y = item.y;
    const w = item.w ?? 160;
    const h = item.h ?? 28;
    switch (item.kind) {
      case 'ground':
        platforms.push({ x, y, w: item.w ?? 200, h: item.h ?? 120, type: 'earth', baseX: x, baseY: y });
        break;
      case 'platform':
        platforms.push({ x, y, w, h, type: 'stone', baseX: x, baseY: y });
        break;
      case 'crumble':
        platforms.push({
          x,
          y,
          w: item.w ?? 120,
          h: 22,
          type: 'crumble',
          baseX: x,
          baseY: y,
          state: 'idle',
          standT: 0,
          respawn: 0,
        });
        break;
      case 'moving':
        platforms.push({
          x,
          y,
          w: item.w ?? 136,
          h: 22,
          type: 'moving',
          baseX: x,
          baseY: y,
          axis: 'x',
          range: 72,
          speed: 1.2,
          phase: 0,
        });
        break;
      case 'moving_y':
        platforms.push({
          x,
          y,
          w: item.w ?? 120,
          h: 22,
          type: 'moving',
          baseX: x,
          baseY: y,
          axis: 'y',
          range: 84,
          speed: 1.15,
          phase: 0,
        });
        break;
      case 'bridge':
        platforms.push({
          x,
          y,
          w: item.w ?? 160,
          h: 24,
          type: 'bridge',
          baseX: x,
          baseY: y,
          state: 'idle',
          standT: 0,
          respawn: 0,
        });
        break;
      case 'conveyor':
        platforms.push({
          x,
          y,
          w: item.w ?? 200,
          h: 26,
          type: 'conveyor',
          baseX: x,
          baseY: y,
          dir: 1,
        });
        break;
      case 'turret':
        turrets.push({
          id: turrets.length + 1,
          x: x + 24,
          y: y + 40,
          hp: 5 + biomeIndex * 2,
          maxHp: 5 + biomeIndex * 2,
          alive: true,
          angle: Math.PI,
          cooldown: 1.3,
          windup: 0,
          flash: 0,
        });
        break;
      case 'spring':
        springs.push({ x: x + 24, y: y + 40 });
        break;
      case 'spike':
        spikes.push({ x, y: y + 40, w: 68, h: 20 });
        break;
      case 'barrel':
        barrels.push({ x, y: y - 8, w: 34, h: 48, hp: 2, alive: true, flash: 0, fuse: 0 });
        break;
      case 'crate_weapon':
        blocks.push({ x, y, w: 42, h: 42, hit: false, bump: 0, loot: 'weapon', weaponId: 'shotgun' });
        break;
      case 'crate_coin':
        blocks.push({ x, y, w: 42, h: 42, hit: false, bump: 0, loot: 'coin' });
        break;
      case 'coin':
        coins.push({ x: x + 20, y: y + 20, taken: false, phase: x * 0.05 });
        break;
      case 'checkpoint':
        checkpoints.push({ x: x + 16, y: y - 12, active: false });
        break;
      case 'w_shotgun':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'shotgun', taken: false, phase: 0 });
        break;
      case 'w_smg':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'smg', taken: false, phase: 1 });
        break;
      case 'w_rail':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'rail', taken: false, phase: 2 });
        break;
      case 'w_grenade':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'grenade', taken: false, phase: 3 });
        break;
      case 'w_flamer':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'flamer', taken: false, phase: 4 });
        break;
      case 'w_spread':
        weaponPickups.push({ x: x + 20, y: y + 16, weaponId: 'spread', taken: false, phase: 5 });
        break;
      case 'capsule_spread':
      case 'capsule_drone':
        capsules.push({
          x: x + 24,
          y: y + 20,
          baseY: y + 20,
          vx: -115,
          phase: x * 0.02,
          payload: item.kind === 'capsule_drone' ? 'drone' : 'spread',
          triggerX: Math.max(0, x - 620),
          active: false,
          broken: false,
          badgeVy: 0,
          badgeGrounded: false,
          taken: false,
        });
        break;
      case 'e_shambler':
      case 'e_sprinter':
      case 'e_spitter':
      case 'e_flyer':
      case 'e_brute':
      case 'e_spiker':
      case 'e_jumper':
      case 'e_shield':
      case 'e_sniper':
      case 'e_walker': {
        const type = item.kind.slice(2) as EnemyType;
        const groundY = type === 'flyer' ? y + 125 : y + 40;
        enemies.push(createEnemy(type, x, groundY, Math.max(0, x - 140), Math.min(json.width, x + 180), biomeIndex * 0.35));
        break;
      }
      case 'key':
        key = { x: x + 20, y: y + 16, taken: false };
        break;
      case 'gate':
        gate = { x, y: y - 128, w: 36, h: 168, open: false };
        overheadBeams.push({ x: x - 16, y: 0, w: 68, h: Math.max(80, y - 128) });
        break;
      case 'spawn':
        spawn = { x, y: y - 8 };
        break;
      case 'exit':
        exit = x + 20;
        break;
      case 'power_heart':
        powerups.push({ x: x + 20, y: y + 16, type: 'heart', taken: false, phase: 0 });
        break;
      case 'power_shield':
        powerups.push({ x: x + 20, y: y + 16, type: 'shield', taken: false, phase: 1 });
        break;
      case 'prop_sandbag':
        props.push({ kind: 'sandbag', x, y: y + 40, w: 72, h: 36, isCover: true, coverH: 38 });
        break;
      case 'prop_car':
        props.push({ kind: 'car', x, y: y + 40, w: 118, h: 50, isCover: true, coverH: 46, variant: Math.abs(x) % 3 });
        break;
      case 'prop_bunker':
        props.push({ kind: 'bunker', x, y: y + 40, w: 124, h: 68, isCover: true, coverH: 52, variant: biomeIndex });
        platforms.push({ x: x + 6, y: y + 40 - 68, w: 112, h: 16, type: 'stone', baseX: x + 6, baseY: y + 40 - 68 });
        break;
    }
  }

  // Ensure solid floor under spawn so a custom level is always safe to test
  if (!platforms.length) {
    platforms.push({ x: -160, y: 600, w: json.width + 320, h: 120, type: 'earth', baseX: -160, baseY: 600 });
  }

  return {
    id: 0,
    isCustom: true,
    customId: json.id,
    name: json.name || 'Custom Stage',
    biome: json.biome,
    biomeIndex,
    levelInBiome: 0,
    bossLevel: false,
    mutator: MUTATORS.standard,
    width: Math.max(1600, json.width),
    spawn,
    exit,
    platforms,
    props,
    coins,
    springs,
    spikes,
    barrels,
    blocks,
    weaponPickups,
    powerups,
    checkpoints,
    signs: [],
    key,
    gate,
    enemies,
    boss: null,
    secret: null,
    supplyDrops: [],
    ambushZones: [],
    capsules,
    turrets,
    overheadBeams,
    totalCoins: Math.max(1, coins.length),
  };
}

export function createStarterCustomLevel(): CustomLevelJSON {
  return {
    id: 'starter-arena',
    name: 'My First Outpost',
    biome: 'frontier',
    width: 2400,
    updatedAt: Date.now(),
    items: [
      { kind: 'ground', x: -80, y: 600, w: 960, h: 120 },
      { kind: 'spawn', x: 80, y: 560 },
      { kind: 'w_shotgun', x: 240, y: 560 },
      { kind: 'crate_weapon', x: 360, y: 460 },
      { kind: 'coin', x: 440, y: 540 },
      { kind: 'coin', x: 490, y: 540 },
      { kind: 'barrel', x: 640, y: 560 },
      { kind: 'e_shambler', x: 580, y: 560 },
      { kind: 'e_sprinter', x: 740, y: 560 },
      { kind: 'spring', x: 800, y: 560 },
      { kind: 'platform', x: 960, y: 480, w: 320, h: 28 },
      { kind: 'w_grenade', x: 1080, y: 440 },
      { kind: 'e_brute', x: 1180, y: 440 },
      { kind: 'ground', x: 1280, y: 600, w: 1160, h: 120 },
      { kind: 'barrel', x: 1520, y: 560 },
      { kind: 'e_spitter', x: 1640, y: 560 },
      { kind: 'e_flyer', x: 1480, y: 380 },
      { kind: 'checkpoint', x: 1360, y: 560 },
      { kind: 'w_rail', x: 1760, y: 560 },
      { kind: 'platform', x: 1840, y: 460, w: 200, h: 28 },
      { kind: 'coin', x: 1920, y: 410 },
      { kind: 'e_spiker', x: 1960, y: 560 },
      { kind: 'exit', x: 2180, y: 560 },
    ],
  };
}
