import { audio } from './audio';
import {
  BIOMES,
  TOTAL_LEVELS,
  buildCampaignLevel,
  buildLevelFromCustom,
  createEnemy,
} from './levels';
import { renderFrame } from './renderer';
import { loadSave, presetFromShakeScale, shakeScaleFromPreset, writeSave } from './storage';
import { getMissionStory } from './story';
import type {
  Bullet,
  CustomLevelJSON,
  EnemyType,
  FieldPerkDef,
  FieldPerkId,
  FloatingText,
  GadgetType,
  GameMode,
  GraphicsSettings,
  GrappleState,
  HangingHazard,
  Hostage,
  HudSnapshot,
  LevelData,
  MountedTurret,
  Particle,
  Platform,
  RagdollBody,
  SaveData,
  ScorchMark,
  SmokeZone,
  SpecialAmmoType,
  WeaponId,
  WorldProp,
} from './types';
import {
  SURVIVAL_ARENA_WIDTH,
  buildSurvivalLevel,
  createSurvivalBarrels,
  createSurvivalBoss,
  createSurvivalEnemy,
  getSurvivalWaveConfig,
  pickSurvivalCapsulePayload,
  pickSurvivalSupplyPayload,
} from './survival';
import {
  type BountyEventPatch,
  ensureDailyState,
  recordBountyProgress,
} from './bounties';
import { computeCombatBonuses, getScaledWeaponStats } from './perks';
import { rollPerkChoices } from './fieldPerks';
import { PICKUP_WEAPONS, SKINS, WEAPON_ORDER, WEAPONS, getWeaponSkin } from './weapons';

