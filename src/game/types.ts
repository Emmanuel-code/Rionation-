export type GameMode =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'
  | 'GAME_OVER'
  | 'LEVEL_SELECT'
  | 'ARMORY'
  | 'BUILDER';

export type WeaponId =
  | 'pistol'
  | 'shotgun'
  | 'smg'
  | 'rail'
  | 'grenade'
  | 'flamer'
  | 'spread';

export type WeaponSkinId =
  | 'standard'
  | 'gold_horizon'
  | 'crimson_syndicate'
  | 'emerald_viper'
  | 'arctic_cryo'
  | 'obsidian_royal';

export type BiomeId = 'frontier' | 'scrapyard' | 'citadel';

export type PlatformType = 'earth' | 'stone' | 'moving' | 'crumble' | 'conveyor' | 'secret' | 'bridge';

export type EnemyType =
  | 'shambler'
  | 'sprinter'
  | 'spitter'
  | 'flyer'
  | 'brute'
  | 'spiker'
  | 'jumper'
  | 'shield'
  | 'sniper'
  | 'grenadier'
  | 'walker';

export type PowerupType = 'heart' | 'shield' | 'feather' | 'magnet' | 'overdrive';

export interface BiomePalette {
  id: BiomeId;
  name: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunRing: string;
  hillFar: string;
  hillMid: string;
  dirt: string;
  dirtDark: string;
  top: string;
  topHighlight: string;
  accent: string;
  lowGrav?: boolean;
  wind?: boolean;
  bossName: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  keyNum: number;
  damage: number;
  fireRate: number; // shots per second
  bulletSpeed: number;
  pellets: number;
  spread: number; // radians
  ammoMax: number; // -1 for infinite
  pickupAmmo: number;
  recoil: number;
  shake: number;
  knockback: number;
  color: string;
  glowColor: string;
  barrelLen: number;
  piercing?: boolean;
  explosive?: number; // blast radius
  gravity?: number;
  life: number;
  size: number;
  flame?: boolean;
  magSize: number;
  reloadTime: number;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  type: PlatformType;
  baseX: number;
  baseY: number;
  axis?: 'x' | 'y';
  range?: number;
  speed?: number;
  phase?: number;
  dir?: number; // conveyor direction
  state?: 'idle' | 'falling';
  standT?: number;
  respawn?: number;
}

export interface Coin {
  x: number;
  y: number;
  taken: boolean;
  phase: number;
  big?: boolean;
}

export interface Spring {
  x: number;
  y: number;
  bounceT?: number;
}

export interface Spike {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Barrel {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  alive: boolean;
  flash: number;
  fuse: number; // >0 means about to explode
}

export interface CrateBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  hit: boolean;
  bump: number;
  loot: 'weapon' | 'coin' | 'powerup';
  weaponId?: WeaponId;
  powerupType?: PowerupType;
}

export interface WeaponPickup {
  x: number;
  y: number;
  weaponId: WeaponId;
  taken: boolean;
  phase: number;
  vy?: number;
  grounded?: boolean;
}

export interface Powerup {
  x: number;
  y: number;
  type: PowerupType;
  taken: boolean;
  phase: number;
}

export interface Checkpoint {
  x: number;
  y: number;
  active: boolean;
}

export interface SignPost {
  x: number;
  y: number;
  text: string;
}

export interface KeyItem {
  x: number;
  y: number;
  taken: boolean;
}

export interface Gate {
  x: number;
  y: number;
  w: number;
  h: number;
  open: boolean;
}

export interface Enemy {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  speed: number;
  dir: number;
  left: number;
  right: number;
  baseY: number;
  alive: boolean;
  phase: number;
  vy: number;
  flash: number;
  shielded: boolean;
  windup: number; // telegraph timer
  attackCd: number;
  burnT: number;
  knockVx: number;
  nearMissed?: boolean;
  spawnedByBoss?: boolean;
  crouchT?: number;
  alertT?: number;
  suppressedT?: number;
  squadRole?: 'hold' | 'suppress' | 'flank';
  flankCallT?: number;
}

export interface BossPart {
  id: number;
  label: string;
  offsetX: number;
  offsetY: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flash: number;
  weapon: 'missile' | 'plasma' | 'mortar';
  cooldown: number;
}

export interface Boss {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  archetype: 'ironjaw' | 'matriarch' | 'dreadwarden';
  hp: number;
  maxHp: number;
  vx: number;
  vy: number;
  dir: number;
  state: 'stalk' | 'windup_charge' | 'charge' | 'leap' | 'windup_spit' | 'spit' | 'summon';
  timer: number;
  alive: boolean;
  flash: number;
  grounded: boolean;
  phase: number;
  baseY: number;
  burnT: number;
  parts?: BossPart[];
  coreExposed?: boolean;
  telegraphX?: number;
  slamWarnT?: number;
  phaseFlashT?: number;
}