const GRAVITY = 1760;
const MOVE_SPEED = 248;
const ACCEL = 1880;
const JUMP_VEL = -650;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHud: (snap: HudSnapshot) => void;
  private onSave: (save: SaveData) => void;

  private mode: GameMode = 'TITLE';
  private save: SaveData;
  private level: LevelData;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private view = { w: 960, h: 560, scale: 1, ox: 0, oy: 0, top: 88 };

  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private hitstop = 0;
  private slowmo = 0;
  private shake = 0;
  private damageFlashT = 0;
  private blastFlashT = 0;
  private scorchMarks: ScorchMark[] = [];
  private ragdolls: RagdollBody[] = [];
  private specialAmmo: SpecialAmmoType = 'standard';
  private specialAmmoCounts = { ap: 6, ricochet: 6, explosive: 4 };
  private kickT = 0;
  private kickCd = 0;
  private diveT = 0;
  private wallSlideSide = 0;
  private wallSparkCd = 0;
  private stepDustT = 0;
  private cam = 0;
  private camZoom = 1;
  private camKickX = 0;
  private camKickY = 0;
  private hitmarkerT = 0;
  private hitmarkerKind: 'hit' | 'crit' | 'kill' = 'hit';
  private damageIndicatorT = 0;
  private damageIndicatorAngle = 0;
  private bossIntroT = 0;
  private bossIntroName = '';
  private bossIntroSub = '';
  private killCamT = 0;
  private killCamMax = 1;
  private killCamX = 0;
  private killCamY = 0;
  private killCamLabel = '';
  private killCamAccent = '#facc15';
  private killCamKind: 'boss' | 'headshot' = 'headshot';
  private headshotStreak = 0;
  private lastHeadshotKillT = -10;
  private lastSafeX = 95;
  private lastSafeY = 565;
  private deathCamT = 0;
  private readonly deathCamMax = 0.95;
  private crouchBlend = 0;
  private skidDustCd = 0;
  private styleScore = 0;
  private lastStyleAction = '';
  private gadgetType: GadgetType = 'frag';
  private gadgetCounts = { frag: 3, smoke: 2, flash: 2 };
  private gadgetCd = 0;
  private smokeZones: SmokeZone[] = [];
  private grapple: GrappleState = { active: false, anchorX: 0, anchorY: 0, ttl: 0 };
  private grappleCd = 0;
  private mountedTurret: MountedTurret | null = null;
  private speedLineT = 0;
  private coverHoldTime = 0;
  private bossPatternStep = 0;
  // Squad AI overlay state (cover/peek/pinned/flank), keyed by enemy id.
  private enemyAi = new Map<
    number,
    {
      mode: 'advance' | 'cover' | 'peek' | 'pinned' | 'flank';
      t: number;
      baseSpeed: number;
      targetX: number | null;
      coverKey: number | null;
      flankSide: number;
      flankDoneUntil: number;
      ducking: boolean;
    }
  >();
  // Contra-style pressure-wave director (campaign only).
  private pressureGateX = Number.POSITIVE_INFINITY;
  private pressureWaves = 0;
  private pressureRetryT = 0;
  private pressurePending: Array<{ type: EnemyType; side: number; delay: number }> = [];
  // Boss pattern bookkeeping: locked facing + staggered volley + punish window.
  private bossLockDir = 1;
  private bossLockY = 0;
  private bossVolleyLeft = 0;
  private bossVolleyCd = 0;
  private bossRecoveryT = 0;
  private bossPendingLeapT = 0;
  private activePerks: FieldPerkId[] = [];
  private perkChoices: FieldPerkDef[] | null = null;
  private firstHostagePerkGiven = false;
  private droneCharge = 100;
  private droneRepairCd = 1.6;
  private droneRepairBeamT = 0;
  private medals: Array<{ id: number; label: string; color: string; ttl: number }> = [];
  private nextMedalId = 1;
  private runTime = 0;
  private kills = 0;
  private stomps = 0;
  private combo = 0;
  private comboT = 0;
  private bestComboRun = 0;
  private toast: string | null = null;
  private toastT = 0;
  private starsEarned = 0;
  private returnToBuilder = false;
  private lastCustomLevel: CustomLevelJSON | null = null;
  private ambushActiveT = 0;
  private lastStreakHeal = 0;
  private crits = 0;
  private hitsTaken = 0;
  private overdriveCharge = 0;
  private zoomOut = false;
  private missionBannerT = 0;
  private lockedTarget: { x: number; y: number; label: string; threatening?: boolean } | null = null;
  private lockedTargetKey: string | null = null;
  private manualLockKey: string | null = null;
  private touchAimT = 0;
  private touchAimWorld = { x: 0, y: 0 };
  private canvasAimTouchId: number | null = null;
  private canvasTouchStartWorld = { x: 0, y: 0 };
  private survivalWave = 1;
  private survivalWaveTotal = 0;
  private survivalQueue: EnemyType[] = [];
  private survivalSpawnCd = 0;
  private survivalRestT = 0;
  private survivalDiff = 0;
  private survivalMaxConcurrent = 6;
  private survivalSpawnInterval = 1.25;
  private survivalWaveLabel = '';

  private player = {
    x: 95,
    y: 565,
    w: 32,
    h: 48,
    vx: 0,
    vy: 0,
    face: 1,
    grounded: false,
    jumps: 0,
    coyote: 0,
    invuln: 0,
    health: 5,
    maxHealth: 5,
    shield: false,
    hasKey: false,
    levelCoins: 0,
    score: 0,
    checkpointX: 95,
    checkpointY: 565,
    run: 0,
    standing: null as Platform | null,
    dead: false,
    secretFound: false,
    featherT: 0,
    magnetT: 0,
    overdriveT: 0,
    airTimeT: 0,
    landSquash: 0,
    hurtPose: 0,
    skid: 0,
    aimAngle: 0,
    fireCd: 0,
    recoil: 0,
    muzzleFlash: 0,
    activeWeapon: 'pistol' as WeaponId,
    unlockedWeapons: ['pistol'] as WeaponId[],
    ammo: {
      pistol: -1,
      spread: 0,
      shotgun: 0,
      smg: 0,
      rail: 0,
      grenade: 0,
      flamer: 0,
    } as Record<WeaponId, number>,
    mag: {
      pistol: 12,
      spread: 10,
      shotgun: 6,
      smg: 28,
      rail: 4,
      grenade: 4,
      flamer: 36,
    } as Record<WeaponId, number>,
    reloadT: 0,
    reloadMax: 0,
    activeReloadUsed: false,
    activeReloadFailed: false,
    activeReloadBuffT: 0,
    evadeT: 0,
    evadeCd: 0,
    evadeDir: 1,
    evadeTrailCd: 0,
    evadeTrail: [] as Array<{ x: number; y: number; face: number; alpha: number }>,
    exposedT: 0,
    peekT: 0,
    inCover: false,
    hidden: false,
    coverKind: 'none' as 'none' | 'low' | 'wall',
    coverSide: 0,
    coverCueCd: 0,
    scarf: [] as Array<{ x: number; y: number }>,
    focus: 100,
    focusActive: false,
    droneT: 0,
    droneFireCd: 0,
    droneX: 95,
    droneY: 540,
    dropThroughT: 0,
    flipAngle: 0,
  };

  private konamiIdx = 0;
  private readonly konamiSeq = [
    'arrowup',
    'arrowup',
    'arrowdown',
    'arrowdown',
    'arrowleft',
    'arrowright',
    'arrowleft',
    'arrowright',
    'b',
    'a',
  ];

  private keys = { left: false, right: false, up: false, down: false, shoot: false, focus: false };
  private touch = { left: false, right: false, up: false, down: false, shoot: false, focus: false };
  private lastTouchTs = 0;
  private rightMouseDown = false;
  private jumpBuffer = 0;
  private evadeBuffer = 0;
  private reloadBuffer = 0;
  private weaponSwapT = 0;
  private jumpHeld = false;
  private mouseDown = false;
  private usingMouseAim = false;
  private mouseScreenX = 640;
  private mouseScreenY = 360;

  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private floaters: FloatingText[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    onHud: (snap: HudSnapshot) => void,
    onSave: (save: SaveData) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    this.ctx = context;
    this.onHud = onHud;
    this.onSave = onSave;
    this.save = loadSave();
    audio.setMuted(this.save.muted);
    audio.setMusicEnabled(this.save.music);
    this.level = buildCampaignLevel(1);
    this.resetPlayerToLevel();
    this.bindEvents();
    this.resize();
    this.emitHud(true);
    this.startLoop();
  }

  getSave(): SaveData {
    const ensured = ensureDailyState(this.save);
    if (ensured.changed) {
      this.save = ensured.save;
      writeSave(this.save);
      this.onSave(this.save);
    }
    return this.save;
  }

  setSave(next: SaveData) {
    const ensured = ensureDailyState(next).save;
    this.save = ensured;
    writeSave(ensured);
    audio.setMuted(ensured.muted);
    audio.setMusicEnabled(ensured.music);
    this.onSave(ensured);
    this.emitHud(true);
  }

  private getCombatBonuses() {
    return computeCombatBonuses(this.save.perks);
  }

  private recordBounties(events: BountyEventPatch, baseSave?: SaveData, persist = true): SaveData {
    const res = recordBountyProgress(baseSave ?? this.save, events);
    if (res.changed) {
      this.save = res.nextSave;
      if (persist) {
        writeSave(this.save);
        this.onSave(this.save);
      }
      for (const completed of res.newlyCompleted) {
        audio.checkpoint();
        this.showToast(`BOUNTY COMPLETE · ${completed.title.toUpperCase()} (+${completed.rewardCoins} CR)`, 2600);
      }
    }
    return res.nextSave;
  }

  toggleMute() {
    audio.unlock();
    this.setSave({ ...this.save, muted: !this.save.muted });
  }

  toggleMusic() {
    audio.unlock();
    this.setSave({ ...this.save, music: !this.save.music });
  }

  updateGraphics(patch: Partial<GraphicsSettings>) {
    const nextGfx: GraphicsSettings = {
      ...this.save.graphics,
      ...patch,
    };
    if (typeof patch.shakeScale === 'number' && Number.isFinite(patch.shakeScale)) {
      const clamped = Math.round(Math.max(0, Math.min(1, patch.shakeScale)) * 100) / 100;
      nextGfx.shakeScale = clamped;
      nextGfx.shakeIntensity = presetFromShakeScale(clamped);
    } else if (patch.shakeIntensity) {
      nextGfx.shakeScale = shakeScaleFromPreset(patch.shakeIntensity);
    }
    this.setSave({ ...this.save, graphics: nextGfx });
  }

  setMode(mode: GameMode) {
    this.mode = mode;
    this.clearInputs();
    if (mode !== 'PLAYING') {
      audio.setContext(this.level.biomeIndex, 0.1, false);
    }
    this.emitHud(true);
  }

  isTestingCustom(): boolean {
    return this.returnToBuilder;
  }

  startCampaignLevel(levelNum: number) {
    audio.unlock();
    this.returnToBuilder = false;
    this.lastCustomLevel = null;
    this.level = buildCampaignLevel(levelNum);
    this.beginLevel();
  }

  startCustomLevel(json: CustomLevelJSON, fromBuilder = false) {
    audio.unlock();
    this.returnToBuilder = fromBuilder;
    this.lastCustomLevel = json;
    this.level = buildLevelFromCustom(json);
    this.beginLevel();
  }

  startSurvivalMode() {
    audio.unlock();
    this.returnToBuilder = false;
    this.lastCustomLevel = null;
    this.level = buildSurvivalLevel();
    this.beginLevel();
  }

  restartLevel() {
    if (this.level.isSurvival) {
      this.startSurvivalMode();
    } else if (this.lastCustomLevel) {
      this.startCustomLevel(this.lastCustomLevel, this.returnToBuilder);
    } else {
      this.startCampaignLevel(this.level.id || 1);
    }
  }

  nextLevel() {
    if (this.lastCustomLevel || this.level.id >= TOTAL_LEVELS) {
      this.restartLevel();
      return;
    }
    this.startCampaignLevel(this.level.id + 1);
  }

  pause() {
    if (this.mode === 'PLAYING') {
      this.mode = 'PAUSED';
      this.clearInputs();
      audio.setContext(this.level.biomeIndex, 0.1, false);
      this.emitHud(true);
    }
  }

  resume() {
    if (this.mode === 'PAUSED') {
      audio.unlock();
      this.mode = 'PLAYING';
      this.lastTs = performance.now();
      this.emitHud(true);
    }
  }

  switchWeapon(id: WeaponId) {
    if (id === 'pistol' || (this.player.ammo[id] ?? 0) > 0) {
      if (this.player.activeWeapon !== id) {
        this.player.reloadT = 0;
        this.player.reloadMax = 0;
        this.player.activeReloadUsed = false;
        this.player.activeReloadFailed = false;
      }
      this.player.activeWeapon = id;
      this.weaponSwapT = 0.18;
      audio.reload();
      navigator.vibrate?.(8);
      this.emitHud(true);
    }
  }

  cycleWeapon(dir: 1 | -1) {
    const usable = WEAPON_ORDER.filter((w) => w === 'pistol' || this.player.ammo[w] > 0);
    if (usable.length <= 1) return;
    const idx = usable.indexOf(this.player.activeWeapon);
    const next = usable[(idx + dir + usable.length) % usable.length];
    if (next !== this.player.activeWeapon) {
      this.player.reloadT = 0;
      this.player.reloadMax = 0;
      this.player.activeReloadUsed = false;
      this.player.activeReloadFailed = false;
    }
    this.player.activeWeapon = next;
    this.weaponSwapT = 0.18;
    audio.reload();
    navigator.vibrate?.(8);
    this.emitHud(true);
  }

  startReload() {
    if (this.mode !== 'PLAYING' || this.player.dead) return;
    const p = this.player;
    if (p.evadeT > 0) { this.reloadBuffer = 0.22; return; }
    const w = p.activeWeapon;
    const stats = getScaledWeaponStats(w, this.getCombatBonuses());
    if (p.reloadT > 0) {
      // Gears-style Active Reload Timing Check
      if (p.activeReloadUsed || p.reloadMax <= 0) return;
      const pct = 1 - p.reloadT / p.reloadMax;
      p.activeReloadUsed = true;
      if (pct >= 0.42 && pct <= 0.72) {
        p.reloadT = 0;
        p.reloadMax = 0;
        p.activeReloadFailed = false;
        p.activeReloadBuffT = 7.5;
        p.mag[w] = stats.ammoMax < 0 ? stats.magSize : Math.min(stats.magSize, p.ammo[w] ?? 0);
        audio.perfectReload();
        this.spawnBurst(p.x + 16, p.y + 18, '#fde047', 16, 'spark', 240);
        this.spawnFloat(p.x + 16, p.y - 24, 'PERFECT RELOAD! +30%', '#fde047', 1.15);
        this.pushMedal('PERFECT RELOAD', '#facc15');
      } else {
        p.activeReloadFailed = true;
        p.reloadT = Math.min(p.reloadMax, p.reloadT + 0.16);
        audio.reloadFail();
        this.spawnFloat(p.x + 16, p.y - 16, 'JAMMED', '#f87171', 0.88);
      }
      this.emitHud(true);
      return;
    }
    const curMag = p.mag[w] ?? 0;
    if (curMag >= stats.magSize) return;
    if (stats.ammoMax > 0 && p.ammo[w] <= curMag) {
      if (p.ammo[w] <= 0) {
        const dryName = WEAPONS[w].shortName;
        p.activeWeapon = 'pistol';
        this.spawnFloat(p.x + 16, p.y - 24, `${dryName} EMPTY → PISTOL`, '#f87171', 0.92);
        this.showToast(`${dryName} DEPLETED · SWITCHED TO PISTOL`, 1400);
        this.emitHud(true);
      }
      return;
    }
    const speedMult = p.inCover ? 0.65 : 1;
    p.reloadMax = stats.reloadTime * speedMult;
    p.reloadT = p.reloadMax;
    p.activeReloadUsed = false;
    p.activeReloadFailed = false;
    audio.reload();
    this.spawnShell(p.x + 16, p.y + 24, p.face, '#475569');
    // Eject spent tactical magazine rectangle
    this.particles.push({
      x: p.x + 16 + p.face * 4,
      y: p.y + 26,
      vx: -p.face * (45 + Math.random() * 35),
      vy: -95 - Math.random() * 40,
      life: 0.72,
      max: 0.72,
      size: 7.5,
      color: '#1e293b',
      gravity: 780,
      shape: 'rect',
      rot: p.face * 0.2,
      rotV: -p.face * (9 + Math.random() * 4),
    });
    if (p.inCover) {
      this.spawnFloat(p.x + 16, p.y - 16, 'FAST RELOAD!', '#38bdf8', 0.9);
    }
    if (this.hasFieldPerk('explosive_reload')) {
      this.explodeAt(p.x + 16, p.y + 24, 118, 2.8);
      this.spawnFloat(p.x + 16, p.y - 28, 'BLAST RELOAD!', '#f97316', 1.0);
      this.addStyle(18, 'blast_reload');
    }
    this.emitHud(true);
  }

  startEvade() {
    if (this.mode !== 'PLAYING' || this.player.dead) return;
    const p = this.player;
    if (p.evadeT > 0 || p.evadeCd > 0) {
      if (p.evadeCd <= 0.16) this.evadeBuffer = 0.16;
      return;
    }
    const inputDir =
      (this.keys.right || this.touch.right ? 1 : 0) -
      (this.keys.left || this.touch.left ? 1 : 0);
    const dir = inputDir !== 0 ? inputDir : p.face;
    p.evadeT = 0.25;
    p.evadeCd = 1.65;
    p.evadeDir = dir;
    p.evadeTrailCd = 0;
    p.face = dir;
    p.invuln = Math.max(p.invuln, 0.27);
    if (!p.grounded) {
      // Mid-air Killer Bean Bullet-Time Dive!
      this.diveT = 0.46;
      p.evadeT = 0.34;
      p.vy = Math.min(p.vy, -125);
      p.airTimeT = Math.max(p.airTimeT, 0.9);
      this.slowmo = Math.max(this.slowmo, 0.48);
      this.spawnFloat(p.x + 16, p.y - 18, 'BULLET DIVE!', '#38bdf8', 1.0);
    }
    audio.evadeRoll();
    navigator.vibrate?.(12);
    this.spawnBurst(p.x + 16, p.y + p.h - 4, '#cbd5e1', 7, 'circle', 135);
    this.emitHud(true);
  }

  touchEvade() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.startEvade();
  }

  cycleSpecialAmmo() {
    if (this.mode !== 'PLAYING') return;
    const order: SpecialAmmoType[] = ['standard', 'ap', 'ricochet', 'explosive'];
    let idx = order.indexOf(this.specialAmmo);
    for (let step = 1; step <= order.length; step++) {
      const next = order[(idx + step) % order.length];
      if (next === 'standard' || this.specialAmmoCounts[next] > 0) {
        this.specialAmmo = next;
        const labels: Record<SpecialAmmoType, string> = {
          standard: 'STANDARD ROUNDS',
          ap: `AP GOLD (${this.specialAmmoCounts.ap}) · PIERCE`,
          ricochet: `RICOCHET BLUE (${this.specialAmmoCounts.ricochet}) · BANK`,
          explosive: `BLAST RED (${this.specialAmmoCounts.explosive}) · BOOM`,
        };
        const colors: Record<SpecialAmmoType, string> = {
          standard: '#f8fafc',
          ap: '#fde047',
          ricochet: '#38bdf8',
          explosive: '#fb7185',
        };
        audio.reload();
        this.spawnFloat(this.player.x + 16, this.player.y - 24, labels[next], colors[next], 0.95);
        this.emitHud(true);
        return;
      }
    }
  }

  startKick() {
    if (this.mode !== 'PLAYING' || this.player.dead || this.perkChoices) return;
    if (this.kickCd > 0) return;
    const p = this.player;
    this.kickT = 0.22;
    this.kickCd = 0.52;
    audio.stomp();
    const px = p.x + p.w * 0.5;
    const py = p.y + p.h * 0.5;
    const parryReach = this.hasFieldPerk('crit_scope') ? 108 : 82;
    let landed = false;

    // Deflect incoming hostile projectiles right back!
    for (const b of this.bullets) {
      if (!b.hostile) continue;
      const dx = b.x - px;
      const dy = b.y - py;
      if (dx * p.face >= -18 && Math.abs(dx) <= parryReach && Math.abs(dy) <= 50) {
        b.hostile = false;
        b.vx = p.face * Math.max(760, Math.abs(b.vx) * 1.4);
        b.vy = -60 + (Math.random() - 0.5) * 60;
        b.color = '#38bdf8';
        b.glow = '#e0f2fe';
        b.damage = 2.8;
        b.bounces = 2;
        b.crit = true;
        audio.ricochet();
        this.spawnImpactSparks(b.x, b.y, p.face, -0.2, '#38bdf8', true);
        this.spawnStarburst(b.x, b.y, 26, '#38bdf8', '#ffffff', 7);
        this.spawnFloat(b.x, b.y - 16, 'PARRY!', '#38bdf8', 1.1);
        this.pushMedal('PARRY KICK', '#38bdf8');
        this.addStyle(48, 'parry');
        this.slowmo = Math.max(this.slowmo, 0.22);
        this.speedLineT = Math.max(this.speedLineT, 0.28);
        landed = true;
      }
    }

    // Free any nearby captive hostages with a crisp lock-break kick!
    if (this.level.hostages) {
      for (const h of this.level.hostages) {
        if (h.freed || h.gone) continue;
        if (Math.hypot(h.x + h.w * 0.5 - px, h.y + h.h * 0.5 - py) <= 84) {
          this.freeHostage(h);
          landed = true;
        }
      }
    }

    // Boot enemies backward like bowling pins, disarm Riot Shields, or execute FINISHER on stunned/low-HP enemies!
    for (const e of this.level.enemies) {
      if (!e.alive) continue;
      const dx = e.x + e.w * 0.5 - px;
      const dy = e.y + e.h * 0.5 - py;
      if (dx * p.face >= -16 && Math.abs(dx) <= 82 && Math.abs(dy) <= 52) {
        const isStunned = (e.suppressedT || 0) > 0;
        const isLowHp = e.hp <= Math.max(2.4, e.maxHp * 0.42);
        if ((isStunned || isLowHp) && e.type !== 'walker' && e.type !== 'flyer') {
          // Brutal DOOM-style close-range Finisher! Restores HP or Shield + ammo + Style
          p.x = Math.max(0, Math.min(this.level.width - p.w, e.x - p.face * 18));
          e.shielded = false;
          e.knockVx = p.face * 680;
          this.damageEnemy(e, e.hp + 10, p.face * 680, 'FINISHER!', true, e.x + e.w * 0.5, e.y + e.h * 0.4, p.face, -0.25);
          this.pushMedal('FINISHER', '#facc15');
          this.addStyle(85, 'finisher');
          if (p.health < p.maxHealth) {
            p.health = Math.min(p.maxHealth, p.health + 1);
            this.spawnFloat(px, p.y - 28, '+1 HP FINISHER', '#34d399', 1.05);
          } else if (!p.shield) {
            p.shield = true;
            this.spawnFloat(px, p.y - 28, 'SHIELD RESTORED', '#38bdf8', 1.05);
          }
          if (this.hasFieldPerk('adrenaline')) {
            p.focus = Math.min(100, p.focus + 30);
            p.overdriveT = Math.max(p.overdriveT, 4);
          }
          this.slowmo = Math.max(this.slowmo, 0.28);
          this.speedLineT = Math.max(this.speedLineT, 0.36);
          this.spawnStarburst(e.x + e.w * 0.5, e.y + e.h * 0.4, 34, '#facc15', '#ffffff', 8);
          this.scavengeAmmo('SCAVENGE');
          landed = true;
          break;
        }
        if (e.shielded) {
          e.shielded = false;
          this.spawnFloat(e.x + e.w * 0.5, e.y - 18, 'SHIELD CRACK!', '#38bdf8', 1.08);
          this.addStyle(36, 'shield_crack');
          audio.armorPing();
        }
        e.knockVx = p.face * 560;
        e.suppressedT = Math.max(e.suppressedT || 0, 2.2);
        this.damageEnemy(e, 2.4, p.face * 580, 'KICK!', true, e.x + e.w * 0.5, e.y + e.h * 0.45, p.face, -0.2);
        this.addStyle(28, 'kick');
        landed = true;
      }
    }

    // Kick nearby explosive barrels forward into squads!
    for (const br of this.level.barrels) {
      if (!br.alive) continue;
      const dx = br.x + br.w * 0.5 - px;
      const dy = br.y + br.h * 0.5 - py;
      if (dx * p.face >= -10 && Math.abs(dx) <= 68 && Math.abs(dy) <= 48) {
        br.fuse = Math.max(br.fuse, 0.14);
        this.spawnImpactSparks(br.x + br.w * 0.5, br.y + br.h * 0.5, p.face, -0.3, '#fb923c', true);
        landed = true;
      }
    }

    if (landed) {
      this.hitstop = Math.max(this.hitstop, 0.045);
      this.shake = Math.max(this.shake, 7.5);
    } else {
      this.spawnBurst(px + p.face * 26, py + 4, '#cbd5e1', 5, 'circle', 95);
    }
    this.emitHud(true);
  }

  touchKick() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.startKick();
  }

  private hasFieldPerk(id: FieldPerkId): boolean {
    return this.activePerks.includes(id);
  }

  private getStyleLabel(): 'D' | 'C' | 'B' | 'A' | 'S' | 'SSS' {
    if (this.styleScore >= 820) return 'SSS';
    if (this.styleScore >= 560) return 'S';
    if (this.styleScore >= 370) return 'A';
    if (this.styleScore >= 210) return 'B';
    if (this.styleScore >= 90) return 'C';
    return 'D';
  }

  private addStyle(points: number, action: string) {
    const mult = this.lastStyleAction && this.lastStyleAction !== action ? 1.35 : 0.9;
    this.lastStyleAction = action;
    this.styleScore = Math.min(1000, this.styleScore + Math.round(points * mult));
  }

  cycleGadget() {
    const order: GadgetType[] = ['frag', 'smoke', 'flash'];
    const idx = order.indexOf(this.gadgetType);
    this.gadgetType = order[(idx + 1) % order.length];
    audio.dryClick();
    this.showToast(`GADGET · ${this.gadgetType.toUpperCase()} (${this.gadgetCounts[this.gadgetType]})`, 1100);
    this.emitHud(true);
  }

  throwGadget() {
    if (this.mode !== 'PLAYING' || this.player.dead || this.perkChoices) return;
    if (this.gadgetCd > 0) return;
    const type = this.gadgetType;
    if (this.gadgetCounts[type] <= 0) {
      audio.dryClick();
      this.showToast(`${type.toUpperCase()} EMPTY · [Y] SWITCH`, 1100);
      return;
    }
    const p = this.player;
    this.gadgetCounts[type]--;
    this.gadgetCd = 0.65;
    const a = p.aimAngle;
    const speed = type === 'smoke' ? 430 : 520;
    const ox = p.x + p.w * 0.5 + Math.cos(a) * 18;
    const oy = p.y + 18 + Math.sin(a) * 18;
    this.bullets.push({
      x: ox,
      y: oy,
      prevX: ox,
      prevY: oy,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 180,
      damage: type === 'frag' ? 7.5 : 0.6,
      life: 1.45,
      maxLife: 1.45,
      color: type === 'frag' ? '#f97316' : type === 'smoke' ? '#94a3b8' : '#fef08a',
      glow: type === 'frag' ? '#fde047' : type === 'smoke' ? '#cbd5e1' : '#ffffff',
      size: 7.5,
      hostile: false,
      gravity: 780,
      bounces: 2,
      isFrag: type === 'frag',
      isSmoke: type === 'smoke',
      isFlash: type === 'flash',
      fuse: type === 'frag' ? 1.15 : 0.9,
    });
    audio.shoot('grenade');
    this.spawnFloat(p.x + 16, p.y - 22, `${type.toUpperCase()} OUT!`, type === 'frag' ? '#fb923c' : type === 'smoke' ? '#cbd5e1' : '#fde047', 0.92);
    this.emitHud(true);
  }

  toggleGrapple() {
    if (this.mode !== 'PLAYING' || this.player.dead || this.perkChoices) return;
    if (this.grapple.active) {
      this.grapple.active = false;
      this.player.vy = Math.min(this.player.vy, -290);
      this.player.vx = this.player.vx * 0.92 + this.player.face * 95;
      return;
    }
    if (this.grappleCd > 0) return;
    if (this.mountedTurret) {
      this.mountedTurret.active = false;
      this.mountedTurret = null;
    }
    const p = this.player;
    const px = p.x + p.w * 0.5;
    const py = p.y + 12;
    let bestX = 0;
    let bestY = 0;
    let bestDist = 370;
    // Prefer overhead beams, hanging hazards, or upper platform ledges ahead!
    if (this.level.overheadBeams) {
      for (const bm of this.level.overheadBeams) {
        const ax = Math.max(bm.x + 12, Math.min(bm.x + bm.w - 12, px + p.face * 120));
        const ay = bm.y + bm.h;
        const d = Math.hypot(ax - px, ay - py);
        if (ay < py - 24 && d < bestDist && d > 52) {
          bestDist = d;
          bestX = ax;
          bestY = ay;
        }
      }
    }
    if (this.level.hangingHazards) {
      for (const hz of this.level.hangingHazards) {
        if (hz.broken || hz.fallen) continue;
        const ax = hz.x + hz.w * 0.5;
        const ay = hz.y;
        const d = Math.hypot(ax - px, ay - py);
        if (ay < py - 20 && d < bestDist && d > 50) {
          bestDist = d;
          bestX = ax;
          bestY = ay;
        }
      }
    }
    for (const pl of this.level.platforms) {
      if (pl.y > py - 45 || (pl.type === 'crumble' && pl.state === 'falling')) continue;
      const ax = Math.max(pl.x + 14, Math.min(pl.x + pl.w - 14, px + p.face * 135));
      const ay = pl.y + 4;
      const d = Math.hypot(ax - px, ay - py);
      if (d < bestDist && d > 55) {
        bestDist = d;
        bestX = ax;
        bestY = ay;
      }
    }
    if (bestDist >= 370) {
      // Fallback forward-up sky zip so grapple always feels responsive
      bestX = Math.max(24, Math.min(this.level.width - 24, px + p.face * 195));
      bestY = Math.max(90, py - 155);
    }
    this.grapple = { active: true, anchorX: bestX, anchorY: bestY, ttl: 0.42 };
    this.grappleCd = 1.65;
    p.grounded = false;
    audio.ricochet();
    this.spawnBurst(bestX, bestY, '#38bdf8', 7, 'spark', 130);
    this.addStyle(22, 'grapple');
    this.emitHud(true);
  }

  toggleMountTurret() {
    if (this.mode !== 'PLAYING' || this.player.dead || this.perkChoices) return;
    if (this.mountedTurret) {
      this.mountedTurret.active = false;
      this.mountedTurret = null;
      this.showToast('TURRET DISMOUNTED', 900);
      this.emitHud(true);
      return;
    }
    if (!this.level.heavyTurrets) return;
    const px = this.player.x + this.player.w * 0.5;
    const py = this.player.y + this.player.h * 0.5;
    const near = this.level.heavyTurrets.find(
      (t) => !t.destroyed && t.ammo > 0 && Math.hypot(t.x + t.w * 0.5 - px, t.y + t.h * 0.5 - py) <= 68
    );
    if (!near) return;
    near.active = true;
    this.mountedTurret = near;
    this.player.x = near.x + near.w * 0.5 - this.player.w * 0.5;
    this.player.y = near.y + near.h - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    audio.gate();
    this.showToast('HEAVY MINIGUN MOUNTED · [U] EXIT', 1400);
    this.emitHud(true);
  }

  chooseFieldPerk(perkId: FieldPerkId) {
    if (!this.perkChoices) return;
    const picked = this.perkChoices.find((pk) => pk.id === perkId);
    if (!picked) return;
    this.activePerks.push(perkId);
    this.perkChoices = null;
    if (perkId === 'shield_plating') {
      this.player.shield = true;
    } else if (perkId === 'heavy_belt') {
      this.gadgetCounts.frag += 2;
      this.gadgetCounts.smoke += 1;
      this.gadgetCounts.flash += 1;
    } else if (perkId === 'twin_drone') {
      this.droneCharge = 100;
    }
    audio.perfectReload();
    this.spawnBurst(this.player.x + 16, this.player.y + 24, picked.accent, 18, 'spark', 250);
    this.showToast(`PERK ONLINE · ${picked.title.toUpperCase()}`, 1800);
    this.emitHud(true);
  }

  private offerFieldPerks() {
    const choices = rollPerkChoices(this.activePerks, 3);
    if (choices.length === 0) return;
    this.perkChoices = choices;
    this.clearInputs();
    this.emitHud(true);
  }

  private freeHostage(h: Hostage) {
    if (h.freed) return;
    h.freed = true;
    h.runVx = 240;
    h.cheerT = 0.85;
    this.player.score += 450;
    this.save = { ...this.save, coins: this.save.coins + 18 };
    this.addStyle(70, 'hostage');
    this.pushMedal('ALLY RESCUED', '#34d399');
    audio.victory();
    this.spawnBurst(h.x + h.w * 0.5, h.y + h.h * 0.5, '#34d399', 16, 'spark', 220);
    this.spawnFloat(h.x + h.w * 0.5, h.y - 24, 'THANKS! +SUPPLY', '#34d399', 1.15);
    // Rescue bonus: restore shield or HP + extra special ammo + gadgets
    if (!this.player.shield) {
      this.player.shield = true;
    } else if (this.player.health < this.player.maxHealth) {
      this.player.health++;
    }
    this.gadgetCounts.frag = Math.min(6, this.gadgetCounts.frag + 1);
    this.gadgetCounts.smoke = Math.min(5, this.gadgetCounts.smoke + 1);
    this.specialAmmoCounts.ap = Math.min(18, this.specialAmmoCounts.ap + 2);
    if (!this.firstHostagePerkGiven && !this.level.isSurvival) {
      this.firstHostagePerkGiven = true;
      this.offerFieldPerks();
    }
    this.emitHud(true);
  }

  private populateArenaExtras() {
    const L = this.level;
    // Upgrade a subset of standard troopers into mortar Grenadiers so cover battles stay dynamic!
    let grenadierBudget = L.isSurvival ? 0 : Math.max(1, Math.min(3, Math.floor(L.enemies.length / 6)));
    for (let i = 2; i < L.enemies.length && grenadierBudget > 0; i += 4) {
      const e = L.enemies[i];
      if (e.type === 'shambler' || e.type === 'spitter') {
        e.type = 'grenadier';
        e.hp = Math.round(e.maxHp * 1.25);
        e.maxHp = e.hp;
        grenadierBudget--;
      }
    }

    const solidGrounds = L.platforms.filter(
      (pl) => (pl.type === 'earth' || pl.type === 'stone') && pl.w >= 150 && pl.x > 280 && pl.x < L.width - 260
    );

    // Captive Hostages (free them for armor, ammo, gadgets & perk card!)
    const hostages: Hostage[] = [];
    if (L.isSurvival) {
      hostages.push({ id: 1, x: SURVIVAL_ARENA_WIDTH * 0.5 + 210, y: 618 - 40, w: 28, h: 40, freed: false, runVx: 0 });
    } else if (solidGrounds.length > 0 && !L.bossLevel) {
      const g1 = solidGrounds[Math.floor(solidGrounds.length * 0.4)];
      hostages.push({ id: 1, x: g1.x + g1.w * 0.52, y: g1.y - 40, w: 28, h: 40, freed: false, runVx: 0 });
      if (solidGrounds.length >= 4) {
        const g2 = solidGrounds[Math.floor(solidGrounds.length * 0.78)];
        hostages.push({ id: 2, x: g2.x + g2.w * 0.45, y: g2.y - 40, w: 28, h: 40, freed: false, runVx: 0 });
      }
    }
    L.hostages = hostages;

    // Rideable Heavy Minigun Turrets
    const heavyTurrets: MountedTurret[] = [];
    if (L.isSurvival) {
      heavyTurrets.push({
        id: 1,
        x: SURVIVAL_ARENA_WIDTH * 0.5 - 235,
        y: 618 - 38,
        w: 44,
        h: 38,
        ammo: 140,
        maxAmmo: 140,
        heat: 0,
        overheatT: 0,
        fireCd: 0,
        aimAngle: 0,
        active: false,
        destroyed: false,
      });
    } else if (solidGrounds.length > 0) {
      const tg = solidGrounds[Math.min(solidGrounds.length - 1, Math.floor(solidGrounds.length * 0.58))];
      heavyTurrets.push({
        id: 1,
        x: tg.x + Math.min(tg.w - 64, tg.w * 0.35),
        y: tg.y - 38,
        w: 44,
        h: 38,
        ammo: 120,
        maxAmmo: 120,
        heat: 0,
        overheatT: 0,
        fireCd: 0,
        aimAngle: 0,
        active: false,
        destroyed: false,
      });
    }
    L.heavyTurrets = heavyTurrets;

    // Shootable Hanging Cargo Hazards suspended above combat zones
    const hangingHazards: HangingHazard[] = [];
    if (L.isSurvival) {
      hangingHazards.push({
        id: 1,
        x: SURVIVAL_ARENA_WIDTH * 0.5 - 26,
        y: 250,
        w: 56,
        h: 44,
        anchorY: 80,
        falling: false,
        vy: 0,
        fallen: false,
        broken: false,
      });
    } else {
      for (let i = 0; i < solidGrounds.length && hangingHazards.length < 2; i += Math.max(2, Math.floor(solidGrounds.length / 2))) {
        const hg = solidGrounds[i];
        hangingHazards.push({
          id: hangingHazards.length + 1,
          x: hg.x + hg.w * 0.5 - 28,
          y: Math.max(170, hg.y - 255),
          w: 56,
          h: 44,
          anchorY: Math.max(40, hg.y - 390),
          falling: false,
          vy: 0,
          fallen: false,
          broken: false,
        });
      }
    }
    L.hangingHazards = hangingHazards;

    // Mark light tactical props destructible; tall bunkers & train cars stay permanent hard cover
    if (L.props) {
      for (const pr of L.props) {
        if (pr.isCover === false) continue;
        const isHard = pr.kind === 'bunker' || pr.kind === 'train_engine' || pr.kind === 'train_car';
        pr.broken = false;
        pr.wear = 0;
        if (!isHard) {
          pr.destructible = true;
          pr.maxHp = pr.kind === 'sandbag' ? 45 : pr.kind === 'car' ? 68 : 82;
          pr.hp = pr.maxHp;
        } else {
          pr.destructible = false;
        }
      }
    }
  }

  private isInSmokeZone(x: number, y: number): boolean {
    for (const sz of this.smokeZones) {
      if (Math.hypot(x - sz.x, y - sz.y) <= sz.radius) return true;
    }
    return false;
  }

  private getWallSlideSide(): number {
    const p = this.player;
    if (p.grounded || this.diveT > 0) return 0;
    const pBottom = p.y + p.h;
    for (const pl of this.level.platforms) {
      if (pl.type !== 'earth' && pl.type !== 'stone' && pl.type !== 'secret') continue;
      if (pl.state === 'falling') continue;
      const tallEnough = pl.y < pBottom - 16 && pl.y + pl.h > p.y + 8;
      if (!tallEnough) continue;
      if (Math.abs(p.x + p.w - pl.x) <= 7) return 1;
      if (Math.abs(p.x - (pl.x + pl.w)) <= 7) return -1;
    }
    if (this.level.props) {
      for (const pr of this.level.props) {
        if (pr.kind !== 'bunker' && pr.kind !== 'train_engine' && pr.kind !== 'train_car') continue;
        if (pBottom <= pr.y - pr.h + 10 || p.y >= pr.y - 6) continue;
        if (Math.abs(p.x + p.w - pr.x) <= 7) return 1;
        if (Math.abs(p.x - (pr.x + pr.w)) <= 7) return -1;
      }
    }
    return 0;
  }

  private spawnRagdoll(
    x: number,
    y: number,
    w: number,
    h: number,
    dirX: number,
    enemyType: EnemyType
  ) {
    const palette: Record<string, [string, string]> = {
      shambler: ['#475569', '#ef4444'],
      brute: ['#334155', '#f97316'],
      shield: ['#1e3a5f', '#38bdf8'],
      sniper: ['#3f3f46', '#dc2626'],
      sprinter: ['#7f1d1d', '#fbbf24'],
      spitter: ['#365314', '#84cc16'],
      walker: ['#334155', '#f59e0b'],
    };
    const [color, trim] = palette[enemyType] || ['#475569', '#f87171'];
    const kickBoost = Math.abs(dirX) > 2 ? 1.35 : 1;
    const vx = (Math.sign(dirX) || 1) * (220 + Math.random() * 140) * kickBoost;
    this.ragdolls.push({
      x,
      y,
      vx,
      vy: -220 - Math.random() * 120,
      rot: 0,
      rotV: (Math.sign(vx) || 1) * (8 + Math.random() * 6),
      w,
      h,
      color,
      trim,
      life: 1.55,
      maxLife: 1.55,
    });
    if (this.ragdolls.length > 14) this.ragdolls.shift();
  }

  deployDrone() {
    if (this.mode !== 'PLAYING' || this.player.dead) return;
    if (this.player.droneT > 0) {
      this.showToast(`DRONE ACTIVE · ${Math.ceil(this.player.droneT)}s LEFT`, 950);
      return;
    }
    if (this.droneCharge < 100) {
      this.showToast(`DRONE CHARGING · ${Math.floor(this.droneCharge)}%`, 950);
      return;
    }
    this.droneCharge = 0;
    this.player.droneT = this.hasFieldPerk('twin_drone') ? 27 : 18;
    this.droneRepairCd = 1.4;
    this.droneRepairBeamT = 0;
    this.player.droneX = this.player.x + 16;
    this.player.droneY = this.player.y - 48;
    audio.sectorClear();
    this.spawnBurst(this.player.x + 16, this.player.y - 24, '#38bdf8', 14, 'spark', 210);
    this.spawnFloat(this.player.x + 16, this.player.y - 34, 'DRONE DEPLOYED!', '#38bdf8', 1.1);
    this.pushMedal('DRONE SUPPORT', '#38bdf8');
    this.emitHud(true);
  }

  touchDrone() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.deployDrone();
  }

  private triggerKillCam(x: number, y: number, label: string, kind: 'boss' | 'headshot') {
    const dur = kind === 'boss' ? 1.65 : 0.92;
    this.killCamT = dur;
    this.killCamMax = dur;
    this.killCamX = x;
    this.killCamY = y;
    this.killCamLabel = label;
    this.killCamKind = kind;
    this.killCamAccent = kind === 'boss' ? '#facc15' : '#38bdf8';
    this.slowmo = Math.max(this.slowmo, dur);
  }

  private pushMedal(label: string, color = '#facc15') {
    this.medals.unshift({ id: this.nextMedalId++, label, color, ttl: 3.1 });
    if (this.medals.length > 3) {
      this.medals.length = 3;
    }
  }

  private triggerBossIntro(name: string, archetype: 'ironjaw' | 'matriarch' | 'dreadwarden') {
    const subs: Record<'ironjaw' | 'matriarch' | 'dreadwarden', string> = {
      ironjaw: 'APEX ARMORED JUGGERNAUT',
      matriarch: 'SINGULARITY HIVE QUEEN',
      dreadwarden: 'CITADEL COMMAND WARLORD',
    };
    this.bossIntroT = 2.4;
    this.bossIntroName = name.toUpperCase();
    this.bossIntroSub = subs[archetype] || 'HEAVY THREAT DETECTED';
    audio.bossIntro();
  }

  toggleZoom() {
    if (this.mode !== 'PLAYING') return;
    this.zoomOut = !this.zoomOut;
    audio.zoom();
    this.showToast(this.zoomOut ? 'RECON ZOOM · WIDE SIGHTLINE' : 'TACTICAL VIEW', 1100);
    this.emitHud(true);
  }

  private getCoverProp(): { prop: WorldProp | null; kind: 'none' | 'low' | 'wall'; side: number } {
    const p = this.player;
    if (!p.grounded || p.evadeT > 0) {
      return { prop: null, kind: 'none', side: 0 };
    }
    const pxCenter = p.x + p.w / 2;
    const pBottom = p.y + p.h;
    const props = this.level.props;
    if (props && props.length > 0) {
      for (const pr of props) {
        if (pr.isCover === false || pr.broken) continue;
        if (Math.abs(pBottom - pr.y) <= 24 && pxCenter >= pr.x - 18 && pxCenter <= pr.x + pr.w + 18) {
          const isTall = pr.kind === 'bunker' || pr.kind === 'train_engine' || pr.kind === 'train_car';
          if (isTall) {
            const dLeft = Math.abs(pxCenter - pr.x);
            const dRight = Math.abs(pxCenter - (pr.x + pr.w));
            return { prop: pr, kind: 'wall', side: dLeft <= dRight ? 1 : -1 };
          }
          return { prop: pr, kind: 'low', side: 0 };
        }
      }
    }
    // Solid taller platform walls & step-ups also provide tactical wall cover
    for (const pl of this.level.platforms) {
      if (pl.type !== 'earth' && pl.type !== 'stone' && pl.type !== 'secret') continue;
      if (pl.state === 'falling') continue;
      const tallEnough = pl.y < pBottom - 20 && pl.y + pl.h > p.y + 8;
      if (!tallEnough) continue;
      if (Math.abs(p.x + p.w - pl.x) <= 18) {
        return { prop: null, kind: 'wall', side: 1 };
      }
      if (Math.abs(p.x - (pl.x + pl.w)) <= 18) {
        return { prop: null, kind: 'wall', side: -1 };
      }
    }
    return { prop: null, kind: 'none', side: 0 };
  }

  private isUnderOverheadBeam(): boolean {
    const beams = this.level.overheadBeams;
    if (!beams || beams.length === 0 || !this.player.grounded) return false;
    const p = this.player;
    for (const beam of beams) {
      if (
        p.x + p.w > beam.x - 24 &&
        p.x < beam.x + beam.w + 24 &&
        p.y < beam.y + beam.h &&
        p.y + p.h > beam.y
      ) {
        return true;
      }
    }
    return false;
  }

  private isShootHeld(): boolean {
    return this.mouseDown || this.keys.shoot || this.touch.shoot;
  }

  private isPeeking(): boolean {
    const p = this.player;
    return p.inCover && p.reloadT <= 0 && !this.isDownHeld() && (p.peekT > 0 || this.isShootHeld());
  }

  private isUpHeld(): boolean {
    return this.keys.up || this.touch.up;
  }

  private isDownHeld(): boolean {
    return this.keys.down || this.touch.down;
  }

  private isCrouching(): boolean {
    const p = this.player;
    if (!p.grounded || p.evadeT > 0) return false;
    if (this.isDownHeld()) return true;
    if (this.isUnderOverheadBeam()) return true;
    // Cover Fire: automatically crouch behind cover whenever not popped out shooting
    if (p.inCover && !this.isPeeking()) return true;
    return false;
  }

  setTouchInput(key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', active: boolean) {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.touch[key] = active;
    if (active) {
      this.usingMouseAim = false;
      // Only explicit vertical aim buttons override canvas tap/drag aim or manual target lock
      if (key === 'up' || key === 'down') {
        this.touchAimT = 0;
        this.manualLockKey = null;
      }
    }
  }

  cycleTargetLock() {
    if (this.mode !== 'PLAYING' || this.player.dead) return;
    audio.unlock();
    this.usingMouseAim = false;
    this.touchAimT = 0;
    const p = this.player;
    const crouching = this.isCrouching();
    const ox = p.x + p.w / 2;
    const oy = p.y + (crouching && p.inCover ? 20 : crouching ? 30 : 22);
    const candidates = this.collectVisibleAimCandidates(ox, oy, Math.max(760, this.getWeaponMaxRange()));
    if (candidates.length === 0) {
      this.manualLockKey = null;
      this.lockedTargetKey = null;
      this.lockedTarget = null;
      this.spawnFloat(ox, p.y - 14, 'NO TARGET IN VIEW', '#94a3b8', 0.85);
      return;
    }
    const curKey = this.manualLockKey ?? this.lockedTargetKey;
    const idx = curKey ? candidates.findIndex((c) => c.key === curKey) : -1;
    const next = candidates[(idx + 1) % candidates.length];
    this.manualLockKey = next.key;
    this.lockedTargetKey = next.key;
    p.face = next.x >= ox ? 1 : -1;
    this.lockedTarget = { x: next.x, y: next.y, label: next.label, threatening: next.threatening };
    this.spawnFloat(next.x, next.y - 22, `LOCK · ${next.label}`, '#fbbf24', 0.85);
    this.emitHud(true);
  }

  dismissStory() {
    if (this.missionBannerT > 0) {
      this.missionBannerT = 0;
      this.emitHud(true);
    }
  }

  touchReload() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.startReload();
  }

  touchToggleZoom() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    this.toggleZoom();
  }

  touchJumpDown() {
    audio.unlock();
    this.lastTouchTs = performance.now();
    if (this.mode !== 'PLAYING') return;
    if (
      this.isDownHeld() &&
      this.player.grounded &&
      this.player.standing &&
      this.player.standing.y < 600 &&
      this.player.standing.type !== 'earth'
    ) {
      this.player.dropThroughT = 0.24;
      this.player.grounded = false;
      this.player.standing = null;
      this.player.y += 6;
      this.player.vy = 140;
      return;
    }
    this.jumpBuffer = 0.13;
    this.jumpHeld = true;
  }

  touchJumpUp() {
    this.jumpHeld = false;
    if (this.mode === 'PLAYING' && this.player.vy < -280) {
      this.player.vy = -280;
    }
  }

  private beginLevel() {
    this.resetPlayerToLevel();
    this.bullets = [];
    this.particles = [];
    this.floaters = [];
    this.hitstop = 0;
    this.slowmo = 0;
    this.shake = 0;
    this.damageFlashT = 0;
    this.blastFlashT = 0;
    this.scorchMarks = [];
    this.ragdolls = [];
    this.specialAmmo = 'standard';
    this.specialAmmoCounts = { ap: 6, ricochet: 6, explosive: 4 };
    this.kickT = 0;
    this.kickCd = 0;
    this.diveT = 0;
    this.wallSlideSide = 0;
    this.wallSparkCd = 0;
    this.killCamT = 0;
    this.deathCamT = 0;
    this.crouchBlend = 0;
    this.skidDustCd = 0;
    this.headshotStreak = 0;
    this.lastHeadshotKillT = -10;
    this.droneCharge = 100;
    this.droneRepairCd = 1.6;
    this.droneRepairBeamT = 0;
    this.stepDustT = 0;
    this.runTime = 0;
    this.kills = 0;
    this.stomps = 0;
    this.combo = 0;
    this.comboT = 0;
    this.bestComboRun = 0;
    this.starsEarned = 0;
    this.ambushActiveT = 0;
    this.lastStreakHeal = 0;
    this.crits = 0;
    this.hitsTaken = 0;
    this.overdriveCharge = 0;
    this.zoomOut = false;
    this.lockedTarget = null;
    this.lockedTargetKey = null;
    this.manualLockKey = null;
    this.touchAimT = 0;
    this.canvasAimTouchId = null;
    this.missionBannerT = this.level.isCustom || this.level.isSurvival ? 0 : 3.2;
    this.survivalWave = 1;
    this.survivalWaveTotal = 0;
    this.survivalQueue = [];
    this.survivalSpawnCd = 0;
    this.survivalRestT = 0;
    this.survivalDiff = 0;
    this.survivalWaveLabel = '';
    this.cam = this.level.isSurvival ? Math.max(0, SURVIVAL_ARENA_WIDTH * 0.5 - this.view.w * 0.5) : 0;
    this.camZoom = 1;
    this.camKickX = 0;
    this.camKickY = 0;
    this.hitmarkerT = 0;
    this.damageIndicatorT = 0;
    this.bossIntroT = 0;
    this.medals = [];
    this.styleScore = 0;
    this.lastStyleAction = '';
    this.gadgetType = 'frag';
    this.gadgetCounts = { frag: 3, smoke: 2, flash: 2 };
    this.gadgetCd = 0;
    this.smokeZones = [];
    this.grapple = { active: false, anchorX: 0, anchorY: 0, ttl: 0 };
    this.grappleCd = 0;
    this.mountedTurret = null;
    this.speedLineT = 0;
    this.coverHoldTime = 0;
    this.bossPatternStep = 0;
    this.enemyAi.clear();
    this.pressureWaves = 0;
    this.pressureRetryT = 0;
    this.pressurePending = [];
    this.pressureGateX = this.level.spawn.x + 780;
    this.bossLockDir = 1;
    this.bossVolleyLeft = 0;
    this.bossVolleyCd = 0;
    this.bossRecoveryT = 0;
    this.bossPendingLeapT = 0;
    this.activePerks = [];
    this.perkChoices = null;
    this.firstHostagePerkGiven = false;
    this.populateArenaExtras();
    this.clearInputs();
    this.mode = 'PLAYING';
    if (this.level.isSurvival) {
      this.startSurvivalWave(1);
      this.emitHud(true);
      return;
    }
    const mutTag = this.level.mutator && this.level.mutator.id !== 'standard'
      ? ` · ${this.level.mutator.label}`
      : '';
    this.showToast(
      this.level.bossLevel
        ? `BOSS ARENA · ${this.level.boss?.name || ''}${mutTag}`
        : this.level.isCustom
        ? `CUSTOM · ${this.level.name.toUpperCase()}`
        : `STAGE ${this.level.id} · ${this.level.name.toUpperCase()}${mutTag}`,
      2200
    );
    if (this.level.bossLevel && this.level.boss) {
      audio.bossWarning();
      this.triggerBossIntro(this.level.boss.name, this.level.boss.archetype);
    }
    this.emitHud(true);
  }

  private resetPlayerToLevel() {
    const sp = this.level.spawn;
    this.player.x = sp.x;
    this.player.y = sp.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.face = 1;
    this.player.grounded = false;
    this.player.jumps = 0;
    this.player.coyote = 0;
    this.player.invuln = 0.6;
    const bonuses = this.getCombatBonuses();
    this.player.maxHealth = 5 + bonuses.bonusMaxHp;
    this.player.health = this.player.maxHealth;
    this.player.shield = bonuses.startShield;
    this.player.hasKey = false;
    this.player.levelCoins = 0;
    this.player.score = 0;
    this.player.checkpointX = sp.x;
    this.player.checkpointY = sp.y;
    this.lastSafeX = sp.x;
    this.lastSafeY = sp.y;
    this.player.run = 0;
    this.player.standing = null;
    this.player.dead = false;
    this.player.secretFound = false;
    this.player.featherT = 0;
    this.player.magnetT = 0;
    this.player.overdriveT = 0;
    this.player.airTimeT = 0;
    this.player.landSquash = 0;
    this.player.hurtPose = 0;
    this.player.skid = 0;
    this.player.aimAngle = 0;
    this.player.fireCd = 0;
    this.player.recoil = 0;
    this.player.muzzleFlash = 0;
    this.player.activeWeapon = 'pistol';
    this.player.unlockedWeapons = ['pistol'];
    this.player.ammo = {
      pistol: -1,
      spread: 0,
      shotgun: 0,
      smg: 0,
      rail: 0,
      grenade: 0,
      flamer: 0,
    };
    this.player.mag = {
      pistol: getScaledWeaponStats('pistol', bonuses).magSize,
      spread: getScaledWeaponStats('spread', bonuses).magSize,
      shotgun: getScaledWeaponStats('shotgun', bonuses).magSize,
      smg: getScaledWeaponStats('smg', bonuses).magSize,
      rail: getScaledWeaponStats('rail', bonuses).magSize,
      grenade: getScaledWeaponStats('grenade', bonuses).magSize,
      flamer: getScaledWeaponStats('flamer', bonuses).magSize,
    };
    this.player.reloadT = 0;
    this.player.reloadMax = 0;
    this.player.activeReloadUsed = false;
    this.player.activeReloadFailed = false;
    this.player.activeReloadBuffT = 0;
    this.player.evadeT = 0;
    this.player.evadeCd = 0;
    this.player.evadeDir = 1;
    this.player.evadeTrailCd = 0;
    this.player.evadeTrail = [];
    this.player.exposedT = 0;
    this.player.peekT = 0;
    this.player.inCover = false;
    this.player.hidden = false;
    this.player.coverKind = 'none';
    this.player.coverSide = 0;
    this.player.coverCueCd = 0;
    this.player.scarf = Array.from({ length: 7 }, (_, i) => ({
      x: sp.x - i * 7,
      y: sp.y + 18,
    }));
    this.player.focus = 100;
    this.player.focusActive = false;
    this.player.droneT = 0;
    this.player.droneFireCd = 0;
    this.player.droneX = sp.x - 24;
    this.player.droneY = sp.y - 26;
    this.player.dropThroughT = 0;
    this.player.flipAngle = 0;
  }

  private showToast(msg: string, ms = 1900) {
    this.toast = msg;
    this.toastT = ms / 1000;
    this.emitHud(true);
  }

  private clearInputs() {
    this.keys = { left: false, right: false, up: false, down: false, shoot: false, focus: false };
    this.touch = { left: false, right: false, up: false, down: false, shoot: false, focus: false };
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.jumpBuffer = 0;
    this.jumpHeld = false;
  }

  private resize = () => {
    this.width = window.visualViewport?.width || window.innerWidth;
    this.height = window.visualViewport?.height || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, window.innerHeight <= 500 ? 1.6 : 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    if (this.height > this.width) {
      this.view = { w: 520, h: 660, scale: 1, ox: 0, oy: 0, top: 68 };
    } else {
      const aspectW = Math.max(640, Math.min(1080, 560 * (this.width / Math.max(1, this.height))));
      this.view = { w: aspectW, h: 560, scale: 1, ox: 0, oy: 0, top: 92 };
    }
    this.view.scale = Math.min(this.width / this.view.w, this.height / this.view.h);
    this.view.ox = (this.width - this.view.w * this.view.scale) / 2;
    const spare = this.height - this.view.h * this.view.scale;
    this.view.oy = this.height > this.width ? Math.max(56, spare * 0.28) : Math.max(0, spare / 2);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key;

    // Classic Konami Code -> 2026 Protocol Overcharge!
    const kl = k.toLowerCase();
    if (!e.repeat && this.mode === 'PLAYING') {
      if (kl === this.konamiSeq[this.konamiIdx]) {
        this.konamiIdx++;
        if (this.konamiIdx >= this.konamiSeq.length) {
          this.konamiIdx = 0;
          this.activateKonamiProtocol();
        }
      } else {
        this.konamiIdx = kl === this.konamiSeq[0] ? 1 : 0;
      }
    }

    if (k === 'Escape' || k === 'p' || k === 'P') {
      if (this.mode === 'PLAYING') {
        this.pause();
      } else if (this.mode === 'PAUSED') {
        this.resume();
      }
      return;
    }

    if (this.mode !== 'PLAYING') return;

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Tab'].includes(k)) {
      e.preventDefault();
    }

    if (k === 'a' || k === 'A' || k === 'ArrowLeft') this.keys.left = true;
    if (k === 'd' || k === 'D' || k === 'ArrowRight') this.keys.right = true;
    if (k === 'w' || k === 'W' || k === 'ArrowUp') {
      this.keys.up = true;
      this.touchAimT = 0;
      this.manualLockKey = null;
    }
    if (k === 's' || k === 'S' || k === 'ArrowDown') {
      this.keys.down = true;
      this.touchAimT = 0;
      this.manualLockKey = null;
    }
    if ((k === 'Tab' || k === 'v' || k === 'V') && !e.repeat) {
      this.cycleTargetLock();
    }
    if (k === 'c' || k === 'C') this.keys.focus = true;
    if (k === 'j' || k === 'J' || k === 'f' || k === 'F') {
      this.keys.shoot = true;
      this.usingMouseAim = false;
    }
    if (k === ' ' && !e.repeat) {
      // Down + Space drops cleanly through elevated one-way ledges!
      if (
        this.keys.down &&
        this.player.grounded &&
        this.player.standing &&
        this.player.standing.y < 600 &&
        this.player.standing.type !== 'earth'
      ) {
        this.player.dropThroughT = 0.24;
        this.player.grounded = false;
        this.player.standing = null;
        this.player.y += 6;
        this.player.vy = 140;
      } else {
        this.jumpBuffer = 0.13;
        this.jumpHeld = true;
      }
    }
    if ((k === 'r' || k === 'R') && !e.repeat) {
      this.startReload();
    }
    if (k === 'Shift' && !e.repeat) {
      this.startEvade();
    }
    if ((k === 'z' || k === 'Z') && !e.repeat) {
      this.toggleZoom();
    }
    if ((k === 'g' || k === 'G') && !e.repeat) {
      this.deployDrone();
    }
    if ((k === 'k' || k === 'K') && !e.repeat) {
      this.startKick();
    }
    if ((k === 'x' || k === 'X') && !e.repeat) {
      this.cycleSpecialAmmo();
    }
    if ((k === 'b' || k === 'B') && !e.repeat) {
      this.throwGadget();
    }
    if ((k === 'y' || k === 'Y') && !e.repeat) {
      this.cycleGadget();
    }
    if ((k === 't' || k === 'T') && !e.repeat) {
      this.toggleGrapple();
    }
    if ((k === 'u' || k === 'U') && !e.repeat) {
      this.toggleMountTurret();
    }
    if ((k === 'q' || k === 'Q') && !e.repeat) this.cycleWeapon(-1);
    if ((k === 'e' || k === 'E') && !e.repeat) this.cycleWeapon(1);
    if (k >= '1' && k <= '7') {
      if (this.perkChoices && Number(k) <= this.perkChoices.length) {
        this.chooseFieldPerk(this.perkChoices[Number(k) - 1].id);
        return;
      }
      const wId = WEAPON_ORDER[Number(k) - 1];
      if (wId) this.switchWeapon(wId);
    }
  };

  private activateKonamiProtocol() {
    const p = this.player;
    p.health = p.maxHealth;
    p.shield = true;
    p.focus = 100;
    p.droneT = Math.max(p.droneT, 25);
    p.overdriveT = Math.max(p.overdriveT, 12);
    const bonuses = this.getCombatBonuses();
    for (const wId of WEAPON_ORDER) {
      if (wId === 'pistol') continue;
      if (!p.unlockedWeapons.includes(wId)) p.unlockedWeapons.push(wId);
      const stats = getScaledWeaponStats(wId, bonuses);
      p.ammo[wId] = stats.ammoMax;
      p.mag[wId] = stats.magSize;
    }
    p.mag.pistol = getScaledWeaponStats('pistol', bonuses).magSize;
    p.reloadT = 0;
    p.activeWeapon = 'spread';
    audio.victory();
    this.shake = Math.max(this.shake, 10);
    this.spawnBurst(p.x + 16, p.y + 24, '#38bdf8', 28, 'spark', 360);
    this.spawnFloat(p.x + 16, p.y - 44, 'PROTOCOL 2026!', '#38bdf8', 1.35);
    this.showToast('KONAMI CODE · FULL ARSENAL + DRONE!', 3200);
    this.emitHud(true);
  }

  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') this.keys.left = false;
    if (k === 'd' || k === 'D' || k === 'ArrowRight') this.keys.right = false;
    if (k === 'w' || k === 'W' || k === 'ArrowUp') this.keys.up = false;
    if (k === 's' || k === 'S' || k === 'ArrowDown') this.keys.down = false;
    if (k === 'c' || k === 'C') this.keys.focus = false;
    if (k === 'j' || k === 'J' || k === 'f' || k === 'F') this.keys.shoot = false;
    if (k === ' ') {
      this.jumpHeld = false;
      if (this.mode === 'PLAYING' && this.player.vy < -280) {
        this.player.vy = -280;
      }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (performance.now() - this.lastTouchTs < 800) return;
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    if (this.mode === 'PLAYING') {
      this.usingMouseAim = true;
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'PLAYING') return;
    if (performance.now() - this.lastTouchTs < 800) return;
    if ((e.target as HTMLElement)?.closest('button, .touch-zone')) return;
    audio.unlock();
    if (e.button === 2) {
      this.rightMouseDown = true;
      return;
    }
    if (e.button !== 0) return;
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
    this.usingMouseAim = true;
    this.mouseDown = true;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) this.rightMouseDown = false;
    else this.mouseDown = false;
  };

  private onTouchStartGlobal = (e: TouchEvent) => {
    this.lastTouchTs = performance.now();
    this.usingMouseAim = false;
    if (this.mode === 'PLAYING' && e.target === this.canvas && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      const worldPt = this.screenToWorld(t.clientX, t.clientY);
      this.canvasAimTouchId = t.identifier;
      this.canvasTouchStartWorld = worldPt;

      const p = this.player;
      const crouching = this.isCrouching();
      const ox = p.x + p.w / 2;
      const oy = p.y + (crouching && p.inCover ? 20 : crouching ? 30 : 22);
      const candidates = this.collectVisibleAimCandidates(ox, oy, Math.max(760, this.getWeaponMaxRange()));
      let bestHit: (typeof candidates)[number] | null = null;
      let bestDist = 96;
      for (const c of candidates) {
        const d = Math.hypot(c.x - worldPt.x, c.y - worldPt.y);
        if (d < bestDist) {
          bestDist = d;
          bestHit = c;
        }
      }
      if (bestHit) {
        this.manualLockKey = bestHit.key;
        this.lockedTargetKey = bestHit.key;
        this.touchAimT = 0;
        p.face = bestHit.x >= ox ? 1 : -1;
        this.lockedTarget = {
          x: bestHit.x,
          y: bestHit.y,
          label: bestHit.label,
          threatening: bestHit.threatening,
        };
        this.spawnFloat(bestHit.x, bestHit.y - 22, `LOCK · ${bestHit.label}`, '#fbbf24', 0.85);
      } else {
        this.manualLockKey = null;
        this.touchAimWorld = worldPt;
        this.touchAimT = 2.6;
      }
    }
  };

  private onTouchMoveGlobal = (e: TouchEvent) => {
    if (this.mode !== 'PLAYING' || this.canvasAimTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.canvasAimTouchId) {
        const worldPt = this.screenToWorld(t.clientX, t.clientY);
        const dragDist = Math.hypot(
          worldPt.x - this.canvasTouchStartWorld.x,
          worldPt.y - this.canvasTouchStartWorld.y
        );
        if (!this.manualLockKey || dragDist > 26) {
          this.manualLockKey = null;
          this.touchAimWorld = worldPt;
          this.touchAimT = 2.6;
        }
        break;
      }
    }
  };

  private onTouchEndGlobal = (e: TouchEvent) => {
    if (this.canvasAimTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.canvasAimTouchId) {
        this.canvasAimTouchId = null;
        break;
      }
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.mode === 'PLAYING') e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'PLAYING') return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };

  private onBlur = () => {
    this.clearInputs();
    this.canvasAimTouchId = null;
  };

  private onVisibility = () => {
    if (document.hidden) {
      audio.suspend();
      if (this.mode === 'PLAYING') {
        this.pause();
      }
    } else {
      audio.resume();
    }
  };

  private bindEvents() {
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('touchstart', this.onTouchStartGlobal, { passive: true });
    window.addEventListener('touchmove', this.onTouchMoveGlobal, { passive: true });
    window.addEventListener('touchend', this.onTouchEndGlobal, { passive: true });
    window.addEventListener('touchcancel', this.onTouchEndGlobal, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    window.visualViewport?.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('touchstart', this.onTouchStartGlobal);
    window.removeEventListener('touchmove', this.onTouchMoveGlobal);
    window.removeEventListener('touchend', this.onTouchEndGlobal);
    window.removeEventListener('touchcancel', this.onTouchEndGlobal);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private screenToWorld(sx: number, sy: number) {
    const zs = this.view.scale * this.camZoom;
    const cx = this.view.ox + (this.view.w * this.view.scale) / 2;
    const cy = this.view.oy + (620 - this.view.top) * this.view.scale;
    return {
      x: (sx - cx) / zs + (this.cam + this.view.w / 2),
      y: (sy - cy) / zs + 620,
    };
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min((now - this.lastTs) / 1000 || 0, 0.05);
      this.lastTs = now;

      this.elapsed += rawDt;

      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
      } else if (this.mode === 'PLAYING') {
        if (this.perkChoices) {
          audio.setTimeScale(0.2);
          this.render();
          this.rafId = requestAnimationFrame(tick);
          return;
        }
        if (this.deathCamT > 0) {
          this.deathCamT = Math.max(0, this.deathCamT - rawDt);
          const deathTs = 0.24;
          audio.setTimeScale(deathTs);
          this.update(rawDt * deathTs);
          if (this.deathCamT <= 0) {
            this.mode = 'GAME_OVER';
            this.clearInputs();
            audio.setTimeScale(1);
            this.emitHud(true);
          }
        } else {
          const wantFocus = this.keys.focus || this.rightMouseDown || this.touch.focus;
          if (wantFocus && this.player.focus > (this.player.focusActive ? 2 : 14)) {
            this.player.focusActive = true;
            this.player.focus = Math.max(0, this.player.focus - rawDt * 34);
          } else {
            this.player.focusActive = false;
            const regenRate = this.player.inCover ? 44 : 22;
            this.player.focus = Math.min(100, this.player.focus + rawDt * regenRate);
          }
          let ts = this.player.focusActive ? 0.38 : this.slowmo > 0 ? 0.48 : 1;
          if (this.killCamT > 0) {
            this.killCamT = Math.max(0, this.killCamT - rawDt);
            const prog = 1 - this.killCamT / Math.max(0.01, this.killCamMax);
            const baseSlow = this.killCamKind === 'boss' ? 0.22 : 0.3;
            // Ease smoothly back to real-time in the final 35% of the kill cam
            ts = prog > 0.65 ? baseSlow + ((prog - 0.65) / 0.35) * (1 - baseSlow) : baseSlow;
          }
          audio.setTimeScale(ts);
          this.slowmo = Math.max(0, this.slowmo - rawDt);
          this.update(rawDt * ts);
        }
      } else if (this.mode === 'TITLE' || this.mode === 'LEVEL_SELECT' || this.mode === 'ARMORY') {
        audio.setTimeScale(1);
        // Gentle living world pan behind the title screen
        this.cam = Math.sin(this.elapsed * 0.22) * 140 + 160;
        this.player.scarf.forEach((pt, i) => {
          pt.x = this.player.x + 10 - i * 8;
          pt.y = this.player.y + 18 + Math.sin(this.elapsed * 5 - i * 0.7) * 3;
        });
      }

      this.render();
      this.hudEmitTimer -= rawDt;
      if (this.hudEmitTimer <= 0 && this.mode === 'PLAYING') {
        this.hudEmitTimer = 0.06;
        this.emitHud(false);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private addCombo(amount = 1, label?: string) {
    const prevCombo = this.combo;
    this.combo += amount;
    this.comboT = 3.8;
    this.bestComboRun = Math.max(this.bestComboRun, this.combo);
    if (this.combo > this.save.bestCombo) {
      this.save = { ...this.save, bestCombo: this.combo };
    }
    this.recordBounties({ combo_peak: this.combo });
    for (const ms of [5, 10, 15, 20, 25]) {
      if (prevCombo < ms && this.combo >= ms) {
        audio.comboMilestone(ms);
        this.pushMedal(`STREAK ×${ms}`, '#fde047');
      }
    }
    // 15x Combo Streak Reward: heal +1 Heart!
    if (
      this.combo >= this.lastStreakHeal + 15 &&
      this.player.health < this.player.maxHealth
    ) {
      this.lastStreakHeal = this.combo;
      this.player.health++;
      this.spawnFloat(this.player.x + 16, this.player.y - 42, 'STREAK +1 HP!', '#22c55e', 1.15);
      this.spawnBurst(this.player.x + 16, this.player.y + 24, '#22c55e', 14, 'spark', 220);
      audio.checkpoint();
    }
    if (label && this.combo >= 2) {
      this.spawnFloat(
        this.player.x + 16,
        this.player.y - 24,
        `${label} ×${this.combo}`,
        '#ffe066',
        1.05
      );
    }
  }

  private scavengeAmmo(reason: string) {
    const p = this.player;
    const bonuses = this.getCombatBonuses();
    let w = p.activeWeapon;
    if (w === 'pistol' && reason === 'SCAVENGE') {
      // Find an unlocked heavy weapon that can hold more reserve ammo
      const heavy = p.unlockedWeapons.find((id) => {
        if (id === 'pistol') return false;
        const st = getScaledWeaponStats(id, bonuses);
        return (p.ammo[id] ?? 0) < st.ammoMax;
      });
      if (heavy) w = heavy;
    }
    if (w !== 'pistol') {
      const def = WEAPONS[w];
      const stats = getScaledWeaponStats(w, bonuses);
      const bonus = Math.max(2, Math.round(stats.pickupAmmo * 0.25));
      p.ammo[w] = Math.min(stats.ammoMax, p.ammo[w] + bonus);
      this.spawnFloat(p.x + 16, p.y - 36, `+${bonus} ${def.shortName}`, def.color, 0.85);
    } else if (reason === 'BARREL') {
      p.score += 75;
    } else if (reason === 'SCAVENGE') {
      const pStats = getScaledWeaponStats('pistol', bonuses);
      p.mag.pistol = pStats.magSize;
    }
  }

  private gainOverdriveCharge(amount: number) {
    if (this.player.overdriveT > 0) return;
    this.overdriveCharge = Math.min(100, this.overdriveCharge + amount);
    if (this.overdriveCharge >= 100) {
      this.overdriveCharge = 0;
      this.player.overdriveT = 8;
      this.speedLineT = Math.max(this.speedLineT, 0.45);
      audio.sectorClear();
      this.spawnStarburst(this.player.x + 16, this.player.y + 24, 38, '#fb7185', '#fef08a', 9);
      this.spawnBurst(this.player.x + 16, this.player.y + 24, '#fb7185', 20, 'spark', 280);
      this.spawnFloat(this.player.x + 16, this.player.y - 26, 'OVERDRIVE SURGE!', '#fb7185', 1.25);
      this.showToast('OVERDRIVE SURGE · MAX FIREPOWER!', 1800);
    }
  }

  private getSectorGrade(): string {
    const score =
      this.kills * 12 +
      this.crits * 18 +
      this.bestComboRun * 10 -
      this.hitsTaken * 22;
    if (score >= 150 && this.hitsTaken <= 1) return 'S';
    if (score >= 90) return 'A';
    if (score >= 45) return 'B';
    return 'C';
  }

  private getActiveLockdown() {
    return this.level.ambushZones.find((az) => az.active && !az.cleared) || null;
  }

  // --- Contra pressure waves -------------------------------------------------
  // Forward-progress gates queue small, telegraphed reinforcement patterns so
  // pushing ahead always meets fresh pressure, while caps/mercy rules keep it
  // fair: never during lockdown/boss/custom/survival, never near the exit,
  // deferred while the screen is already crowded, one slot fewer at 1 HP.
  private updatePressureWaves(dt: number) {
    const L = this.level;
    const p = this.player;
    if (L.isSurvival || L.isCustom || L.bossLevel || p.dead) return;
    const px = p.x + p.w / 2;

    // Deliver queued slots on their stagger timers.
    if (this.pressurePending.length > 0) {
      const ready = this.pressurePending.filter((slot) => (slot.delay -= dt) <= 0);
      this.pressurePending = this.pressurePending.filter((slot) => slot.delay > 0);
      for (const slot of ready) this.spawnPressureEnemy(slot.type, slot.side);
    }

    if (this.pressureWaves >= 4 || px < this.pressureGateX) return;
    if (px > L.exit - 620) return;
    this.pressureRetryT -= dt;
    if (this.pressureRetryT > 0) return;
    const crowded =
      this.getActiveLockdown() !== null ||
      L.enemies.filter((e) => e.alive && Math.abs(e.x - px) < 640).length > 6;
    if (crowded) {
      this.pressureRetryT = 2.5;
      return;
    }

    const early = L.id <= 2;
    const patterns: Array<Array<{ type: EnemyType; side: number; delay: number }>> = [
      // Pincer: rusher behind, trooper + flyer ahead.
      [
        { type: 'sprinter', side: -1, delay: 0 },
        { type: 'shambler', side: 1, delay: 0.55 },
        { type: 'flyer', side: 1, delay: 1.1 },
      ],
      // Rush: staggered sprinters, last one cuts off retreat.
      [
        { type: 'sprinter', side: 1, delay: 0 },
        { type: 'sprinter', side: 1, delay: 0.45 },
        { type: 'sprinter', side: -1, delay: 0.95 },
      ],
      // High-low: flyer overhead, armored front, arcing support.
      [
        { type: 'flyer', side: -1, delay: 0 },
        { type: early ? 'shambler' : 'shield', side: 1, delay: 0.6 },
        { type: 'spitter', side: 1, delay: 1.15 },
      ],
      // Crossfire: jumper behind, mortar flushes cover, shield holds front.
      [
        { type: 'jumper', side: -1, delay: 0 },
        { type: early ? 'spitter' : 'grenadier', side: 1, delay: 0.7 },
        { type: early ? 'shambler' : 'shield', side: -1, delay: 1.25 },
      ],
    ];
    let slots = patterns[this.pressureWaves % patterns.length];
    if (p.health <= 1) slots = slots.slice(0, -1);
    // 0.85s warning beat before the first slot lands, bursts mark both edges.
    this.pressurePending = slots.map((slot) => ({ ...slot, delay: slot.delay + 0.85 }));
    this.pressureWaves++;
    this.pressureGateX = px + 720;
    this.showToast('REINFORCEMENTS INBOUND!', 1500);
    audio.bossWarning();
    for (const side of [-1, 1]) {
      this.spawnBurst(px + side * 520, p.y - 30, '#ef4444', 10, 'spark', 190);
      this.spawnFloat(px + side * 520, p.y - 62, side < 0 ? '◀ INBOUND' : 'INBOUND ▶', '#f87171', 0.95);
    }
  }

  private spawnPressureEnemy(type: EnemyType, side: number) {
    const L = this.level;
    const p = this.player;
    const px = p.x + p.w / 2;
    const wantX = Math.max(48, Math.min(L.width - 88, px + side * 545));
    const diff = L.id / TOTAL_LEVELS;
    let spawnType = type;
    let sx = wantX;
    let sy = p.y + p.h;
    let patLeft = Math.max(24, sx - 430);
    let patRight = Math.min(L.width - 24, sx + 430);
    if (type !== 'flyer') {
      // Land ground troops on a real platform near the player's height;
      // if the edge is a pit/cliff, convert the slot to a flyer instead.
      const grounds = L.platforms.filter(
        (pl) =>
          (pl.type === 'earth' || pl.type === 'stone') &&
          pl.w >= 110 &&
          pl.y >= p.y + p.h - 280 &&
          pl.y <= p.y + p.h + 190
      );
      const chosen =
        grounds.find((pl) => wantX >= pl.x + 14 && wantX <= pl.x + pl.w - 54) ||
        grounds.sort((a, b) => Math.abs(a.x + a.w / 2 - wantX) - Math.abs(b.x + b.w / 2 - wantX))[0];
      if (!chosen || Math.abs(chosen.x + chosen.w / 2 - wantX) > 460) {
        spawnType = 'flyer';
        sy = p.y + p.h - 40;
      } else {
        sx = Math.max(chosen.x + 16, Math.min(chosen.x + chosen.w - 56, wantX));
        sy = chosen.y;
        patLeft = Math.max(24, chosen.x + 8);
        patRight = Math.min(L.width - 24, chosen.x + chosen.w - 8);
      }
    } else {
      sy = p.y + p.h - 40;
    }
    // spawnedByBoss=true: pressure troops give score/kills but no drop farming.
    const e = createEnemy(spawnType, sx, sy, patLeft, patRight, diff, true);
    e.dir = px >= sx ? 1 : -1;
    e.attackCd = Math.max(e.attackCd, 0.95); // readable entry, no instant shots
    e.alertT = 2.2;
    L.enemies.push(e);
    this.spawnBurst(sx + e.w / 2, e.y + e.h / 2, '#ef4444', 12, 'spark', 220);
  }

  private spawnLockdownWave(az: LevelData['ambushZones'][number], waveNum: number) {
    const L = this.level;
    const diff = L.id / TOTAL_LEVELS;
    const leftBound = (az.lockLeft ?? Math.max(0, az.x - 360)) + 24;
    const rightBound = (az.lockRight ?? Math.min(L.width, az.x + 380)) - 24;
    const groundPlatforms = L.platforms.filter(
      (pl) =>
        (pl.type === 'earth' || pl.type === 'stone') &&
        pl.x + pl.w > leftBound + 20 &&
        pl.x < rightBound - 20 &&
        pl.y >= 340
    );
    const fallbackPlat =
      groundPlatforms.find((pl) => az.x >= pl.x && az.x <= pl.x + pl.w) ||
      groundPlatforms[0] ||
      null;

    const count = waveNum === 1 ? 3 : 4;
    const waveTypes: Array<'sprinter' | 'flyer' | 'shield' | 'sniper' | 'jumper'> =
      waveNum === 1
        ? ['shield', 'flyer', 'sprinter']
        : ['sniper', 'sprinter', 'flyer', 'jumper'];
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const t = waveTypes[i % waveTypes.length];
      let sx =
        side > 0
          ? Math.min(rightBound - 40, az.x + 170 + i * 28)
          : Math.max(leftBound + 12, az.x - 170 - i * 28);
      let sy = az.y;
      let patLeft = leftBound;
      let patRight = rightBound;

      if (t !== 'flyer' && groundPlatforms.length > 0) {
        const chosen =
          groundPlatforms.find((pl) => sx >= pl.x + 10 && sx <= pl.x + pl.w - 46) ||
          fallbackPlat;
        if (chosen) {
          const minPlX = Math.max(leftBound, chosen.x + 16);
          const maxPlX = Math.min(rightBound - 48, chosen.x + chosen.w - 52);
          sx = Math.max(minPlX, Math.min(Math.max(minPlX, maxPlX), sx));
          sy = chosen.y;
          patLeft = Math.max(leftBound, chosen.x + 10);
          patRight = Math.min(rightBound, chosen.x + chosen.w - 10);
        }
      }

      L.enemies.push(createEnemy(t, sx, sy, patLeft, patRight, diff, true));
      this.spawnBurst(sx + 18, sy - 24, '#ef4444', 10, 'spark', 200);
    }
    this.showToast(`LOCKDOWN · WAVE ${waveNum}/${az.maxWaves ?? 2}`, 1800);
  }

  private triggerAmbush(az: LevelData['ambushZones'][number]) {
    const L = this.level;
    this.ambushActiveT = 6;
    az.active = true;
    az.cleared = false;
    az.wave = 1;
    az.maxWaves = az.maxWaves ?? 2;
    this.showToast('SECTOR LOCKDOWN! CLEAR ALL HOSTILES', 2500);
    audio.lockdownAlarm();
    this.shake = Math.max(this.shake, 9);
    this.spawnBurst(az.x, az.y - 36, '#ff5252', 20, 'spark', 320);

    // Spawn Parachute Supply Drop overhead so fighters get rewarded!
    const wPool: WeaponId[] = ['spread', 'shotgun', 'rail', 'grenade', 'flamer', 'smg'];
    const pPool: Array<'overdrive' | 'shield' | 'feather' | 'magnet' | 'heart'> = [
      'overdrive',
      'shield',
      'heart',
    ];
    L.supplyDrops.push({
      x: Math.max(120, Math.min(L.width - 160, az.x + 40)),
      y: 60,
      vy: 74,
      opened: false,
      chuteOpen: true,
      grounded: false,
      weaponId: wPool[Math.floor(Math.random() * wPool.length)],
      powerupType: pPool[Math.floor(Math.random() * pPool.length)],
      phase: Math.random() * 6,
    });

    this.spawnLockdownWave(az, 1);
  }

  private trimParticles() {
    const density = this.save.graphics.particleDensity;
    const maxParticles = density === 'low' ? 120 : density === 'medium' ? 240 : 380;
    if (this.particles.length > maxParticles) {
      this.particles.splice(0, this.particles.length - maxParticles);
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count = 10,
    shape: Particle['shape'] = 'circle',
    speed = 240
  ) {
    const density = this.save.graphics.particleDensity;
    const scale = density === 'low' ? 0.35 : density === 'medium' ? 0.7 : 1;
    const actualCount = shape === 'ring' ? count : Math.max(1, Math.round(count * scale));

    for (let i = 0; i < actualCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 45 + Math.random() * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 70,
        life: 0.25 + Math.random() * 0.42,
        max: 0.67,
        size: shape === 'spark' ? 8 + Math.random() * 5 : 2.5 + Math.random() * 4.5,
        color,
        gravity: 640,
        shape,
        rot: Math.random() * 6,
        rotV: (Math.random() - 0.5) * 14,
      });
    }
    this.trimParticles();
  }

  private spawnStarburst(
    x: number,
    y: number,
    size = 24,
    color = '#fde047',
    coreColor = '#ffffff',
    spikes = 7
  ) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.14,
      max: 0.14,
      size,
      color,
      coreColor,
      shape: 'starburst',
      rot: Math.random() * Math.PI,
      rotV: (Math.random() - 0.5) * 4,
      spikes,
      gravity: 0,
    });
    this.trimParticles();
  }

  private spawnDebris(
    x: number,
    y: number,
    count: number,
    kind: 'wood' | 'metal' | 'concrete',
    speed = 260
  ) {
    const density = this.save.graphics.particleDensity;
    const scale = density === 'low' ? 0.35 : density === 'medium' ? 0.7 : 1;
    const actual = Math.max(1, Math.round(count * scale));
    const palette =
      kind === 'wood' ? '#b45309' : kind === 'metal' ? '#64748b' : '#94a3b8';
    for (let i = 0; i < actual; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 90 + Math.random() * speed;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 90,
        vy: Math.sin(ang) * spd - 40,
        life: 0.75 + Math.random() * 0.55,
        max: 1.3,
        size: 5 + Math.random() * 5,
        color: palette,
        gravity: 980,
        shape: 'debris',
        debrisKind: kind,
        rot: Math.random() * 6.28,
        rotV: (Math.random() - 0.5) * 16,
      });
    }
    this.trimParticles();
  }

  private damageCoverProp(pr: WorldProp, dmg: number, hitX: number, hitY: number): boolean {
    if (!pr.destructible || pr.broken) return false;
    const maxHp = pr.maxHp || 60;
    pr.hp = Math.max(0, (pr.hp ?? maxHp) - dmg);
    pr.hitFlash = 0.14;
    pr.wear = Math.min(1, 1 - pr.hp / maxHp);
    const kind: 'wood' | 'metal' | 'concrete' =
      pr.kind === 'car' || pr.kind === 'truck' ? 'metal' : pr.kind === 'sandbag' ? 'wood' : 'concrete';
    this.spawnDebris(hitX, hitY, dmg >= 20 ? 5 : 2, kind, dmg >= 20 ? 280 : 180);
    if (pr.hp <= 0) {
      pr.broken = true;
      const cx = pr.x + pr.w * 0.5;
      const cy = pr.y - (pr.coverH ?? 36) * 0.5;
      this.spawnDebris(cx, cy, 12, kind, 330);
      this.spawnStarburst(cx, cy, 32, '#f59e0b', '#fef08a', 8);
      this.spawnFloat(cx, cy - 22, 'COVER BREACHED!', '#fb923c', 0.96);
      this.shake = Math.max(this.shake, 6.5);
      audio.explosion();
      if (this.player.inCover && Math.abs(this.player.x + this.player.w * 0.5 - cx) < pr.w * 0.75) {
        this.player.inCover = false;
        this.coverHoldTime = 0;
      }
      return true;
    }
    return false;
  }

  private spawnImpactSparks(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    color = '#ffd54f',
    heavy = false
  ) {
    const density = this.save.graphics.particleDensity;
    const scale = density === 'low' ? 0.4 : density === 'medium' ? 0.75 : 1;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    const reflectAng = Math.atan2(-ny, -nx);

    // Crisp brief contact flash ring
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.11,
      max: 0.11,
      size: heavy ? 6.5 : 4.2,
      color: '#fffbeb',
      shape: 'ring',
      gravity: 0,
    });

    const streakCount = Math.max(2, Math.round((heavy ? 9 : 6) * scale));
    for (let i = 0; i < streakCount; i++) {
      const tangential = i % 3 === 0;
      const spread = tangential ? (Math.random() - 0.5) * 2.5 : (Math.random() - 0.5) * 1.45;
      const a = reflectAng + spread;
      const spd = (heavy ? 240 : 185) + Math.random() * (heavy ? 260 : 210);
      const life = 0.15 + Math.random() * 0.16;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        life,
        max: life,
        size: (heavy ? 8.5 : 6.5) + Math.random() * 4.5,
        color,
        coreColor: '#ffffff',
        gravity: 560,
        drag: 5.2,
        shape: 'streak',
      });
    }

    const emberCount = Math.max(1, Math.round((heavy ? 4 : 2) * scale));
    for (let i = 0; i < emberCount; i++) {
      const a = reflectAng + (Math.random() - 0.5) * 2.2;
      const spd = 95 + Math.random() * 145;
      const life = 0.24 + Math.random() * 0.22;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 80,
        life,
        max: life,
        size: 3.5 + Math.random() * 2.5,
        color: '#fef08a',
        gravity: 780,
        drag: 2.0,
        shape: 'spark',
      });
    }
    this.trimParticles();
  }

  private spawnBloodSplatter(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    isMech: boolean,
    isCrit = false,
    isKill = false
  ) {
    const density = this.save.graphics.particleDensity;
    const scale = density === 'low' ? 0.4 : density === 'medium' ? 0.75 : 1;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    const exitAng = Math.atan2(ny, nx);

    if (isMech) {
      this.spawnImpactSparks(x, y, nx, ny, isCrit ? '#fef08a' : '#f59e0b', isCrit || isKill);
      const oilCount = Math.max(2, Math.round((isKill ? 9 : 4) * scale));
      for (let i = 0; i < oilCount; i++) {
        const a = exitAng + (Math.random() - 0.5) * 1.35;
        const spd = 110 + Math.random() * (isKill ? 230 : 165);
        const life = 0.28 + Math.random() * 0.26;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 65,
          life,
          max: life,
          size: 2.5 + Math.random() * 2.1,
          color: '#1e293b',
          coreColor: '#64748b',
          gravity: 880,
          drag: 1.5,
          shape: 'droplet',
        });
      }
      this.trimParticles();
      return;
    }

    const baseDrops = isKill ? 14 : isCrit ? 10 : 6;
    const dropCount = Math.max(2, Math.round(baseDrops * scale));
    const palette = isCrit ? ['#ef4444', '#dc2626', '#fb7185'] : ['#dc2626', '#b91c1c', '#991b1b'];

    for (let i = 0; i < dropCount; i++) {
      const backSpray = i % 4 === 3;
      const baseAng = backSpray ? exitAng + Math.PI : exitAng;
      const cone = isKill ? 1.55 : isCrit ? 1.15 : 0.92;
      const a = baseAng + (Math.random() - 0.5) * cone;
      const spd = (backSpray ? 70 : 135) + Math.random() * (isKill ? 255 : isCrit ? 225 : 175);
      const life = 0.28 + Math.random() * 0.3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (35 + Math.random() * 70),
        life,
        max: life,
        size: (isCrit || isKill ? 3.0 : 2.3) + Math.random() * 2.2,
        color: palette[i % palette.length],
        coreColor: isCrit ? '#fecaca' : '#f87171',
        gravity: 920,
        drag: 1.5,
        shape: 'droplet',
      });
    }

    // Fine directional blood mist puff at exit wound
    const mistCount = Math.max(1, Math.round((isKill ? 4 : 2) * scale));
    for (let i = 0; i < mistCount; i++) {
      const a = exitAng + (Math.random() - 0.5) * 0.85;
      const spd = 45 + Math.random() * 85;
      const life = 0.22 + Math.random() * 0.18;
      this.particles.push({
        x: x + nx * 5,
        y: y + ny * 5,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        life,
        max: life,
        size: 4.5 + Math.random() * 3.5,
        color: 'rgba(185, 28, 28, 0.72)',
        gravity: 160,
        drag: 4.5,
        shape: 'circle',
      });
    }

    if (isCrit) {
      this.spawnImpactSparks(x, y, nx, ny, '#fde047', false);
    } else {
      this.trimParticles();
    }
  }

  private spawnShell(x: number, y: number, face: number, color: string) {
    if (this.save.graphics.particleDensity === 'low' && Math.random() < 0.5) return;
    this.particles.push({
      x,
      y,
      vx: -face * (90 + Math.random() * 65),
      vy: -170 - Math.random() * 75,
      life: 0.55,
      max: 0.55,
      size: 5,
      color,
      gravity: 900,
      shape: 'shell',
      rot: Math.random() * 3,
      rotV: (Math.random() - 0.5) * 20,
    });
  }

  private spawnFloat(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    isDamage = false
  ) {
    if (isDamage && !this.save.graphics.floatingDamage) return;
    this.floaters.push({ x, y, text, color, life: 0.85, maxLife: 0.85, scale, isDamage });
  }

  private stampScorch(x: number, y: number, radius: number) {
    let bestY: number | null = null;
    for (const pl of this.level.platforms) {
      if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
      if (x >= pl.x - radius * 0.25 && x <= pl.x + pl.w + radius * 0.25 && pl.y >= y - 24 && pl.y <= y + 96) {
        if (bestY === null || pl.y < bestY) bestY = pl.y;
      }
    }
    if (bestY === null) return;
    this.scorchMarks.push({
      x,
      y: bestY,
      radius: Math.min(54, Math.max(18, radius * 0.56)),
      alpha: 0.72,
      createdAt: this.elapsed,
    });
    if (this.scorchMarks.length > 36) this.scorchMarks.shift();
  }

  private explodeAt(x: number, y: number, radius: number, damage: number) {
    audio.explosion();
    this.shake = Math.max(this.shake, 13);
    this.blastFlashT = Math.max(this.blastFlashT, 0.18);
    this.hitstop = Math.max(this.hitstop, 0.055);
    this.stampScorch(x, y, radius);
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.34,
      max: 0.34,
      size: radius * 0.44,
      color: '#ffd54f',
      shape: 'ring',
      gravity: 0,
    });
    this.spawnStarburst(x, y, radius * 0.42, '#ff7b29', '#fff7ed', 9);
    this.spawnBurst(x, y, '#ff7b29', 22, 'circle', 380);
    this.spawnBurst(x, y, '#ffe066', 14, 'spark', 320);
    this.spawnBurst(x, y, '#cbd5e1', 8, 'spark', 420);
    this.spawnDebris(x, y, 7, 'concrete', 310);

    // Damage destructible cover props in blast radius
    if (this.level.props) {
      for (const pr of this.level.props) {
        if (!pr.destructible || pr.broken) continue;
        const cx = pr.x + pr.w * 0.5;
        const cy = pr.y - (pr.coverH ?? 36) * 0.5;
        if (Math.hypot(cx - x, cy - y) <= radius + Math.max(pr.w, pr.h) * 0.35) {
          this.damageCoverProp(pr, 28 + damage * 6, cx, cy);
        }
      }
    }

    // Damage & suppress enemies
    for (const e of this.level.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.x + e.w / 2 - x, e.y + e.h / 2 - y);
      if (dist <= radius + e.w * 0.4) {
        if (e.shielded) {
          e.shielded = false;
          this.spawnFloat(e.x + e.w / 2, e.y - 10, 'SHIELD CRACK!', '#38bdf8', 1.05);
        }
        e.suppressedT = Math.max(e.suppressedT || 0, 2.8);
        this.damageEnemy(e, damage, Math.sign(e.x + e.w / 2 - x || 1) * 340, 'BLAST!');
      } else if (dist <= radius * 1.55) {
        // Shockwave concussion pins nearby squads
        e.suppressedT = Math.max(e.suppressedT || 0, 2.4);
      }
    }

    // Chain-detonate nearby barrels!
    for (const b of this.level.barrels) {
      if (!b.alive || b.fuse > 0) continue;
      const dist = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y);
      if (dist <= radius + 24) {
        b.fuse = 0.16;
      }
    }

    // Damage turrets in blast radius
    for (const t of this.level.turrets) {
      if (!t.alive) continue;
      const dist = Math.hypot(t.x - x, t.y - 16 - y);
      if (dist <= radius + 24) {
        this.damageTurret(t, damage, 'BLAST!');
      }
    }

    // Crack active flying weapon pods in blast radius
    for (const cap of this.level.capsules) {
      if (!cap.active || cap.broken || cap.taken) continue;
      if (Math.hypot(cap.x - x, cap.y - y) <= radius + 26) {
        cap.broken = true;
        cap.badgeVy = -260;
        this.spawnBurst(cap.x, cap.y, '#ffd54f', 12, 'spark', 240);
        this.spawnFloat(cap.x, cap.y - 18, 'POD!', '#ffe066', 1.0);
      }
    }

    // Damage Exit Bunker Core
    const ec = this.level.exitCore;
    if (ec && ec.alive) {
      const dist = Math.hypot(ec.x + ec.w / 2 - x, ec.y + ec.h / 2 - y);
      if (dist <= radius + 42) {
        this.damageExitCore(damage, 'BLAST!');
      }
    }

    // Damage boss & destructible weapon pods
    const boss = this.level.boss;
    if (boss && boss.alive) {
      if (boss.parts) {
        for (const pt of boss.parts) {
          if (!pt.alive) continue;
          const px = boss.x + pt.offsetX + pt.w / 2;
          const py = boss.y + pt.offsetY + pt.h / 2;
          if (Math.hypot(px - x, py - y) <= radius + 28) {
            this.damageBossPart(pt, damage);
          }
        }
      }
      const dist = Math.hypot(boss.x + boss.w / 2 - x, boss.y + boss.h / 2 - y);
      if (dist <= radius + boss.w * 0.48) {
        this.damageBoss(damage * 0.85, 'BOOM!');
      }
    }
  }

  private damageTurret(
    t: LevelData['turrets'][number],
    dmg: number,
    label?: string,
    hitX?: number,
    hitY?: number,
    hitDirX?: number,
    hitDirY?: number
  ) {
    if (!t.alive) return;
    t.hp -= dmg;
    t.flash = 0.14;
    const displayDmg = Math.max(1, Math.round(dmg * 10));
    this.spawnFloat(
      t.x + (Math.random() - 0.5) * 14,
      t.y - 42,
      label ? `${label} -${displayDmg}` : `-${displayDmg}`,
      '#fca5a5',
      0.92,
      true
    );
    this.spawnImpactSparks(
      hitX ?? t.x,
      hitY ?? t.y - 16,
      hitDirX ?? 1,
      hitDirY ?? -0.2,
      '#ffd54f',
      t.hp <= 0
    );
    if (t.hp <= 0) {
      t.alive = false;
      this.kills++;
      this.player.score += 250;
      this.save = { ...this.save, coins: this.save.coins + 5, totalKills: this.save.totalKills + 1 };
      this.recordBounties({
        enemy_kills: 1,
        blast_kills: label === 'BLAST!' ? 1 : 0,
      });
      this.addCombo(1, 'TURRET!');
      this.scavengeAmmo('TURRET');
      audio.explosion();
      this.shake = Math.max(this.shake, 7);
      this.stampScorch(t.x, t.y, 44);
      this.spawnBurst(t.x, t.y - 16, '#ff7b29', 18, 'circle', 310);
      this.spawnBurst(t.x, t.y - 16, '#ffe066', 10, 'spark', 280);
      this.emitHud(true);
    }
  }

  private fireWeapon() {
    const p = this.player;
    // Mounted Heavy Minigun Turret override!
    if (this.mountedTurret && this.mountedTurret.active && !this.mountedTurret.destroyed) {
      const mt = this.mountedTurret;
      if (mt.overheatT > 0 || mt.ammo <= 0) {
        audio.dryClick();
        return;
      }
      mt.ammo--;
      mt.heat = Math.min(1, mt.heat + 0.045);
      if (mt.heat >= 1) {
        mt.overheatT = 1.65;
        this.showToast('MINIGUN OVERHEATED!', 1100);
      }
      p.fireCd = 0.068;
      p.recoil = 7;
      p.muzzleFlash = 0.06;
      const a = p.aimAngle + (Math.random() - 0.5) * 0.06;
      const ox = mt.x + mt.w * 0.5 + Math.cos(a) * 28;
      const oy = mt.y + 12 + Math.sin(a) * 28;
      this.bullets.push({
        x: ox,
        y: oy,
        prevX: ox,
        prevY: oy,
        vx: Math.cos(a) * 960,
        vy: Math.sin(a) * 960,
        damage: 2.35,
        life: 0.9,
        maxLife: 0.9,
        color: '#facc15',
        glow: '#fef08a',
        size: 6,
        hostile: false,
        piercing: true,
        hitIds: new Set<number>(),
        knockback: 210,
      });
      this.spawnShell(mt.x + mt.w * 0.5, mt.y + 14, Math.sign(Math.cos(a)) || 1, '#eab308');
      this.shake = Math.max(this.shake, 3.8);
      audio.shoot('smg');
      if (mt.ammo <= 0) {
        mt.active = false;
        this.mountedTurret = null;
        this.showToast('MINIGUN EMPTY', 1100);
      }
      return;
    }
    const def = WEAPONS[p.activeWeapon];
    if (p.reloadT > 0) return;
    if ((p.mag[p.activeWeapon] ?? 0) <= 0) {
      audio.dryClick();
      this.startReload();
      return;
    }

    const mut = this.level.mutator;
    const rateMult =
      (p.overdriveT > 0 ? 1.55 : 1 + Math.min(0.28, this.combo * 0.015)) *
      (mut.id === 'overclock' ? 1.25 : 1);
    const wasStealthAmbush = p.hidden && p.inCover;
    p.fireCd = 1 / (def.fireRate * rateMult);
    p.recoil = def.recoil;
    p.muzzleFlash = 0.07;
    p.exposedT = 0.92;
    p.peekT = 0.28;
    p.hidden = false;
    this.shake = Math.max(this.shake, def.shake);
    this.camKickX = Math.max(-16, Math.min(16, this.camKickX - Math.cos(p.aimAngle) * def.shake * 1.15));
    this.camKickY = Math.max(-10, Math.min(10, this.camKickY - Math.sin(p.aimAngle) * def.shake * 0.72));
    audio.shoot(p.activeWeapon);

    // Subtle air-shot recoil lift & drift for responsive aerial gunplay
    if (!p.grounded) {
      if (p.activeWeapon === 'shotgun' || p.activeWeapon === 'rail' || p.activeWeapon === 'grenade') {
        p.vx -= Math.cos(p.aimAngle) * 115;
        p.vy -= Math.sin(p.aimAngle) * 90;
      } else if (p.activeWeapon === 'smg' || p.activeWeapon === 'spread') {
        p.vx -= Math.cos(p.aimAngle) * 34;
        p.vy -= Math.sin(p.aimAngle) * 26;
      }
    }

    const bonuses = this.getCombatBonuses();
    const crouching = this.isCrouching();
    const coverPeek = crouching && p.inCover;
    const muzzleOriginY = p.y + (coverPeek ? 20 : crouching ? 30 : 22);
    const muzzleX = p.x + p.w / 2 + Math.cos(p.aimAngle) * def.barrelLen;
    const muzzleY = muzzleOriginY + Math.sin(p.aimAngle) * def.barrelLen;

    // Subtle atmospheric barrel smoke wisps on heavy rounds
    if (
      this.save.graphics.particleDensity !== 'low' &&
      (p.activeWeapon === 'shotgun' || p.activeWeapon === 'rail' || p.activeWeapon === 'grenade' || p.activeWeapon === 'spread')
    ) {
      this.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(p.aimAngle) * 38 + (Math.random() - 0.5) * 16,
        vy: -28 - Math.random() * 24,
        life: 0.42,
        max: 0.42,
        size: 6 + Math.random() * 4,
        color: 'rgba(203, 213, 225, 0.34)',
        gravity: -18,
        drag: 3.2,
      });
    }

    const inSmokeAmbush = this.isInSmokeZone(p.x + p.w * 0.5, p.y + p.h * 0.5);
    const perkCritExtra = this.hasFieldPerk('crit_scope') ? 0.18 : 0;
    const masterCritRoll =
      !wasStealthAmbush &&
      !inSmokeAmbush &&
      p.airTimeT <= 0 &&
      !def.flame &&
      bonuses.critChance + perkCritExtra > 0 &&
      Math.random() < bonuses.critChance + perkCritExtra;
    const isCrit = p.airTimeT > 0 || wasStealthAmbush || inSmokeAmbush || masterCritRoll;
    const critMult = wasStealthAmbush || inSmokeAmbush
      ? 1.6 + bonuses.critDmgBonus
      : p.airTimeT > 0
      ? (mut.id === 'headhunter' ? 2.0 : 1.5) + bonuses.critDmgBonus
      : masterCritRoll
      ? 1.5 + bonuses.critDmgBonus
      : 1;
    const activeReloadMult = p.activeReloadBuffT > 0 ? 1.3 : 1;
    const dmgMult = critMult * (p.overdriveT > 0 ? 1.3 : 1) * activeReloadMult;
    if (wasStealthAmbush) {
      this.spawnFloat(p.x + 16, p.y - 18, 'AMBUSH ×1.6!', '#34d399', 1.0);
    }

    const wSkin = getWeaponSkin(this.save.weaponSkin);
    const hasEliteTracer = wSkin.id !== 'standard' && !def.flame && !isCrit;
    const activeBuffTracer = p.activeReloadBuffT > 0 && !def.flame && !isCrit;
    const usingSpecial =
      !def.flame && this.specialAmmo !== 'standard' && this.specialAmmoCounts[this.specialAmmo] > 0;
    const activeSpecial: SpecialAmmoType = usingSpecial ? this.specialAmmo : 'standard';
    if (usingSpecial) {
      const spKey = this.specialAmmo as 'ap' | 'ricochet' | 'explosive';
      this.specialAmmoCounts[spKey] = Math.max(0, this.specialAmmoCounts[spKey] - 1);
      if (this.specialAmmoCounts[spKey] <= 0) {
        this.specialAmmo = 'standard';
        this.showToast(`${spKey.toUpperCase()} AMMO DEPLETED · STANDARD`, 1200);
      }
    }
    const isAkimbo = p.activeWeapon === 'pistol' && p.overdriveT > 0;
    const shotOffsets = isAkimbo ? [-5.5, 5.5] : [0];
    const perpX = -Math.sin(p.aimAngle);
    const perpY = Math.cos(p.aimAngle);

    for (const off of shotOffsets) {
      for (let i = 0; i < def.pellets; i++) {
        const jitter = def.id === 'spread' ? 0 : (Math.random() - 0.5) * 0.04;
        const spreadOffset =
          def.pellets === 1
            ? (Math.random() - 0.5) * def.spread
            : (i / (def.pellets - 1) - 0.5) * def.spread + jitter;
        const a = p.aimAngle + spreadOffset;
        const spDmgMult =
          activeSpecial === 'ap' ? 1.35 : activeSpecial === 'explosive' ? 1.2 : activeSpecial === 'ricochet' ? 1.1 : 1;
        const spColor =
          activeSpecial === 'ap'
            ? '#fde047'
            : activeSpecial === 'ricochet'
              ? '#38bdf8'
              : activeSpecial === 'explosive'
                ? '#fb7185'
                : isCrit
                  ? '#ffe066'
                  : activeBuffTracer
                    ? '#fef08a'
                    : hasEliteTracer
                      ? wSkin.tracerColor
                      : def.color;
        const spGlow =
          activeSpecial === 'ap'
            ? '#facc15'
            : activeSpecial === 'ricochet'
              ? '#bae6fd'
              : activeSpecial === 'explosive'
                ? '#f97316'
                : activeBuffTracer
                  ? '#facc15'
                  : hasEliteTracer
                    ? wSkin.accentColor
                    : def.glowColor;
        const sx = muzzleX + perpX * off;
        const sy = muzzleY + perpY * off;
        const pierce = def.piercing || activeSpecial === 'ap';
        this.bullets.push({
          x: sx,
          y: sy,
          prevX: sx,
          prevY: sy,
          vx: Math.cos(a) * def.bulletSpeed,
          vy: Math.sin(a) * def.bulletSpeed,
          damage: def.damage * dmgMult * spDmgMult,
          life: def.life,
          maxLife: def.life,
          color: spColor,
          glow: spGlow,
          size: def.size + (activeSpecial !== 'standard' ? 1.1 : 0),
          hostile: false,
          piercing: pierce,
          explosive: def.explosive ?? (activeSpecial === 'explosive' ? 62 : undefined),
          gravity: def.gravity,
          bounces:
            activeSpecial === 'ricochet'
              ? 2
              : def.explosive
              ? 2
              : this.hasFieldPerk('ricochet_kit') && !def.flame
              ? 1
              : 0,
          knockback: def.knockback * (activeSpecial === 'explosive' ? 1.35 : 1),
          hitIds: pierce ? new Set<number>() : undefined,
          flame: def.flame,
          weaponId: def.id,
          crit: isCrit || activeSpecial === 'ap',
          ambush: wasStealthAmbush,
        });
      }
    }

    if (p.activeWeapon !== 'flamer' && p.activeWeapon !== 'rail') {
      this.spawnShell(
        p.x + p.w / 2,
        p.y + 18,
        Math.cos(p.aimAngle) >= 0 ? 1 : -1,
        p.activeWeapon === 'shotgun' ? '#e53935' : '#facc15'
      );
    }

    p.mag[p.activeWeapon] = Math.max(0, (p.mag[p.activeWeapon] ?? def.magSize) - 1);

    // Consume total reserve ammo for pickup weapons
    if (def.ammoMax > 0) {
      p.ammo[p.activeWeapon] = Math.max(0, p.ammo[p.activeWeapon] - 1);
      if (p.ammo[p.activeWeapon] <= 0) {
        this.showToast(`${def.shortName} EMPTY — PISTOL`, 1400);
        p.activeWeapon = 'pistol';
        this.emitHud(true);
        return;
      }
    }

    if (p.mag[p.activeWeapon] <= 0) {
      this.startReload();
    }
  }

  private damageEnemy(
    e: LevelData['enemies'][number],
    dmg: number,
    knockVx: number,
    label?: string,
    crit = false,
    hitX?: number,
    hitY?: number,
    hitDirX?: number,
    hitDirY?: number
  ) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 0.14;
    e.knockVx = knockVx * 0.45;
    e.alertT = 4.2;
    e.suppressedT = Math.max(e.suppressedT || 0, crit ? 2.4 : 1.55);
    if (e.windup > 0) {
      // Counter-fire staggers enemy aim windup!
      e.windup = Math.min(1.25, e.windup + (e.type === 'sniper' ? 0.34 : 0.22));
    }
    if (e.hp > 0 && (e.type === 'shambler' || e.type === 'spitter' || e.type === 'sniper') && Math.random() < 0.45) {
      e.crouchT = 0.42; // Enemies take momentary evasive cover crouch when shot
    }
    const displayDmg = Math.max(1, Math.round(dmg * 10));
    const fx = e.x + e.w / 2 + (Math.random() - 0.5) * 16;
    const fy = e.y - 8;
    const bonuses = this.getCombatBonuses();
    if (crit) {
      this.crits++;
      audio.critSnap();
      if (bonuses.critFocusRestore > 0) {
        this.player.focus = Math.min(100, this.player.focus + bonuses.critFocusRestore);
        this.gainOverdriveCharge(6);
      }
      this.spawnFloat(
        fx,
        fy - 4,
        label === 'FLANK!' ? `FLANK -${displayDmg}!` : `CRIT -${displayDmg}!`,
        label === 'FLANK!' ? '#38bdf8' : '#ffe066',
        1.15,
        true
      );
      this.recordBounties({ crit_hits: 1 });
    } else if (dmg >= 0.4 && dmg < 50) {
      this.spawnFloat(fx, fy, `-${displayDmg}`, '#f8fafc', 0.92, true);
    }

    const isKill = e.hp <= 0;
    this.hitmarkerT = 0.16;
    this.hitmarkerKind = isKill ? 'kill' : crit ? 'crit' : 'hit';
    audio.hitConfirm(crit, isKill);

    const isMech = e.type === 'walker' || e.type === 'spiker';
    const hx = hitX ?? e.x + e.w / 2;
    const hy = hitY ?? e.y + e.h * 0.44;
    const dirX = hitDirX ?? (Math.sign(knockVx) || e.dir || 1);
    const dirY = hitDirY ?? -0.14;
    if (dmg >= 0.35) {
      this.spawnBloodSplatter(hx, hy, dirX, dirY, isMech, crit, isKill);
    }

    if (isKill) {
      e.alive = false;
      this.kills++;
      const isElite = e.type === 'shield' || e.type === 'sniper' || e.type === 'walker' || e.type === 'brute';
      if (label === 'HEADSHOT!' && this.player.airTimeT > 0) {
        this.pushMedal('AIR HEADSHOT', '#fde047');
      } else if (label === 'FLANK!') {
        this.pushMedal('FLANK STRIKE', '#38bdf8');
      } else if (label === 'BLAST!') {
        this.pushMedal('DEMOLITION KO', '#fb923c');
      }
      // Track rapid multi-kill headshot streak -> cinematic slow-mo kill cam!
      if (label === 'HEADSHOT!') {
        if (this.runTime - this.lastHeadshotKillT <= 2.8) {
          this.headshotStreak++;
        } else {
          this.headshotStreak = 1;
        }
        this.lastHeadshotKillT = this.runTime;
        if (this.headshotStreak >= 2) {
          const hsLabel =
            this.headshotStreak >= 3
              ? `${this.headshotStreak}× HEADSHOT KILL CAM`
              : 'DOUBLE HEADSHOT';
          this.pushMedal(hsLabel, '#38bdf8');
          this.triggerKillCam(e.x + e.w * 0.5, e.y + e.h * 0.4, hsLabel, 'headshot');
        }
      }
      // Recharge deployable tactical companion drone on kills
      if (this.player.droneT <= 0) {
        this.droneCharge = Math.min(100, this.droneCharge + (isElite || label === 'HEADSHOT!' ? 16 : 9));
      }
      this.player.focus = Math.min(100, this.player.focus + (isElite ? 28 : 16));
      this.gainOverdriveCharge(isElite ? 24 : crit ? 18 : 12);
      const bountyBonus =
        (this.combo >= 13 ? 4 : this.combo >= 9 ? 2 : 0) +
        (this.level.mutator.id === 'headhunter' ? 3 : 0);
      const coinGain = (isElite ? 7 : 3) + bountyBonus;
      this.player.score += (isElite ? 320 : 150) + this.combo * 18;
      this.save = { ...this.save, coins: this.save.coins + coinGain, totalKills: this.save.totalKills + 1 };
      this.recordBounties({
        enemy_kills: 1,
        blast_kills: label === 'BLAST!' ? 1 : 0,
      });
      this.addCombo(1, label || (crit ? 'AIR KILL' : 'KO'));
      this.addStyle(isElite ? 45 : label === 'HEADSHOT!' ? 40 : label === 'FLANK!' ? 35 : 22, label || 'kill');
      if (this.hasFieldPerk('vampire') && this.kills % 4 === 0) {
        if (this.player.health < this.player.maxHealth) {
          this.player.health++;
          this.spawnFloat(this.player.x + 16, this.player.y - 34, 'VAMPIRE +1 HP', '#ef4444', 0.95);
        } else if (!this.player.shield) {
          this.player.shield = true;
          this.spawnFloat(this.player.x + 16, this.player.y - 34, 'VAMPIRE SHIELD', '#38bdf8', 0.95);
        }
      }
      if (label === 'BLAST!') {
        this.scavengeAmmo('BARREL');
      } else if (bonuses.autoScavengeOn4thKill && this.kills % 4 === 0) {
        this.scavengeAmmo('SCAVENGE');
      }
      audio.kill();
      this.hitstop = Math.max(this.hitstop, 0.032);
      this.shake = Math.max(this.shake, 4.5);
      if (isMech) {
        this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#f59e0b', 12, 'spark', 260);
        this.spawnDebris(e.x + e.w / 2, e.y + e.h / 2, 6, 'metal', 260);
      } else {
        this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#dc2626', 8, 'circle', 210);
      }
      if (crit || label === 'HEADSHOT!' || label === 'FINISHER!') {
        this.spawnStarburst(e.x + e.w / 2, e.y + e.h * 0.4, 24, '#fde047', '#ffffff', 7);
      }
      // Tumbling Killer Bean knockback ragdoll on lethal hits/kicks/blasts!
      if (e.type !== 'flyer' && (label === 'KICK!' || label === 'BLAST!' || crit || Math.abs(knockVx) >= 200)) {
        this.spawnRagdoll(e.x, e.y, e.w, e.h, knockVx || dirX * 260, e.type);
      }
      // Elites also restock rare special ammo types (AP / Ricochet / Explosive)
      if (isElite) {
        const spPool: Array<'ap' | 'ricochet' | 'explosive'> = ['ap', 'ricochet', 'explosive'];
        const sp = spPool[Math.floor(Math.random() * spPool.length)];
        this.specialAmmoCounts[sp] = Math.min(18, this.specialAmmoCounts[sp] + 2);
        this.spawnFloat(e.x + e.w / 2, e.y - 26, `+2 ${sp.toUpperCase()}`, sp === 'ap' ? '#fde047' : sp === 'ricochet' ? '#38bdf8' : '#fb7185', 0.86);
      }
      // Strategic weapon economy:
      // Elites drop rare full weapons (14%, including heavy power guns).
      // Standard troopers rarely drop primaries (3%), otherwise drop small ammo packs (22%) when carrying a depleted weapon.
      if (!e.spawnedByBoss) {
        const roll = Math.random();
        if (isElite && roll < 0.14) {
          const wId = PICKUP_WEAPONS[Math.floor(Math.random() * PICKUP_WEAPONS.length)];
          this.level.weaponPickups.push({
            x: e.x + e.w / 2,
            y: e.y + e.h / 2 - 10,
            weaponId: wId,
            taken: false,
            phase: Math.random() * 6,
            vy: -280,
            grounded: false,
          });
        } else if (!isElite && roll < 0.03) {
          const lightPool: WeaponId[] = ['spread', 'shotgun', 'smg'];
          const wId = lightPool[Math.floor(Math.random() * lightPool.length)];
          this.level.weaponPickups.push({
            x: e.x + e.w / 2,
            y: e.y + e.h / 2 - 10,
            weaponId: wId,
            taken: false,
            phase: Math.random() * 6,
            vy: -280,
            grounded: false,
          });
        } else if (roll < 0.25) {
          // Small tactical ammo pack for the unlocked weapon lowest on reserve ratio
          let lowId: WeaponId | null = null;
          let lowPct = 0.99;
          for (const wId of this.player.unlockedWeapons) {
            if (wId === 'pistol') continue;
            const st = getScaledWeaponStats(wId, bonuses);
            const pct = (this.player.ammo[wId] ?? 0) / Math.max(1, st.ammoMax);
            if (pct < lowPct) {
              lowPct = pct;
              lowId = wId;
            }
          }
          if (lowId) {
            const st = getScaledWeaponStats(lowId, bonuses);
            const pack = Math.max(1, Math.min(st.magSize, Math.round(st.pickupAmmo * 0.35)));
            this.player.ammo[lowId] = Math.min(st.ammoMax, (this.player.ammo[lowId] ?? 0) + pack);
            this.spawnFloat(e.x + e.w / 2, e.y - 10, `+${pack} ${WEAPONS[lowId].shortName}`, '#38bdf8', 0.85);
          }
        }
      }
      this.emitHud(true);
    }
  }

  private damageExitCore(
    dmg: number,
    label?: string,
    hitX?: number,
    hitY?: number,
    hitDirX?: number,
    hitDirY?: number
  ) {
    const core = this.level.exitCore;
    if (!core || !core.alive) return;
    core.hp = Math.max(0, core.hp - dmg);
    core.flash = 0.12;
    this.hitmarkerT = 0.16;
    this.hitmarkerKind = core.hp <= 0 ? 'kill' : 'hit';
    audio.hitConfirm(false, core.hp <= 0);
    this.player.score += Math.round(dmg * 25);
    const displayDmg = Math.max(1, Math.round(dmg * 10));
    this.spawnFloat(core.x + core.w / 2, core.y - 12, label ? `${label} -${displayDmg}` : `-${displayDmg}`, '#fb923c', 1.0, true);
    this.spawnImpactSparks(
      hitX ?? core.x + core.w / 2,
      hitY ?? core.y + core.h * 0.45,
      hitDirX ?? 1,
      hitDirY ?? -0.1,
      '#f97316',
      core.hp <= 0
    );
    if (core.hp <= 0) {
      core.alive = false;
      this.kills++;
      this.player.score += 800;
      this.player.focus = 100;
      this.gainOverdriveCharge(40);
      this.save = { ...this.save, coins: this.save.coins + 35 };
      this.recordBounties({ boss_kills: 1, enemy_kills: 1 });
      this.pushMedal('CORE DESTROYED', '#f97316');
      audio.coreBoom();
      this.shake = Math.max(this.shake, 16);
      this.blastFlashT = Math.max(this.blastFlashT, 0.24);
      this.hitstop = Math.max(this.hitstop, 0.08);
      this.slowmo = 0.45;
      this.spawnBurst(core.x + core.w / 2, core.y + core.h / 2, '#facc15', 30, 'spark', 380);
      this.spawnBurst(core.x + core.w / 2, core.y + core.h / 2, '#ef4444', 24, 'circle', 340);
      this.showToast('BUNKER CORE DESTROYED · EXTRACT!', 2400);
      this.emitHud(true);
    }
  }

  private damageBossPart(
    part: NonNullable<LevelData['boss']>['parts'] extends Array<infer T> | undefined ? T : never,
    dmg: number,
    hitX?: number,
    hitY?: number,
    hitDirX?: number,
    hitDirY?: number
  ) {
    const b = this.level.boss;
    if (!b || !b.alive || !part.alive) return;
    part.hp = Math.max(0, part.hp - dmg);
    part.flash = 0.14;
    this.hitmarkerT = 0.16;
    this.hitmarkerKind = part.hp <= 0 ? 'kill' : 'crit';
    audio.hitConfirm(true, part.hp <= 0);
    this.player.score += Math.round(dmg * 30);
    const px = b.x + part.offsetX + part.w / 2;
    const py = b.y + part.offsetY + part.h / 2;
    this.spawnFloat(px, py - 14, `-${Math.max(1, Math.round(dmg * 10))}`, '#fb923c', 0.96, true);
    this.spawnImpactSparks(hitX ?? px, hitY ?? py, hitDirX ?? 1, hitDirY ?? -0.1, '#fbbf24', part.hp <= 0);
    if (part.hp <= 0) {
      part.alive = false;
      audio.coreBoom();
      this.pushMedal(`${part.label} DOWN`, '#fbbf24');
      this.shake = Math.max(this.shake, 12);
      this.blastFlashT = Math.max(this.blastFlashT, 0.18);
      this.hitstop = Math.max(this.hitstop, 0.065);
      this.player.focus = Math.min(100, this.player.focus + 35);
      this.gainOverdriveCharge(32);
      this.save = { ...this.save, coins: this.save.coins + 20 };
      this.spawnBurst(px, py, '#ff7b29', 24, 'circle', 320);
      this.spawnBurst(px, py, '#fef08a', 14, 'spark', 280);
      this.spawnFloat(px, py - 24, `${part.label} DOWN!`, '#ffe066', 1.2);
      const anyLeft = (b.parts || []).some((pt) => pt.alive);
      if (!anyLeft) {
        b.coreExposed = true;
        audio.bossRoar();
        this.slowmo = 0.55;
        this.showToast('CORE EXPOSED! DEAL 1.5× DAMAGE!', 2600);
      }
      this.emitHud(true);
    }
  }

  private damageBoss(dmg: number, label?: string) {
    const b = this.level.boss;
    if (!b || !b.alive) return;
    const hasArmor = (b.parts || []).some((pt) => pt.alive);
    const mult = hasArmor ? 0.35 : 1.5;
    const actual = dmg * mult;
    b.hp = Math.max(0, b.hp - actual);
    b.flash = 0.14;
    this.hitmarkerT = 0.16;
    this.hitmarkerKind = b.hp <= 0 ? 'kill' : !hasArmor ? 'crit' : 'hit';
    audio.hitConfirm(!hasArmor, b.hp <= 0);
    this.player.score += Math.round(actual * 35);
    const displayDmg = Math.max(1, Math.round(actual * 10));
    const bx = b.x + b.w / 2 + (Math.random() - 0.5) * 28;
    if (label) {
      this.spawnFloat(bx, b.y - 18, `${label} -${displayDmg}`, '#ffd54f', 1.15, true);
    } else if (hasArmor && actual >= 0.25) {
      this.spawnFloat(bx, b.y - 10, `ARMOR -${displayDmg}`, '#94a3b8', 0.85, true);
    } else if (actual >= 0.4) {
      this.spawnFloat(bx, b.y - 10, `CORE -${displayDmg}!`, '#fde047', 1.05, true);
    }
    if (b.hp <= 0) {
      b.alive = false;
      this.kills++;
      this.player.score += 1500;
      this.save = { ...this.save, coins: this.save.coins + 80, totalKills: this.save.totalKills + 1 };
      this.recordBounties({ boss_kills: 1, enemy_kills: 1 });
      this.pushMedal('BOSS ELIMINATED', '#facc15');
      this.triggerKillCam(b.x + b.w / 2, b.y + b.h / 2, `${b.name.toUpperCase()} ELIMINATED`, 'boss');
      this.hitstop = 0.095;
      this.shake = 18;
      this.blastFlashT = 0.28;
      audio.explosion();
      audio.victory();
      this.speedLineT = 0.72;
      this.stampScorch(b.x + b.w / 2, b.y + b.h, 88);
      this.spawnStarburst(b.x + b.w / 2, b.y + b.h / 2, 68, '#facc15', '#ffffff', 11);
      this.spawnStarburst(b.x + b.w / 2 - 36, b.y + b.h / 2 - 18, 42, '#fb923c', '#fff7ed', 8);
      this.spawnStarburst(b.x + b.w / 2 + 34, b.y + b.h / 2 + 16, 44, '#ef4444', '#fef08a', 8);
      this.spawnDebris(b.x + b.w / 2, b.y + b.h / 2, 16, 'metal', 420);
      this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ffd54f', 36, 'spark', 420);
      this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff6b6b', 30, 'circle', 360);
      this.showToast(`${b.name} DEFEATED · REACH THE FLAG!`, 3200);
      this.emitHud(true);
    }
  }

  private hurtPlayer(sourceX: number) {
    const p = this.player;
    if (p.invuln > 0 || p.dead || this.mode !== 'PLAYING') return;
    const bonuses = this.getCombatBonuses();
    const dir = p.x + p.w / 2 < sourceX ? -1 : 1;
    this.damageIndicatorT = 0.9;
    this.damageIndicatorAngle = Math.atan2(-14, sourceX - (p.x + p.w / 2));
    if (p.shield) {
      p.shield = false;
      p.invuln = 1.4 + bonuses.invulnBonus;
      this.spawnImpactSparks(p.x + 16, p.y + 24, -dir, -0.2, '#38bdf8', true);
      this.spawnFloat(p.x + 16, p.y - 12, 'SHIELD DOWN', '#38bdf8');
      audio.ricochet();
      this.emitHud(true);
      return;
    }
    p.health--;
    this.hitsTaken++;
    p.invuln = 1.3 + bonuses.invulnBonus;
    p.hurtPose = 0.4;
    navigator.vibrate?.([18, 30, 18]);
    this.damageFlashT = 0.25;
    this.combo = 0;
    this.comboT = 0;
    p.vx = dir * 210;
    p.vy = -340;
    this.shake = Math.max(this.shake, 10);
    this.spawnBloodSplatter(p.x + 16, p.y + 24, dir, -0.25, false, false, false);
    audio.hurt();
    this.emitHud(true);
    if (p.health <= 0) {
      this.triggerGameOver();
    }
  }

  private fallInPit() {
    const p = this.player;
    if (p.dead) return;
    if (p.shield) {
      p.shield = false;
    } else {
      p.health--;
    }
    this.combo = 0;
    this.comboT = 0;
    this.damageFlashT = 0.25;
    audio.hurt();
    if (p.health <= 0) {
      this.triggerGameOver();
      return;
    }
    // Recover directly onto the last solid safe ledge (fallback to checkpoint if unset/hazard)
    const useSafe = this.lastSafeY > 20 && this.lastSafeY < 760;
    const rx = useSafe ? this.lastSafeX : p.checkpointX;
    const ry = useSafe ? this.lastSafeY - 8 : p.checkpointY;
    p.x = rx;
    p.y = ry;
    p.vx = 0;
    p.vy = -140;
    p.jumps = 0;
    p.invuln = 1.75;
    // Reset rising acid flood safely below recovery height so Stage 7 never softlocks
    if (this.level.risingHazardY !== undefined) {
      this.level.risingHazardY = Math.max(this.level.risingHazardY, ry + p.h + 150);
    }
    // Restore collapsed bridges and crumbling ledges on recovery
    for (const pl of this.level.platforms) {
      if (pl.type === 'bridge' || pl.type === 'crumble') {
        pl.state = 'idle';
        pl.standT = 0;
        pl.respawn = 0;
        pl.y = pl.baseY;
      }
    }
    this.particles.push({
      x: rx + p.w * 0.5,
      y: ry + p.h * 0.5,
      vx: 0,
      vy: 0,
      life: 0.42,
      max: 0.42,
      size: 54,
      color: '#38bdf8',
      shape: 'ring',
    });
    this.spawnBurst(rx + p.w * 0.5, ry + p.h * 0.5, '#38bdf8', 10, 'spark', 180);
    this.showToast(useSafe ? 'SAFE RECOVERY' : 'RESPAWNED AT CHECKPOINT', 1200);
    this.emitHud(true);
  }

  private startSurvivalWave(waveNum: number) {
    const L = this.level;
    L.enemies = L.enemies.filter((e) => e.alive);
    L.supplyDrops = L.supplyDrops.filter((sd) => !sd.opened);
    L.capsules = L.capsules.filter((c) => !c.taken);

    const cfg = getSurvivalWaveConfig(waveNum);
    this.survivalWave = cfg.wave;
    this.survivalDiff = cfg.diff;
    this.survivalMaxConcurrent = cfg.maxConcurrent;
    this.survivalSpawnInterval = cfg.spawnInterval;
    this.survivalWaveLabel = cfg.label;
    this.survivalRestT = 0;
    this.survivalSpawnCd = 0.85;

    if (cfg.restockBarrels && L.barrels.filter((b) => b.alive).length < 2) {
      L.barrels = createSurvivalBarrels();
    }

    const initialBatch = Math.min(4, cfg.enemies.length);
    for (let i = 0; i < initialBatch; i++) {
      const e = createSurvivalEnemy(cfg.enemies[i], this.player.x, cfg.diff);
      L.enemies.push(e);
      this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 10, 'spark', 210);
    }
    this.survivalQueue = cfg.enemies.slice(initialBatch);
    this.survivalWaveTotal = cfg.enemies.length + (cfg.bossArchetype ? 1 : 0);

    if (cfg.bossArchetype) {
      L.boss = createSurvivalBoss(cfg.wave, cfg.bossArchetype, cfg.diff, this.player.x);
      L.bossLevel = true;
      audio.bossWarning();
      this.triggerBossIntro(L.boss.name, L.boss.archetype);
      this.shake = Math.max(this.shake, 10);
    } else {
      L.boss = null;
      L.bossLevel = false;
    }

    if (cfg.grantSupplyDrop) {
      const payload = pickSurvivalSupplyPayload(cfg.wave);
      const dropX = Math.max(220, Math.min(SURVIVAL_ARENA_WIDTH - 220, this.player.x + (Math.random() - 0.5) * 280));
      L.supplyDrops.push({
        x: dropX,
        y: 50,
        vy: 74,
        opened: false,
        chuteOpen: true,
        grounded: false,
        weaponId: payload.weaponId,
        powerupType: payload.powerupType,
        phase: Math.random() * 6,
      });
    }

    if (cfg.grantCapsule) {
      const fromRight = this.player.x < SURVIVAL_ARENA_WIDTH * 0.5;
      L.capsules.push({
        x: fromRight ? SURVIVAL_ARENA_WIDTH - 80 : 80,
        y: 230,
        baseY: 230,
        vx: fromRight ? -125 : 125,
        phase: Math.random() * 6,
        payload: pickSurvivalCapsulePayload(cfg.wave),
        triggerX: 0,
        active: true,
        broken: false,
        badgeVy: 0,
        badgeGrounded: false,
        taken: false,
      });
    }

    this.showToast(`WAVE ${cfg.wave} · ${cfg.label.toUpperCase()}`, 2200);
    this.emitHud(true);
  }

  private updateSurvival(dt: number) {
    const L = this.level;
    if (!L.isSurvival) return;

    if (this.survivalRestT > 0) {
      this.survivalRestT -= dt;
      if (this.survivalRestT <= 0) {
        this.startSurvivalWave(this.survivalWave + 1);
      }
      return;
    }

    const activeAlive = L.enemies.filter((e) => e.alive).length;
    if (this.survivalQueue.length > 0) {
      this.survivalSpawnCd -= dt;
      if (this.survivalSpawnCd <= 0 && activeAlive < this.survivalMaxConcurrent) {
        const nextType = this.survivalQueue.shift();
        if (nextType) {
          const e = createSurvivalEnemy(nextType, this.player.x, this.survivalDiff);
          L.enemies.push(e);
          this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#f97316', 10, 'spark', 210);
        }
        this.survivalSpawnCd = this.survivalSpawnInterval;
      }
      return;
    }

    const bossAlive = !!(L.boss && L.boss.alive);
    if (activeAlive === 0 && !bossAlive) {
      const waveRewardCoins = 6 + this.survivalWave * 2;
      const waveBonusScore = this.survivalWave * 250;
      this.player.score += waveBonusScore;
      this.player.focus = 100;
      this.gainOverdriveCharge(25);
      if (this.player.health < this.player.maxHealth) {
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 1);
        this.spawnFloat(this.player.x + 16, this.player.y - 36, 'WAVE CLEAR +1 HP', '#22c55e', 1.1);
      }
      this.save = {
        ...this.save,
        coins: this.save.coins + waveRewardCoins,
        bestSurvivalWave: Math.max(this.save.bestSurvivalWave || 0, this.survivalWave),
        bestSurvivalScore: Math.max(this.save.bestSurvivalScore || 0, this.player.score),
        bestSurvivalKills: Math.max(this.save.bestSurvivalKills || 0, this.kills),
      };
      writeSave(this.save);
      this.onSave(this.save);
      audio.sectorClear();
      this.pushMedal(`WAVE ${this.survivalWave} CLEARED`, '#34d399');
      this.shake = Math.max(this.shake, 7);
      this.survivalRestT = 3.5;
      if (this.hasFieldPerk('shield_plating')) {
        this.player.shield = true;
      }
      if (this.hasFieldPerk('heavy_belt')) {
        this.gadgetCounts.frag = Math.min(6, this.gadgetCounts.frag + 1);
        this.gadgetCounts.smoke = Math.min(5, this.gadgetCounts.smoke + 1);
      }
      this.showToast(`WAVE ${this.survivalWave} CLEARED! +${waveRewardCoins} CR`, 2400);
      this.offerFieldPerks();
      this.emitHud(true);
    }
  }

  private triggerGameOver() {
    if (this.player.dead) return;
    const p = this.player;
    p.dead = true;
    this.deathCamT = this.deathCamMax;
    this.clearInputs();
    const skin = SKINS.find((s) => s.id === this.save.skin) || SKINS[0];
    this.ragdolls.push({
      x: p.x + p.w * 0.5,
      y: p.y + p.h * 0.5,
      vx: -p.face * 195 + p.vx * 0.35,
      vy: -310,
      rot: 0,
      rotV: -p.face * 11,
      w: 22,
      h: 34,
      color: skin.body,
      trim: skin.trim,
      life: 1.9,
      maxLife: 1.9,
    });
    this.shake = Math.max(this.shake, 11);
    this.damageFlashT = 0.38;
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, '#ef4444', 18, 'spark', 280);
    this.particles.push({
      x: p.x + p.w * 0.5,
      y: p.y + p.h * 0.5,
      vx: 0,
      vy: 0,
      life: 0.45,
      max: 0.45,
      size: 68,
      color: '#ef4444',
      shape: 'ring',
    });
    if (this.level.isSurvival) {
      this.save = {
        ...this.save,
        bestSurvivalWave: Math.max(this.save.bestSurvivalWave || 0, this.survivalWave),
        bestSurvivalScore: Math.max(this.save.bestSurvivalScore || 0, this.player.score),
        bestSurvivalKills: Math.max(this.save.bestSurvivalKills || 0, this.kills),
      };
    }
    writeSave(this.save);
    this.onSave(this.save);
    audio.gameOver();
    audio.setContext(this.level.biomeIndex, 0.1, false);
    this.emitHud(true);
  }

  private triggerVictory() {
    if (this.player.dead) return;
    this.mode = 'VICTORY';
    this.clearInputs();
    const coinRatio = this.player.levelCoins / Math.max(1, this.level.totalCoins);
    const stars = 1 + (coinRatio >= 0.45 ? 1 : 0) + (this.player.health >= 4 || this.bestComboRun >= 8 ? 1 : 0);
    this.starsEarned = stars;

    const bonusCoins = 25 + stars * 20 + this.player.levelCoins;
    const nextSave: SaveData = {
      ...this.save,
      coins: this.save.coins + bonusCoins,
      stars: { ...this.save.stars },
      bestScores: { ...this.save.bestScores },
      secrets: { ...this.save.secrets },
    };
    if (!this.level.isCustom && this.level.id > 0) {
      nextSave.unlocked = Math.max(nextSave.unlocked, Math.min(TOTAL_LEVELS, this.level.id + 1));
      nextSave.stars[this.level.id] = Math.max(nextSave.stars[this.level.id] || 0, stars);
      nextSave.bestScores[this.level.id] = Math.max(nextSave.bestScores[this.level.id] || 0, this.player.score);
      if (this.player.secretFound) nextSave.secrets[this.level.id] = true;
    }
    const updatedAfterBounty = this.recordBounties(
      { sector_clears: this.level.isCustom ? 0 : 1 },
      nextSave,
      false
    );
    this.setSave(updatedAfterBounty);
    audio.victory();
    audio.setContext(this.level.biomeIndex, 0.1, false);
    this.spawnBurst(this.player.x + 16, this.player.y, '#ffd54f', 26, 'spark', 320);
    this.emitHud(true);
  }

  private update(dt: number) {
    const p = this.player;
    const L = this.level;
    const pal = BIOMES[L.biome];
    this.runTime += dt;

    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toast = null;
    }
    if (this.missionBannerT > 0) {
      this.missionBannerT = Math.max(0, this.missionBannerT - dt);
    }
    if (this.touchAimT > 0) {
      this.touchAimT = Math.max(0, this.touchAimT - dt);
    }
    if (this.damageFlashT > 0) this.damageFlashT -= dt;
    if (this.blastFlashT > 0) this.blastFlashT = Math.max(0, this.blastFlashT - dt);
    if (this.hitmarkerT > 0) this.hitmarkerT = Math.max(0, this.hitmarkerT - dt);
    if (this.damageIndicatorT > 0) this.damageIndicatorT = Math.max(0, this.damageIndicatorT - dt);
    if (this.bossIntroT > 0) this.bossIntroT = Math.max(0, this.bossIntroT - dt);
    if (this.speedLineT > 0) this.speedLineT = Math.max(0, this.speedLineT - dt);
    this.camKickX *= Math.pow(0.0005, dt);
    this.camKickY *= Math.pow(0.0005, dt);
    if (this.medals.length > 0) {
      for (const m of this.medals) m.ttl -= dt;
      this.medals = this.medals.filter((m) => m.ttl > 0);
    }
    if (this.stepDustT > 0) this.stepDustT -= dt;
    if (this.skidDustCd > 0) this.skidDustCd -= dt;
    const targetCrouch = this.isCrouching() || p.evadeT > 0 ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 14);
    if (p.grounded && Math.abs(p.vx) > 95 && this.stepDustT <= 0) {
      this.stepDustT = 0.16;
      if (this.save.graphics.particleDensity !== 'low') {
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h - 2, 'rgba(180,175,165,0.55)', 2, 'circle', 60);
      }
    }
    if (p.grounded && p.skid > 0.35 && this.skidDustCd <= 0) {
      this.skidDustCd = 0.065;
      if (this.save.graphics.particleDensity !== 'low') {
        const dir = Math.sign(p.vx) || p.face;
        this.spawnBurst(p.x + p.w * 0.5 + dir * 6, p.y + p.h - 2, '#cbd5e1', 2, 'spark', 95);
        this.spawnBurst(p.x + p.w * 0.5 + dir * 4, p.y + p.h - 3, 'rgba(203,213,225,0.65)', 2, 'circle', 55);
      }
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    p.fireCd = Math.max(0, p.fireCd - dt);
    p.recoil = Math.max(0, p.recoil - dt * 55);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.landSquash = Math.max(0, p.landSquash - dt * 5.2);
    p.hurtPose = Math.max(0, p.hurtPose - dt);
    p.skid = Math.max(0, p.skid - dt * 3.5);
    p.featherT = Math.max(0, p.featherT - dt);
    p.magnetT = Math.max(0, p.magnetT - dt);
    p.overdriveT = Math.max(0, p.overdriveT - dt);
    p.airTimeT = Math.max(0, p.airTimeT - dt);
    p.exposedT = Math.max(0, p.exposedT - dt);
    p.peekT = Math.max(0, p.peekT - dt);
    p.coverCueCd = Math.max(0, p.coverCueCd - dt);
    p.activeReloadBuffT = Math.max(0, p.activeReloadBuffT - dt);
    p.evadeCd = Math.max(0, p.evadeCd - dt);
    this.weaponSwapT = Math.max(0, this.weaponSwapT - dt);
    if (this.evadeBuffer > 0) {
      this.evadeBuffer -= dt;
      if (p.evadeCd <= 0 && p.evadeT <= 0) { this.evadeBuffer = 0; this.startEvade(); }
    }
    if (this.reloadBuffer > 0) {
      this.reloadBuffer -= dt;
      if (p.evadeT <= 0) { this.reloadBuffer = 0; this.startReload(); }
    }
    this.kickT = Math.max(0, this.kickT - dt);
    this.kickCd = Math.max(0, this.kickCd - dt);
    if (p.grounded) this.diveT = 0;
    else this.diveT = Math.max(0, this.diveT - dt);
    this.wallSparkCd = Math.max(0, this.wallSparkCd - dt);
    if (p.evadeTrail.length > 0) {
      for (const tr of p.evadeTrail) tr.alpha = Math.max(0, tr.alpha - dt * 3.4);
      p.evadeTrail = p.evadeTrail.filter((tr) => tr.alpha > 0.02);
    }
    if (p.evadeT > 0) {
      p.evadeT = Math.max(0, p.evadeT - dt);
      p.evadeTrailCd -= dt;
      if (p.evadeTrailCd <= 0) {
        p.evadeTrailCd = 0.045;
        p.evadeTrail.push({ x: p.x, y: p.y, face: p.face, alpha: 0.55 });
      }
    }

    if (L.props) {
      for (const pr of L.props) {
        if (pr.hitFlash && pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
      }
    }

    // Active reload countdown
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        p.reloadT = 0;
        p.activeReloadUsed = false;
        p.activeReloadFailed = false;
        const w = p.activeWeapon;
        const stats = getScaledWeaponStats(w, this.getCombatBonuses());
        p.mag[w] = stats.ammoMax < 0 ? stats.magSize : Math.min(stats.magSize, p.ammo[w] ?? 0);
        audio.reload();
        this.emitHud(true);
      }
    }

    // Music intensity
    audio.setContext(
      L.biomeIndex,
      Math.min(1, 0.25 + this.combo * 0.05 + (L.bossLevel ? 0.4 : 0)),
      true
    );

    // Moving & crumbling platforms
    for (const pl of L.platforms) {
      if (pl.type === 'moving') {
        const oldX = pl.x;
        const oldY = pl.y;
        const off = Math.sin(this.elapsed * (pl.speed || 1.2) + (pl.phase || 0)) * (pl.range || 70);
        if (pl.axis === 'y') {
          pl.y = pl.baseY + off * 0.65;
        } else {
          pl.x = pl.baseX + off;
        }
        if (p.standing === pl) {
          p.x += pl.x - oldX;
          p.y += pl.y - oldY;
        }
      } else if (pl.type === 'crumble') {
        if (pl.state === 'falling') {
          pl.y += 300 * dt;
          pl.respawn = (pl.respawn || 0) - dt;
          if (pl.respawn <= 0) {
            pl.y = pl.baseY;
            pl.state = 'idle';
            pl.standT = 0;
          }
        } else if (p.standing === pl) {
          pl.standT = (pl.standT || 0) + dt;
          if (pl.standT > 0.65) {
            pl.state = 'falling';
            pl.respawn = 2.4;
            p.standing = null;
          }
        } else {
          pl.standT = 0;
        }
      } else if (pl.type === 'bridge') {
        if (pl.state === 'falling') {
          pl.respawn = (pl.respawn || 0) - dt;
          if (pl.respawn <= 0) {
            pl.y = pl.baseY;
            pl.state = 'idle';
            pl.standT = 0;
          }
        } else if (p.standing === pl || (pl.standT || 0) > 0) {
          pl.standT = (pl.standT || 0) + dt;
          if (pl.standT > 0.58) {
            pl.state = 'falling';
            pl.respawn = 3.6;
            if (p.standing === pl) p.standing = null;
            audio.explosion();
            this.shake = Math.max(this.shake, 6.5);
            this.spawnBurst(pl.x + pl.w / 2, pl.y + pl.h / 2, '#ff7b29', 16, 'circle', 290);
            this.spawnBurst(pl.x + pl.w / 2, pl.y + pl.h / 2, '#ffe066', 9, 'spark', 260);
            // Chain-explode adjacent bridge tiles at fair sprint-friendly stagger (0.56s)
            for (const next of L.platforms) {
              if (
                next !== pl &&
                next.type === 'bridge' &&
                next.state === 'idle' &&
                (next.standT || 0) === 0 &&
                Math.abs(next.x - pl.x) <= pl.w + 24 &&
                Math.abs(next.y - pl.y) < 12
              ) {
                next.standT = 0.02;
              }
            }
          }
        }
      }
    }

    // Horizontal movement (cooldown-gated Tactical Evade Roll override)
    const inputDir =
      (this.keys.right || this.touch.right ? 1 : 0) -
      (this.keys.left || this.touch.left ? 1 : 0);

    if (p.evadeT > 0) {
      p.vx = p.evadeDir * 445;
    } else if (inputDir !== 0) {
      if (p.grounded && Math.abs(p.vx) > 180 && Math.sign(inputDir) !== Math.sign(p.vx)) {
        p.skid = 1;
      }
      p.vx = Math.max(-MOVE_SPEED, Math.min(MOVE_SPEED, p.vx + inputDir * ACCEL * dt));
      if (!this.usingMouseAim) p.face = inputDir;
    } else {
      const decel = 2250 * dt;
      p.vx = Math.abs(p.vx) <= decel ? 0 : p.vx - Math.sign(p.vx) * decel;
    }
    if (p.standing && p.standing.type === 'conveyor') {
      p.x += (p.standing.dir || 1) * 105 * dt;
    }
    const isLowGrav = pal.lowGrav || L.mutator.id === 'lowgrav';
    const grav = GRAVITY * (isLowGrav ? 0.68 : 1);
    p.vy = Math.min(1040, p.vy + grav * dt);

    // Wall-Slide & friction sparks against vertical walls/bunkers/trains
    this.wallSlideSide = this.getWallSlideSide();
    if (this.wallSlideSide !== 0 && p.vy > 140) {
      p.vy = 140;
      if (this.wallSparkCd <= 0) {
        this.wallSparkCd = 0.07;
        const wx = this.wallSlideSide > 0 ? p.x + p.w : p.x;
        this.spawnBurst(wx, p.y + p.h * 0.6, '#cbd5e1', 2, 'spark', 65);
      }
    }

    // Coyote + jump buffering + Wall-Jump!
    if (p.grounded) p.coyote = 0.1;
    else p.coyote = Math.max(0, p.coyote - dt);

    const maxJumps = p.featherT > 0 ? 3 : 2;
    if (this.jumpBuffer > 0) {
      this.jumpBuffer -= dt;
      const gravMult = Math.sqrt(isLowGrav ? 0.68 : 1);
      if (p.grounded || p.coyote > 0) {
        p.vy = JUMP_VEL * gravMult;
        p.grounded = false;
        p.coyote = 0;
        p.jumps = 1;
        this.jumpBuffer = 0;
        this.spawnBurst(p.x + 16, p.y + p.h, '#ffffff', 6, 'circle', 120);
        audio.jump(false);
      } else if (this.wallSlideSide !== 0) {
        // Crisp Killer Bean Wall-Jump off vertical wall!
        const kickDir = -this.wallSlideSide;
        p.vy = JUMP_VEL * 0.96 * gravMult;
        p.vx = kickDir * 390;
        p.face = kickDir;
        p.jumps = 1;
        p.flipAngle = kickDir * 0.01;
        this.jumpBuffer = 0;
        this.spawnBurst(p.x + (this.wallSlideSide > 0 ? p.w : 0), p.y + p.h * 0.5, '#38bdf8', 8, 'spark', 150);
        this.spawnFloat(p.x + 16, p.y - 10, 'WALL JUMP!', '#38bdf8', 0.9);
        audio.jump(true);
      } else if (p.jumps < maxJumps) {
        if (p.featherT <= 0 && p.focus < 25) {
          this.jumpBuffer = 0;
          this.spawnFloat(p.x + 16, p.y - 10, 'LOW FOCUS', '#94a3b8', 0.8);
        } else {
          if (p.featherT <= 0) {
            p.focus = Math.max(0, p.focus - 25);
          }
          p.vy = JUMP_VEL * 0.92 * gravMult;
          p.jumps++;
          this.jumpBuffer = 0;
          this.spawnBurst(p.x + 16, p.y + p.h, '#ffe066', 9, 'circle', 150);
          this.spawnFloat(
            p.x + 16,
            p.y - 8,
            p.jumps >= 3 ? 'TRIPLE!' : 'DOUBLE!',
            p.jumps >= 3 ? '#c084fc' : '#72efdd',
            0.9
          );
          audio.jump(true);
        }
      }
    }

    // Move X + Lockdown walls + Gate + Exit Bunker Core + Overhead girders!
    const lock = this.getActiveLockdown();
    const minX = lock?.lockLeft ?? 0;
    const maxX = (lock?.lockRight ?? L.width) - p.w;
    p.x = Math.max(minX, Math.min(maxX, p.x + p.vx * dt));

    if (L.gate && !L.gate.open && this.rectsOverlap(p, L.gate)) {
      if (p.hasKey) {
        L.gate.open = true;
        p.hasKey = false;
        p.score += 250;
        audio.gate();
        this.spawnBurst(L.gate.x + 18, L.gate.y + 70, '#ffd54f', 20, 'spark', 280);
        this.showToast('BLAST GATE OPEN!', 1800);
      } else {
        p.x = p.vx > 0 ? L.gate.x - p.w : L.gate.x + L.gate.w;
        p.vx = 0;
        this.showToast('NEED KEY TO OPEN GATE', 1400);
      }
    }

    if (L.exitCore && L.exitCore.alive && this.rectsOverlap(p, L.exitCore)) {
      p.x = p.x < L.exitCore.x ? L.exitCore.x - p.w : L.exitCore.x + L.exitCore.w;
      p.vx = 0;
      this.showToast('DESTROY THE BUNKER CORE!', 1200);
    }

    if (L.overheadBeams && L.overheadBeams.length > 0) {
      const playerCrouching = this.isCrouching();
      const hitY = playerCrouching ? p.y + 18 : p.y;
      const hitH = playerCrouching ? p.h - 18 : p.h;
      for (const beam of L.overheadBeams) {
        if (p.x < beam.x + beam.w && p.x + p.w > beam.x && hitY < beam.y + beam.h && hitY + hitH > beam.y) {
          p.x = p.vx >= 0 ? beam.x - p.w : beam.x + beam.w;
          p.vx = 0;
          if (!playerCrouching) this.spawnFloat(p.x + 16, p.y - 12, 'CROUCH!', '#facc15', 0.85);
        }
      }
    }

    // Move Y + Platform collisions + `?` Crate bumps
    const oldTop = p.y;
    const oldBottom = p.y + p.h;
    p.y += p.vy * dt;

    for (const blk of L.blocks) {
      blk.bump = Math.max(0, blk.bump - dt);
      if (
        !blk.hit &&
        p.vy < 0 &&
        oldTop >= blk.y + blk.h - 4 &&
        p.y <= blk.y + blk.h &&
        p.x + p.w > blk.x + 2 &&
        p.x < blk.x + blk.w - 2
      ) {
        blk.hit = true;
        blk.bump = 0.2;
        p.y = blk.y + blk.h;
        p.vy = 75;
        audio.crateHit();
        this.spawnBurst(blk.x + 21, blk.y + 10, '#ffd54f', 10, 'spark', 220);
        if (blk.loot === 'weapon' && blk.weaponId) {
          L.weaponPickups.push({
            x: blk.x + 21,
            y: blk.y - 24,
            weaponId: blk.weaponId,
            taken: false,
            phase: 0,
            vy: -220,
            grounded: false,
          });
          this.spawnFloat(blk.x + 21, blk.y - 16, 'WEAPON DROP!', '#ff9f1c');
        } else if (blk.loot === 'powerup' && blk.powerupType) {
          L.powerups.push({
            x: blk.x + 21,
            y: blk.y - 28,
            type: blk.powerupType,
            taken: false,
            phase: 0,
          });
        } else {
          p.levelCoins += 3;
          p.score += 120;
          this.save = { ...this.save, coins: this.save.coins + 3 };
          this.addCombo(1);
          this.spawnFloat(blk.x + 21, blk.y - 14, '+3 COINS', '#ffd54f');
        }
      }
    }

    const wasGrounded = p.grounded;
    const landingVy = p.vy;
    p.grounded = false;
    p.standing = null;
    p.dropThroughT = Math.max(0, p.dropThroughT - dt);
    for (const pl of L.platforms) {
      if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
      if (p.dropThroughT > 0 && pl.y < 600 && pl.type !== 'earth') continue;
      if (p.x + p.w <= pl.x + 2 || p.x >= pl.x + pl.w - 2) continue;
      if (p.vy >= 0 && oldBottom <= pl.y + 14 && p.y + p.h >= pl.y) {
        p.y = pl.y - p.h;
        p.vy = 0;
        p.grounded = true;
        p.standing = pl;
      }
    }
    if (p.grounded) {
      if (!wasGrounded && !p.dead) {
        const impact = Math.min(1.3, Math.max(0.55, landingVy / 500));
        p.landSquash = impact;
        this.spawnBurst(p.x + 16, p.y + p.h, 'rgba(255,245,215,0.8)', Math.round(5 + impact * 4), 'circle', 100 + impact * 75);
        // Dual horizontal boot puff on touchdown
        for (const side of [-1, 1]) {
          this.particles.push({
            x: p.x + 16 + side * 8,
            y: p.y + p.h - 2,
            vx: side * (65 + impact * 55),
            vy: -22 - impact * 18,
            life: 0.34,
            max: 0.34,
            size: 4 + impact * 2.5,
            color: 'rgba(226, 232, 240, 0.72)',
            shape: 'circle',
          });
        }
        if (landingVy > 340) {
          this.particles.push({
            x: p.x + 16,
            y: p.y + p.h - 1,
            vx: 0,
            vy: 0,
            life: 0.28,
            max: 0.28,
            size: 32 + impact * 16,
            color: 'rgba(226, 232, 240, 0.65)',
            shape: 'ring',
          });
          if (landingVy > 560) this.shake = Math.max(this.shake, 3.2);
        }
      }
      // Track last reliable safe ledge away from crumbling bridges & overhanging tips
      const st = p.standing;
      if (
        st &&
        (st.type === 'earth' || st.type === 'stone' || st.type === 'secret' || st.type === 'moving')
      ) {
        const cx = p.x + p.w * 0.5;
        const inset = Math.min(14, st.w * 0.22);
        if (cx > st.x + inset && cx < st.x + st.w - inset) {
          const safeBelowAcid = L.risingHazardY === undefined || p.y + p.h < L.risingHazardY - 40;
          if (safeBelowAcid) {
            this.lastSafeX = p.x;
            this.lastSafeY = p.y;
          }
        }
      }
      p.jumps = 0;
      p.flipAngle = 0;
    } else if (p.jumps >= 2) {
      p.flipAngle += dt * 15 * p.face;
    } else {
      p.flipAngle = 0;
    }

    if (p.grounded && Math.abs(p.vx) > 20) {
      p.run += dt * (Math.abs(p.vx) / 72);
    }

    if (p.y > 820) {
      this.fallInPit();
      return;
    }

    // Springs
    for (const sp of L.springs) {
      if (sp.bounceT && sp.bounceT > 0) sp.bounceT = Math.max(0, sp.bounceT - dt);
      if (
        Math.abs(p.x + 16 - sp.x) < 34 &&
        p.y + p.h > sp.y - 26 &&
        p.y + p.h < sp.y + 18 &&
        p.vy >= -80
      ) {
        p.vy = -1060;
        p.jumps = 1;
        p.grounded = false;
        sp.bounceT = 0.35;
        audio.spring();
        this.spawnBurst(sp.x, sp.y - 10, '#72efdd', 10, 'circle', 200);
        this.spawnFloat(sp.x, sp.y - 36, 'BOING!', '#72efdd');
      }
    }

    // Spikes
    for (const sp of L.spikes) {
      if (
        p.x + p.w - 6 > sp.x &&
        p.x + 6 < sp.x + sp.w &&
        p.y + p.h > sp.y - 16 &&
        p.y + p.h < sp.y + 20
      ) {
        this.hurtPlayer(sp.x + sp.w / 2);
      }
    }

    // Tactical Cover Fire & Auto-Crouch evaluation
    const wasInCover = p.inCover;
    const coverInfo = this.getCoverProp();
    p.inCover = coverInfo.kind !== 'none';
    p.coverKind = coverInfo.kind;
    p.coverSide = coverInfo.side;
    p.hidden = p.inCover && !this.isPeeking() && p.exposedT <= 0;
    if (p.inCover && this.isCrouching() && !this.isInSmokeZone(p.x + p.w * 0.5, p.y + p.h * 0.5)) {
      this.coverHoldTime += dt;
    } else {
      this.coverHoldTime = Math.max(0, this.coverHoldTime - dt * 2.2);
    }
    if (p.inCover && !wasInCover && p.coverCueCd <= 0) {
      p.coverCueCd = 2.2;
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h - 2, '#94a3b8', 4, 'circle', 60);
    }

    // Aiming system: Desktop mouse 360°, Manual Hard Target Lock, Touch canvas tap/drag precision, or 8-Way Tactical Button Aim
    const isCrouching = this.isCrouching();
    const aimOriginX = p.x + p.w / 2;
    const aimOriginY = p.y + (isCrouching && p.inCover ? 20 : isCrouching ? 30 : 22);
    let resolvedAim = false;

    if (this.usingMouseAim) {
      const mw = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const dx = mw.x - aimOriginX;
      const dy = mw.y - aimOriginY;
      p.aimAngle = Math.atan2(dy, dx);
      p.face = dx >= 0 ? 1 : -1;
      this.manualLockKey = null;
      this.lockedTarget = null;
      this.lockedTargetKey = null;
      resolvedAim = true;
    } else if (this.manualLockKey) {
      const candidates = this.collectVisibleAimCandidates(
        aimOriginX,
        aimOriginY,
        Math.max(760, this.getWeaponMaxRange())
      );
      const hit = candidates.find((c) => c.key === this.manualLockKey);
      if (hit) {
        p.aimAngle = this.computeAimAngleForTarget(aimOriginX, aimOriginY, hit.x, hit.y, hit.vx, hit.vy);
        p.face = hit.x >= aimOriginX ? 1 : -1;
        this.lockedTargetKey = hit.key;
        this.lockedTarget = {
          x: hit.x,
          y: hit.y,
          label: hit.label,
          threatening: hit.threatening,
        };
        resolvedAim = true;
      } else {
        this.manualLockKey = null;
      }
    }

    if (!resolvedAim && this.touchAimT > 0) {
      const dx = this.touchAimWorld.x - aimOriginX;
      const dy = this.touchAimWorld.y - aimOriginY;
      p.aimAngle = Math.atan2(dy, dx);
      p.face = dx >= 0 ? 1 : -1;
      const snapped = this.findSmartAimTarget(aimOriginX, aimOriginY, p.aimAngle, false, true);
      if (snapped) {
        p.aimAngle = snapped.aimAngle;
        this.lockedTargetKey = snapped.key;
        this.lockedTarget = {
          x: snapped.x,
          y: snapped.y,
          label: snapped.label,
          threatening: snapped.threatening,
        };
      } else {
        this.lockedTarget = null;
        this.lockedTargetKey = null;
      }
      resolvedAim = true;
    }

    if (!resolvedAim) {
      const aimUp = this.isUpHeld();
      const downHeld = this.isDownHeld();
      // Holding Down + Left/Right aims low-diagonal (shoot downhill from roofs/bridges!), while Down alone ducks cleanly in cover
      const aimDown = downHeld && (!p.grounded || inputDir !== 0);
      let dy = 0;
      let dx = inputDir !== 0 ? inputDir : p.face;
      if (aimUp) {
        dy = -1;
        dx = inputDir !== 0 ? inputDir : p.face * 0.35;
      } else if (aimDown) {
        dy = !p.grounded && inputDir === 0 ? 1 : inputDir !== 0 ? 0.56 : 0;
        dx = inputDir !== 0 ? inputDir : 0;
      }
      const baseAngle = Math.atan2(dy, dx);
      const wideUpCone = aimUp && inputDir === 0;
      const target = this.findSmartAimTarget(aimOriginX, aimOriginY, baseAngle, wideUpCone, false);
      if (target) {
        p.aimAngle = target.aimAngle;
        this.lockedTargetKey = target.key;
        this.lockedTarget = {
          x: target.x,
          y: target.y,
          label: target.label,
          threatening: target.threatening,
        };
      } else {
        p.aimAngle = baseAngle;
        this.lockedTarget = null;
        this.lockedTargetKey = null;
      }
    }

    // Firing
    if ((this.mouseDown || this.keys.shoot || this.touch.shoot) && p.fireCd <= 0) {
      this.fireWeapon();
    }

    // Scarf follow physics
    if (p.scarf.length > 0) {
      p.scarf[0].x = p.x + 16 - p.face * 9;
      p.scarf[0].y = p.y + 17;
      for (let i = 1; i < p.scarf.length; i++) {
        const a = p.scarf[i - 1];
        const b = p.scarf[i];
        b.x += (a.x - p.face * 8 - b.x) * Math.min(1, dt * 15);
        b.y += (a.y + 1.5 + Math.sin(this.elapsed * 9 - i) * 2 - b.y) * Math.min(1, dt * 13);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 11) {
          b.x = a.x + (dx / d) * 11;
          b.y = a.y + (dy / d) * 11;
        }
      }
    }

    // Update Barrels
    for (const b of L.barrels) {
      if (!b.alive) continue;
      b.flash = Math.max(0, b.flash - dt);
      if (b.fuse > 0) {
        b.fuse -= dt;
        if (b.fuse <= 0) {
          b.alive = false;
          this.explodeAt(b.x + b.w / 2, b.y + b.h / 2, 138, 6.5);
        }
      }
    }

    // Update Weapon Pickups (gentle drop gravity if spawned by enemy/crate)
    for (const wp of L.weaponPickups) {
      if (wp.taken) continue;
      if (wp.vy !== undefined && !wp.grounded) {
        wp.vy += 900 * dt;
        const prevY = wp.y;
        wp.y += wp.vy * dt;
        for (const pl of L.platforms) {
          if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
          if (wp.x > pl.x && wp.x < pl.x + pl.w && prevY + 20 <= pl.y + 10 && wp.y + 20 >= pl.y) {
            wp.y = pl.y - 26;
            wp.vy = 0;
            wp.grounded = true;
          }
        }
      }
      if (Math.hypot(p.x + 16 - wp.x, p.y + 24 - wp.y) < 40) {
        wp.taken = true;
        const def = WEAPONS[wp.weaponId];
        const stats = getScaledWeaponStats(wp.weaponId, this.getCombatBonuses());
        const alreadyOwned = p.unlockedWeapons.includes(wp.weaponId);
        if (!alreadyOwned) {
          p.unlockedWeapons.push(wp.weaponId);
          p.ammo[wp.weaponId] = Math.min(stats.ammoMax, (p.ammo[wp.weaponId] || 0) + stats.pickupAmmo);
          p.mag[wp.weaponId] = Math.min(stats.magSize, p.ammo[wp.weaponId]);
          p.reloadT = 0;
          p.activeWeapon = wp.weaponId;
          audio.pickupWeapon();
          this.spawnBurst(wp.x, wp.y, def.color, 14, 'spark', 220);
          this.spawnFloat(wp.x, wp.y - 24, `+${def.shortName}!`, def.color, 1.15);
          this.showToast(`EQUIPPED ${def.name.toUpperCase()}`, 1600);
        } else {
          const curAmmo = p.ammo[wp.weaponId] || 0;
          const salvageAmt = Math.max(1, Math.round(stats.pickupAmmo * 0.5));
          if (curAmmo >= stats.ammoMax) {
            this.save = { ...this.save, coins: this.save.coins + 20 };
            audio.coin();
            this.spawnBurst(wp.x, wp.y, '#facc15', 10, 'spark', 180);
            this.spawnFloat(wp.x, wp.y - 24, 'SALVAGE +20 CR', '#facc15', 1.0);
          } else {
            p.ammo[wp.weaponId] = Math.min(stats.ammoMax, curAmmo + salvageAmt);
            if ((p.mag[wp.weaponId] || 0) <= 0) {
              p.mag[wp.weaponId] = Math.min(stats.magSize, p.ammo[wp.weaponId]);
            }
            this.save = { ...this.save, coins: this.save.coins + 12 };
            audio.coin();
            this.spawnBurst(wp.x, wp.y, def.color, 10, 'spark', 180);
            this.spawnFloat(wp.x, wp.y - 24, `+${salvageAmt} ${def.shortName} · +12 CR`, '#38bdf8', 0.98);
          }
        }
        this.emitHud(true);
      }
    }

    // Update Flying Contra Weapon Capsules & Dropped Badges
    for (const cap of L.capsules) {
      if (cap.taken) continue;
      if (!cap.active && p.x + p.w > cap.triggerX) {
        cap.active = true;
      }
      if (!cap.active) continue;
      if (!cap.broken) {
        cap.x += cap.vx * dt;
        cap.y = cap.baseY + Math.sin(this.elapsed * 3.6 + cap.phase) * 34;
        if (cap.x < this.cam - 260) {
          cap.taken = true;
        }
      } else {
        if (!cap.badgeGrounded) {
          cap.badgeVy = Math.min(520, cap.badgeVy + 920 * dt);
          const prevY = cap.y;
          cap.y += cap.badgeVy * dt;
          for (const pl of L.platforms) {
            if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
            if (cap.x > pl.x && cap.x < pl.x + pl.w && prevY + 18 <= pl.y + 14 && cap.y + 18 >= pl.y) {
              cap.y = pl.y - 18;
              cap.badgeVy = 0;
              cap.badgeGrounded = true;
            }
          }
          if (cap.y > 600) {
            cap.y = 600;
            cap.badgeVy = 0;
            cap.badgeGrounded = true;
          }
        }
        if (Math.hypot(p.x + 16 - cap.x, p.y + 24 - cap.y) < 42) {
          cap.taken = true;
          this.save = { ...this.save, coins: this.save.coins + 5 };
          p.levelCoins += 5;
          p.score += 200;
          audio.pickupWeapon();
          if (cap.payload === 'rapid') {
            p.overdriveT = Math.max(p.overdriveT, 9);
            this.spawnBurst(cap.x, cap.y, '#fb7185', 16, 'spark', 250);
            this.spawnFloat(cap.x, cap.y - 24, 'RAPID FIRE!', '#fb7185', 1.2);
            this.showToast('RAPID FIRE OVERDRIVE · 9s', 1700);
          } else if (cap.payload === 'drone') {
            p.droneT = Math.max(p.droneT, 20);
            this.spawnBurst(cap.x, cap.y, '#38bdf8', 18, 'spark', 260);
            this.spawnFloat(cap.x, cap.y - 24, 'DRONE ONLINE!', '#38bdf8', 1.2);
            this.showToast('COMBAT DRONE DEPLOYED · 20s', 1900);
          } else if (cap.payload === 'barrier') {
            p.shield = true;
            p.overdriveT = Math.max(p.overdriveT, 5);
            // Kinetic shockwave clears nearby hostile projectiles!
            this.bullets = this.bullets.filter(
              (bl) => !bl.hostile || Math.hypot(bl.x - p.x, bl.y - p.y) > 280
            );
            this.spawnBurst(cap.x, cap.y, '#22d3ee', 20, 'spark', 290);
            this.particles.push({
              x: p.x + 16,
              y: p.y + 24,
              vx: 0,
              vy: 0,
              life: 0.4,
              max: 0.4,
              size: 40,
              color: '#38bdf8',
              shape: 'ring',
              gravity: 0,
            });
            this.spawnFloat(cap.x, cap.y - 24, 'AEGIS BARRIER!', '#22d3ee', 1.2);
            this.showToast('AEGIS SHIELD + EMP PULSE', 1900);
          } else {
            const def = WEAPONS[cap.payload];
            const stats = getScaledWeaponStats(cap.payload, this.getCombatBonuses());
            if (!p.unlockedWeapons.includes(cap.payload)) {
              p.unlockedWeapons.push(cap.payload);
            }
            p.ammo[cap.payload] = Math.min(stats.ammoMax, (p.ammo[cap.payload] || 0) + stats.pickupAmmo);
            p.mag[cap.payload] = Math.min(stats.magSize, p.ammo[cap.payload]);
            p.reloadT = 0;
            p.activeWeapon = cap.payload;
            this.spawnBurst(cap.x, cap.y, def.color, 18, 'spark', 260);
            this.spawnFloat(cap.x, cap.y - 24, `${def.shortName}!`, def.color, 1.2);
            this.showToast(`EQUIPPED ${def.name.toUpperCase()}`, 1700);
          }
          this.emitHud(true);
        }
      }
    }

    // Passive recharge for deployable companion drone when docked
    if (p.droneT <= 0 && this.droneCharge < 100) {
      this.droneCharge = Math.min(100, this.droneCharge + dt * (this.hasFieldPerk('twin_drone') ? 4.2 : 2.4));
    }
    this.droneRepairBeamT = Math.max(0, this.droneRepairBeamT - dt);

    // Update Tactical Companion Drone (Covering Fire + Armor Plating Repair!)
    if (p.droneT > 0) {
      p.droneT = Math.max(0, p.droneT - dt);
      const needsRepair = !p.shield || p.health < p.maxHealth;
      if (needsRepair) {
        this.droneRepairCd -= dt;
        if (this.droneRepairCd <= 0) {
          this.droneRepairCd = 5.2;
          this.droneRepairBeamT = 0.85;
          if (!p.shield) {
            p.shield = true;
            this.spawnBurst(p.x + 16, p.y + 22, '#34d399', 14, 'spark', 180);
            this.spawnFloat(p.x + 16, p.y - 26, '+ARMOR PLATING', '#34d399', 1.0);
          } else if (p.health < p.maxHealth) {
            p.health = Math.min(p.maxHealth, p.health + 1);
            this.spawnBurst(p.x + 16, p.y + 22, '#34d399', 14, 'spark', 180);
            this.spawnFloat(p.x + 16, p.y - 26, '+1 HP PATCH', '#34d399', 1.0);
          }
          audio.perfectReload();
          this.emitHud(true);
        }
      } else {
        this.droneRepairCd = Math.min(this.droneRepairCd, 2.5);
      }

      const targetDx = p.x + 16 - p.face * (this.droneRepairBeamT > 0 ? 18 : 34);
      const targetDy = p.y - (this.droneRepairBeamT > 0 ? 34 : 26) + Math.sin(this.elapsed * 5.2) * 8;
      p.droneX += (targetDx - p.droneX) * Math.min(1, dt * 8.5);
      p.droneY += (targetDy - p.droneY) * Math.min(1, dt * 8.5);
      p.droneFireCd = Math.max(0, p.droneFireCd - dt);
      if (p.droneFireCd <= 0) {
        // Find nearest threat (turret, boss, flying unbroken pod, or enemy)
        let bestX = 0;
        let bestY = 0;
        let bestD = 540;
        let found = false;
        for (const t of L.turrets) {
          if (!t.alive) continue;
          const d = Math.hypot(t.x - p.droneX, t.y - 16 - p.droneY);
          if (d < bestD) { bestD = d; bestX = t.x; bestY = t.y - 16; found = true; }
        }
        for (const cap of L.capsules) {
          if (!cap.active || cap.broken || cap.taken) continue;
          const d = Math.hypot(cap.x - p.droneX, cap.y - p.droneY);
          if (d < bestD) { bestD = d; bestX = cap.x; bestY = cap.y; found = true; }
        }
        for (const e of L.enemies) {
          if (!e.alive) continue;
          const ex = e.x + e.w / 2;
          const ey = e.y + e.h / 2;
          const d = Math.hypot(ex - p.droneX, ey - p.droneY);
          if (d < bestD) { bestD = d; bestX = ex; bestY = ey; found = true; }
        }
        if (L.boss && L.boss.alive) {
          const bx = L.boss.x + L.boss.w / 2;
          const by = L.boss.y + L.boss.h / 2;
          const d = Math.hypot(bx - p.droneX, by - p.droneY);
          if (d < bestD) { bestD = d; bestX = bx; bestY = by; found = true; }
        }
        if (found) {
          const ang = Math.atan2(bestY - p.droneY, bestX - p.droneX);
          this.bullets.push({
            x: p.droneX,
            y: p.droneY,
            prevX: p.droneX,
            prevY: p.droneY,
            vx: Math.cos(ang) * 960,
            vy: Math.sin(ang) * 960,
            damage: 0.78,
            life: 0.72,
            maxLife: 0.72,
            color: '#38bdf8',
            glow: '#e0f2fe',
            size: 4.2,
            hostile: false,
            knockback: 95,
          });
          p.droneFireCd = 0.22;
        }
      }
    }

    // Update Armored Rotating Bunker Turrets (strict on-screen + range + dense LOS check)
    for (const t of L.turrets) {
      if (!t.alive) continue;
      t.flash = Math.max(0, t.flash - dt);
      const tx = t.x;
      const ty = t.y - 16;
      const px = p.x + p.w / 2;
      const py = p.y + (this.isCrouching() ? 32 : 22);
      const dx = px - tx;
      const dy = py - ty;
      const dist = Math.hypot(dx, dy);
      const onScreen = this.isInVisibleView(tx, ty, -8, 14);
      const inRange = onScreen && dist <= 440 && Math.abs(dy) <= 300;
      const canSpot = inRange && (!p.hidden || dist < 110) && this.hasClearLOS(tx, ty, px, py, true);
      if (canSpot) {
        const targetAng = Math.atan2(dy, dx);
        let diffAng = targetAng - t.angle;
        while (diffAng > Math.PI) diffAng -= Math.PI * 2;
        while (diffAng < -Math.PI) diffAng += Math.PI * 2;
        t.angle += diffAng * Math.min(1, dt * 6.5);
        if (t.windup > 0) {
          t.windup -= dt;
          if (t.windup <= 0) {
            const bx = tx + Math.cos(t.angle) * 26;
            const by = ty + Math.sin(t.angle) * 26;
            this.bullets.push({
              x: bx,
              y: by,
              prevX: bx,
              prevY: by,
              vx: Math.cos(t.angle) * 490,
              vy: Math.sin(t.angle) * 490,
              damage: 1,
              life: 0.94,
              maxLife: 0.94,
              color: '#ff4d4f',
              glow: '#ffd54f',
              size: 7,
              hostile: true,
            });
            t.cooldown = 2.05 + Math.random() * 0.55;
          }
        } else {
          t.cooldown -= dt;
          if (t.cooldown <= 0) {
            t.windup = 0.52;
          }
        }
      } else {
        t.windup = 0;
        t.cooldown = Math.max(t.cooldown, 0.45);
      }
    }

    // Update Enemies
    this.updateEnemies(dt, oldBottom);

    // Update Boss
    if (L.boss && L.boss.alive) {
      this.updateBoss(dt, oldBottom);
    }

    // Update Bullets
    this.updateBullets(dt);

    // Coins
    for (const c of L.coins) {
      if (c.taken) continue;
      if (p.magnetT > 0) {
        const dx = p.x + 16 - c.x;
        const dy = p.y + 24 - c.y;
        const d = Math.hypot(dx, dy);
        if (d < 210 && d > 1) {
          c.x += (dx / d) * 380 * dt;
          c.y += (dy / d) * 380 * dt;
        }
      }
      if (Math.hypot(p.x + 16 - c.x, p.y + 24 - c.y) < 30) {
        c.taken = true;
        p.levelCoins++;
        p.score += 50 + Math.min(80, this.combo * 5);
        this.save = { ...this.save, coins: this.save.coins + 1 };
        this.addCombo(1);
        audio.coin();
        this.spawnBurst(c.x, c.y, '#ffd54f', 6, 'spark', 150);
      }
    }

    // Secret star
    if (L.secret && !L.secret.taken && Math.hypot(p.x + 16 - L.secret.x, p.y + 24 - L.secret.y) < 36) {
      L.secret.taken = true;
      p.secretFound = true;
      p.levelCoins++;
      p.score += 500;
      this.save = { ...this.save, coins: this.save.coins + 25 };
      this.addCombo(3, 'SECRET');
      audio.pickupWeapon();
      this.spawnBurst(L.secret.x, L.secret.y, '#ff6b9d', 22, 'spark', 280);
      this.showToast('SECRET STAR FOUND · +500', 2200);
    }

    // Key
    if (L.key && !L.key.taken && Math.hypot(p.x + 16 - L.key.x, p.y + 24 - L.key.y) < 36) {
      L.key.taken = true;
      p.hasKey = true;
      p.score += 150;
      audio.key();
      this.spawnBurst(L.key.x, L.key.y, '#ffd54f', 16, 'spark', 220);
      this.showToast('KEY ACQUIRED · OPEN THE GATE', 2200);
    }

    // Powerups
    for (const pu of L.powerups) {
      if (pu.taken) continue;
      if (Math.hypot(p.x + 16 - pu.x, p.y + 24 - pu.y) < 36) {
        pu.taken = true;
        audio.pickupWeapon();
        this.spawnBurst(pu.x, pu.y, '#72efdd', 14, 'spark', 200);
        if (pu.type === 'heart') {
          p.health = Math.min(p.maxHealth, p.health + 2);
          this.spawnFloat(pu.x, pu.y - 16, '+2 HP', '#ff5d73');
        } else if (pu.type === 'shield') {
          p.shield = true;
          this.spawnFloat(pu.x, pu.y - 16, 'SHIELD ON', '#38bdf8');
        } else if (pu.type === 'feather') {
          p.featherT = 18;
          this.spawnFloat(pu.x, pu.y - 16, 'TRIPLE JUMP!', '#c084fc');
        } else if (pu.type === 'magnet') {
          p.magnetT = 18;
          this.spawnFloat(pu.x, pu.y - 16, 'MAGNET!', '#fbbf24');
        } else if (pu.type === 'overdrive') {
          p.overdriveT = 12;
          this.spawnFloat(pu.x, pu.y - 16, 'OVERDRIVE!', '#fb7185', 1.15);
        }
        this.emitHud(true);
      }
    }

    // Checkpoints
    for (const cp of L.checkpoints) {
      if (!cp.active && p.x + p.w > cp.x && Math.abs(p.y + p.h - (cp.y + 52)) < 90) {
        cp.active = true;
        p.checkpointX = cp.x;
        p.checkpointY = cp.y - 4;
        p.score += 100;
        audio.checkpoint();
        this.spawnFloat(cp.x + 16, cp.y - 20, 'CHECKPOINT!', '#22c55e');
        this.showToast('CHECKPOINT SAVED', 1600);
      }
    }

    // Endless Survival wave controller
    if (L.isSurvival) {
      this.updateSurvival(dt);
    }

    // Sector Lockdown Arenas & Escalating Music Context
    if (this.ambushActiveT > 0) {
      this.ambushActiveT = Math.max(0, this.ambushActiveT - dt);
    }
    for (const az of L.ambushZones) {
      if (!az.triggered && p.x + p.w > az.x - 110) {
        az.triggered = true;
        this.triggerAmbush(az);
      } else if (az.active && !az.cleared) {
        const left = az.lockLeft ?? 0;
        const right = az.lockRight ?? L.width;
        const remaining = L.enemies.filter((e) => e.alive && e.x >= left - 40 && e.x <= right + 40).length;
        if (remaining === 0) {
          if ((az.wave ?? 1) < (az.maxWaves ?? 2)) {
            az.wave = (az.wave ?? 1) + 1;
            this.spawnLockdownWave(az, az.wave);
          } else {
            az.active = false;
            az.cleared = true;
            this.ambushActiveT = 0;
            this.player.focus = 100;
            this.gainOverdriveCharge(35);
            this.save = { ...this.save, coins: this.save.coins + 25 };
            audio.sectorClear();
            this.pushMedal('LOCKDOWN CLEARED', '#22c55e');
            this.shake = Math.max(this.shake, 9);
            this.spawnBurst(left, az.y - 80, '#22c55e', 18, 'spark', 260);
            this.spawnBurst(right, az.y - 80, '#22c55e', 18, 'spark', 260);
            this.showToast('SECTOR CLEARED · PATH UNLOCKED!', 2200);
            this.emitHud(true);
          }
        }
      }
    }

    // Exit Bunker Core defensive plasma pulse (on-screen + range + clear LOS)
    if (L.exitCore && L.exitCore.alive) {
      L.exitCore.flash = Math.max(0, L.exitCore.flash - dt);
      L.exitCore.turretCd -= dt;
      const coreCx = L.exitCore.x - 4;
      const coreCy = L.exitCore.y + L.exitCore.h / 2;
      const dist = Math.hypot(p.x + 16 - L.exitCore.x, p.y + 24 - coreCy);
      const onScreen = this.isInVisibleView(coreCx, coreCy, -8, 20);
      const canFire =
        onScreen &&
        dist <= 460 &&
        (!p.hidden || dist < 115) &&
        this.hasClearLOS(coreCx, coreCy, p.x + 16, p.y + 24, true);
      if (canFire && L.exitCore.turretCd <= 0) {
        L.exitCore.turretCd = 1.8;
        for (const dy of [34, 78]) {
          const ang = Math.atan2(p.y + 24 - (L.exitCore.y + dy), p.x + 16 - L.exitCore.x);
          this.bullets.push({
            x: L.exitCore.x - 4,
            y: L.exitCore.y + dy,
            prevX: L.exitCore.x - 4,
            prevY: L.exitCore.y + dy,
            vx: Math.cos(ang) * 330,
            vy: Math.sin(ang) * 330,
            damage: 1,
            life: 1.4,
            maxLife: 1.4,
            color: '#f97316',
            glow: '#fef08a',
            size: 7.5,
            hostile: true,
          });
        }
        audio.shoot('pistol');
      } else if (!canFire) {
        L.exitCore.turretCd = Math.max(L.exitCore.turretCd, 0.45);
      }
    }

    // Rising Toxic Acid Flood (Stage 7 Acid Ascent)
    if (L.risingHazardY !== undefined && L.risingHazardSpeed) {
      L.risingHazardY = Math.max(290, L.risingHazardY - L.risingHazardSpeed * dt);
      if (p.y + p.h > L.risingHazardY) {
        this.hurtPlayer(p.x + 16);
        p.vy = -590;
      }
    }

    const activeLock = this.getActiveLockdown();
    const combatIntensity = activeLock || (L.bossLevel && L.boss?.alive) ? 1.0 : L.enemies.some((e) => e.alive && Math.abs(e.x - p.x) < 420) ? 0.62 : 0.25;
    audio.setContext(L.biomeIndex, combatIntensity, true);

    // Parachute Supply Airdrops!
    for (const sd of L.supplyDrops) {
      if (sd.opened) continue;
      if (!sd.grounded) {
        sd.vy = sd.chuteOpen ? 76 : Math.min(680, sd.vy + 1400 * dt);
        const prevY = sd.y;
        sd.y += sd.vy * dt;
        // Smoke flare trail while descending
        if (sd.chuteOpen && Math.random() < 0.35) {
          this.particles.push({
            x: sd.x + (Math.random() - 0.5) * 14,
            y: sd.y - 8,
            vx: (Math.random() - 0.5) * 16,
            vy: -28 - Math.random() * 20,
            life: 0.48,
            max: 0.48,
            size: 5 + Math.random() * 4,
            color: 'rgba(255, 196, 61, 0.72)',
            gravity: -20,
          });
        }
        // Check if snapped crate crushes an enemy underneath!
        if (!sd.chuteOpen) {
          for (const e of L.enemies) {
            if (!e.alive) continue;
            if (Math.abs(sd.x - (e.x + e.w / 2)) < 34 && sd.y + 20 > e.y && sd.y - 16 < e.y + e.h) {
              this.damageEnemy(e, 99, 0, 'AIRDROP CRUSH!');
            }
          }
        }
        for (const pl of L.platforms) {
          if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
          if (sd.x > pl.x && sd.x < pl.x + pl.w && prevY + 20 <= pl.y + 16 && sd.y + 20 >= pl.y) {
            sd.y = pl.y - 20;
            sd.vy = 0;
            sd.grounded = true;
            sd.chuteOpen = false;
            this.shake = Math.max(this.shake, 5);
            this.spawnBurst(sd.x, sd.y + 18, '#ffd54f', 10, 'circle', 160);
          }
        }
        if (sd.y > 600) {
          sd.y = 600;
          sd.grounded = true;
          sd.chuteOpen = false;
        }
      }
      // Player claims the supply drop!
      if (Math.hypot(p.x + 16 - sd.x, p.y + 24 - sd.y) < 44) {
        sd.opened = true;
        audio.pickupWeapon();
        audio.checkpoint();
        this.save = { ...this.save, coins: this.save.coins + 8 };
        p.levelCoins += 8;
        p.score += 350;
        if (!p.unlockedWeapons.includes(sd.weaponId)) p.unlockedWeapons.push(sd.weaponId);
        const wDef = WEAPONS[sd.weaponId];
        const wStats = getScaledWeaponStats(sd.weaponId, this.getCombatBonuses());
        p.ammo[sd.weaponId] = Math.min(wStats.ammoMax, p.ammo[sd.weaponId] + wStats.pickupAmmo);
        p.mag[sd.weaponId] = Math.min(wStats.magSize, p.ammo[sd.weaponId]);
        p.reloadT = 0;
        p.activeWeapon = sd.weaponId;
        if (sd.powerupType === 'shield') p.shield = true;
        else if (sd.powerupType === 'heart') p.health = Math.min(p.maxHealth, p.health + 2);
        else if (sd.powerupType === 'feather') p.featherT = 10;
        else if (sd.powerupType === 'magnet') p.magnetT = 10;
        else if (sd.powerupType === 'overdrive') p.overdriveT = 8;
        this.spawnBurst(sd.x, sd.y, '#ffd54f', 22, 'spark', 310);
        this.spawnFloat(sd.x, sd.y - 26, `AIRDROP! ${wDef.shortName}`, '#ffe066', 1.2);
        this.showToast(`SUPPLY DROP · ${wDef.name.toUpperCase()} + ${sd.powerupType.toUpperCase()}`, 2200);
        this.emitHud(true);
      }
    }

    // Goal check — disabled in Endless Survival; otherwise cannot extract while boss, Exit Bunker Core, active lockdown, or stationed exit guards remain!
    if (!L.isSurvival && L.exit >= 0) {
      const bossBlocking = L.bossLevel && L.boss && L.boss.alive;
      const coreBlocking = L.exitCore && L.exitCore.alive;
      const lockBlocking = !!this.getActiveLockdown();
      const guardsBlocking =
        !L.bossLevel &&
        L.enemies.some((e) => e.alive && e.x >= L.exit - 460 && e.x <= L.exit + 140);
      if (Math.abs(p.x + 16 - L.exit) < 52 && p.y + p.h > 420) {
        if (!bossBlocking && !coreBlocking && !lockBlocking && !guardsBlocking) {
          this.triggerVictory();
          return;
        } else if (guardsBlocking && !coreBlocking && !lockBlocking && !this.toast) {
          this.showToast('CLEAR GUARD SQUAD BEFORE EXTRACTION!', 1400);
        }
      }
    }

    // Camera follow with Recon Zoom look-ahead and Lockdown clamping
    const lookMult = this.zoomOut ? 148 : 54;
    const lookX = this.usingMouseAim ? Math.cos(p.aimAngle) * lookMult : p.face * lookMult;
    let targetCam = Math.max(
      0,
      Math.min(Math.max(0, L.width - this.view.w), p.x + p.w / 2 - this.view.w * 0.44 + lookX)
    );
    const lockArena = this.getActiveLockdown();
    if (lockArena && lockArena.lockLeft !== undefined && lockArena.lockRight !== undefined) {
      const center = (lockArena.lockLeft + lockArena.lockRight) * 0.5;
      targetCam = Math.max(0, Math.min(Math.max(0, L.width - this.view.w), center - this.view.w * 0.5));
    }
    if (this.killCamT > 0) {
      targetCam = Math.max(
        0,
        Math.min(Math.max(0, L.width - this.view.w), this.killCamX - this.view.w * 0.5)
      );
      this.cam += (targetCam - this.cam) * Math.min(1, dt * 16);
      const kcZoom = this.killCamKind === 'boss' ? 1.3 : 1.22;
      this.camZoom += (kcZoom - this.camZoom) * Math.min(1, dt * 14);
    } else {
      this.cam += (targetCam - this.cam) * Math.min(1, dt * 6);
      const phoneZoom = this.height <= 500 ? 1.08 : 1;
      const targetZoom = this.zoomOut ? 0.72 : p.airTimeT > 0 ? phoneZoom + 0.045 : L.bossLevel && L.boss?.alive ? phoneZoom + 0.02 : phoneZoom;
      this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 4.2);
    }

    // Particles & floaters
    const density = this.save.graphics.particleDensity;
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.drag) {
        const damp = Math.max(0, 1 - pt.drag * dt);
        pt.vx *= damp;
        pt.vy *= damp;
      }
      if (pt.gravity) pt.vy += pt.gravity * dt;
      if (pt.rot !== undefined && pt.rotV !== undefined) pt.rot += pt.rotV * dt;
      pt.life -= dt;
      if (pt.shape === 'shell' || pt.shape === 'droplet' || pt.shape === 'streak' || pt.shape === 'debris') {
        for (const pl of L.platforms) {
          if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
          if (pt.vy > 0 && pt.x >= pl.x && pt.x <= pl.x + pl.w && pt.y >= pl.y && pt.y <= pl.y + 18) {
            if (pt.shape === 'shell') {
              pt.y = pl.y;
              if (Math.abs(pt.vy) > 95) audio.shellBounce();
              pt.vy *= -0.34;
              pt.vx *= 0.54;
            } else if (pt.shape === 'debris') {
              pt.y = pl.y - 2;
              pt.vy *= -0.36;
              pt.vx *= 0.62;
              if (pt.rotV !== undefined) pt.rotV *= 0.58;
            } else if (pt.shape === 'streak') {
              pt.y = pl.y;
              pt.vy *= -0.46;
              pt.vx *= 0.72;
            } else if (pt.shape === 'droplet') {
              if (density !== 'low') {
                pt.shape = 'decal';
                pt.y = pl.y + 1;
                pt.vx = 0;
                pt.vy = 0;
                pt.gravity = 0;
                pt.drag = 0;
                pt.size = Math.min(11, Math.max(4.5, pt.size * 2.15));
                const decalLife = 2.8 + Math.random() * 1.7;
                pt.life = decalLife;
                pt.max = decalLife;
              } else {
                pt.life = 0;
              }
            }
            break;
          }
        }
      }
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    // Update tumbling knockback ragdolls
    for (const rg of this.ragdolls) {
      rg.life -= dt;
      rg.vy = Math.min(820, rg.vy + GRAVITY * dt);
      rg.x += rg.vx * dt;
      rg.y += rg.vy * dt;
      rg.rot += rg.rotV * dt;
      for (const pl of L.platforms) {
        if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
        if (rg.vy > 0 && rg.x + rg.w > pl.x && rg.x < pl.x + pl.w && rg.y + rg.h >= pl.y && rg.y + rg.h <= pl.y + 22) {
          rg.y = pl.y - rg.h;
          rg.vy *= -0.38;
          rg.vx *= 0.68;
          rg.rotV *= 0.62;
        }
      }
    }
    this.ragdolls = this.ragdolls.filter((rg) => rg.life > 0);
    for (const f of this.floaters) {
      f.y -= 38 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    // Update tactical smoke zones
    for (const sz of this.smokeZones) sz.life -= dt;
    this.smokeZones = this.smokeZones.filter((sz) => sz.life > 0);
    // Decay style rank & cooldowns
    this.gadgetCd = Math.max(0, this.gadgetCd - dt);
    this.grappleCd = Math.max(0, this.grappleCd - dt);
    if (this.styleScore > 0) {
      const decay = this.combo > 0 ? 12 : 34;
      this.styleScore = Math.max(0, this.styleScore - decay * dt);
    }
    // Update active grapple hook pull physics!
    if (this.grapple.active) {
      this.grapple.ttl -= dt;
      const gdx = this.grapple.anchorX - (p.x + p.w * 0.5);
      const gdy = this.grapple.anchorY - (p.y + 12);
      const gd = Math.hypot(gdx, gdy);
      if (gd < 26 || this.grapple.ttl <= 0) {
        this.grapple.active = false;
        // Preserve generous horizontal sling momentum + vertical vault hop
        p.vx = Math.sign(gdx || p.face) * Math.max(Math.abs(p.vx) * 0.78, 305);
        p.vy = Math.min(p.vy, -275);
      } else {
        p.vx = (gdx / gd) * 710;
        p.vy = (gdy / gd) * 710;
      }
    }
    // Update heavy turret cooling & dismount if moved away
    if (L.heavyTurrets) {
      for (const mt of L.heavyTurrets) {
        if (mt.overheatT > 0) mt.overheatT = Math.max(0, mt.overheatT - dt);
        else mt.heat = Math.max(0, mt.heat - dt * 0.35);
        if (mt.active) {
          mt.aimAngle = p.aimAngle;
          if (Math.hypot(p.x + p.w * 0.5 - (mt.x + mt.w * 0.5), p.y + p.h * 0.5 - (mt.y + mt.h * 0.5)) > 72) {
            mt.active = false;
            if (this.mountedTurret === mt) this.mountedTurret = null;
          }
        }
      }
    }
    // Update freed hostages running safely off-stage
    if (L.hostages) {
      for (const h of L.hostages) {
        if (!h.freed || h.gone) continue;
        if (h.cheerT && h.cheerT > 0) h.cheerT = Math.max(0, h.cheerT - dt);
        h.x += h.runVx * dt;
        if (h.x > L.width + 80 || h.x < -80) h.gone = true;
      }
    }
    // Update falling hanging cargo hazards!
    if (L.hangingHazards) {
      for (const hz of L.hangingHazards) {
        if (hz.flash && hz.flash > 0) hz.flash = Math.max(0, hz.flash - dt);
        if (!hz.falling || hz.broken) continue;
        hz.vy = Math.min(920, hz.vy + 1480 * dt);
        hz.y += hz.vy * dt;
        // Crush enemies beneath plummeting steel crate
        for (const e of L.enemies) {
          if (!e.alive) continue;
          if (hz.x < e.x + e.w && hz.x + hz.w > e.x && hz.y + hz.h > e.y && hz.y < e.y + e.h) {
            this.damageEnemy(e, 99, Math.sign(e.x - hz.x) * 260, 'CRUSHED!', true);
            this.addStyle(65, 'hazard');
          }
        }
        // Impact ground platform
        for (const pl of L.platforms) {
          if (pl.type === 'crumble' && pl.state === 'falling') continue;
          if (hz.x + hz.w > pl.x && hz.x < pl.x + pl.w && hz.y + hz.h >= pl.y && hz.y <= pl.y + 30) {
            hz.y = pl.y - hz.h;
            hz.falling = false;
            hz.fallen = true;
            hz.broken = true;
            this.shake = Math.max(this.shake, 11);
            audio.explosion();
            this.stampScorch(hz.x + hz.w * 0.5, pl.y, 58);
            this.spawnBurst(hz.x + hz.w * 0.5, pl.y, '#94a3b8', 18, 'circle', 290);
            this.explodeAt(hz.x + hz.w * 0.5, pl.y - 16, 122, 6.5);
            break;
          }
        }
      }
    }
    this.shake = Math.max(0, this.shake - dt * 36);
  }

  private isInVisibleView(wx: number, wy: number, padX = -8, padY = 18): boolean {
    const tl = this.screenToWorld(0, 0);
    const br = this.screenToWorld(this.width, this.height);
    return (
      wx >= tl.x - padX &&
      wx <= br.x + padX &&
      wy >= tl.y - padY &&
      wy <= br.y + padY
    );
  }

  private hasClearLOS(x1: number, y1: number, x2: number, y2: number, checkCoverProps = false): boolean {
    const L = this.level;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(2, Math.ceil(dist / 16));
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const sx = x1 + dx * f;
      const sy = y1 + dy * f;
      for (const pl of L.platforms) {
        if (pl.type === 'earth' && sx > pl.x && sx < pl.x + pl.w && sy > pl.y && sy < pl.y + pl.h) {
          return false;
        }
      }
      if (L.overheadBeams) {
        for (const beam of L.overheadBeams) {
          if (sx > beam.x && sx < beam.x + beam.w && sy > beam.y && sy < beam.y + beam.h) {
            return false;
          }
        }
      }
      if (L.gate && !L.gate.open && sx > L.gate.x && sx < L.gate.x + L.gate.w && sy > L.gate.y && sy < L.gate.y + L.gate.h) {
        return false;
      }
      if (L.props) {
        for (const pr of L.props) {
          if (checkCoverProps) {
            if (pr.isCover === false || pr.broken) continue;
            const cTop = pr.y - (pr.coverH ?? 46);
            if (sx > pr.x + 4 && sx < pr.x + pr.w - 4 && sy >= cTop && sy <= pr.y - 2) {
              return false;
            }
          } else {
            if (pr.kind !== 'bunker' && pr.kind !== 'train_engine' && pr.kind !== 'train_car') continue;
            if (sx > pr.x + 6 && sx < pr.x + pr.w - 6 && sy > pr.y - pr.h + 8 && sy < pr.y - 4) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }

  private computeAimAngleForTarget(ox: number, oy: number, tx: number, ty: number, tvx = 0, tvy = 0): number {
    const def = WEAPONS[this.player.activeWeapon];
    const dist = Math.hypot(tx - ox, ty - oy);
    const tFlight = Math.min(0.45, dist / Math.max(300, def.bulletSpeed));
    const leadX = tx + tvx * tFlight * 0.72;
    const leadY = ty + tvy * tFlight * 0.55;
    if (def.gravity && def.gravity > 0) {
      // Compensate ballistic arc upward so grenades drop right onto locked targets
      const dyArc = leadY - oy - 0.5 * def.gravity * tFlight * tFlight;
      return Math.atan2(dyArc, leadX - ox);
    }
    return Math.atan2(leadY - oy, leadX - ox);
  }

  private collectVisibleAimCandidates(ox: number, oy: number, maxRange: number) {
    const L = this.level;
    const list: Array<{
      key: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
      label: string;
      priorityBonus: number;
      threatening: boolean;
      dist: number;
    }> = [];

    const add = (
      key: string,
      tx: number,
      ty: number,
      vx: number,
      vy: number,
      label: string,
      priorityBonus: number,
      threatening = false
    ) => {
      const dist = Math.hypot(tx - ox, ty - oy);
      if (dist < 14 || dist > maxRange) return;
      if (!this.isInVisibleView(tx, ty, 6, 18)) return;
      if (!this.hasClearLOS(ox, oy, tx, ty, false)) return;
      list.push({ key, x: tx, y: ty, vx, vy, label, priorityBonus, threatening, dist });
    };

    for (const e of L.enemies) {
      if (!e.alive) continue;
      // Target Walker reactor dome weak spot, or upper chest/head on humanoids
      const ty = e.type === 'walker' ? e.y + e.h * 0.24 : e.y + e.h * 0.36;
      const vx = e.type === 'walker' || e.type === 'sniper' ? 0 : e.speed * e.dir * 0.6;
      const threatBonus =
        (e.windup > 0 ? 115 : 0) +
        (e.type === 'sniper' || e.type === 'walker' ? 42 : e.type === 'spitter' || e.type === 'flyer' ? 28 : 18);
      add(
        `enemy:${e.id}`,
        e.x + e.w * 0.5,
        ty,
        vx,
        e.type === 'jumper' ? e.vy * 0.45 : 0,
        e.windup > 0 ? `! ${e.type.toUpperCase()}` : e.type.toUpperCase(),
        threatBonus,
        e.windup > 0
      );
    }
    for (const t of L.turrets) {
      if (!t.alive) continue;
      add(
        `turret:${t.id}`,
        t.x,
        t.y - 16,
        0,
        0,
        t.windup > 0 ? '! TURRET' : 'TURRET',
        t.windup > 0 ? 115 : 38,
        t.windup > 0
      );
    }
    if (L.exitCore && L.exitCore.alive) {
      add('core', L.exitCore.x + L.exitCore.w * 0.5, L.exitCore.y + L.exitCore.h * 0.5, 0, 0, 'CORE', 45, true);
    }
    if (L.boss && L.boss.alive) {
      let anyPod = false;
      for (const pt of L.boss.parts || []) {
        if (!pt.alive) continue;
        anyPod = true;
        add(
          `boss_part:${pt.id}`,
          L.boss.x + pt.offsetX + pt.w * 0.5,
          L.boss.y + pt.offsetY + pt.h * 0.5,
          L.boss.vx * 0.6,
          0,
          'POD',
          55,
          true
        );
      }
      if (!anyPod) {
        add('boss', L.boss.x + L.boss.w * 0.5, L.boss.y + L.boss.h * 0.48, L.boss.vx * 0.6, 0, 'BOSS CORE', 55, true);
      } else {
        add('boss', L.boss.x + L.boss.w * 0.5, L.boss.y + L.boss.h * 0.48, L.boss.vx * 0.6, 0, 'BOSS', 16, false);
      }
    }
    for (let i = 0; i < L.capsules.length; i++) {
      const cap = L.capsules[i];
      if (!cap.active || cap.broken || cap.taken) continue;
      add(`cap:${i}`, cap.x, cap.y, cap.vx, 0, 'CAPSULE', 32, false);
    }
    for (let i = 0; i < L.barrels.length; i++) {
      const br = L.barrels[i];
      if (!br.alive) continue;
      const bx = br.x + br.w * 0.5;
      const by = br.y + br.h * 0.5;
      const enemyNearBarrel = L.enemies.some(
        (e) => e.alive && Math.hypot(e.x + e.w * 0.5 - bx, e.y + e.h * 0.5 - by) <= 135
      );
      add(
        `barrel:${i}`,
        bx,
        by,
        0,
        0,
        enemyNearBarrel ? 'TRAP!' : 'FUEL',
        enemyNearBarrel ? 75 : 4,
        enemyNearBarrel
      );
    }
    list.sort((a, b) => a.dist - b.dist);
    return list;
  }

  private getWeaponMaxRange(): number {
    const weaponRanges: Record<WeaponId, number> = {
      flamer: 240,
      shotgun: 440,
      spread: 560,
      smg: 580,
      pistol: 660,
      grenade: 680,
      rail: 820,
    };
    const zoomScale = this.zoomOut ? 1.18 : 1;
    return (weaponRanges[this.player.activeWeapon] ?? 620) * zoomScale;
  }

  private findSmartAimTarget(
    ox: number,
    oy: number,
    baseAngle: number,
    wideCone: boolean,
    isTouchAim: boolean
  ): { key: string; x: number; y: number; aimAngle: number; label: string; threatening: boolean } | null {
    const maxRange = this.getWeaponMaxRange();
    const maxCone = isTouchAim
      ? 0.42
      : wideCone
      ? 1.24
      : this.player.focusActive
      ? 1.05
      : 0.8;

    const candidates = this.collectVisibleAimCandidates(ox, oy, maxRange);
    if (candidates.length === 0) return null;

    let bestScore = Infinity;
    let best: (typeof candidates)[number] | null = null;

    for (const c of candidates) {
      const ang = Math.atan2(c.y - oy, c.x - ox);
      let diff = ang - baseAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const absDiff = Math.abs(diff);

      // Keep sticky lock slightly more forgiving so lock never drops unexpectedly mid-burst
      const isSticky = this.lockedTargetKey === c.key;
      const effectiveCone = isSticky ? maxCone + 0.18 : maxCone;
      if (absDiff > effectiveCone) continue;

      const stickyBonus = isSticky ? 95 : 0;
      const score = absDiff * 330 + c.dist * 0.28 - c.priorityBonus - stickyBonus;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (!best) return null;
    return {
      key: best.key,
      x: best.x,
      y: best.y,
      aimAngle: this.computeAimAngleForTarget(ox, oy, best.x, best.y, best.vx, best.vy),
      label: best.label,
      threatening: best.threatening,
    };
  }

  private updateEnemies(dt: number, oldPlayerBottom: number) {
    this.updatePressureWaves(dt);
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + (this.isCrouching() ? 32 : 22);
    const playerReloading = p.reloadT > 0;
    const cdStep = this.level.isSurvival
      ? dt * (1 + Math.min(0.45, this.survivalDiff * 0.16))
      : dt;
    const rangeTable: Record<string, { range: number; maxDy: number }> = {
      shambler: { range: 360, maxDy: 185 },
      sprinter: { range: 410, maxDy: 175 },
      spitter: { range: 415, maxDy: 230 },
      flyer: { range: 400, maxDy: 270 },
      brute: { range: 390, maxDy: 200 },
      spiker: { range: 330, maxDy: 165 },
      jumper: { range: 350, maxDy: 210 },
      shield: { range: 375, maxDy: 190 },
      sniper: { range: 540, maxDy: 300 },
      grenadier: { range: 470, maxDy: 290 },
      walker: { range: 450, maxDy: 280 },
    };

    // Deterministic Squad Coordinator: when the player settles into cover,
    // one trooper suppresses the cover while flankers swing behind it.
    const playerCampingCover = this.coverHoldTime > 0.7;
    const flankCandidates = this.level.enemies
      .filter(
        (en) =>
          en.alive &&
          (en.type === 'shambler' || en.type === 'shield' || en.type === 'sprinter' || en.type === 'brute') &&
          Math.abs(en.x - px) < 520 &&
          Math.abs(en.y - py) < 170
      )
      .sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
    const flankCount = this.coverHoldTime > 2.4 ? 2 : playerCampingCover ? 1 : 0;
    const flankerIds = new Set(flankCandidates.slice(0, flankCount).map((en) => en.id));
    const suppressor =
      this.coverHoldTime > 0.45
        ? flankCandidates.find((en) => !flankerIds.has(en.id) && en.type !== 'sprinter')
        : undefined;

    for (const e of this.level.enemies) {
      if (!e.alive) {
        this.enemyAi.delete(e.id);
        continue;
      }
      e.flash = Math.max(0, e.flash - dt);
      if (e.crouchT && e.crouchT > 0) e.crouchT = Math.max(0, e.crouchT - dt);
      if (e.alertT && e.alertT > 0) e.alertT = Math.max(0, e.alertT - dt);
      if (e.flankCallT && e.flankCallT > 0) e.flankCallT = Math.max(0, e.flankCallT - dt);
      const prevRole = e.squadRole;
      if (flankerIds.has(e.id)) {
        e.squadRole = 'flank';
        if (prevRole !== 'flank') e.flankCallT = 1.65;
      } else if (
        e.type === 'grenadier' ||
        e.type === 'sniper' ||
        e.type === 'walker' ||
        (suppressor !== undefined && e.id === suppressor.id)
      ) {
        e.squadRole = 'suppress';
      } else {
        e.squadRole = 'hold';
      }
      const isSuppressed = (e.suppressedT || 0) > 0;
      if (isSuppressed) {
        e.suppressedT = Math.max(0, (e.suppressedT || 0) - dt);
        if (e.attackCd > 0) e.attackCd += dt * 0.48;
        if (e.windup > 0 && e.type !== 'sprinter') e.windup = Math.min(1.25, e.windup + dt * 0.48);
        if (e.type === 'shambler' || e.type === 'spitter' || e.type === 'sniper' || e.type === 'shield') {
          e.crouchT = Math.max(e.crouchT || 0, 0.16);
        }
      }
      if (e.windup <= 0 && e.attackCd > 0 && cdStep > dt && !isSuppressed) {
        e.attackCd -= cdStep - dt;
      }
      // Bowling-pin chain knockback when a kicked enemy rockets into another enemy or barrel!
      if (Math.abs(e.knockVx) > 290) {
        for (const other of this.level.enemies) {
          if (!other.alive || other.id === e.id) continue;
          if (Math.abs(other.x - e.x) < 28 && Math.abs(other.y - e.y) < 34) {
            other.knockVx = Math.sign(e.knockVx) * 320;
            this.damageEnemy(other, 1.5, e.knockVx * 0.65, 'STRIKE!', true);
            e.knockVx *= 0.45;
            break;
          }
        }
        for (const br of this.level.barrels) {
          if (!br.alive || br.fuse > 0) continue;
          if (Math.abs(br.x - e.x) < 30 && Math.abs(br.y - e.y) < 36) {
            br.fuse = 0.08;
            e.knockVx *= 0.3;
          }
        }
      }
      e.knockVx *= Math.pow(0.05, dt);
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.hp -= 1.2 * dt;
        if (e.hp <= 0) {
          this.damageEnemy(e, 0.1, 0, 'TOASTED!');
          continue;
        }
      }

      const ex = e.x + e.w / 2;
      const ey = e.y + e.h * 0.4;
      const dx = px - ex;
      const dy = py - ey;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const dist = Math.hypot(dx, dy);
      const spec = rangeTable[e.type] ?? { range: 370, maxDy: 195 };
      const onScreen = this.isInVisibleView(ex, ey, -8, 14);
      const inRange = onScreen && dist <= spec.range && absDy <= spec.maxDy;
      const smokeHidden = this.isInSmokeZone(px, py) || this.isInSmokeZone(ex, ey);
      const hasLOS =
        inRange &&
        (!p.hidden || dist < 110) &&
        (!smokeHidden || dist < 85) &&
        (e.type === 'grenadier' || this.hasClearLOS(ex, ey, px, py, true));
      const suppressingPlayerCover =
        e.squadRole === 'suppress' &&
        (e.type === 'shambler' || e.type === 'shield') &&
        p.inCover &&
        inRange &&
        absDx > 150 &&
        this.hasClearLOS(ex, ey, px, py, false);
      const canSeePlayer = inRange && (hasLOS || suppressingPlayerCover);
      // Squad Alert Comms: sighting the player notifies nearby squadmates deterministically
      if (canSeePlayer && (e.alertT || 0) <= 0.1) {
        e.alertT = 1.4;
        for (const mate of this.level.enemies) {
          if (!mate.alive || mate.id === e.id) continue;
          if (Math.hypot(mate.x - e.x, mate.y - e.y) <= 320) {
            mate.alertT = Math.max(mate.alertT || 0, 1.4);
            if (mate.windup <= 0 && mate.type !== 'sniper') {
              mate.dir = Math.sign(px - (mate.x + mate.w * 0.5) || mate.dir);
            }
          }
        }
      }
      const isAlerted = (e.alertT || 0) > 0 || canSeePlayer;
      const reloadAggroBoost = (playerReloading && canSeePlayer ? 1.32 : 1) * (isSuppressed ? 0.5 : 1);
      // Never randomly turn away while alerted or engaged — hold clean tactical facing!
      if (isAlerted && e.windup <= 0 && absDx > 24 && Math.abs(dy) < 220) {
        e.dir = Math.sign(dx || e.dir);
      } else if (this.level.isSurvival && e.type !== 'sniper' && !canSeePlayer && absDx > 210 && e.windup <= 0) {
        e.dir = Math.sign(dx || e.dir);
      }

      // --- Squad AI overlay: cover / peek / pinned / flank ------------------
      // Ground shooters cycle duck-behind-cover -> peek-and-fire with
      // id-staggered timing so a squad never pops up in sync. Player fire
      // toward them pins half the squad (suppression), a player reload
      // shortens their duck, and flankers run to a waypoint behind the
      // player's cover instead of charging straight at it.
      let ai = this.enemyAi.get(e.id);
      if (!ai) {
        ai = {
          mode: 'advance',
          t: 0,
          baseSpeed: e.speed,
          targetX: null,
          coverKey: null,
          flankSide: 1,
          flankDoneUntil: 0,
          ducking: false,
        };
        this.enemyAi.set(e.id, ai);
      }
      const prevAiMode = ai.mode;
      const stagger = (e.id % 4) * 0.17;
      const coverUsers =
        e.type === 'shambler' || e.type === 'shield' || e.type === 'sniper' ||
        e.type === 'spitter' || e.type === 'brute';
      const playerFiringAt =
        this.isShootHeld() &&
        Math.sign(ex - px) === (Math.cos(p.aimAngle) >= 0 ? 1 : -1) &&
        absDy < 130 &&
        absDx < 460;
      ai.t -= dt;

      const findCoverProp = () => {
        if (!this.level.props) return null;
        let best: (typeof this.level.props)[number] | null = null;
        let bestScore = Number.POSITIVE_INFINITY;
        for (const pr of this.level.props) {
          if (pr.isCover === false || pr.broken) continue;
          if (Math.abs(pr.y - (e.y + e.h)) > 26) continue;
          const propCx = pr.x + pr.w / 2;
          const distToProp = Math.abs(propCx - ex);
          if (distToProp > 300) continue;
          const between = (propCx - ex) * (px - propCx) > 0;
          const users = [...this.enemyAi.values()].filter(
            (other) => other !== ai && other.coverKey === pr.x
          ).length;
          if (users >= 2) continue;
          const score = distToProp + (between ? 0 : 110);
          if (score < bestScore) {
            bestScore = score;
            best = pr;
          }
        }
        return best;
      };
      const claimedProp =
        ai.coverKey !== null
          ? this.level.props?.find((pr) => pr.x === ai.coverKey && !pr.broken) ?? null
          : null;
      if (ai.coverKey !== null && !claimedProp && (ai.mode === 'cover' || ai.mode === 'peek')) {
        ai.mode = 'advance'; // cover shot out from under them: fall back to advancing
        ai.coverKey = null;
        ai.targetX = null;
      }

      if (isSuppressed && coverUsers) {
        ai.mode = 'pinned';
        ai.t = Math.max(ai.t, 0.3);
      } else if (ai.mode === 'pinned') {
        ai.mode = ai.coverKey !== null ? 'peek' : 'advance';
        ai.t = 0.85 + stagger * 0.5;
        if (ai.mode === 'peek') e.attackCd = Math.min(e.attackCd, 0.08);
      } else if (e.squadRole === 'flank' && this.elapsed >= ai.flankDoneUntil) {
        if (prevAiMode !== 'flank') {
          const flankIndex = [...flankerIds].indexOf(e.id);
          ai.flankSide = flankIndex <= 0 ? -p.face : p.face;
          ai.coverKey = null;
          this.spawnFloat(ex, e.y - 26, 'FLANKING!', '#fbbf24', 0.95);
        }
        ai.mode = 'flank';
        ai.targetX = px + ai.flankSide * 165;
        const arrived =
          Math.abs(ex - ai.targetX) < 38 ||
          (Math.sign(ex - px) === ai.flankSide && absDx < 185);
        if (arrived) {
          ai.flankDoneUntil = this.elapsed + 4.5;
          ai.mode = 'peek';
          ai.t = 1.0;
          ai.targetX = null;
          e.attackCd = Math.min(e.attackCd, 0.1);
        }
      } else if (ai.mode === 'flank') {
        ai.mode = 'advance'; // player left cover: flank called off
        ai.targetX = null;
      }

      if (ai.mode === 'advance' && coverUsers && e.squadRole !== 'suppress' && isAlerted && absDx > 170 && absDx < 540) {
        const prop = findCoverProp();
        if (prop) {
          ai.mode = 'cover';
          ai.ducking = false;
          ai.t = 2.4;
          ai.coverKey = prop.x;
        }
      }
      if ((ai.mode === 'cover' || ai.mode === 'peek') && claimedProp) {
        const propCx = claimedProp.x + claimedProp.w / 2;
        const farSideX = px < propCx ? claimedProp.x + claimedProp.w + 4 : claimedProp.x - e.w - 4;
        const peekX = px < propCx ? claimedProp.x - e.w * 0.3 : claimedProp.x + claimedProp.w - e.w * 0.7;
        if (ai.mode === 'cover') {
          ai.targetX = farSideX;
          if (!ai.ducking && (Math.abs(e.x - farSideX) < 16 || ai.t <= 0)) {
            ai.ducking = true;
            ai.t = 0.8 + stagger;
          }
          if (ai.ducking) {
            e.crouchT = Math.max(e.crouchT || 0, 0.18);
            if (e.windup <= 0) e.attackCd = Math.max(e.attackCd, 0.14);
            if (playerReloading) ai.t = Math.min(ai.t, 0.22); // pop out on the reload
            if (ai.t <= 0) {
              ai.mode = 'peek';
              ai.t = 0.95 + stagger * 0.5;
              e.crouchT = 0;
              e.attackCd = Math.min(e.attackCd, 0.06);
            }
          }
        } else {
          ai.targetX = peekX;
          if (playerFiringAt) ai.t = Math.min(ai.t, 0.34); // duck back under fire
          if (ai.t <= 0) {
            ai.mode = 'cover';
            ai.ducking = true;
            ai.t = 0.85 + stagger;
          }
        }
      }
      if (ai.mode === 'pinned') {
        e.crouchT = Math.max(e.crouchT || 0, 0.18);
        ai.targetX = null;
      }
      if (ai.mode === 'peek' && !claimedProp && ai.t <= 0) {
        ai.mode = 'advance'; // post-flank engage window over
        ai.targetX = null;
      }
      // Suppression without cover: sustained player fire delays half the
      // squad's return fire (the other half keeps shooting, by id parity).
      if (
        ai.mode === 'advance' && playerFiringAt && e.windup <= 0 && coverUsers && e.id % 2 === 0
      ) {
        e.crouchT = Math.max(e.crouchT || 0, 0.2);
        e.attackCd += dt * 0.55;
      }

      // Flank/cover targets may sit outside the authored patrol: widen the
      // patrol to the platform the enemy is actually standing on.
      if (ai.mode === 'flank' || ai.mode === 'cover' || ai.mode === 'peek') {
        const floor = this.level.platforms.find(
          (pl) =>
            (pl.type === 'earth' || pl.type === 'stone') &&
            ex > pl.x && ex < pl.x + pl.w &&
            Math.abs(pl.y - (e.y + e.h)) < 30
        );
        if (floor) {
          e.left = Math.min(e.left, floor.x + 8);
          e.right = Math.max(e.right, floor.x + floor.w - 8);
        }
      }
      const aiTargetActive = ai.targetX !== null && ai.mode !== 'advance' && ai.mode !== 'pinned';
      const aiMoveDir =
        aiTargetActive && Math.abs(ai.targetX! + e.w / 2 - ex) > 10
          ? Math.sign(ai.targetX! + e.w / 2 - ex)
          : 0;
      const aiSpeedMult =
        ai.mode === 'flank' ? 1.42 :
        ai.mode === 'pinned' ? 0.2 :
        ai.mode === 'cover' && !ai.ducking ? 1.22 :
        ai.mode === 'peek' ? 0.6 : 1;
      e.speed = ai.baseSpeed * aiSpeedMult;
      if (e.type === 'sprinter' && ai.mode === 'flank' && aiMoveDir !== 0) e.dir = aiMoveDir;
      // Snipers (speed 0) step between duck and peek spots directly.
      if (e.type === 'sniper' && aiTargetActive && aiMoveDir !== 0) {
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x + aiMoveDir * 58 * dt));
      }

      if (e.type === 'flyer') {
        if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        e.attackCd -= dt;
        if (e.windup > 0) {
          if (!canSeePlayer) {
            e.windup = 0;
            e.attackCd = Math.max(e.attackCd, 0.5);
          } else {
            e.windup -= dt;
            if (e.windup <= 0) {
              const ang = Math.atan2(dy, dx);
              this.bullets.push({
                x: ex,
                y: ey,
                prevX: ex,
                prevY: ey,
                vx: Math.cos(ang) * 390,
                vy: Math.sin(ang) * 390,
                damage: 1,
                life: 1.05,
                maxLife: 1.05,
                color: '#c084fc',
                glow: '#f3e8ff',
                size: 6.5,
                hostile: true,
              });
              e.attackCd = 2.15;
            }
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 0.38;
        } else if (!canSeePlayer) {
          e.attackCd = Math.max(e.attackCd, 0.45);
        }
        e.x += (e.speed * e.dir * reloadAggroBoost + e.knockVx) * dt;
        e.y = e.baseY + Math.sin(this.elapsed * 3.2 + e.phase) * 30;
        if (e.x <= e.left) e.dir = 1;
        if (e.x + e.w >= e.right) e.dir = -1;
      } else if (e.type === 'jumper') {
        e.vy = Math.min(900, e.vy + GRAVITY * dt);
        e.y += e.vy * dt;
        e.x += (e.speed * 0.78 * e.dir * reloadAggroBoost + e.knockVx) * dt;
        if (e.y >= e.baseY) {
          e.y = e.baseY;
          e.vy = p.y < e.y - 60 && canSeePlayer ? -660 : -560;
          if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        }
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
      } else if (e.type === 'spitter') {
        if (canSeePlayer) e.dir = Math.sign(dx || 1);
        if (canSeePlayer && absDx < 155) {
          e.x -= e.dir * e.speed * 1.15 * dt;
        } else if (canSeePlayer && absDx > 290 && !(e.crouchT && e.crouchT > 0)) {
          e.x += e.dir * e.speed * 0.65 * dt;
        }
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
        e.attackCd -= dt;
        if (e.windup > 0) {
          if (!canSeePlayer) {
            e.windup = 0;
            e.attackCd = Math.max(e.attackCd, 0.5);
          } else {
            e.windup -= dt;
            if (e.windup <= 0) {
              this.bullets.push({
                x: ex,
                y: e.y + 12,
                prevX: ex,
                prevY: e.y + 12,
                vx: e.dir * Math.min(390, Math.max(210, absDx * 0.82)),
                vy: -270,
                damage: 1,
                life: 1.55,
                maxLife: 1.55,
                color: '#84cc16',
                glow: '#bef264',
                size: 8.5,
                hostile: true,
                gravity: 520,
              });
              e.attackCd = 2.45;
            }
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 0.44;
        } else if (!canSeePlayer) {
          e.attackCd = Math.max(e.attackCd, 0.45);
        }
      } else if (e.type === 'sprinter') {
        if (ai.mode === 'flank') e.attackCd = Math.max(e.attackCd, 0.3);
        if (canSeePlayer && e.attackCd <= 0 && ai.mode !== 'flank') {
          e.dir = Math.sign(dx || 1);
          e.windup = 0.24;
          e.attackCd = 1.75;
        }
        e.attackCd = Math.max(0, e.attackCd - dt);
        if (e.windup > 0) {
          e.windup -= dt;
        } else {
          const boost = (e.attackCd > 0.75 ? 1.85 : 1) * reloadAggroBoost;
          e.x += (e.speed * boost * e.dir + e.knockVx) * dt;
        }
        if (e.x <= e.left) { e.x = e.left; e.dir = 1; }
        if (e.x + e.w >= e.right) { e.x = e.right - e.w; e.dir = -1; }
      } else if (e.type === 'sniper') {
        if (canSeePlayer) e.dir = Math.sign(dx || 1);
        if (canSeePlayer && absDx < 165) {
          e.x -= e.dir * 68 * dt;
          e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
        }
        e.attackCd -= dt;
        if (e.windup > 0) {
          if (!canSeePlayer) {
            e.windup = 0;
            e.attackCd = Math.max(e.attackCd, 0.65);
          } else {
            e.windup -= dt;
            if (e.windup <= 0) {
              const ang = Math.atan2(py - (e.y + 14), px - ex);
              this.bullets.push({
                x: ex + Math.cos(ang) * 18,
                y: e.y + 14 + Math.sin(ang) * 18,
                prevX: ex,
                prevY: e.y + 14,
                vx: Math.cos(ang) * 760,
                vy: Math.sin(ang) * 760,
                damage: 1,
                life: 0.74,
                maxLife: 0.74,
                color: '#ff3b30',
                glow: '#fef08a',
                size: 7,
                hostile: true,
              });
              audio.shoot('rail');
              e.attackCd = 2.55;
            }
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 1.02;
        } else if (!canSeePlayer) {
          e.attackCd = Math.max(e.attackCd, 0.55);
        }
      } else if (e.type === 'walker') {
        if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        if (canSeePlayer && absDx > 160) {
          e.x += (e.speed * e.dir + e.knockVx) * dt;
        } else {
          e.x += e.knockVx * dt;
        }
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
        e.attackCd -= dt;
        if (e.windup > 0) {
          if (!canSeePlayer) {
            e.windup = 0;
            e.attackCd = Math.max(e.attackCd, 0.55);
          } else {
            e.windup -= dt;
            if (e.windup <= 0) {
              this.bullets.push({
                x: ex,
                y: e.y + 8,
                prevX: ex,
                prevY: e.y + 8,
                vx: e.dir * Math.min(410, Math.max(170, absDx * 0.78)),
                vy: -430,
                damage: 1,
                life: 1.85,
                maxLife: 1.85,
                color: '#f97316',
                glow: '#fde047',
                size: 9.5,
                hostile: true,
                gravity: 620,
                explosive: 64,
              });
              audio.shoot('grenade');
              e.attackCd = 2.75;
            }
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 0.62;
        } else if (!canSeePlayer) {
          e.attackCd = Math.max(e.attackCd, 0.5);
        }
      } else if (e.type === 'shield') {
        if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        if (aiTargetActive) {
          e.x += (e.speed * 1.18 * aiMoveDir + e.knockVx) * dt;
        } else if (canSeePlayer && absDx > 72) {
          e.x += (e.speed * 1.18 * reloadAggroBoost * e.dir + e.knockVx) * dt;
        } else {
          e.x += (e.speed * e.dir + e.knockVx) * dt;
        }
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
        e.attackCd -= dt;
        if (e.windup > 0) {
          if (!canSeePlayer) {
            e.windup = 0;
            e.attackCd = Math.max(e.attackCd, 0.5);
          } else {
            e.windup -= dt;
            if (e.windup <= 0) {
              const ang = Math.atan2(py - (e.y + 18), px - ex);
              this.bullets.push({
                x: ex + e.dir * 16,
                y: e.y + 18,
                prevX: ex,
                prevY: e.y + 18,
                vx: Math.cos(ang) * 470,
                vy: Math.sin(ang) * 470,
                damage: 1,
                life: 0.82,
                maxLife: 0.82,
                color: '#fb7185',
                glow: '#fef08a',
                size: 6,
                hostile: true,
              });
              audio.shoot('pistol');
              // Suppressor keeps a tighter covering rhythm while flankers move.
              e.attackCd = e.squadRole === 'suppress' ? 1.45 : 2.1;
            }
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 0.36;
        } else if (!canSeePlayer) {
          e.attackCd = Math.max(e.attackCd, 0.45);
        }
      } else if (e.type === 'grenadier') {
        // Anti-cover Grenadier: lobs glowing arc mortar shells behind your cover!
        if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        if (canSeePlayer && absDx > 290) {
          e.x += (e.speed * e.dir * reloadAggroBoost + e.knockVx) * dt;
        } else {
          e.x += e.knockVx * dt;
        }
        e.x = Math.max(e.left, Math.min(e.right - e.w, e.x));
        e.attackCd -= dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            const lobVx = Math.sign(dx || e.dir) * Math.min(390, Math.max(150, absDx * 0.72));
            this.bullets.push({
              x: ex,
              y: e.y + 8,
              prevX: ex,
              prevY: e.y + 8,
              vx: lobVx,
              vy: -475,
              damage: 1,
              life: 2.1,
              maxLife: 2.1,
              color: '#f97316',
              glow: '#fef08a',
              size: 8.5,
              hostile: true,
              gravity: 610,
              explosive: 66,
              isMortar: true,
            });
            audio.shoot('grenade');
            // Faster flush cadence when player camps behind cover
            e.attackCd = playerCampingCover ? 2.1 : 2.95;
          }
        } else if (canSeePlayer && e.attackCd <= 0) {
          e.windup = 0.72;
        }
      } else {
        // Strategic Ground Trooper / Brute / Spiker: only fires after visible windup inside screen + LOS
        if (canSeePlayer) e.dir = Math.sign(dx || e.dir);
        if (e.type === 'shambler' || e.type === 'brute') {
          e.attackCd -= dt;
          if (e.windup > 0) {
            if (!canSeePlayer || absDx <= 95) {
              e.windup = 0;
              e.attackCd = Math.max(e.attackCd, 0.5);
            } else {
              e.windup -= dt;
              if (e.windup <= 0) {
                const ang = Math.atan2(py - (e.y + 16), px - ex);
                const spd = e.type === 'brute' ? 490 : 440;
                this.bullets.push({
                  x: ex + e.dir * 14,
                  y: e.y + 16,
                  prevX: ex,
                  prevY: e.y + 16,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  damage: 1,
                  life: e.type === 'brute' ? 0.82 : 0.84,
                  maxLife: e.type === 'brute' ? 0.82 : 0.84,
                  color: '#f97316',
                  glow: '#fef08a',
                  size: e.type === 'brute' ? 7 : 5.5,
                  hostile: true,
                });
                audio.shoot('pistol');
                e.attackCd =
                  e.squadRole === 'suppress' ? 1.35 : e.type === 'brute' ? 1.85 : 2.15;
              }
            }
          } else if (canSeePlayer && absDx > 105 && e.attackCd <= 0) {
            e.windup = e.type === 'brute' ? 0.44 : 0.36;
          } else if (!canSeePlayer) {
            e.attackCd = Math.max(e.attackCd, 0.45);
          }
        }
        const isFlanker = ai.mode === 'flank';
        const holdRange = isFlanker ? 56 : e.type === 'brute' ? 140 : 195;
        const duckPause = e.windup > 0 ? 0.15 : e.crouchT && e.crouchT > 0 ? 0.32 : 1;
        if (aiTargetActive) {
          // Seek cover / step to peek spot / run the flank waypoint.
          e.x += (e.speed * aiMoveDir * duckPause + e.knockVx) * dt;
        } else if (isAlerted && absDx <= holdRange && !isFlanker) {
          // Hold firing line instead of randomly wandering past the player
          e.x += e.knockVx * dt;
        } else {
          e.x += (e.speed * e.dir * reloadAggroBoost * duckPause + e.knockVx) * dt;
        }
        if (e.x <= e.left) { e.x = e.left; if (!isAlerted) e.dir = 1; }
        if (e.x + e.w >= e.right) { e.x = e.right - e.w; if (!isAlerted) e.dir = -1; }
      }

      // Fall cleanly if ground enemy walks over a collapsed bridge/crumble tile
      if (e.type !== 'flyer' && e.type !== 'jumper') {
        const ecx = e.x + e.w / 2;
        const onFallen = this.level.platforms.some(
          (pl) =>
            (pl.type === 'crumble' || pl.type === 'bridge') &&
            pl.state === 'falling' &&
            ecx > pl.x &&
            ecx < pl.x + pl.w &&
            Math.abs(e.y + e.h - pl.baseY) < 16
        );
        if (onFallen || e.vy > 0) {
          e.vy = Math.min(820, e.vy + GRAVITY * dt);
          e.y += e.vy * dt;
          if (e.y > 780) {
            e.alive = false;
            continue;
          }
        }
      }

      // Collision with player — Stomp & crouch hurtbox
      const playerCrouching = this.isCrouching();
      const pHitBox = playerCrouching
        ? { x: p.x, y: p.y + 18, w: p.w, h: p.h - 18 }
        : p;
      if (this.rectsOverlap(pHitBox, e)) {
        const isStomp = p.vy > 60 && oldPlayerBottom <= e.y + 20;
        if (isStomp && e.type !== 'spiker') {
          p.vy = this.jumpHeld ? -580 : -470;
          p.jumps = 1;
          p.airTimeT = 1.8;
          this.slowmo = Math.max(this.slowmo, 0.34);
          this.stomps++;
          this.save = { ...this.save, totalStomps: this.save.totalStomps + 1 };
          audio.stomp();
          this.scavengeAmmo('STOMP');
          if (e.shielded) {
            e.shielded = false;
            this.damageEnemy(e, 2, 0, 'CRUSH!');
            this.spawnFloat(e.x + e.w / 2, e.y - 24, 'SHIELD BROKEN!', '#38bdf8', 1.15);
          } else {
            this.damageEnemy(e, 99, 0, 'STOMP!');
          }
          const critLabel = this.level.mutator.id === 'headhunter' ? 'AIR CRIT ×2.0' : 'AIR CRIT ×1.5';
          this.spawnFloat(p.x + 16, p.y - 16, critLabel, '#ffe066', 0.92);
        } else {
          this.hurtPlayer(e.x + e.w / 2);
        }
      }
    }
  }

  // Deterministic per-archetype, per-phase pattern rotations. The sequence is
  // announced on phase change and every move opens with a locked-direction
  // tell, so fights are learned rather than reacted to blindly.
  private bossPatternSequence(
    archetype: 'ironjaw' | 'matriarch' | 'dreadwarden',
    phase: number
  ): string[] {
    const table: Record<string, string[][]> = {
      ironjaw: [
        ['charge', 'volley', 'leap'],
        ['volley', 'charge', 'leap', 'charge'],
        ['charge', 'leap', 'volley', 'leap'],
      ],
      dreadwarden: [
        ['volley', 'charge', 'leap'],
        ['charge', 'volley', 'leap', 'volley'],
        ['charge', 'summon', 'leap', 'volley'],
      ],
      matriarch: [
        ['fan', 'summon', 'fan'],
        ['fan', 'swoop', 'summon'],
        ['swoop', 'fan', 'summon', 'fan'],
      ],
    };
    return table[archetype][Math.max(0, Math.min(2, phase - 1))];
  }

  private updateBoss(dt: number, oldPlayerBottom: number) {
    const b = this.level.boss;
    const p = this.player;
    if (!b || !b.alive) return;
    const isMatriarch = b.archetype === 'matriarch';
    const moveLabels: Record<string, string> = {
      charge: 'CHARGE',
      volley: 'VOLLEY',
      leap: 'SLAM',
      summon: 'SUMMON',
      fan: 'FAN',
      swoop: 'SWOOP',
    };

    b.flash = Math.max(0, b.flash - dt);
    if (b.phaseFlashT && b.phaseFlashT > 0) b.phaseFlashT = Math.max(0, b.phaseFlashT - dt);
    if (b.slamWarnT && b.slamWarnT > 0) b.slamWarnT = Math.max(0, b.slamWarnT - dt);
    this.bossRecoveryT = Math.max(0, this.bossRecoveryT - dt);
    b.timer -= dt;
    if (b.burnT > 0) {
      b.burnT -= dt;
      this.damageBoss(1.1 * dt);
      if (!b.alive) return;
    }

    const hpRatio = b.hp / b.maxHp;
    // Emit smoke/spark damage plumes on damaged boss chassis
    if (hpRatio < 0.68 && this.save.graphics.particleDensity !== 'low' && Math.random() < dt * 8) {
      this.particles.push({
        x: b.x + b.w * (0.25 + Math.random() * 0.5),
        y: b.y + b.h * (0.2 + Math.random() * 0.45),
        vx: (Math.random() - 0.5) * 40,
        vy: -55 - Math.random() * 40,
        life: 0.45,
        max: 0.45,
        size: 6 + Math.random() * 6,
        color: Math.random() < 0.3 ? '#facc15' : 'rgba(71, 85, 105, 0.7)',
        gravity: -25,
        shape: 'circle',
      });
    }
    const newPhase = hpRatio <= 0.35 ? 3 : hpRatio <= 0.68 ? 2 : 1;
    if (newPhase > b.phase) {
      b.phase = newPhase;
      b.phaseFlashT = 0.85;
      this.speedLineT = Math.max(this.speedLineT, 0.65);
      audio.bossRoar();
      this.slowmo = 0.5;
      this.shake = 14;
      // Fair reset: roar clears boss bullets, pattern restarts at the new
      // phase's first move, and the rotation is announced in the toast.
      this.bullets = this.bullets.filter((bl) => !bl.fromBoss);
      b.state = 'stalk';
      b.vx = 0;
      b.timer = 1.05;
      this.bossPatternStep = 0;
      this.bossRecoveryT = 0;
      this.bossPendingLeapT = 0;
      this.bossVolleyLeft = 0;
      b.slamWarnT = 0;
      for (const pt of b.parts || []) pt.cooldown = Math.max(pt.cooldown, 1.2);
      this.spawnStarburst(b.x + b.w * 0.5, b.y + b.h * 0.5, 58, '#fb923c', '#ffffff', 10);
      this.spawnDebris(b.x + b.w * 0.5, b.y + b.h * 0.5, 10, 'metal', 340);
      this.particles.push({
        x: b.x + b.w * 0.5,
        y: b.y + b.h * 0.5,
        vx: 0,
        vy: 0,
        life: 0.4,
        max: 0.4,
        size: 140,
        color: '#fb923c',
        shape: 'ring',
      });
      const seq = this.bossPatternSequence(b.archetype, newPhase)
        .map((m) => moveLabels[m])
        .join(' → ');
      this.spawnFloat(b.x + b.w / 2, b.y - 30, `PHASE ${newPhase}!`, '#facc15', 1.3);
      this.showToast(`${b.name} · PHASE ${newPhase} · ${seq}`, 2600);
    }

    const pcx = p.x + 16;
    const bcx = b.x + b.w / 2;
    // Facing only tracks the player while stalking; tells lock direction so
    // crossing under the boss never flips a charge/volley mid-windup.
    if (b.state === 'stalk' && this.bossPendingLeapT <= 0) {
      b.dir = pcx < bcx ? -1 : 1;
    } else if (b.state === 'windup_charge' || b.state === 'charge' || b.state === 'windup_spit') {
      b.dir = this.bossLockDir;
    }

    // Weapon pods hold fire during tells, volleys and recovery so the main
    // pattern stays readable instead of dissolving into bullet soup.
    const podsHold =
      b.state === 'windup_charge' ||
      b.state === 'windup_spit' ||
      b.state === 'spit' ||
      b.state === 'summon' ||
      this.bossRecoveryT > 0 ||
      this.bossPendingLeapT > 0 ||
      (b.phaseFlashT || 0) > 0;
    if (b.parts) {
      for (const pt of b.parts) {
        if (!pt.alive) continue;
        pt.flash = Math.max(0, pt.flash - dt);
        if (podsHold) continue;
        pt.cooldown -= dt;
        if (pt.cooldown <= 0) {
          const px = b.x + pt.offsetX + pt.w / 2;
          const py = b.y + pt.offsetY + pt.h / 2;
          const ang = Math.atan2(p.y + 24 - py, pcx - px);
          if (pt.weapon === 'missile') {
            this.bullets.push({
              x: px,
              y: py,
              prevX: px,
              prevY: py,
              vx: Math.cos(ang) * 310,
              vy: Math.sin(ang) * 310,
              damage: 1,
              life: 3.0,
              maxLife: 3.0,
              color: '#ef4444',
              glow: '#fef08a',
              size: 8.5,
              hostile: true,
              fromBoss: true,
            });
            pt.cooldown = 2.6 - b.phase * 0.35;
          } else if (pt.weapon === 'plasma') {
            for (const spread of [-0.14, 0.14]) {
              this.bullets.push({
                x: px,
                y: py,
                prevX: px,
                prevY: py,
                vx: Math.cos(ang + spread) * 340,
                vy: Math.sin(ang + spread) * 340,
                damage: 1,
                life: 2.8,
                maxLife: 2.8,
                color: '#a855f7',
                glow: '#e879f9',
                size: 7,
                hostile: true,
                fromBoss: true,
              });
            }
            pt.cooldown = 3.0 - b.phase * 0.35;
          } else {
            this.bullets.push({
              x: px,
              y: py,
              prevX: px,
              prevY: py,
              vx: Math.sign(pcx - px) * Math.min(340, Math.max(140, Math.abs(pcx - px) * 0.65)),
              vy: -420,
              damage: 1,
              life: 3.2,
              maxLife: 3.2,
              color: '#f97316',
              glow: '#fde047',
              size: 9,
              hostile: true,
              gravity: 560,
              fromBoss: true,
            });
            pt.cooldown = 3.2 - b.phase * 0.35;
          }
          audio.shoot('pistol');
        }
      }
    }

    const tell = (label: string, color = '#f87171') =>
      this.spawnFloat(bcx, b.y - 26, label, color, 1.12);
    const startRecovery = (dur: number) => {
      b.state = 'stalk';
      b.vx = 0;
      this.bossRecoveryT = dur;
      b.timer = dur + (1.05 - b.phase * 0.13);
      if (dur >= 0.85) tell('RECOVERING!', '#facc15');
    };
    const aliveAdds = () => this.level.enemies.filter((e) => e.alive).length;
    const startNextPattern = () => {
      const seq = this.bossPatternSequence(b.archetype, b.phase);
      let move = seq[this.bossPatternStep % seq.length];
      this.bossPatternStep++;
      if (move === 'summon' && aliveAdds() >= b.phase + 1) {
        move = isMatriarch ? 'fan' : 'volley'; // no dead turn when adds are capped
      }
      this.bossLockDir = pcx < bcx ? -1 : 1;
      b.dir = this.bossLockDir;
      if (move === 'charge' || move === 'swoop') {
        b.state = 'windup_charge';
        b.timer = 0.62 - (b.phase - 1) * 0.07;
        b.vx = 0;
        this.bossLockY = p.y + p.h / 2;
        tell(move === 'swoop' ? 'SWOOP!' : 'CHARGE!');
        audio.bossWarning();
      } else if (move === 'leap') {
        // Slam target locks to where the player stands at the tell; the
        // floor band shows the exact landing spot for the whole arc.
        this.bossPendingLeapT = 0.55;
        b.telegraphX = Math.max(220, Math.min(1680, pcx));
        b.slamWarnT = 0.55 + 0.89;
        b.vx = 0;
        tell('SLAM!');
        audio.bossWarning();
      } else if (move === 'summon') {
        b.state = 'summon';
        b.timer = 0.7;
        b.vx = 0;
        tell('SUMMON!', '#c084fc');
      } else {
        b.state = 'windup_spit';
        b.timer = 0.52 - (b.phase - 1) * 0.05;
        b.vx = 0;
        tell(move === 'fan' ? 'FAN!' : 'VOLLEY!', '#fb923c');
      }
    };

    if (b.state === 'stalk') {
      if (this.bossPendingLeapT > 0) {
        b.vx = 0;
        this.bossPendingLeapT -= dt;
        if (this.bossPendingLeapT <= 0) {
          b.state = 'leap';
          b.vy = -780;
          // Airtime at this gravity is ~0.886s: land on the telegraphed spot.
          b.vx = Math.max(-430, Math.min(430, ((b.telegraphX ?? bcx) - bcx) / 0.886));
          b.grounded = false;
          audio.bossRoar();
        }
      } else if (this.bossRecoveryT > 0) {
        b.vx = 0;
      } else if (isMatriarch) {
        // Hover at standoff range instead of ramming the player into a wall.
        const side = bcx >= pcx ? 1 : -1;
        const anchorX = Math.max(190, Math.min(1710 - b.w, pcx + side * 360 - b.w / 2));
        const step = (125 + b.phase * 28) * dt;
        b.x += Math.max(-step, Math.min(step, anchorX - b.x));
        b.vx = 0;
      } else {
        b.vx = b.dir * (70 + b.phase * 22);
      }
      if (b.timer <= 0 && this.bossRecoveryT <= 0 && this.bossPendingLeapT <= 0) {
        startNextPattern();
      }
    } else if (b.state === 'windup_charge') {
      b.vx = 0;
      if (b.timer <= 0) {
        b.state = 'charge';
        b.timer = isMatriarch ? 0.85 : 0.75;
        b.vx = this.bossLockDir * (isMatriarch ? 430 + b.phase * 45 : 380 + b.phase * 55);
        audio.bossRoar();
      }
    } else if (b.state === 'charge') {
      if (isMatriarch) {
        const targetY = Math.max(150, Math.min(560, this.bossLockY - b.h / 2));
        const step = 540 * dt;
        b.y += Math.max(-step, Math.min(step, targetY - b.y));
      }
      if (b.timer <= 0) startRecovery(0.9);
    } else if (b.state === 'windup_spit') {
      b.vx = 0;
      if (b.timer <= 0) {
        b.state = 'spit';
        this.bossVolleyLeft = isMatriarch
          ? 1
          : b.archetype === 'dreadwarden'
            ? 2 + b.phase
            : 2 + (b.phase - 1);
        this.bossVolleyCd = 0;
      }
    } else if (b.state === 'spit') {
      b.vx = 0;
      this.bossVolleyCd -= dt;
      if (this.bossVolleyCd <= 0 && this.bossVolleyLeft > 0) {
        this.bossVolleyLeft--;
        this.bossVolleyCd = 0.17;
        if (isMatriarch) {
          const shots = 3 + b.phase;
          for (let i = 0; i < shots; i++) {
            const ang =
              Math.atan2(p.y + 24 - (b.y + b.h * 0.6), pcx - bcx) +
              (i - (shots - 1) / 2) * 0.24;
            this.bullets.push({
              x: bcx,
              y: b.y + b.h * 0.6,
              prevX: bcx,
              prevY: b.y + b.h * 0.6,
              vx: Math.cos(ang) * 320,
              vy: Math.sin(ang) * 320,
              damage: 1,
              life: 3.2,
              maxLife: 3.2,
              color: '#a855f7',
              glow: '#e879f9',
              size: 9,
              hostile: true,
              fromBoss: true,
            });
          }
          audio.shoot('grenade');
        } else {
          // Staggered arc shells toward the locked side: a rhythm to weave
          // through, not one simultaneous fan.
          const shotIndex = this.bossVolleyLeft;
          const arcVy = [-80, -165, -245, -120, -200][shotIndex % 5];
          const speed = Math.max(265, Math.min(435, Math.abs(pcx - bcx) * 0.62));
          this.bullets.push({
            x: bcx,
            y: b.y + 34,
            prevX: bcx,
            prevY: b.y + 34,
            vx: this.bossLockDir * speed,
            vy: arcVy,
            damage: 1,
            life: 3.1,
            maxLife: 3.1,
            color: '#ff9f43',
            glow: '#ff5252',
            size: 10,
            hostile: true,
            gravity: 340,
            fromBoss: true,
          });
          audio.shoot('grenade');
        }
        if (this.bossVolleyLeft <= 0) startRecovery(0.8);
      }
    } else if (b.state === 'summon') {
      b.vx = 0;
      if (b.timer <= 0) {
        const types: EnemyType[] =
          isMatriarch && b.phase >= 3 ? ['shambler', 'sprinter'] : ['shambler'];
        types.forEach((type, i) => {
          const sx = Math.max(150, Math.min(1620, bcx + (i === 0 ? -260 : 260)));
          const add = createEnemy(type, sx, 620, 120, 1650, 0.3, true);
          add.dir = pcx >= sx ? 1 : -1;
          add.attackCd = Math.max(add.attackCd, 1.0);
          add.alertT = 2.2;
          this.level.enemies.push(add);
          this.spawnBurst(sx + 17, 590, '#c084fc', 12, 'spark', 220);
        });
        audio.bossRoar();
        startRecovery(0.9);
      }
    }

    // --- Integration ---------------------------------------------------------
    if (isMatriarch) {
      b.x = Math.max(140, Math.min(1760 - b.w, b.x + b.vx * dt));
      if (
        b.state === 'charge' &&
        ((this.bossLockDir < 0 && b.x <= 141) || (this.bossLockDir > 0 && b.x >= 1759 - b.w)) &&
        b.timer > 0.12
      ) {
        this.shake = Math.max(this.shake, 10);
        this.spawnDebris(bcx, b.y + b.h / 2, 8, 'metal', 300);
        tell('STAGGERED!', '#facc15');
        startRecovery(1.2);
      }
      if (b.state !== 'charge') {
        const hoverY = b.baseY + Math.sin(this.elapsed * 2.2) * 58;
        b.y += (hoverY - b.y) * Math.min(1, dt * 3.4);
      }
    } else {
      if (!b.grounded || b.state === 'leap') {
        b.vy = Math.min(1040, b.vy + GRAVITY * dt);
        b.y += b.vy * dt;
        if (b.y + b.h >= 620) {
          b.y = 620 - b.h;
          b.vy = 0;
          if (!b.grounded) {
            this.shake = Math.max(this.shake, 13);
            b.slamWarnT = 0;
            this.spawnStarburst(bcx, 616, 48, '#f97316', '#ffffff', 9);
            this.spawnDebris(bcx, 616, 10, 'concrete', 310);
            this.particles.push({
              x: bcx,
              y: 616,
              vx: 0,
              vy: 0,
              life: 0.35,
              max: 0.35,
              size: 165,
              color: '#f97316',
              shape: 'ring',
            });
            this.spawnBurst(bcx, 620, '#ffd54f', 16, 'spark', 280);
            const slamRad = b.phase >= 2 ? 195 : 165;
            if (p.grounded && Math.abs(pcx - bcx) < slamRad) {
              this.hurtPlayer(bcx);
            }
          }
          b.grounded = true;
          if (b.state === 'leap') startRecovery(0.95);
        }
      }
      const nextX = b.x + b.vx * dt;
      const clampedX = Math.max(120, Math.min(1760 - b.w, nextX));
      if (b.state === 'charge' && clampedX !== nextX && b.timer > 0.12) {
        // Charging into the arena wall staggers the boss: longest punish.
        this.shake = Math.max(this.shake, 12);
        this.spawnDebris(bcx + this.bossLockDir * b.w * 0.5, b.y + b.h * 0.5, 10, 'metal', 330);
        tell('STAGGERED!', '#facc15');
        b.x = clampedX;
        startRecovery(1.25);
      } else {
        b.x = clampedX;
      }
    }

    if (this.rectsOverlap(p, b)) {
      const isStomp = p.vy > 60 && oldPlayerBottom <= b.y + 28;
      if (isStomp) {
        p.vy = -610;
        p.jumps = 1;
        p.airTimeT = 1.5;
        this.hitstop = 0.06;
        audio.stomp();
        this.damageBoss(5, 'BOSS STOMP!');
      } else {
        this.hurtPlayer(bcx);
      }
    }
  }

  private updateBullets(dt: number) {
    const L = this.level;
    const nextBullets: Bullet[] = [];

    for (const b of this.bullets) {
      b.prevX = b.x;
      b.prevY = b.y;
      if (b.gravity) b.vy += b.gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0) {
        if (b.isSmoke) {
          this.smokeZones.push({ x: b.x, y: b.y, radius: 108, life: 6.5, maxLife: 6.5 });
          this.spawnBurst(b.x, b.y, '#cbd5e1', 16, 'circle', 160);
          audio.coverThud();
        } else if (b.isFlash) {
          this.blastFlashT = Math.max(this.blastFlashT, 0.24);
          audio.explosion();
          for (const e of L.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.x + e.w * 0.5 - b.x, e.y + e.h * 0.5 - b.y) <= 230) {
              e.suppressedT = Math.max(e.suppressedT || 0, 3.6);
              e.windup = 0;
              this.spawnFloat(e.x + e.w * 0.5, e.y - 14, 'BLINDED!', '#fef08a', 0.9);
            }
          }
          this.addStyle(35, 'flash');
          this.particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: 130, color: '#fef08a', shape: 'ring' });
        } else if (b.isFrag) {
          this.explodeAt(b.x, b.y, 132, b.damage);
          this.addStyle(42, 'frag');
        } else if (b.explosive) {
          this.explodeAt(b.x, b.y, b.explosive, b.damage);
        }
        continue;
      }

      // Non-boss hostile bullets never hit from off-screen
      if (b.hostile && !b.fromBoss && !this.isInVisibleView(b.x, b.y, 36, 48)) {
        continue;
      }

      const bSpd = Math.hypot(b.vx, b.vy) || 1;
      const hitDirX = b.vx / bSpd;
      const hitDirY = b.vy / bSpd;

      // Platform, Overhead Girder & Blast Gate collisions
      let hitSolid = false;
      for (const pl of L.platforms) {
        if ((pl.type === 'crumble' || pl.type === 'bridge') && pl.state === 'falling') continue;
        const isOneWayLedge = pl.type !== 'earth' && pl.h <= 34;
        if (isOneWayLedge && !b.explosive) continue;
        if (isOneWayLedge && b.explosive && b.vy <= 0) continue;
        if (b.x > pl.x && b.x < pl.x + pl.w && b.y > pl.y && b.y < pl.y + pl.h) {
          if ((b.bounces || 0) > 0) {
            b.bounces = (b.bounces || 0) - 1;
            const prevInX = b.prevX > pl.x && b.prevX < pl.x + pl.w;
            if (b.explosive) {
              b.y = b.vy > 0 ? pl.y - 2 : pl.y + pl.h + 2;
              b.vy *= -0.58;
              b.vx *= 0.8;
              this.spawnImpactSparks(b.x, b.y, 0, Math.sign(b.vy) || 1, '#ffd54f', false);
            } else if (prevInX) {
              b.y = b.vy > 0 ? pl.y - 2 : pl.y + pl.h + 2;
              b.vy *= -0.92;
              audio.ricochet();
              this.spawnImpactSparks(b.x, b.y, 0, Math.sign(b.vy) || 1, '#38bdf8', false);
            } else {
              b.x = b.vx > 0 ? pl.x - 2 : pl.x + pl.w + 2;
              b.vx *= -0.92;
              audio.ricochet();
              this.spawnImpactSparks(b.x, b.y, Math.sign(b.vx) || 1, 0, '#38bdf8', false);
            }
          } else {
            hitSolid = true;
            break;
          }
        }
      }
      if (!hitSolid && L.overheadBeams) {
        for (const beam of L.overheadBeams) {
          if (b.x > beam.x && b.x < beam.x + beam.w && b.y > beam.y && b.y < beam.y + beam.h) {
            hitSolid = true;
            break;
          }
        }
      }
      if (!hitSolid && L.gate && !L.gate.open) {
        if (b.x > L.gate.x && b.x < L.gate.x + L.gate.w && b.y > L.gate.y && b.y < L.gate.y + L.gate.h) {
          hitSolid = true;
        }
      }
      if (hitSolid) {
        if (b.isSmoke) {
          this.smokeZones.push({ x: b.x, y: b.y, radius: 108, life: 6.5, maxLife: 6.5 });
          this.spawnBurst(b.x, b.y, '#cbd5e1', 16, 'circle', 160);
          audio.coverThud();
        } else if (b.isFlash) {
          this.blastFlashT = Math.max(this.blastFlashT, 0.24);
          audio.explosion();
          for (const e of L.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.x + e.w * 0.5 - b.x, e.y + e.h * 0.5 - b.y) <= 230) {
              e.suppressedT = Math.max(e.suppressedT || 0, 3.6);
              e.windup = 0;
              this.spawnFloat(e.x + e.w * 0.5, e.y - 14, 'BLINDED!', '#fef08a', 0.9);
            }
          }
          this.particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: 130, color: '#fef08a', shape: 'ring' });
        } else if (b.isFrag) {
          this.explodeAt(b.x, b.y, 132, b.damage);
          this.addStyle(42, 'frag');
        } else if (b.explosive) {
          this.explodeAt(b.x, b.y, b.explosive, b.damage);
        } else if (!b.flame) {
          this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, b.color, false);
        }
        continue;
      }

      if (b.hostile) {
        const p = this.player;
        const crouching = this.isCrouching();
        // Solid bunkers, train cars, houses, and cover props intercept hostile fire cleanly!
        if (L.props) {
          let blockedByCover = false;
          for (const pr of L.props) {
            if (pr.isCover === false || pr.broken) continue;
            const isTallSolid = pr.kind === 'bunker' || pr.kind === 'train_engine' || pr.kind === 'train_car';
            const cTop = pr.y - (isTallSolid ? pr.h - 4 : pr.coverH ?? 46);
            const inPropBox = b.x > pr.x + 2 && b.x < pr.x + pr.w - 2 && b.y >= cTop && b.y <= pr.y;
            if (!inPropBox) continue;
            const pCx = p.x + p.w / 2;
            const playerUsingThisCover =
              crouching && p.inCover && pCx >= pr.x - 14 && pCx <= pr.x + pr.w + 14 && Math.abs(p.y + p.h - pr.y) <= 22;
            if (isTallSolid || playerUsingThisCover) {
              pr.hitFlash = 0.12;
              if (pr.destructible) {
                this.damageCoverProp(pr, b.explosive ? 26 : 6, b.x, b.y);
              } else {
                pr.wear = Math.min(1, (pr.wear || 0) + (b.explosive ? 0.24 : 0.085));
              }
              audio.coverThud();
              this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, '#cbd5e1', true);
              if (playerUsingThisCover && Math.random() < 0.35) {
                this.spawnFloat(b.x, cTop - 8, 'COVER!', '#38bdf8', 0.8);
              }
              blockedByCover = true;
              break;
            }
          }
          if (blockedByCover) {
            if (b.explosive) this.explodeAt(b.x, b.y, b.explosive * 0.75, b.damage);
            continue;
          }
        }
        const hitCy = crouching ? p.y + 34 : p.y + 24;
        const hitRad = crouching ? 12 : 16;
        if (Math.hypot(p.x + 16 - b.x, hitCy - b.y) < b.size + hitRad) {
          this.hurtPlayer(b.x);
          continue;
        }
        nextBullets.push(b);
        continue;
      }

      // Tall solid structures (bunkers, train engines, train cars) intercept player shots unless peeking from their edge or roof
      if (!b.hostile && !b.flame && L.props) {
        const p = this.player;
        const pCx = p.x + p.w / 2;
        let hitWallProp = false;
        for (const pr of L.props) {
          if (pr.kind !== 'bunker' && pr.kind !== 'train_engine' && pr.kind !== 'train_car') continue;
          const playerNearEdgeOrRoof =
            (pCx >= pr.x - 24 && pCx <= pr.x + pr.w + 24 && p.y + p.h <= pr.y + 8);
          if (playerNearEdgeOrRoof) continue;
          if (b.x > pr.x + 6 && b.x < pr.x + pr.w - 6 && b.y > pr.y - pr.h + 10 && b.y < pr.y - 2) {
            pr.hitFlash = 0.1;
            hitWallProp = true;
            break;
          }
        }
        if (hitWallProp) {
          if (b.explosive) this.explodeAt(b.x, b.y, b.explosive, b.damage);
          else this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, '#94a3b8', false);
          continue;
        }
      }

      // Shoot Explosive Barrels!
      let consumed = false;
      for (const br of L.barrels) {
        if (!br.alive) continue;
        if (b.x > br.x - 4 && b.x < br.x + br.w + 4 && b.y > br.y - 4 && b.y < br.y + br.h + 4) {
          br.hp -= b.damage;
          br.flash = 0.1;
          this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, '#ffd54f', true);
          if (br.hp <= 0 || b.explosive || b.flame) {
            br.alive = false;
            this.explodeAt(br.x + br.w / 2, br.y + br.h / 2, 138, 6.5);
          }
          if (!b.piercing) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Shoot Hostage cage locks to rescue allies!
      if (L.hostages) {
        for (const h of L.hostages) {
          if (h.freed || h.gone) continue;
          if (b.x > h.x - 8 && b.x < h.x + h.w + 8 && b.y > h.y - 12 && b.y < h.y + h.h) {
            this.freeHostage(h);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Shoot Hanging Cargo Hazard bolts to drop steel crates on squads!
      if (L.hangingHazards) {
        for (const hz of L.hangingHazards) {
          if (hz.falling || hz.fallen || hz.broken) continue;
          const hitChain = Math.abs(b.x - (hz.x + hz.w * 0.5)) < 18 && b.y >= hz.anchorY && b.y <= hz.y + 8;
          const hitCrate = b.x >= hz.x && b.x <= hz.x + hz.w && b.y >= hz.y && b.y <= hz.y + hz.h;
          if (hitChain || hitCrate) {
            hz.falling = true;
            hz.vy = 90;
            hz.flash = 0.2;
            audio.ricochet();
            this.spawnBurst(hz.x + hz.w * 0.5, hz.y, '#fde047', 10, 'spark', 180);
            this.spawnFloat(hz.x + hz.w * 0.5, hz.y - 16, 'DROP!', '#fde047', 0.95);
            if (!b.piercing) {
              consumed = true;
              break;
            }
          }
        }
      }
      if (consumed) continue;

      // Shoot Parachute to drop Supply Crate fast!
      for (const sd of L.supplyDrops) {
        if (sd.opened || !sd.chuteOpen) continue;
        if (Math.abs(b.x - sd.x) < 34 && b.y > sd.y - 68 && b.y < sd.y - 8) {
          sd.chuteOpen = false;
          sd.vy = 180;
          this.spawnBurst(sd.x, sd.y - 36, '#ffffff', 10, 'circle', 160);
          this.spawnFloat(sd.x, sd.y - 46, 'CHUTE CUT!', '#ffd54f', 1.0);
          if (!b.piercing) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Shoot flying Contra Weapon Pods!
      for (const cap of L.capsules) {
        if (!cap.active || cap.broken || cap.taken) continue;
        if (Math.hypot(b.x - cap.x, b.y - cap.y) < 28) {
          cap.broken = true;
          cap.badgeVy = -260;
          audio.ricochet();
          this.spawnBurst(cap.x, cap.y, '#ffd54f', 14, 'spark', 240);
          this.spawnFloat(cap.x, cap.y - 18, 'POD!', '#ffe066', 1.0);
          if (!b.piercing) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Shoot Destructible Armored Turrets!
      for (const t of L.turrets) {
        if (!t.alive) continue;
        if (b.hitIds && b.hitIds.has(100000 + t.id)) continue;
        if (Math.hypot(b.x - t.x, b.y - (t.y - 16)) < 25 + b.size * 0.5) {
          if (b.explosive) {
            this.explodeAt(b.x, b.y, b.explosive, b.damage);
            consumed = true;
            break;
          }
          if (b.hitIds) b.hitIds.add(100000 + t.id);
          this.damageTurret(t, b.damage, undefined, b.x, b.y, hitDirX, hitDirY);
          if (!b.piercing) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;

      // Hit Enemies
      for (const e of L.enemies) {
        if (!e.alive) continue;
        if (b.hitIds && b.hitIds.has(e.id)) continue;
        if (b.x + b.size > e.x && b.x - b.size < e.x + e.w && b.y + b.size > e.y && b.y - b.size < e.y + e.h) {
          if (b.explosive) {
            this.explodeAt(b.x, b.y, b.explosive, b.damage);
            consumed = true;
            break;
          }
          // Overhead / elevated shots bypass Riot Shields cleanly!
          const overheadBypass = b.y < e.y + 15 && b.vy > 40;
          const hittingFront =
            e.shielded && !overheadBypass && Math.sign(b.vx) !== e.dir && !b.piercing && !b.flame;
          if (hittingFront) {
            audio.armorPing();
            e.suppressedT = Math.max(e.suppressedT || 0, 1.35);
            this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, '#38bdf8', true);
            this.spawnFloat(e.x + e.w / 2, e.y - 8, 'BLOCKED!', '#cbd5e1', 0.85);
            consumed = true;
            break;
          }
          if (b.flame) e.burnT = 2.4;
          if (b.hitIds) b.hitIds.add(e.id);
          const walkerWeakPt = e.type === 'walker' && b.y < e.y + e.h * 0.42;
          const headshot =
            !walkerWeakPt &&
            (e.type === 'shambler' || e.type === 'sniper' || e.type === 'brute' || e.type === 'shield' || e.type === 'sprinter') &&
            b.y < e.y + e.h * 0.28;
          const isFlank = !walkerWeakPt && !headshot && e.type !== 'flyer' && b.vx !== 0 && Math.sign(b.vx) === e.dir;
          const hsBonus = headshot && !b.crit ? this.getCombatBonuses().critDmgBonus : 0;
          const finalDmg = walkerWeakPt
            ? b.damage * 3
            : headshot
              ? b.damage * (1.5 + hsBonus)
              : isFlank
                ? b.damage * 1.35
                : b.damage;
          if (b.ambush) {
            this.recordBounties({ ambush_hits: 1 });
          }
          this.damageEnemy(
            e,
            finalDmg,
            Math.sign(b.vx || 1) * (b.knockback || 120),
            walkerWeakPt ? 'WEAK SPOT!' : headshot ? 'HEADSHOT!' : isFlank ? 'FLANK!' : undefined,
            b.crit || walkerWeakPt || headshot || isFlank,
            b.x,
            b.y,
            hitDirX,
            hitDirY
          );
          if (!b.piercing) {
            consumed = true;
            break;
          }
        } else if (!b.hostile && !b.flame) {
          // Near-miss tactical suppression when rounds snap past an enemy's head
          const ecx = e.x + e.w * 0.5;
          if ((b.prevX - ecx) * (b.x - ecx) <= 0 && Math.abs(b.y - (e.y + e.h * 0.42)) < e.h * 0.5 + 34) {
            e.suppressedT = Math.max(e.suppressedT || 0, 1.15);
            if (e.windup > 0 && e.type === 'sniper') {
              e.windup = Math.min(1.25, e.windup + 0.14);
            }
          }
        }
      }
      if (consumed) continue;

      // Hit Exit Bunker Core
      const ec = L.exitCore;
      if (ec && ec.alive && (!b.hitIds || !b.hitIds.has(-888))) {
        if (b.x + b.size > ec.x && b.x - b.size < ec.x + ec.w && b.y + b.size > ec.y && b.y - b.size < ec.y + ec.h) {
          if (b.explosive) {
            this.explodeAt(b.x, b.y, b.explosive, b.damage);
            consumed = true;
          } else {
            if (b.hitIds) b.hitIds.add(-888);
            this.damageExitCore(b.damage, undefined, b.x, b.y, hitDirX, hitDirY);
            if (!b.piercing) consumed = true;
          }
        }
      }
      if (consumed) continue;

      // Hit Boss destructible weapon pods first, then Central Core!
      const boss = L.boss;
      if (boss && boss.alive) {
        if (boss.parts) {
          for (const pt of boss.parts) {
            if (!pt.alive) continue;
            if (b.hitIds && b.hitIds.has(200000 + pt.id)) continue;
            const px = boss.x + pt.offsetX;
            const py = boss.y + pt.offsetY;
            if (b.x + b.size > px && b.x - b.size < px + pt.w && b.y + b.size > py && b.y - b.size < py + pt.h) {
              if (b.explosive) {
                this.explodeAt(b.x, b.y, b.explosive, b.damage);
                consumed = true;
              } else {
                if (b.hitIds) b.hitIds.add(200000 + pt.id);
                this.damageBossPart(pt, b.damage, b.x, b.y, hitDirX, hitDirY);
                if (!b.piercing) consumed = true;
              }
              break;
            }
          }
        }
        if (!consumed && (!b.hitIds || !b.hitIds.has(-999))) {
          if (
            b.x + b.size > boss.x &&
            b.x - b.size < boss.x + boss.w &&
            b.y + b.size > boss.y &&
            b.y - b.size < boss.y + boss.h
          ) {
            if (b.explosive) {
              this.explodeAt(b.x, b.y, b.explosive, b.damage);
              consumed = true;
            } else {
              if (b.flame) boss.burnT = 2.0;
              if (b.hitIds) b.hitIds.add(-999);
              this.damageBoss(b.damage);
              this.spawnImpactSparks(b.x, b.y, hitDirX, hitDirY, b.color, true);
              if (!b.piercing) consumed = true;
            }
          }
        }
      }

      if (!consumed) nextBullets.push(b);
    }

    this.bullets = nextBullets;
  }

  private rectsOverlap(
    a: { x: number; y: number; w: number; h: number },
    b: { x: number; y: number; w: number; h: number }
  ) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private computeLaserDist(): number {
    const p = this.player;
    const def = WEAPONS[p.activeWeapon];
    const crouching = this.isCrouching();
    const ox = p.x + p.w / 2;
    const oy = p.y + (crouching && p.inCover ? 20 : crouching ? 30 : 22);
    const dx = Math.cos(p.aimAngle);
    const dy = Math.sin(p.aimAngle);
    const L = this.level;
    const pCx = p.x + p.w / 2;
    for (let dist = Math.max(20, def.barrelLen + 6); dist <= 380; dist += 14) {
      const rx = ox + dx * dist;
      const ry = oy + dy * dist;
      for (const pl of L.platforms) {
        if (pl.type === 'earth' && rx >= pl.x && rx <= pl.x + pl.w && ry >= pl.y && ry <= pl.y + pl.h) {
          return dist;
        }
      }
      if (L.overheadBeams) {
        for (const beam of L.overheadBeams) {
          if (rx >= beam.x && rx <= beam.x + beam.w && ry >= beam.y && ry <= beam.y + beam.h) {
            return dist;
          }
        }
      }
      if (L.gate && !L.gate.open && rx >= L.gate.x && rx <= L.gate.x + L.gate.w && ry >= L.gate.y && ry <= L.gate.y + L.gate.h) {
        return dist;
      }
      if (L.props) {
        for (const pr of L.props) {
          if (pr.kind !== 'bunker' && pr.kind !== 'train_engine' && pr.kind !== 'train_car') continue;
          const top = pr.y - (pr.h - 4);
          if (rx >= pr.x + 4 && rx <= pr.x + pr.w - 4 && ry >= top && ry <= pr.y) {
            const playerNear = pCx >= pr.x - 16 && pCx <= pr.x + pr.w + 16;
            if (!playerNear) return dist;
          }
        }
      }
      for (const e of L.enemies) {
        if (!e.alive) continue;
        if (rx >= e.x && rx <= e.x + e.w && ry >= e.y && ry <= e.y + e.h) return dist;
      }
      for (const t of L.turrets) {
        if (t.alive && Math.hypot(rx - t.x, ry - (t.y - 16)) < 24) return dist;
      }
      if (L.boss && L.boss.alive && rx >= L.boss.x && rx <= L.boss.x + L.boss.w && ry >= L.boss.y && ry <= L.boss.y + L.boss.h) {
        return dist;
      }
    }
    return 380;
  }

  private render() {
    const skin = SKINS.find((s) => s.id === this.save.skin) || SKINS[0];
    const weaponSkin = getWeaponSkin(this.save.weaponSkin);
    const shakePref = this.save.graphics.shakeIntensity;
    const shakeMult =
      typeof this.save.graphics.shakeScale === 'number'
        ? this.save.graphics.shakeScale
        : shakePref === 'off'
        ? 0
        : shakePref === 'low'
        ? 0.45
        : 1;
    const shakeMag = this.shake * shakeMult;
    const shakeX = (shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0) + this.camKickX * shakeMult;
    const shakeY = (shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0) + this.camKickY * shakeMult;
    const laserDist = this.mode === 'PLAYING' ? this.computeLaserDist() : 380;

    renderFrame(this.ctx, {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      cam: this.cam,
      camZoom: this.camZoom,
      shakeX,
      shakeY,
      elapsed: this.elapsed,
      level: this.level,
      player: {
        x: this.player.x,
        y: this.player.y,
        w: this.player.w,
        h: this.player.h,
        vx: this.player.vx,
        vy: this.player.vy,
        face: this.player.face,
        grounded: this.player.grounded,
        run: this.player.run,
        invuln: this.player.invuln,
        shield: this.player.shield,
        overdriveT: this.player.overdriveT,
        dashing: this.player.evadeT > 0,
        evadeT: this.player.evadeT,
        evadeDir: this.player.evadeDir,
        evadeTrail: this.player.evadeTrail,
        activeReloadBuffT: this.player.activeReloadBuffT,
        landSquash: this.player.landSquash,
        hurtPose: this.player.hurtPose,
        weaponSwapT: this.weaponSwapT,
        skid: this.player.skid,
        aimAngle: this.player.aimAngle,
        recoil: this.player.recoil,
        muzzleFlash: this.player.muzzleFlash,
        activeWeapon: this.player.activeWeapon,
        scarf: this.player.scarf,
        skin,
        weaponSkin,
        airTime: this.player.airTimeT > 0,
        crouching: this.isCrouching() || this.player.evadeT > 0,
        crouchBlend: this.crouchBlend,
        inCover: this.player.inCover,
        hidden: this.player.hidden,
        peeking: this.isPeeking(),
        coverSide: this.player.coverSide,
        reloading: this.player.reloadT > 0,
        reloadPct: this.player.reloadMax > 0 ? 1 - Math.max(0, this.player.reloadT) / this.player.reloadMax : 0,
        flipAngle: this.player.flipAngle,
        droneT: this.player.droneT,
        droneX: this.player.droneX,
        droneY: this.player.droneY,
        droneRepairing: this.droneRepairBeamT > 0,
        kicking: this.kickT > 0,
        diving: this.diveT > 0,
        wallSliding: this.wallSlideSide !== 0,
        akimbo: this.player.activeWeapon === 'pistol' && this.player.overdriveT > 0,
        laserDist,
      },
      bullets: this.bullets,
      particles: this.particles,
      floaters: this.floaters,
      ragdolls: this.ragdolls,
      view: this.view,
      showCrosshair: this.usingMouseAim,
      lockedTarget: this.lockedTarget,
      mouseScreenX: this.mouseScreenX,
      mouseScreenY: this.mouseScreenY,
      isPlaying: this.mode === 'PLAYING',
      focusActive: this.player.focusActive,
      blastFlash: this.blastFlashT,
      hitmarkerT: this.hitmarkerT,
      hitmarkerKind: this.hitmarkerKind,
      damageIndicatorT: this.damageIndicatorT,
      damageIndicatorAngle: this.damageIndicatorAngle,
      bossIntroT: this.bossIntroT,
      killCamT: this.killCamT,
      killCamMax: this.killCamMax,
      killCamLabel: this.killCamLabel,
      killCamAccent: this.killCamAccent,
      deathCamT: this.deathCamT,
      deathCamMax: this.deathCamMax,
      speedLineT: this.speedLineT,
      lowHpPulse: this.mode === 'PLAYING' && this.player.health <= 2 && this.player.health > 0,
      bloom: this.save.graphics.particleDensity !== 'low',
      scorchMarks: this.scorchMarks,
      smokeZones: this.smokeZones,
      grapple: this.grapple,
      nearTurretId:
        this.level.heavyTurrets?.find(
          (t) =>
            !t.destroyed &&
            t.ammo > 0 &&
            Math.hypot(
              t.x + t.w * 0.5 - (this.player.x + this.player.w * 0.5),
              t.y + t.h * 0.5 - (this.player.y + this.player.h * 0.5)
            ) <= 68
        )?.id ?? null,
    });
  }

  private emitHud(force: boolean) {
    if (!force && !this.onHud) return;
    const L = this.level;
    const boss = L.boss;
    const story = getMissionStory(L.id);
    const activeLock = this.getActiveLockdown();
    const lockLeft = activeLock?.lockLeft ?? 0;
    const lockRight = activeLock?.lockRight ?? L.width;
    const lockdownEnemiesLeft = activeLock
      ? L.enemies.filter((e) => e.alive && e.x >= lockLeft - 40 && e.x <= lockRight + 40).length
      : 0;
    const exitGuardsRemaining = !L.bossLevel
      ? L.enemies.filter((e) => e.alive && e.x >= L.exit - 460 && e.x <= L.exit + 140).length
      : 0;
    const activeSurvivalEnemies = L.isSurvival
      ? L.enemies.filter((e) => e.alive).length + this.survivalQueue.length + (boss?.alive ? 1 : 0)
      : 0;
    const objective = L.isSurvival
      ? this.survivalRestT > 0
        ? `Wave ${this.survivalWave} Clear · Next Wave in ${Math.ceil(this.survivalRestT)}s`
        : `${this.survivalWaveLabel} · ${activeSurvivalEnemies} Hostiles Left`
      : L.bossLevel && boss?.alive
      ? (boss.parts || []).some((pt) => pt.alive)
        ? `Destroy ${boss.name} Pods`
        : `Destroy ${boss.name} Core!`
      : activeLock
      ? `Clear Lockdown (${lockdownEnemiesLeft})`
      : L.exitCore && L.exitCore.alive
      ? 'Destroy Bunker Core'
      : L.gate && !L.gate.open
      ? this.player.hasKey
        ? 'Open the Blast Gate'
        : 'Find the Key'
      : exitGuardsRemaining > 0
      ? `Clear Guard Squad (${exitGuardsRemaining})`
      : L.isCustom
      ? 'Reach Extraction'
      : story.objective;

    const aw = this.player.activeWeapon;
    const awStats = getScaledWeaponStats(aw, this.getCombatBonuses());

    this.onHud({
      mode: this.mode,
      levelId: L.id,
      levelName: L.name,
      biomeName: BIOMES[L.biome].name,
      biomeIndex: L.biomeIndex,
      levelInBiome: L.levelInBiome,
      isCustom: !!L.isCustom,
      isSurvival: !!L.isSurvival,
      bossLevel: L.bossLevel,
      health: Math.max(0, this.player.health),
      maxHealth: this.player.maxHealth,
      shield: this.player.shield,
      coins: this.save.coins,
      levelCoins: this.player.levelCoins,
      totalCoins: L.totalCoins,
      score: this.player.score,
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboT / 3.6)),
      styleRank: this.getStyleLabel(),
      stylePct: Math.round(Math.min(100, (this.styleScore / 1000) * 100)),
      bestComboRun: this.bestComboRun,
      kills: this.kills,
      stomps: this.stomps,
      progressPct: L.isSurvival
        ? this.survivalRestT > 0
          ? Math.round((1 - this.survivalRestT / 3.5) * 100)
          : Math.round(
              ((Math.max(0, this.survivalWaveTotal - activeSurvivalEnemies)) /
                Math.max(1, this.survivalWaveTotal)) *
                100
            )
        : L.bossLevel
        ? boss?.alive
          ? Math.round((1 - boss.hp / boss.maxHp) * 100)
          : 100
        : Math.max(0, Math.min(100, Math.round((this.player.x / Math.max(1, L.exit)) * 100))),
      runTime: this.runTime,
      damageFlash: this.damageFlashT > 0,
      activeWeapon: aw,
      unlockedWeapons: [...this.player.unlockedWeapons],
      ammo: { ...this.player.ammo },
      mag: this.player.mag[aw] ?? awStats.magSize,
      magMax: awStats.magSize,
      reloading: this.player.reloadT > 0,
      reloadPct: this.player.reloadMax > 0 ? 1 - Math.max(0, this.player.reloadT) / this.player.reloadMax : 0,
      inCover: this.player.inCover,
      hidden: this.player.hidden,
      peeking: this.isPeeking(),
      zoomOut: this.zoomOut,
      hasKey: this.player.hasKey,
      secretFound: this.player.secretFound,
      airTime: this.player.airTimeT > 0,
      featherT: this.player.featherT,
      magnetT: this.player.magnetT,
      overdriveT: this.player.overdriveT,
      boss: boss
        ? {
            name: boss.name,
            hp: Math.ceil(boss.hp),
            maxHp: boss.maxHp,
            phase: boss.phase,
            alive: boss.alive,
          }
        : null,
      toast: this.toast,
      objective,
      starsEarned: this.starsEarned,
      isLastLevel: L.id >= TOTAL_LEVELS,
      muted: this.save.muted,
      music: this.save.music,
      graphics: { ...this.save.graphics },
      mutator: L.mutator,
      ambushActive: this.ambushActiveT > 0,
      lockdownActive: !!activeLock,
      lockdownEnemiesLeft,
      sectorGrade: this.getSectorGrade(),
      overdriveCharge: Math.round(this.overdriveCharge),
      exitCoreHpPct: L.exitCore && L.exitCore.alive ? Math.round((L.exitCore.hp / L.exitCore.maxHp) * 100) : null,
      bossPartsAlive: boss ? (boss.parts || []).filter((pt) => pt.alive).length : 0,
      crits: this.crits,
      setPiece: L.setPiece ?? null,
      focus: Math.round(this.player.focus),
      focusActive: this.player.focusActive,
      droneT: this.player.droneT,
      droneCharge: Math.round(this.droneCharge),
      droneRepairing: this.droneRepairBeamT > 0,
      killCam:
        this.killCamT > 0
          ? {
              label: this.killCamLabel,
              accent: this.killCamAccent,
              progress: 1 - Math.max(0, Math.min(1, this.killCamT / Math.max(0.01, this.killCamMax))),
            }
          : null,
      lockedTargetName: this.lockedTarget ? this.lockedTarget.label : null,
      storyAct: L.isSurvival ? 'Endless Survival' : L.isCustom ? 'Custom Sector' : story.act,
      survivalWave: this.survivalWave,
      survivalEnemiesLeft: activeSurvivalEnemies,
      survivalRestT: this.survivalRestT,
      survivalBestWave: Math.max(this.save.bestSurvivalWave || 0, this.survivalWave),
      survivalBestScore: Math.max(this.save.bestSurvivalScore || 0, this.player.score),
      survivalWaveLabel: this.survivalWaveLabel,
      missionStory:
        !L.isCustom && !L.isSurvival && this.missionBannerT > 0
          ? {
              callsign: story.callsign,
              sender: story.sender,
              text: story.briefing,
            }
          : null,
      activeReloadUsed: this.player.activeReloadUsed,
      activeReloadFailed: this.player.activeReloadFailed,
      activeReloadBuffT: this.player.activeReloadBuffT,
      evadeReadyPct: Math.round(Math.max(0, Math.min(1, 1 - this.player.evadeCd / 1.65)) * 100),
      evading: this.player.evadeT > 0,
      medals: this.medals.map((m) => ({ id: m.id, label: m.label, color: m.color })),
      bossIntro:
        this.bossIntroT > 0
          ? {
              name: this.bossIntroName,
              subtitle: this.bossIntroSub,
              progress: 1 - Math.max(0, Math.min(1, this.bossIntroT / 2.4)),
            }
          : null,
      specialAmmo: this.specialAmmo,
      specialAmmoCounts: { ...this.specialAmmoCounts },
      kickReadyPct: Math.round(Math.max(0, Math.min(1, 1 - this.kickCd / 0.52)) * 100),
      kicking: this.kickT > 0,
      diving: this.diveT > 0,
      wallSliding: this.wallSlideSide !== 0,
      akimbo: this.player.activeWeapon === 'pistol' && this.player.overdriveT > 0,
      gadgetType: this.gadgetType,
      gadgetCounts: { ...this.gadgetCounts },
      gadgetCdPct: Math.round(Math.max(0, Math.min(1, 1 - this.gadgetCd / 0.65)) * 100),
      grappleReadyPct: Math.round(Math.max(0, Math.min(1, 1 - this.grappleCd / 1.65)) * 100),
      grappling: this.grapple.active,
      inSmoke: this.isInSmokeZone(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5),
      nearTurret:
        !this.mountedTurret &&
        !!this.level.heavyTurrets?.some(
          (t) =>
            !t.destroyed &&
            t.ammo > 0 &&
            Math.hypot(
              t.x + t.w * 0.5 - (this.player.x + this.player.w * 0.5),
              t.y + t.h * 0.5 - (this.player.y + this.player.h * 0.5)
            ) <= 68
        ),
      mountedTurret: !!this.mountedTurret,
      turretAmmoPct: this.mountedTurret
        ? Math.round((this.mountedTurret.ammo / Math.max(1, this.mountedTurret.maxAmmo)) * 100)
        : 0,
      turretHeatPct: this.mountedTurret ? Math.round(this.mountedTurret.heat * 100) : 0,
      hostagesFreed: L.hostages ? L.hostages.filter((h) => h.freed).length : 0,
      hostagesTotal: L.hostages ? L.hostages.length : 0,
      perkChoices: this.perkChoices,
      activePerks: [...this.activePerks],
    });
  }
}