export interface Bullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  glow: string;
  size: number;
  hostile: boolean;
  piercing?: boolean;
  explosive?: number;
  gravity?: number;
  bounces?: number;
  knockback?: number;
  hitIds?: Set<number>;
  flame?: boolean;
  weaponId?: WeaponId;
  crit?: boolean;
  ambush?: boolean;
  fromBoss?: boolean;
  isFrag?: boolean;
  isSmoke?: boolean;
  isFlash?: boolean;
  isMortar?: boolean;
  fuse?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity?: number;
  drag?: number;
  coreColor?: string;
  shape?: 'circle' | 'rect' | 'shell' | 'ring' | 'spark' | 'streak' | 'droplet' | 'decal' | 'starburst' | 'debris';
  rot?: number;
  rotV?: number;
  spikes?: number;
  debrisKind?: 'wood' | 'metal' | 'concrete';
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale?: number;
  isDamage?: boolean;
}

export type ShakeIntensity = 'off' | 'low' | 'high';
export type ParticleDensity = 'low' | 'medium' | 'high';

export interface GraphicsSettings {
  shakeIntensity: ShakeIntensity;
  shakeScale: number;
  particleDensity: ParticleDensity;
  floatingDamage: boolean;
}

export type MutatorId = 'standard' | 'barrels' | 'lowgrav' | 'headhunter' | 'overclock' | 'ambush';

export interface StageMutator {
  id: MutatorId;
  label: string;
  desc: string;
  color: string;
}

export interface SupplyDrop {
  x: number;
  y: number;
  vy: number;
  opened: boolean;
  chuteOpen: boolean;
  grounded: boolean;
  weaponId: WeaponId;
  powerupType: PowerupType;
  phase: number;
}

export interface AmbushZone {
  x: number;
  y: number;
  triggered: boolean;
  spawned: number;
  lockLeft?: number;
  lockRight?: number;
  active?: boolean;
  cleared?: boolean;
  wave?: number;
  maxWaves?: number;
  spawnTimer?: number;
}

export interface ExitCore {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flash: number;
  turretCd: number;
}

export interface OverheadBeam {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CapsulePayload = 'spread' | 'rail' | 'flamer' | 'grenade' | 'smg' | 'rapid' | 'drone' | 'barrier';

export interface WeaponCapsule {
  x: number;
  y: number;
  baseY: number;
  vx: number;
  phase: number;
  payload: CapsulePayload;
  triggerX: number;
  active: boolean;
  broken: boolean;
  badgeVy: number;
  badgeGrounded: boolean;
  taken: boolean;
}

export interface Turret {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  angle: number;
  cooldown: number;
  windup: number;
  flash: number;
}

export type WorldPropKind =
  | 'train_engine'
  | 'train_car'
  | 'building'
  | 'house'
  | 'bunker'
  | 'car'
  | 'truck'
  | 'sandbag';

export interface WorldProp {
  kind: WorldPropKind;
  x: number;
  y: number; // ground base y
  w: number;
  h: number;
  isCover?: boolean;
  coverH?: number; // effective bullet-blocking height when crouching behind cover
  variant?: number;
  hitFlash?: number;
  wear?: number;
  hp?: number;
  maxHp?: number;
  destructible?: boolean;
  broken?: boolean;
}

export interface ScorchMark {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  createdAt: number;
}

export type SpecialAmmoType = 'standard' | 'ap' | 'ricochet' | 'explosive';

export interface RagdollBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotV: number;
  w: number;
  h: number;
  color: string;
  trim: string;
  life: number;
  maxLife: number;
}

export type GadgetType = 'frag' | 'smoke' | 'flash';

export type FieldPerkId =
  | 'vampire'
  | 'explosive_reload'
  | 'twin_drone'
  | 'ricochet_kit'
  | 'adrenaline'
  | 'heavy_belt'
  | 'shield_plating'
  | 'crit_scope';

export interface FieldPerkDef {
  id: FieldPerkId;
  title: string;
  short: string;
  desc: string;
  accent: string;
}

export interface SmokeZone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface Hostage {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  freed: boolean;
  runVx: number;
  gone?: boolean;
  cheerT?: number;
}

export interface MountedTurret {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  ammo: number;
  maxAmmo: number;
  heat: number;
  overheatT: number;
  fireCd: number;
  aimAngle: number;
  active: boolean;
  destroyed: boolean;
}

export interface HangingHazard {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  anchorY: number;
  falling: boolean;
  vy: number;
  fallen: boolean;
  broken: boolean;
  flash?: number;
}

export interface GrappleState {
  active: boolean;
  anchorX: number;
  anchorY: number;
  ttl: number;
}

export interface LevelData {
  id: number;
  isCustom?: boolean;
  isSurvival?: boolean;
  customId?: string;
  name: string;
  biome: BiomeId;
  biomeIndex: number;
  levelInBiome: number;
  bossLevel: boolean;
  mutator: StageMutator;
  width: number;
  spawn: { x: number; y: number };
  exit: number;
  platforms: Platform[];
  props?: WorldProp[];
  coins: Coin[];
  springs: Spring[];
  spikes: Spike[];
  barrels: Barrel[];
  blocks: CrateBlock[];
  weaponPickups: WeaponPickup[];
  powerups: Powerup[];
  checkpoints: Checkpoint[];
  signs: SignPost[];
  key: KeyItem | null;
  gate: Gate | null;
  enemies: Enemy[];
  boss: Boss | null;
  secret: { x: number; y: number; taken: boolean } | null;
  supplyDrops: SupplyDrop[];
  ambushZones: AmbushZone[];
  capsules: WeaponCapsule[];
  turrets: Turret[];
  hostages?: Hostage[];
  heavyTurrets?: MountedTurret[];
  hangingHazards?: HangingHazard[];
  exitCore?: ExitCore | null;
  overheadBeams?: OverheadBeam[];
  setPiece?: 'breach' | 'convoy' | 'ascent' | 'bunker' | null;
  risingHazardY?: number;
  risingHazardSpeed?: number;
  totalCoins: number;
}

export interface CustomLevelJSON {
  id: string;
  name: string;
  biome: BiomeId;
  width: number;
  items: CustomPlaceable[];
  updatedAt: number;
}

export type PlaceableKind =
  | 'ground'
  | 'platform'
  | 'crumble'
  | 'bridge'
  | 'conveyor'
  | 'moving'
  | 'moving_y'
  | 'spring'
  | 'spike'
  | 'barrel'
  | 'turret'
  | 'crate_weapon'
  | 'crate_coin'
  | 'coin'
  | 'checkpoint'
  | 'w_spread'
  | 'w_shotgun'
  | 'w_smg'
  | 'w_rail'
  | 'w_grenade'
  | 'w_flamer'
  | 'capsule_spread'
  | 'capsule_drone'
  | 'e_shambler'
  | 'e_sprinter'
  | 'e_spitter'
  | 'e_flyer'
  | 'e_brute'
  | 'e_spiker'
  | 'e_jumper'
  | 'e_shield'
  | 'e_sniper'
  | 'e_walker'
  | 'key'
  | 'gate'
  | 'spawn'
  | 'exit'
  | 'power_heart'
  | 'power_shield'
  | 'prop_sandbag'
  | 'prop_car'
  | 'prop_bunker';

export interface CustomPlaceable {
  kind: PlaceableKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export interface SkinDef {
  id: string;
  name: string;
  cost: number;
  body: string;
  trim: string;
  hat: string;
  scarf: string;
  skin: string;
}

export interface WeaponSkinDef {
  id: WeaponSkinId;
  name: string;
  subtitle: string;
  cost: number;
  unlockHint: string;
  metalTop: string;
  metalMid: string;
  metalBot: string;
  gripColor: string;
  accentColor: string;
  tracerColor: string;
}

export type BountyMetric =
  | 'enemy_kills'
  | 'crit_hits'
  | 'ambush_hits'
  | 'blast_kills'
  | 'combo_peak'
  | 'sector_clears'
  | 'boss_kills';

export type BountyTier = 'recon' | 'tactical' | 'elite';

export interface DailyMissionDef {
  id: string;
  tier: BountyTier;
  metric: BountyMetric;
  title: string;
  hint: string;
  target: number;
  rewardCoins: number;
  rewardSkin?: WeaponSkinId;
}

export interface DailyMissionProgress {
  id: string;
  current: number;
  claimed: boolean;
}

export interface DailySaveState {
  dateKey: string;
  missions: DailyMissionProgress[];
  fullClearClaimed: boolean;
  completedDays: number;
}

export type PerkBranchId = 'armor' | 'ammo' | 'crit';

export type PerkId =
  | 'armor_1'
  | 'armor_2'
  | 'armor_3'
  | 'ammo_1'
  | 'ammo_2'
  | 'ammo_3'
  | 'crit_1'
  | 'crit_2'
  | 'crit_3';

export interface PerkDef {
  id: PerkId;
  branch: PerkBranchId;
  tier: 1 | 2 | 3;
  name: string;
  effect: string;
  cost: number;
  prereq?: PerkId;
}

export interface CombatBonuses {
  bonusMaxHp: number;
  startShield: boolean;
  invulnBonus: number;
  ammoCapMult: number;
  magMult: number;
  reloadSpeedMult: number; // < 1 means faster reload
  autoScavengeOn4thKill: boolean;
  critChance: number;
  critDmgBonus: number;
  critFocusRestore: number;
}

export interface SaveData {
  unlocked: number;
  stars: Record<number, number>;
  bestScores: Record<number, number>;
  secrets: Record<number, boolean>;
  coins: number;
  totalKills: number;
  totalStomps: number;
  bestCombo: number;
  bestSurvivalWave: number;
  bestSurvivalScore: number;
  bestSurvivalKills: number;
  skins: Record<string, boolean>;
  skin: string;
  weaponSkins: Record<string, boolean>;
  weaponSkin: WeaponSkinId;
  perks: Record<string, boolean>;
  daily: DailySaveState;
  muted: boolean;
  music: boolean;
  graphics: GraphicsSettings;
  customLevels: CustomLevelJSON[];
  isVip?: boolean;
  vipExpiresAt?: number;
}

export interface HudSnapshot {
  mode: GameMode;
  levelId: number;
  levelName: string;
  biomeName: string;
  biomeIndex: number;
  levelInBiome: number;
  isCustom: boolean;
  isSurvival: boolean;
  bossLevel: boolean;
  health: number;
  maxHealth: number;
  shield: boolean;
  coins: number;
  levelCoins: number;
  totalCoins: number;
  score: number;
  combo: number;
  comboTimer: number; // 0..1
  styleRank: string;
  bestComboRun: number;
  kills: number;
  stomps: number;
  progressPct: number;
  runTime: number;
  damageFlash: boolean;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  ammo: Record<WeaponId, number>;
  mag: number;
  magMax: number;
  reloading: boolean;
  reloadPct: number;
  inCover: boolean;
  hidden: boolean;
  peeking?: boolean;
  zoomOut: boolean;
  hasKey: boolean;
  secretFound: boolean;
  airTime: boolean;
  featherT: number;
  magnetT: number;
  overdriveT: number;
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
    alive: boolean;
  } | null;
  toast: string | null;
  objective: string;
  starsEarned: number;
  isLastLevel: boolean;
  muted: boolean;
  music: boolean;
  graphics: GraphicsSettings;
  mutator: StageMutator;
  ambushActive: boolean;
  lockdownActive: boolean;
  lockdownEnemiesLeft: number;
  sectorGrade: string;
  overdriveCharge: number; // 0..100
  exitCoreHpPct: number | null;
  bossPartsAlive: number;
  crits: number;
  setPiece: 'breach' | 'convoy' | 'ascent' | 'bunker' | null;
  focus: number; // 0..100
  focusActive: boolean;
  droneT: number;
  droneCharge: number; // 0..100
  droneRepairing: boolean;
  killCam: {
    label: string;
    accent: string;
    progress: number; // 0..1
  } | null;
  lockedTargetName: string | null;
  storyAct: string;
  survivalWave: number;
  survivalEnemiesLeft: number;
  survivalRestT: number;
  survivalBestWave: number;
  survivalBestScore: number;
  survivalWaveLabel: string;
  missionStory: {
    callsign: string;
    sender: string;
    text: string;
  } | null;
  activeReloadUsed: boolean;
  activeReloadFailed: boolean;
  activeReloadBuffT: number;
  evadeReadyPct: number; // 0..100
  evading: boolean;
  medals: Array<{ id: number; label: string; color: string }>;
  bossIntro: {
    name: string;
    subtitle: string;
    progress: number; // 0..1
  } | null;
  specialAmmo?: SpecialAmmoType;
  specialAmmoCounts?: { ap: number; ricochet: number; explosive: number };
  kickReadyPct?: number;
  kicking?: boolean;
  diving?: boolean;
  wallSliding?: boolean;
  akimbo?: boolean;
  stylePct?: number;
  gadgetType?: GadgetType;
  gadgetCounts?: { frag: number; smoke: number; flash: number };
  gadgetCdPct?: number;
  grappleReadyPct?: number;
  grappling?: boolean;
  inSmoke?: boolean;
  nearTurret?: boolean;
  mountedTurret?: boolean;
  turretAmmoPct?: number;
  turretHeatPct?: number;
  hostagesFreed?: number;
  hostagesTotal?: number;
  perkChoices?: FieldPerkDef[] | null;
  activePerks?: FieldPerkId[];
}

