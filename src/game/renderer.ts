import { BIOMES } from './levels';
import { getProceduralTextures } from './textures';
import type {
  Barrel,
  Boss,
  Bullet,
  Enemy,
  FloatingText,
  GrappleState,
  LevelData,
  Particle,
  Platform,
  RagdollBody,
  ScorchMark,
  SkinDef,
  SmokeZone,
  Turret,
  WeaponCapsule,
  WeaponId,
  WeaponPickup,
  WeaponSkinDef,
  WorldProp,
} from './types';
import { WEAPONS } from './weapons';

export interface RenderPlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  face: number;
  grounded: boolean;
  run: number;
  invuln: number;
  shield: boolean;
  overdriveT: number;
  dashing: boolean;
  landSquash: number;
  hurtPose: number;
  weaponSwapT?: number;
  skid: number;
  aimAngle: number;
  recoil: number;
  muzzleFlash: number;
  activeWeapon: WeaponId;
  scarf: Array<{ x: number; y: number }>;
  skin: SkinDef;
  weaponSkin?: WeaponSkinDef;
  airTime: boolean;
  crouching?: boolean;
  crouchBlend?: number;
  inCover?: boolean;
  hidden?: boolean;
  peeking?: boolean;
  coverSide?: number;
  reloading?: boolean;
  reloadPct?: number;
  flipAngle?: number;
  droneT?: number;
  droneX?: number;
  droneY?: number;
  droneRepairing?: boolean;
  kicking?: boolean;
  diving?: boolean;
  wallSliding?: boolean;
  akimbo?: boolean;
  laserDist?: number;
  evadeT?: number;
  evadeDir?: number;
  evadeTrail?: Array<{ x: number; y: number; face: number; alpha: number }>;
  activeReloadBuffT?: number;
}

export interface RenderContextState {
  width: number;
  height: number;
  dpr: number;
  cam: number;
  camZoom: number;
  shakeX: number;
  shakeY: number;
  elapsed: number;
  level: LevelData;
  player: RenderPlayerState;
  bullets: Bullet[];
  particles: Particle[];
  floaters: FloatingText[];
  view: { w: number; h: number; scale: number; ox: number; oy: number; top: number };
  showCrosshair: boolean;
  mouseScreenX: number;
  mouseScreenY: number;
  isPlaying: boolean;
  focusActive?: boolean;
  blastFlash?: number;
  lockedTarget?: { x: number; y: number; label: string; threatening?: boolean } | null;
  hitmarkerT?: number;
  hitmarkerKind?: 'hit' | 'crit' | 'kill';
  damageIndicatorT?: number;
  damageIndicatorAngle?: number;
  bossIntroT?: number;
  killCamT?: number;
  killCamMax?: number;
  killCamLabel?: string;
  killCamAccent?: string;
  deathCamT?: number;
  deathCamMax?: number;
  speedLineT?: number;
  lowHpPulse?: boolean;
  bloom?: boolean;
  scorchMarks?: ScorchMark[];
  ragdolls?: RagdollBody[];
  smokeZones?: SmokeZone[];
  grapple?: GrappleState;
  nearTurretId?: number | null;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 2.5
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smooth 0→1 ramp between edges; used to blend poses instead of snapping. */
const smoothstep = (edge0: number, edge1: number, v: number) => {
  const t = clamp01((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
};

/**
 * Full-screen gradients are identical every frame for a given size/biome, so
 * cache them instead of allocating 4–5 CanvasGradients per frame. Keyed by
 * canvas size + biome; a resize or biome change rebuilds the set once.
 */
interface FrameGradients {
  key: string;
  sky: CanvasGradient;
  sunOuter: CanvasGradient;
  cinema: CanvasGradient;
  focus: CanvasGradient;
  lowHp: CanvasGradient;
}
let frameGradients: FrameGradients | null = null;

function getFrameGradients(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  biome: string,
  pal: (typeof BIOMES)['frontier']
): FrameGradients {
  const key = `${W}x${H}:${biome}`;
  if (frameGradients && frameGradients.key === key) return frameGradients;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.52, pal.skyMid);
  sky.addColorStop(0.86, pal.skyBottom);
  sky.addColorStop(1, pal.hillFar);

  const sunX = W * 0.8;
  const sunY = Math.max(70, H * 0.19);
  const sunOuter = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.max(240, W * 0.28));
  sunOuter.addColorStop(0, pal.sunColor);
  sunOuter.addColorStop(
    0.14,
    biome === 'scrapyard'
      ? 'rgba(255, 168, 88, 0.34)'
      : biome === 'citadel'
        ? 'rgba(248, 130, 120, 0.24)'
        : 'rgba(255, 232, 185, 0.3)'
  );
  sunOuter.addColorStop(0.45, biome === 'scrapyard' ? 'rgba(217, 119, 54, 0.11)' : 'rgba(210, 195, 165, 0.08)');
  sunOuter.addColorStop(1, 'rgba(0, 0, 0, 0)');

  const cinema = ctx.createRadialGradient(
    W * 0.5,
    H * 0.48,
    Math.min(W, H) * 0.34,
    W * 0.5,
    H * 0.5,
    Math.max(W, H) * 0.76
  );
  cinema.addColorStop(0, 'rgba(0,0,0,0)');
  cinema.addColorStop(1, 'rgba(6, 9, 13, 0.42)');

  const focus = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.28,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.72
  );
  focus.addColorStop(0, 'rgba(14, 116, 144, 0.03)');
  focus.addColorStop(0.75, 'rgba(8, 47, 73, 0.2)');
  focus.addColorStop(1, 'rgba(2, 18, 30, 0.5)');

  // Alpha is baked at 1 and scaled with globalAlpha at draw time for the pulse.
  const lowHp = ctx.createRadialGradient(
    W * 0.5,
    H * 0.5,
    Math.min(W, H) * 0.3,
    W * 0.5,
    H * 0.5,
    Math.max(W, H) * 0.72
  );
  lowHp.addColorStop(0, 'rgba(185, 28, 28, 0)');
  lowHp.addColorStop(1, 'rgba(185, 28, 28, 1)');

  frameGradients = { key, sky, sunOuter, cinema, focus, lowHp };
  return frameGradients;
}

export function drawWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  recoil = 0,
  scale = 1,
  weaponSkin?: WeaponSkinDef
) {
  const def = WEAPONS[weaponId];
  const elite = weaponSkin && weaponSkin.id !== 'standard' ? weaponSkin : null;
  const accent = elite ? elite.accentColor : def.color;
  const grip = elite ? elite.gripColor : '#1e293b';

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-recoil * 0.55, 0);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';

  // Polymer pistol grip with checkering
  ctx.fillStyle = grip;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(3, 2);
  ctx.lineTo(1, 12);
  ctx.lineTo(-6, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const gunMetal = (y: number, h: number, top = '#64748b', mid = '#334155', bot = '#0f172a') => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, elite ? elite.metalTop : top);
    g.addColorStop(0.42, elite ? elite.metalMid : mid);
    g.addColorStop(1, elite ? elite.metalBot : bot);
    return g;
  };

  switch (weaponId) {
    case 'pistol': {
      // Lower frame + trigger guard
      ctx.fillStyle = grip;
      ctx.fillRect(-4, -1, 19, 5);
      ctx.strokeRect(-4, -1, 19, 5);
      // Brushed / anodized slide
      ctx.fillStyle = gunMetal(-5, 6, '#94a3b8', '#475569', '#1e293b');
      ctx.fillRect(-5, -5, 22, 5.5);
      ctx.strokeRect(-5, -5, 22, 5.5);
      if (elite) {
        ctx.fillStyle = accent;
        ctx.fillRect(-2, -3.2, 13, 1.4);
      }
      // Slide serrations
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (let sx = -3; sx <= 1; sx += 2) {
        ctx.beginPath();
        ctx.moveTo(sx, -4.5);
        ctx.lineTo(sx, -0.5);
        ctx.stroke();
      }
      // Barrel tip & glowing night sight
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(17, -4, 3.5, 3);
      ctx.fillStyle = accent;
      ctx.fillRect(13, -6.5, 3, 2);
      break;
    }
    case 'shotgun': {
      // Stock
      ctx.fillStyle = elite ? grip : '#78350f';
      ctx.beginPath();
      ctx.moveTo(-15, -1);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, 3);
      ctx.lineTo(-15, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Receiver
      ctx.fillStyle = gunMetal(-5, 9, '#64748b', '#334155', '#111827');
      ctx.fillRect(-6, -5, 16, 8);
      ctx.strokeRect(-6, -5, 16, 8);
      // Barrel + mag tube
      ctx.fillStyle = gunMetal(-5, 4, '#94a3b8', '#475569', '#0f172a');
      ctx.fillRect(10, -5, 19, 3.8);
      ctx.strokeRect(10, -5, 19, 3.8);
      ctx.fillStyle = grip;
      ctx.fillRect(10, -0.5, 15, 3);
      // Ribbed pump
      ctx.fillStyle = elite ? elite.metalMid : '#92400e';
      ctx.fillRect(10, 0.5, 11, 4.8);
      ctx.strokeRect(10, 0.5, 11, 4.8);
      ctx.fillStyle = elite ? accent : '#b45309';
      ctx.fillRect(12, 1, 2, 3.5);
      ctx.fillRect(16, 1, 2, 3.5);
      // Heat shield holes & brass shell port
      ctx.fillStyle = elite ? accent : '#f59e0b';
      ctx.fillRect(2, -3.5, 4.5, 2.5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(27, -5.5, 3, 5);
      break;
    }
    case 'smg': {
      // Tactical stock
      ctx.fillStyle = grip;
      ctx.fillRect(-13, -3, 7, 4);
      ctx.strokeRect(-13, -3, 7, 4);
      // Receiver body
      ctx.fillStyle = gunMetal(-6, 10, '#475569', '#1e293b', '#0f172a');
      ctx.fillRect(-6, -6, 24, 9.5);
      ctx.strokeRect(-6, -6, 24, 9.5);
      // Extended curved mag
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(4, 3);
      ctx.lineTo(9, 3);
      ctx.lineTo(10.5, 13);
      ctx.lineTo(5.5, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Holographic red-dot sight
      ctx.fillStyle = grip;
      ctx.fillRect(-1, -10, 9, 4);
      ctx.fillStyle = accent;
      ctx.fillRect(2, -9.2, 3, 2);
      // Suppressor barrel
      ctx.fillStyle = gunMetal(-4, 5, '#64748b', '#334155', '#0f172a');
      ctx.fillRect(18, -3.5, 9, 4.5);
      ctx.strokeRect(18, -3.5, 9, 4.5);
      // Energy accent strip
      ctx.fillStyle = accent;
      ctx.fillRect(1, -2.5, 14, 2);
      break;
    }
    case 'rail': {
      // Heavy bullpup chassis
      ctx.fillStyle = grip;
      ctx.fillRect(-15, -5, 10, 9);
      ctx.strokeRect(-15, -5, 10, 9);
      ctx.fillStyle = gunMetal(-6, 10, '#64748b', '#334155', '#0f172a');
      ctx.fillRect(-8, -6, 40, 10);
      ctx.strokeRect(-8, -6, 40, 10);
      // Twin magnetic rails with glowing plasma core
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, -4.5, 24, 7);
      ctx.fillStyle = accent;
      ctx.fillRect(9, -2.2, 22, 2.6);
      // Scope optic
      ctx.fillStyle = elite ? elite.metalMid : '#334155';
      ctx.fillRect(-1, -11, 14, 5);
      ctx.strokeRect(-1, -11, 14, 5);
      ctx.fillStyle = elite ? accent : def.glowColor;
      ctx.fillRect(11, -10.2, 2.5, 3.4);
      // Muzzle capacitor prongs
      ctx.fillStyle = elite ? elite.metalTop : '#94a3b8';
      ctx.fillRect(30, -6.5, 5, 2.8);
      ctx.fillRect(30, 1.8, 5, 2.8);
      ctx.fillStyle = elite ? accent : def.glowColor;
      ctx.fillRect(31, -3.5, 3.5, 5);
      break;
    }
    case 'grenade': {
      // Stock
      ctx.fillStyle = grip;
      ctx.fillRect(-15, -3, 8, 7);
      ctx.strokeRect(-15, -3, 8, 7);
      // Revolving grenade drum
      ctx.fillStyle = gunMetal(-7, 13, '#64748b', '#334155', '#111827');
      ctx.beginPath();
      ctx.roundRect(-8, -6.5, 30, 12, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = elite ? elite.metalMid : '#475569';
      ctx.beginPath();
      ctx.arc(6, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Amber / accented chambers
      ctx.fillStyle = elite ? accent : '#f59e0b';
      ctx.beginPath();
      ctx.arc(4, -3, 2, 0, Math.PI * 2);
      ctx.arc(8, -3, 2, 0, Math.PI * 2);
      ctx.arc(6, 3, 2, 0, Math.PI * 2);
      ctx.fill();
      // Wide launcher bore
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(21, -6.5, 6.5, 13);
      ctx.strokeRect(21, -6.5, 6.5, 13);
      ctx.fillStyle = elite ? accent : '#ef4444';
      ctx.fillRect(14, -6.5, 4, 2);
      break;
    }
    case 'flamer': {
      // Industrial burner chassis
      ctx.fillStyle = gunMetal(-5, 9, '#b91c1c', '#7f1d1d', '#450a0a');
      ctx.fillRect(-10, -5, 31, 8.5);
      ctx.strokeRect(-10, -5, 31, 8.5);
      // Under-barrel pressurized fuel canister
      ctx.fillStyle = elite ? elite.metalMid : '#eab308';
      ctx.beginPath();
      ctx.roundRect(-1, 3, 17, 7.5, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = elite ? accent : '#fef08a';
      ctx.fillRect(2, 4.2, 11, 2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 3, 2, 7.5);
      ctx.fillRect(11, 3, 2, 7.5);
      // Perforated nozzle shroud + pilot flame
      ctx.fillStyle = grip;
      ctx.fillRect(20, -4.5, 9, 7.5);
      ctx.strokeRect(20, -4.5, 9, 7.5);
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.arc(30, -1, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'spread': {
      // Heavy double-flared Spread Cannon
      ctx.fillStyle = elite ? grip : '#7f1d1d';
      ctx.fillRect(-14, -4, 9, 8);
      ctx.strokeRect(-14, -4, 9, 8);
      ctx.fillStyle = gunMetal(-6.5, 13, '#dc2626', '#991b1b', '#450a0a');
      ctx.beginPath();
      ctx.roundRect(-7, -6.5, 25, 12, 3);
      ctx.fill();
      ctx.stroke();
      // Glowing side energy fins
      ctx.fillStyle = elite ? accent : '#ffd54f';
      ctx.fillRect(-1, -4.5, 14, 2.5);
      ctx.fillRect(-1, 1.5, 14, 2.5);
      // Flared multi-vector barrel cone
      ctx.fillStyle = gunMetal(-8, 16, '#94a3b8', '#475569', '#0f172a');
      ctx.beginPath();
      ctx.moveTo(16, -5);
      ctx.lineTo(28, -9);
      ctx.lineTo(28, 8);
      ctx.lineTo(16, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Core emitter inside cone
      ctx.fillStyle = elite ? accent : '#ff4d4f';
      ctx.fillRect(25, -6, 3.5, 11);
      ctx.fillStyle = '#fff3a6';
      ctx.fillRect(26, -3, 2, 5);
      break;
    }
  }

  ctx.restore();
}

export function renderFrame(ctx: CanvasRenderingContext2D, state: RenderContextState) {
  const { width: W, height: H, dpr, cam, camZoom, elapsed, level: L, player, view } = state;
  const pal = BIOMES[L.biome];

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();

  // Pixel budget: at high DPR on a large canvas the backing store can exceed
  // 8 MP (e.g. 1080p @ DPR 2), where full-screen pattern/gradient fills and
  // dense weather dominate frame time. Above ~3.2 MP, trim decorative counts
  // (stars, clouds, rain, bloom lights) and skip the film-grain pass; gameplay
  // readability layers are never reduced. Phone landscape stays full detail.
  const backingPixels = W * H * dpr * dpr;
  const lowDetail = backingPixels > 3_200_000;

  const grads = getFrameGradients(ctx, W, H, L.biome, pal);
  ctx.fillStyle = grads.sky;
  ctx.fillRect(0, 0, W, H);

  // Subtle high-altitude stars in Citadel
  if (L.biome === 'citadel') {
    ctx.fillStyle = 'rgba(220,235,255,0.7)';
    for (let i = 0; i < (lowDetail ? 24 : 48); i++) {
      const sx = ((hash(i * 19.3) * W - cam * 0.025) % W + W) % W;
      const sy = hash(i * 31.7) * H * 0.44;
      const r = 0.65 + (i % 3) * 0.45;
      ctx.globalAlpha = 0.25 + 0.45 * Math.sin(elapsed * 2.2 + i);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Occasional subtle distant lightning sheet flash in Citadel storms
  const lightningPhase = L.biome === 'citadel' ? Math.sin(elapsed * 0.9) * Math.sin(elapsed * 7.3) : 0;
  if (lightningPhase > 0.94) {
    ctx.fillStyle = 'rgba(186, 215, 255, 0.14)';
    ctx.fillRect(0, 0, W, H * 0.65);
  }

  // Sun / Moon with multi-stage atmospheric scattering halo (cached gradient)
  const sunX = W * 0.8;
  const sunY = Math.max(70, H * 0.19);
  ctx.fillStyle = grads.sunOuter;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = pal.sunColor;
  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Volumetric diagonal sun shafts (god rays) cutting through overcast haze
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rayAlpha = L.biome === 'citadel' ? 0.035 : L.biome === 'scrapyard' ? 0.055 : 0.06;
  const rayCount = lowDetail ? 2 : 4;
  for (let i = 0; i < rayCount; i++) {
    const spread = (i - (rayCount - 1) / 2) * 0.24;
    const rx = sunX + spread * W * 0.45;
    const rayW = 75 + (i % 2) * 55;
    const rGrad = ctx.createLinearGradient(rx, sunY - 20, rx - H * 0.48, H);
    rGrad.addColorStop(0, `rgba(255, 236, 196, ${rayAlpha})`);
    rGrad.addColorStop(0.55, `rgba(255, 218, 168, ${rayAlpha * 0.38})`);
    rGrad.addColorStop(1, 'rgba(255, 210, 160, 0)');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(rx - 18, sunY - 20);
    ctx.lineTo(rx + 28, sunY - 20);
    ctx.lineTo(rx - H * 0.48 + rayW, H);
    ctx.lineTo(rx - H * 0.48 - rayW * 0.55, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Soft volumetric layered cloud banks (radial puffs instead of rounded boxes)
  const drawCloudBank = (cx: number, cy: number, cw: number, ch: number, colRgb: string, a: number) => {
    for (let k = 0; k < 4; k++) {
      const ox = (k - 1.5) * cw * 0.22;
      const oy = Math.sin(k * 1.9) * ch * 0.25;
      const rad = ch * (0.75 + (k % 2) * 0.38);
      const cg = ctx.createRadialGradient(cx + ox, cy + oy, rad * 0.12, cx + ox, cy + oy, rad * 1.45);
      cg.addColorStop(0, `rgba(${colRgb}, ${a})`);
      cg.addColorStop(0.55, `rgba(${colRgb}, ${a * 0.45})`);
      cg.addColorStop(1, `rgba(${colRgb}, 0)`);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, Math.max(0.01, rad * 1.9), Math.max(0.01, rad * 0.85), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const cloudRgb =
    L.biome === 'citadel'
      ? '150, 155, 195'
      : L.biome === 'scrapyard'
      ? '235, 175, 128'
      : '216, 224, 232';
  for (let i = 0; i < (lowDetail ? 3 : 6); i++) {
    const span = W + 520;
    const cx = (((i * 320 + elapsed * (4 + (i % 3) * 2.5) - cam * 0.08) % span) + span) % span - 260;
    const cy = 52 + (i % 3) * 46;
    drawCloudBank(cx, cy, 240 + (i % 3) * 90, 34 + (i % 2) * 14, cloudRgb, L.biome === 'citadel' ? 0.16 : 0.22);
  }

  // Rolling parallax jagged mountain ridges with subtle sunlit rim lighting
  const gy = view.oy + (620 - view.top) * view.scale;
  const drawMountainLayer = (
    par: number,
    base: number,
    amp: number,
    color: string,
    rimColor: string,
    stepFreq: number
  ) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    const pts: Array<[number, number]> = [];
    for (let x = 0; x <= W + 20; x += 20) {
      const worldX = x + cam * par;
      const ridge =
        Math.abs(Math.sin(worldX * stepFreq + L.biomeIndex * 1.4)) * 0.68 +
        Math.abs(Math.sin(worldX * stepFreq * 2.7 + 0.9)) * 0.24 +
        Math.sin(worldX * stepFreq * 5.2) * 0.08;
      const y = base - ridge * amp;
      pts.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, base - amp, 0, base + 90);
    mg.addColorStop(0, color);
    mg.addColorStop(1, 'rgba(12, 16, 20, 0.96)');
    ctx.fillStyle = mg;
    ctx.fill();

    // Sunlit atmospheric crest line
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  };
  drawMountainLayer(
    0.11,
    gy - 22,
    158 * view.scale,
    pal.hillFar,
    L.biome === 'citadel'
      ? 'rgba(220, 140, 145, 0.16)'
      : L.biome === 'scrapyard'
      ? 'rgba(255, 198, 138, 0.2)'
      : 'rgba(235, 224, 192, 0.2)',
    0.0041
  );

  // Deep atmospheric valley fog band separating far mountains from industrial skyline
  const mist = ctx.createLinearGradient(0, gy - 145 * view.scale, 0, gy + 55 * view.scale);
  mist.addColorStop(0, 'rgba(255,255,255,0)');
  mist.addColorStop(
    0.68,
    L.biome === 'citadel'
      ? 'rgba(120, 52, 68, 0.2)'
      : L.biome === 'scrapyard'
      ? 'rgba(210, 138, 86, 0.24)'
      : 'rgba(196, 184, 156, 0.2)'
  );
  mist.addColorStop(1, 'rgba(15, 20, 26, 0.16)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, gy - 145 * view.scale, W, 200 * view.scale);

  // Detailed mid-ground silhouettes with cross-braced towers & rising industrial smoke plumes
  const drawSmokePlume = (sx: number, sy: number, seed: number) => {
    for (let k = 0; k < 5; k++) {
      const t = ((elapsed * 0.28 + k * 0.2 + seed) % 1);
      const px = sx - t * 65 * view.scale + Math.sin(elapsed * 1.1 + k) * 6;
      const py = sy - t * 88 * view.scale;
      const rad = (10 + t * 26) * view.scale;
      ctx.fillStyle = `rgba(38, 42, 48, ${(1 - t) * 0.24})`;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (L.biome === 'frontier') {
    for (let i = 0; i < 4; i++) {
      const x = (((i * 440 - cam * 0.21) % (W + 440)) + (W + 440)) % (W + 440) - 140;
      const th = (155 + (i % 2) * 38) * view.scale;
      const topY = gy - th;
      // Lattice radio tower
      ctx.strokeStyle = 'rgba(22, 30, 28, 0.56)';
      ctx.lineWidth = Math.max(1.2, 2.2 * view.scale);
      ctx.beginPath();
      ctx.moveTo(x - 14 * view.scale, gy + 50);
      ctx.lineTo(x - 2 * view.scale, topY);
      ctx.lineTo(x + 2 * view.scale, topY);
      ctx.lineTo(x + 14 * view.scale, gy + 50);
      for (let r = 0; r < 5; r++) {
        const y0 = topY + (r / 5) * th;
        const y1 = topY + ((r + 1) / 5) * th;
        const w0 = (2 + (r / 5) * 12) * view.scale;
        const w1 = (2 + ((r + 1) / 5) * 12) * view.scale;
        ctx.moveTo(x - w0, y0);
        ctx.lineTo(x + w1, y1);
        ctx.moveTo(x + w0, y0);
        ctx.lineTo(x - w1, y1);
      }
      ctx.stroke();
      // Aviation strobe
      const strobe = Math.sin(elapsed * 3.8 + i * 2.1);
      if (strobe > 0.2) {
        const bg = ctx.createRadialGradient(x, topY, 0, x, topY, 18 * view.scale);
        bg.addColorStop(0, 'rgba(255, 70, 60, 0.9)');
        bg.addColorStop(1, 'rgba(255, 70, 60, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(x, topY, 18 * view.scale, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle industrial smoke stack next to every second tower
      if (i % 2 === 1) {
        const sx = x + 68 * view.scale;
        ctx.fillStyle = 'rgba(26, 32, 30, 0.54)';
        ctx.fillRect(sx - 9 * view.scale, gy - 82 * view.scale, 18 * view.scale, 130 * view.scale);
        drawSmokePlume(sx, gy - 84 * view.scale, i * 0.37);
      }
    }
  } else if (L.biome === 'scrapyard') {
    for (let i = 0; i < 4; i++) {
      const x = (((i * 420 - cam * 0.24) % (W + 420)) + (W + 420)) % (W + 420) - 160;
      ctx.fillStyle = 'rgba(42, 24, 18, 0.58)';
      ctx.fillRect(x, gy - 175 * view.scale, 16 * view.scale, 230 * view.scale);
      ctx.fillRect(x - 16 * view.scale, gy - 175 * view.scale, 112 * view.scale, 12 * view.scale);
      ctx.fillRect(x + 68 * view.scale, gy - 163 * view.scale, 3 * view.scale, 54 * view.scale);
      // Distant flare stack flame
      if (i % 2 === 0) {
        const sx = x - 52 * view.scale;
        ctx.fillRect(sx - 6 * view.scale, gy - 120 * view.scale, 12 * view.scale, 180 * view.scale);
        const fRad = (16 + Math.sin(elapsed * 14 + i) * 4) * view.scale;
        const fg = ctx.createRadialGradient(sx, gy - 124 * view.scale, 1, sx, gy - 124 * view.scale, fRad);
        fg.addColorStop(0, 'rgba(255, 240, 180, 0.9)');
        fg.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
        fg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(sx, gy - 124 * view.scale, fRad, 0, Math.PI * 2);
        ctx.fill();
        drawSmokePlume(sx, gy - 130 * view.scale, i * 0.5);
      }
    }
  } else if (L.biome === 'citadel') {
    for (let i = 0; i < 5; i++) {
      const x = (((i * 340 - cam * 0.22) % (W + 340)) + (W + 340)) % (W + 340) - 120;
      const bh = (128 + (i % 3) * 52) * view.scale;
      ctx.fillStyle = 'rgba(12, 14, 24, 0.68)';
      ctx.fillRect(x, gy - bh, 58 * view.scale, bh + 110);
      // Subtle lit industrial windows
      for (let wy = 18; wy < bh - 24; wy += 24) {
        if (hash(i * 17 + wy) > 0.45) {
          ctx.fillStyle = hash(wy * 3 + i) > 0.7 ? 'rgba(251, 146, 60, 0.45)' : 'rgba(148, 197, 255, 0.26)';
          ctx.fillRect(x + 10 * view.scale, gy - bh + wy * view.scale, 10 * view.scale, 5 * view.scale);
          ctx.fillRect(x + 34 * view.scale, gy - bh + wy * view.scale, 10 * view.scale, 5 * view.scale);
        }
      }
    }
  }

  // Subtle distant railway viaduct arches + low town blocks along the valley floor
  const viaductY = gy - 26 * view.scale;
  ctx.fillStyle = L.biome === 'citadel' ? 'rgba(10, 12, 20, 0.45)' : 'rgba(22, 28, 34, 0.34)';
  ctx.fillRect(0, viaductY, W, 6 * view.scale);
  for (let vx = (((-cam * 0.17) % 110) + 110) % 110 - 110; vx < W + 110; vx += 110) {
    ctx.fillRect(vx, viaductY + 6 * view.scale, 14 * view.scale, 58 * view.scale);
    if (hash(Math.floor(vx * 0.1)) > 0.45) {
      ctx.fillRect(vx + 28 * view.scale, viaductY - 14 * view.scale, 34 * view.scale, 14 * view.scale);
    }
  }

  drawMountainLayer(
    0.27,
    gy + 16,
    92 * view.scale,
    pal.hillMid,
    'rgba(255,255,255,0.06)',
    0.0068
  );

  // World transform with shake + zoom
  ctx.save();
  ctx.translate(state.shakeX, state.shakeY);
  const zs = view.scale * camZoom;
  ctx.translate(view.ox + (view.w * view.scale) / 2, view.oy + (620 - view.top) * view.scale);
  ctx.scale(zs, zs);
  ctx.translate(-(cam + view.w / 2), -620);

  // Zoom-aware horizontal culling window so Recon Zoom never clips edges
  const effectiveZoom = Math.min(1, camZoom || 1);
  const halfExtra = (view.w / effectiveZoom - view.w) * 0.5 + 160;
  const leftCull = cam - halfExtra;
  const rightCull = cam + view.w + halfExtra;

  // Air-time cool tint vignette in world space when triggered by stomp
  if (player.airTime) {
    ctx.fillStyle = 'rgba(255, 224, 102, 0.06)';
    ctx.fillRect(leftCull - 60, 0, rightCull - leftCull + 120, 900);
  }

  // Platforms
  for (const p of L.platforms) {
    if (p.x + p.w < leftCull || p.x > rightCull) continue;
    drawPlatform(ctx, p, pal, elapsed, L.id);
  }

  // Realistic World Architecture, Trains, Vehicles & Tactical Cover Props
  if (L.props) {
    for (const pr of L.props) {
      if (pr.broken) continue;
      if (pr.x + pr.w < leftCull - 60 || pr.x > rightCull + 60) continue;
      drawWorldProp(ctx, pr, pal, elapsed);
    }
  }

  // Persistent Scorch Craters & Cooling Ember Rings from Explosions
  if (state.scorchMarks && state.scorchMarks.length > 0) {
    for (const sm of state.scorchMarks) {
      if (sm.x + sm.radius < leftCull || sm.x - sm.radius > rightCull) continue;
      const age = Math.max(0, elapsed - sm.createdAt);
      ctx.save();
      ctx.globalAlpha = sm.alpha;
      const sg = ctx.createRadialGradient(sm.x, sm.y + 1, sm.radius * 0.12, sm.x, sm.y + 1, sm.radius);
      sg.addColorStop(0, 'rgba(9, 10, 14, 0.92)');
      sg.addColorStop(0.55, 'rgba(24, 24, 27, 0.68)');
      sg.addColorStop(1, 'rgba(24, 24, 27, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(sm.x, sm.y + 1, Math.max(0.01, sm.radius), Math.max(0.01, sm.radius * 0.24), 0, 0, Math.PI * 2);
      ctx.fill();
      // Cooling ember rim for freshly blasted craters
      if (age < 5.5) {
        const heat = (1 - age / 5.5) * (0.45 + 0.18 * Math.sin(elapsed * 9 + sm.x));
        ctx.strokeStyle = `rgba(251, 146, 60, ${heat.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sm.x, sm.y + 1, Math.max(0.01, sm.radius * 0.56), Math.max(0.01, sm.radius * 0.12), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Spikes
  for (const sp of L.spikes) {
    if (sp.x + sp.w < leftCull || sp.x > rightCull) continue;
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 2.2;
    for (let x = sp.x; x < sp.x + sp.w - 8; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, sp.y);
      ctx.lineTo(x + 7, sp.y - 22);
      ctx.lineTo(x + 14, sp.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#64748b';
    ctx.fillRect(sp.x, sp.y - 4, sp.w, 5);
  }

  // Tactical Pneumatic Jump Pads
  for (const s of L.springs) {
    if (s.x < leftCull || s.x > rightCull) continue;
    const compress = s.bounceT && s.bounceT > 0 ? Math.sin(s.bounceT * 28) * 10 : 0;
    const topY = s.y - 30 + compress;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(s.x - 24, s.y - 8, 48, 8);
    // Hydraulic pistons
    ctx.fillStyle = '#64748b';
    ctx.fillRect(s.x - 16, topY + 6, 6, Math.max(2, s.y - 8 - (topY + 6)));
    ctx.fillRect(s.x + 10, topY + 6, 6, Math.max(2, s.y - 8 - (topY + 6)));
    // Glowing pneumatic core
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.72 + Math.sin(elapsed * 6) * 0.2;
    ctx.fillRect(s.x - 8, topY + 7, 16, Math.max(2, s.y - 9 - (topY + 7)));
    ctx.globalAlpha = 1;
    // Armored hazard deck pad
    roundedRect(ctx, s.x - 26, topY - 4, 52, 11, 3, '#334155', '#0f172a', 2.4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(s.x - 20, topY - 2, 40, 3);
    // Up chevron
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x - 7, topY - 9 - Math.sin(elapsed * 6) * 2);
    ctx.lineTo(s.x, topY - 15 - Math.sin(elapsed * 6) * 2);
    ctx.lineTo(s.x + 7, topY - 9 - Math.sin(elapsed * 6) * 2);
    ctx.stroke();
  }

  // Explosive Barrels
  for (const b of L.barrels) {
    if (!b.alive) continue;
    if (b.x + b.w < leftCull || b.x > rightCull) continue;
    drawBarrel(ctx, b, elapsed);
  }

  // Tactical Supply / Ammo Boxes (weathered steel crate + ground contact shadow)
  for (const b of L.blocks) {
    if (b.x + b.w < leftCull || b.x > rightCull) continue;
    const off = b.bump > 0 ? -Math.sin((b.bump / 0.2) * Math.PI) * 12 : 0;
    const bx = b.x;
    const by = b.y + off;
    const isWeapon = b.loot === 'weapon';
    const fill = b.hit ? '#2a2f36' : isWeapon ? '#6d471d' : '#3a4236';
    const trim = b.hit ? '#475569' : isWeapon ? '#d97706' : '#84a353';
    // Ambient shadow underneath
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(bx + 2, by + b.h, b.w - 4, 5);
    roundedRect(ctx, bx, by, b.w, b.h, 3, fill, 'rgba(8,10,12,0.85)', 1.6);
    if (!b.hit) {
      const cg = ctx.createLinearGradient(bx, by, bx, by + b.h);
      cg.addColorStop(0, 'rgba(255,255,255,0.12)');
      cg.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = cg;
      ctx.fillRect(bx, by, b.w, b.h);
      ctx.fillStyle = trim;
      ctx.fillRect(bx + 3, by + 3, b.w - 6, 5);
      ctx.fillRect(bx + 3, by + b.h - 7, b.w - 6, 3.5);
      ctx.fillStyle = 'rgba(15,18,22,0.85)';
      ctx.font = '800 16px "Archivo Black", system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(isWeapon ? '!' : '$', bx + b.w / 2, by + 28);
      // Corner rivets
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(bx + 5, by + 5, 2, 2);
      ctx.fillRect(bx + b.w - 7, by + 5, 2, 2);
      ctx.fillRect(bx + 5, by + b.h - 7, 2, 2);
      ctx.fillRect(bx + b.w - 7, by + b.h - 7, 2, 2);
    }
  }

  // Metallic Tactical Credits
  for (const c of L.coins) {
    if (c.taken || c.x < leftCull || c.x > rightCull) continue;
    const cy = c.y + Math.sin(elapsed * 3.4 + c.phase) * 3.8;
    const sq = Math.abs(Math.cos(elapsed * 3.4 + c.phase)) * 0.65 + 0.35;
    const r = c.big ? 13 : 10.5;
    ctx.save();
    ctx.translate(c.x, cy);
    ctx.scale(sq, 1);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, -r * 0.4);
    ctx.lineTo(r * 0.85, r * 0.4);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, r * 0.4);
    ctx.lineTo(-r * 0.85, -r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Secret star
  if (L.secret && !L.secret.taken) {
    const sy = L.secret.y + Math.sin(elapsed * 2.8) * 6;
    ctx.save();
    ctx.translate(L.secret.x, sy);
    ctx.rotate(Math.sin(elapsed * 2) * 0.12);
    ctx.fillStyle = '#ff6b9d';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('★', 0, 6);
    ctx.restore();
  }

  // Key & Gate
  if (L.gate && !L.gate.open) {
    const gt = L.gate;
    roundedRect(ctx, gt.x, gt.y, gt.w, gt.h, 6, '#9c5a2c', '#162b45', 3);
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3;
    for (let y = gt.y + 20; y < gt.y + gt.h - 10; y += 28) {
      ctx.beginPath();
      ctx.moveTo(gt.x + 5, y);
      ctx.lineTo(gt.x + gt.w - 5, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = '800 10px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('KEY', gt.x + gt.w / 2, gt.y + gt.h / 2 + 4);
  }
  if (L.key && !L.key.taken) {
    const ky = L.key.y + Math.sin(elapsed * 3.2) * 6;
    ctx.save();
    ctx.translate(L.key.x, ky);
    ctx.fillStyle = '#ffd54f';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-8, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(2, -3.5, 18, 7);
    ctx.strokeRect(2, -3.5, 18, 7);
    ctx.fillRect(14, 3.5, 4, 6);
    ctx.restore();
  }

  // Weapon Pickups
  for (const wp of L.weaponPickups) {
    if (wp.taken || wp.x < leftCull || wp.x > rightCull) continue;
    drawWeaponPickup(ctx, wp, elapsed);
  }

  // Powerups
  const puMeta = {
    heart: { bg: '#ff5d73', label: '♥' },
    shield: { bg: '#38bdf8', label: '◈' },
    feather: { bg: '#c084fc', label: '↑↑' },
    magnet: { bg: '#fbbf24', label: '∪' },
    overdrive: { bg: '#fb7185', label: '⚡' },
  };
  for (const pu of L.powerups) {
    if (pu.taken || pu.x < leftCull || pu.x > rightCull) continue;
    const py = pu.y + Math.sin(elapsed * 3 + pu.phase) * 5;
    const m = puMeta[pu.type];
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pu.x, py, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = m.bg;
    ctx.font = '900 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(m.label, pu.x, py + 6);
    ctx.restore();
  }

  // Checkpoints
  for (const cp of L.checkpoints) {
    if (cp.x < leftCull || cp.x > rightCull) continue;
    ctx.fillStyle = '#162b45';
    ctx.fillRect(cp.x, cp.y, 6, 54);
    ctx.fillStyle = cp.active ? '#22c55e' : '#94a3b8';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cp.x + 6, cp.y + 3);
    ctx.lineTo(cp.x + 38, cp.y + 15);
    ctx.lineTo(cp.x + 6, cp.y + 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(cp.x + 3, cp.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Wooden signs
  ctx.font = '800 11px "Bricolage Grotesque", system-ui';
  ctx.textAlign = 'center';
  for (const sg of L.signs) {
    if (sg.x < leftCull || sg.x > rightCull) continue;
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(sg.x - 3, sg.y - 52, 6, 52);
    roundedRect(ctx, sg.x - 68, sg.y - 86, 136, 36, 8, '#fffdf5', '#162b45', 2.8);
    ctx.fillStyle = '#162b45';
    ctx.fillText(sg.text, sg.x, sg.y - 64);
  }

  // Goal Extraction Flagpole (omitted in Endless Survival arena)
  if (!L.isSurvival && L.exit >= 0) {
    const ex = L.exit;
    const bossBlocking = L.bossLevel && L.boss && L.boss.alive;
    const coreBlocking = L.exitCore && L.exitCore.alive;
    ctx.save();
    if (bossBlocking || coreBlocking) ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#162b45';
    ctx.lineWidth = 2.5;
    ctx.fillRect(ex, 456, 8, 164);
    ctx.strokeRect(ex, 456, 8, 164);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(ex + 4, 448, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const wave = Math.sin(elapsed * 5.2) * 5;
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(ex + 8, 460);
    ctx.lineTo(ex + 74, 480 + wave);
    ctx.lineTo(ex + 8, 504);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 18px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('★', ex + 30, 488 + wave * 0.45);
    roundedRect(ctx, ex - 26, 596, 62, 24, 5, '#94a3b8', '#162b45', 2.8);
    ctx.restore();
  }

  // Destructible Armored Exit Bunker Core guarding the flagpole!
  if (L.exitCore) {
    const c = L.exitCore;
    if (c.x + c.w >= leftCull && c.x <= rightCull) {
      ctx.save();
      if (c.alive) {
        const flash = c.flash > 0;
        const pulse = Math.sin(elapsed * 9) * 0.5 + 0.5;
        roundedRect(ctx, c.x, c.y, c.w, c.h, 6, flash ? '#ffffff' : '#334155', '#0f172a', 3);
        // Armor plates & hazard stripes
        ctx.fillStyle = '#facc15';
        ctx.fillRect(c.x + 4, c.y + 4, c.w - 8, 10);
        ctx.fillRect(c.x + 4, c.y + c.h - 14, c.w - 8, 10);
        // Dual turret ports
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(c.x - 10, c.y + 28, 16, 12);
        ctx.fillRect(c.x - 10, c.y + 72, 16, 12);
        // Pulsing molten reactor core window
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(c.x + c.w * 0.52, c.y + c.h * 0.5, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flash ? '#fef08a' : '#f97316';
        ctx.globalAlpha = 0.72 + pulse * 0.28;
        ctx.beginPath();
        ctx.arc(c.x + c.w * 0.52, c.y + c.h * 0.5, 12 + pulse * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(c.x + c.w * 0.52, c.y + c.h * 0.5, 5.5, 0, Math.PI * 2);
        ctx.fill();
        // HP Bar
        const bw = c.w + 18;
        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.fillRect(c.x - 9, c.y - 18, bw, 8);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(c.x - 7, c.y - 16, Math.max(0, (bw - 4) * (c.hp / c.maxHp)), 4);
      } else {
        // Destroyed smoking bunker rubble
        roundedRect(ctx, c.x, c.y + c.h - 24, c.w, 24, 4, '#1f2937', '#0f172a', 2.4);
        for (let i = 0; i < 3; i++) {
          const cyc = (elapsed * 0.7 + i * 0.33) % 1;
          ctx.fillStyle = `rgba(148,163,184,${(1 - cyc) * 0.42})`;
          ctx.beginPath();
          ctx.arc(c.x + c.w * 0.5 + Math.sin(elapsed * 2 + i) * 8, c.y + c.h - 28 - cyc * 46, 6 + cyc * 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // Overhead Low Steel Girders (Stage 4 Iron Convoy crouch hazard & Stage 12 Bio-Bunker ceiling)
  if (L.overheadBeams) {
    for (const beam of L.overheadBeams) {
      if (beam.x + beam.w < leftCull || beam.x > rightCull) continue;
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.fillRect(beam.x, beam.y, beam.w, beam.h);
      ctx.strokeRect(beam.x, beam.y, beam.w, beam.h);
      // Hazard stripe warning on underside edge
      ctx.fillStyle = '#facc15';
      ctx.fillRect(beam.x + 2, beam.y + beam.h - 10, beam.w - 4, 8);
      ctx.fillStyle = '#0f172a';
      for (let sx = beam.x + 6; sx < beam.x + beam.w - 12; sx += 18) {
        ctx.fillRect(sx, beam.y + beam.h - 10, 8, 8);
      }
      ctx.restore();
    }
  }

  // Rising Toxic Acid Flood (Stage 7 Acid Ascent)
  if (L.risingHazardY !== undefined) {
    const hy = L.risingHazardY;
    ctx.save();
    const grad = ctx.createLinearGradient(0, hy, 0, hy + 220);
    grad.addColorStop(0, 'rgba(132, 204, 22, 0.92)');
    grad.addColorStop(0.25, 'rgba(34, 197, 94, 0.88)');
    grad.addColorStop(1, 'rgba(20, 83, 45, 0.96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(leftCull - 80, 920);
    for (let x = leftCull - 80; x <= rightCull + 100; x += 26) {
      ctx.lineTo(x, hy + Math.sin(elapsed * 5 + x * 0.04) * 5.5);
    }
    ctx.lineTo(rightCull + 100, 920);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d9f99d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = leftCull - 80; x <= rightCull + 100; x += 26) {
      const yv = hy + Math.sin(elapsed * 5 + x * 0.04) * 5.5;
      if (x === leftCull - 80) ctx.moveTo(x, yv);
      else ctx.lineTo(x, yv);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Ambush flare beacons & hard laser lockdown doors!
  for (const az of L.ambushZones) {
    if (az.active && !az.cleared && az.lockLeft !== undefined && az.lockRight !== undefined) {
      for (const wx of [az.lockLeft, az.lockRight]) {
        ctx.save();
        const beamPulse = Math.sin(elapsed * 26) * 0.2 + 0.8;
        ctx.fillStyle = `rgba(239, 68, 68, ${0.32 * beamPulse})`;
        ctx.fillRect(wx - 7, 0, 14, 720);
        ctx.strokeStyle = '#ff3b30';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(wx, 0);
        ctx.lineTo(wx, 720);
        ctx.stroke();
        // Top & bottom emitter pylons
        roundedRect(ctx, wx - 16, az.y - 16, 32, 18, 4, '#1e293b', '#0f172a', 2.4);
        ctx.fillStyle = '#ff3b30';
        ctx.fillRect(wx - 8, az.y - 11, 16, 6);
        ctx.restore();
      }
    }
    if (az.x < leftCull || az.x > rightCull || az.cleared) continue;
    ctx.save();
    const flarePulse = Math.sin(elapsed * (az.triggered ? 18 : 6)) * 0.5 + 0.5;
    const fy = az.y;
    ctx.fillStyle = az.triggered ? '#ef4444' : '#f97316';
    ctx.globalAlpha = 0.25 + flarePulse * 0.35;
    ctx.beginPath();
    ctx.arc(az.x, fy - 12, 22 + flarePulse * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(az.x - 5, fy - 22, 10, 22);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(az.x, fy - 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Parachute Supply Airdrops!
  for (const sd of L.supplyDrops) {
    if (sd.opened) continue;
    ctx.save();
    const sway = sd.chuteOpen ? Math.sin(elapsed * 2.8 + sd.phase) * 0.12 : 0;
    ctx.translate(sd.x, sd.y);
    ctx.rotate(sway);

    // Parachute canopy + suspension cords
    if (sd.chuteOpen) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-26, -42);
      ctx.lineTo(-14, -14);
      ctx.moveTo(26, -42);
      ctx.lineTo(14, -14);
      ctx.moveTo(0, -48);
      ctx.lineTo(0, -14);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -42, 30, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // High-vis tactical orange canopy stripe
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, -42, 30, Math.PI * 1.32, Math.PI * 1.68);
      ctx.lineTo(0, -42);
      ctx.closePath();
      ctx.fill();
    }

    // Military cargo airdrop crate
    const cg = ctx.createLinearGradient(-18, -16, 18, 18);
    cg.addColorStop(0, '#4d7c0f');
    cg.addColorStop(1, '#365314');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-18, -16, 36, 34, 4);
    ctx.fill();
    ctx.stroke();
    // Yellow air-drop cross straps & flare light
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-18, -3, 36, 6);
    ctx.fillRect(-3, -16, 6, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('DROP', 0, -22);
    ctx.restore();
  }

  // Armored Rotating Bunker Turrets (and smoking destroyed wrecks)
  for (const t of L.turrets) {
    if (t.x < leftCull || t.x > rightCull) continue;
    drawTurret(ctx, t, elapsed);
  }

  // Flying Contra Weapon Capsules & Dropped Emblem Badges
  for (const cap of L.capsules) {
    if (!cap.active || cap.taken || cap.x < leftCull || cap.x > rightCull) continue;
    drawWeaponCapsule(ctx, cap, elapsed);
  }

  // Hanging Cargo Hazards (shoot steel cable or crate to drop onto squads!)
  if (L.hangingHazards) {
    for (const hz of L.hangingHazards) {
      if (hz.broken || hz.x + hz.w < leftCull || hz.x > rightCull) continue;
      ctx.save();
      const cx = hz.x + hz.w * 0.5;
      if (!hz.falling && !hz.fallen) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, hz.anchorY);
        ctx.lineTo(cx, hz.y);
        ctx.stroke();
        // Glowing yellow weakpoint bolt
        const pulse = 0.7 + Math.sin(elapsed * 8) * 0.3;
        ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, hz.y - 4, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.fillStyle = hz.flash && hz.flash > 0 ? '#ffffff' : '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(hz.x, hz.y, hz.w, hz.h, 4);
      ctx.fill();
      ctx.stroke();
      // Hazard diagonal amber stripes
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(hz.x + 5, hz.y + 6, hz.w - 10, 6);
      ctx.fillRect(hz.x + 5, hz.y + hz.h - 12, hz.w - 10, 6);
      ctx.fillStyle = '#0f172a';
      for (let sx = hz.x + 8; sx < hz.x + hz.w - 10; sx += 12) {
        ctx.fillRect(sx, hz.y + 6, 5, 6);
        ctx.fillRect(sx, hz.y + hz.h - 12, 5, 6);
      }
      ctx.restore();
    }
  }

  // Captive Hostages (shoot lock or kick close to rescue!)
  if (L.hostages) {
    for (const h of L.hostages) {
      if (h.gone || h.x + h.w < leftCull || h.x > rightCull) continue;
      ctx.save();
      const bob = h.freed ? Math.abs(Math.sin(elapsed * 14)) * 3 : Math.sin(elapsed * 4) * 1;
      // Body
      ctx.fillStyle = h.freed ? '#10b981' : '#e2e8f0';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(h.x + 5, h.y + 12 - bob, h.w - 10, 20, 4);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(h.x + h.w * 0.5, h.y + 8 - bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Legs
      ctx.fillStyle = '#334155';
      ctx.fillRect(h.x + 7, h.y + 30 - bob, 5, 10);
      ctx.fillRect(h.x + 16, h.y + 30 - bob, 5, 10);
      if (!h.freed) {
        // Steel cage bars around hostage
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(h.x - 4, h.y - 6, h.w + 8, h.h + 8);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.85)';
        ctx.lineWidth = 1.6;
        for (let bx = h.x + 3; bx < h.x + h.w; bx += 9) {
          ctx.beginPath();
          ctx.moveTo(bx, h.y - 6);
          ctx.lineTo(bx, h.y + h.h + 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#38bdf8';
        ctx.font = '800 9px "Archivo Black", system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('FREE', h.x + h.w * 0.5, h.y - 12);
      } else {
        ctx.fillStyle = '#34d399';
        ctx.font = '800 9px "Archivo Black", system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('SAVED!', h.x + h.w * 0.5, h.y - 12 - bob);
      }
      ctx.restore();
    }
  }

  // Rideable Heavy Minigun Turrets
  if (L.heavyTurrets) {
    for (const mt of L.heavyTurrets) {
      if (mt.destroyed || mt.x + mt.w < leftCull || mt.x > rightCull) continue;
      ctx.save();
      const tx = mt.x + mt.w * 0.5;
      const ty = mt.y + 14;
      // Armored tripod base
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx - 14, mt.y + mt.h);
      ctx.lineTo(tx, ty + 6);
      ctx.lineTo(tx + 14, mt.y + mt.h);
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Rotating heavy twin barrel
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(mt.active ? mt.aimAngle : -0.05);
      const heatGlow = mt.heat > 0.4 ? `rgba(249, 115, 22, ${mt.heat.toFixed(2)})` : '#64748b';
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-10, -7, 22, 14);
      ctx.strokeRect(-10, -7, 22, 14);
      ctx.fillStyle = heatGlow;
      ctx.fillRect(10, -5, 22, 4);
      ctx.fillRect(10, 1, 22, 4);
      ctx.restore();
      // Diegetic ammo bar & mount prompt
      const ammoPct = mt.ammo / Math.max(1, mt.maxAmmo);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(tx - 20, mt.y - 11, 40, 5);
      ctx.fillStyle = mt.overheatT > 0 ? '#ef4444' : '#facc15';
      ctx.fillRect(tx - 19, mt.y - 10, 38 * ammoPct, 3);
      if (state.nearTurretId === mt.id && !mt.active) {
        ctx.fillStyle = '#fde047';
        ctx.font = '800 9px "Archivo Black", system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('[U] MOUNT', tx, mt.y - 17);
      }
      ctx.restore();
    }
  }

  // Enemies
  for (const e of L.enemies) {
    if (!e.alive || e.x + e.w < leftCull || e.x > rightCull) continue;
    drawEnemy(ctx, e, elapsed);
  }

  // Boss
  if (L.boss && L.boss.alive) {
    drawBoss(ctx, L.boss, elapsed);
  }

  // Active Grapple Hook steel tether
  if (state.grapple && state.grapple.active) {
    ctx.save();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x + player.w * 0.5, player.y + 16);
    ctx.lineTo(state.grapple.anchorX, state.grapple.anchorY);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(state.grapple.anchorX, state.grapple.anchorY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Player (hidden during slow-mo death cam so the tumbling ragdoll collapse is the focal point)
  if (!((state.deathCamT || 0) > 0)) {
    drawPlayer(ctx, player, elapsed, state.isPlaying);
  }

  // Billowing tactical smoke zones (break enemy LOS & grant ambush crits!)
  if (state.smokeZones && state.smokeZones.length > 0) {
    for (const sz of state.smokeZones) {
      const alpha = Math.min(0.88, (sz.life / Math.min(1.6, sz.maxLife)) * 0.88);
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const ox = Math.cos(elapsed * 0.65 + i * 1.1) * (sz.radius * 0.34);
        const oy = Math.sin(elapsed * 0.5 + i * 1.7) * (sz.radius * 0.24);
        const r = sz.radius * (0.58 + (i % 3) * 0.14);
        const sg = ctx.createRadialGradient(sz.x + ox, sz.y + oy, r * 0.12, sz.x + ox, sz.y + oy, r);
        sg.addColorStop(0, `rgba(203, 213, 225, ${(alpha * 0.72).toFixed(3)})`);
        sg.addColorStop(0.65, `rgba(100, 116, 139, ${(alpha * 0.45).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(71, 85, 105, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sz.x + ox, sz.y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Parabolic grenade trajectory preview dots when Grenade Launcher is equipped
  if (state.isPlaying && player.activeWeapon === 'grenade') {
    const gDef = WEAPONS.grenade;
    const gOriginY = player.y + (player.crouching && player.inCover ? 20 : player.crouching ? 30 : 22);
    const gx0 = player.x + player.w / 2 + Math.cos(player.aimAngle) * gDef.barrelLen;
    const gy0 = gOriginY + Math.sin(player.aimAngle) * gDef.barrelLen;
    const gvx = Math.cos(player.aimAngle) * gDef.bulletSpeed;
    const gvy = Math.sin(player.aimAngle) * gDef.bulletSpeed;
    const grav = gDef.gravity || 980;
    ctx.save();
    for (let i = 1; i <= 7; i++) {
      const t = i * 0.085;
      const px = gx0 + gvx * t;
      const py = gy0 + gvy * t + 0.5 * grav * t * t;
      ctx.globalAlpha = Math.max(0.18, 0.72 - i * 0.075);
      ctx.fillStyle = state.lockedTarget ? '#fde047' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(px, py, 2.7 - i * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Tactical Smart-Aim Target Lock Brackets (shows exact button/touch lock-on target)
  if (state.isPlaying && state.lockedTarget) {
    const lt = state.lockedTarget;
    const pulse = 1 + Math.sin(elapsed * 12) * 1.4;
    const r = 16 + pulse;
    const br = 6;
    const def = WEAPONS[player.activeWeapon];
    const crouchY = player.crouching && player.inCover ? 20 : player.crouching ? 30 : 22;
    const mx = player.x + player.w / 2 + Math.cos(player.aimAngle) * def.barrelLen;
    const my = player.y + crouchY + Math.sin(player.aimAngle) * def.barrelLen;
    const isThreat = !!lt.threatening;
    const bracketColor = isThreat ? '#ef4444' : '#fbbf24';
    const labelColor = isThreat ? '#fecaca' : '#fde68a';

    ctx.save();
    // Subtle target tether line from muzzle to locked target
    ctx.strokeStyle = isThreat ? 'rgba(239, 68, 68, 0.36)' : 'rgba(251, 191, 36, 0.28)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(lt.x, lt.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corner lock brackets around target center
    ctx.translate(lt.x, lt.y);
    ctx.strokeStyle = bracketColor;
    ctx.lineWidth = 2.2;
    const corners: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(sx * r, sy * (r - br));
      ctx.lineTo(sx * r, sy * r);
      ctx.lineTo(sx * (r - br), sy * r);
      ctx.stroke();
    }
    ctx.fillStyle = isThreat ? 'rgba(127, 29, 29, 0.85)' : 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(-24, -r - 13, 48, 10);
    ctx.fillStyle = labelColor;
    ctx.font = '800 7px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(lt.label, 0, -r - 5.5);
    ctx.restore();
  }

  // Wet-biome rainwater puddle specular strips & raindrop splash micro-ripples on visible platforms
  const wetBiome = L.biome === 'frontier' || L.biome === 'citadel';
  if (wetBiome) {
    ctx.save();
    for (const p of L.platforms) {
      if (p.x + p.w < leftCull || p.x > rightCull || (p.type === 'bridge' && p.state === 'falling')) continue;
      if (p.type === 'earth' && p.w >= 140) {
        const puddleCount = Math.min(4, Math.floor(p.w / 240));
        for (let k = 0; k < puddleCount; k++) {
          const px = p.x + 85 + k * 240 + hash(p.x + k * 17) * 70;
          if (px + 42 > p.x + p.w) continue;
          const pg = ctx.createRadialGradient(px, p.y + 3, 2, px, p.y + 3, 42);
          pg.addColorStop(0, L.biome === 'citadel' ? 'rgba(148, 197, 255, 0.24)' : 'rgba(214, 228, 240, 0.24)');
          pg.addColorStop(0.65, 'rgba(30, 41, 59, 0.2)');
          pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(px, p.y + 3, 42, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Animated raindrop impact rings along exposed horizontal surfaces
      const splashCount = Math.min(3, Math.max(1, Math.floor(p.w / 210)));
      for (let s = 0; s < splashCount; s++) {
        const seed = p.x * 0.13 + s * 7.7;
        const cycle = (elapsed * 2.4 + hash(seed)) % 1;
        const rx = p.x + 20 + hash(seed + Math.floor(elapsed * 2.4 + hash(seed)) * 13.1) * Math.max(20, p.w - 40);
        const rad = 2 + cycle * 9;
        ctx.strokeStyle = `rgba(226, 232, 240, ${(1 - cycle) * 0.34})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(rx, p.y + 1.8, Math.max(0.01, rad), Math.max(0.01, rad * 0.26), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Dynamic additive lighting pass (muzzle flash, projectiles, burning hostiles, ocular halos, ambush flares, boss core)
  if (state.bloom !== false) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const addLight = (lx: number, ly: number, rad: number, innerCol: string, midCol: string) => {
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      lg.addColorStop(0, innerCol);
      lg.addColorStop(0.42, midCol);
      lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();
    };

    if (player.muzzleFlash > 0) {
      const def = WEAPONS[player.activeWeapon];
      const crouchY = player.crouching ? 30 : 22;
      const lx = player.x + player.w / 2 + Math.cos(player.aimAngle) * (def.barrelLen + 14);
      const ly = player.y + crouchY + Math.sin(player.aimAngle) * (def.barrelLen + 14);
      addLight(lx, ly, 146, 'rgba(255, 224, 150, 0.48)', 'rgba(255, 140, 48, 0.17)');
      if (wetBiome && ly < 640) {
        const refl = ctx.createRadialGradient(lx, 622, 2, lx, 622, 72);
        refl.addColorStop(0, 'rgba(255, 185, 95, 0.26)');
        refl.addColorStop(1, 'rgba(255, 140, 48, 0)');
        ctx.fillStyle = refl;
        ctx.beginPath();
        ctx.ellipse(lx, 622, 72, 9.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Projectile illumination pools (capped at 16 active rounds for guaranteed 60fps on mobile)
    const maxLitBullets = Math.min(lowDetail ? 8 : 16, state.bullets.length);
    for (let i = 0; i < maxLitBullets; i++) {
      const b = state.bullets[i];
      if (b.x < leftCull || b.x > rightCull) continue;
      if (b.flame) {
        addLight(b.x, b.y, 44, 'rgba(255, 155, 45, 0.2)', 'rgba(234, 88, 12, 0.06)');
      } else if (b.piercing) {
        addLight(b.x, b.y, 58, 'rgba(103, 232, 249, 0.28)', 'rgba(124, 58, 237, 0.09)');
      } else {
        addLight(
          b.x,
          b.y,
          b.hostile ? 38 : 34,
          b.hostile ? 'rgba(248, 113, 113, 0.2)' : 'rgba(253, 224, 71, 0.16)',
          'rgba(255, 140, 40, 0.04)'
        );
      }
    }

    for (const e of L.enemies) {
      if (!e.alive || e.x + e.w < leftCull || e.x > rightCull) continue;
      if ((e.burnT || 0) > 0) {
        addLight(e.x + e.w / 2, e.y + e.h * 0.45, 74, 'rgba(251, 146, 60, 0.28)', 'rgba(234, 88, 12, 0.1)');
      }
      if (e.type === 'walker' || e.type === 'sniper' || e.type === 'shield' || e.windup > 0) {
        const ey = e.type === 'walker' ? e.y + e.h * 0.28 : e.y + e.h * 0.2;
        addLight(
          e.x + e.w / 2 + e.dir * 6,
          ey,
          e.windup > 0 ? 44 : 28,
          e.windup > 0 ? 'rgba(255, 77, 79, 0.26)' : 'rgba(239, 68, 68, 0.14)',
          'rgba(220, 38, 38, 0.04)'
        );
      }
    }

    for (const az of L.ambushZones) {
      if (az.cleared || az.x < leftCull || az.x > rightCull) continue;
      addLight(
        az.x,
        az.y - 14,
        az.triggered ? 96 : 64,
        az.triggered ? 'rgba(239, 68, 68, 0.28)' : 'rgba(249, 115, 22, 0.2)',
        'rgba(220, 38, 38, 0.07)'
      );
    }

    for (const t of L.turrets) {
      if (!t.alive || t.x < leftCull || t.x > rightCull) continue;
      if (t.windup > 0) {
        addLight(t.x, t.y - 16, 66, 'rgba(248, 113, 113, 0.34)', 'rgba(239, 68, 68, 0.11)');
      }
    }

    if (L.boss && L.boss.alive) {
      const enraged = L.boss.hp < L.boss.maxHp * 0.5;
      addLight(
        L.boss.x + L.boss.w * 0.5,
        L.boss.y + L.boss.h * 0.48,
        enraged ? 185 : 150,
        enraged ? 'rgba(251, 146, 60, 0.34)' : 'rgba(249, 115, 22, 0.24)',
        'rgba(220, 38, 38, 0.09)'
      );
    }

    if ((player.activeReloadBuffT || 0) > 0) {
      addLight(player.x + player.w / 2, player.y + 20, 56, 'rgba(250, 204, 21, 0.2)', 'rgba(245, 158, 11, 0.06)');
    }
    ctx.restore();
  }

  // 2026 Autonomous Combat & Repair Companion Drone!
  if ((player.droneT || 0) > 0) {
    const dx = player.droneX ?? player.x - 24;
    const dy = player.droneY ?? player.y - 24;
    if (player.droneRepairing) {
      const tx = player.x + player.w * 0.5;
      const ty = player.y + player.h * 0.45;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
      ctx.lineWidth = 4.5 + Math.sin(elapsed * 32) * 1.4;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }
    drawCombatDrone(ctx, dx, dy, elapsed, Boolean(player.droneRepairing));
  }

  // Tumbling knockback ragdoll silhouettes from kicks, blasts & crits
  if (state.ragdolls && state.ragdolls.length > 0) {
    for (const rg of state.ragdolls) {
      const a = Math.max(0, Math.min(1, rg.life / Math.max(0.1, rg.maxLife)));
      ctx.save();
      ctx.globalAlpha = Math.min(0.92, a * 1.4);
      ctx.translate(rg.x + rg.w * 0.5, rg.y + rg.h * 0.5);
      ctx.rotate(rg.rot);
      roundedRect(ctx, -rg.w * 0.44, -rg.h * 0.42, rg.w * 0.88, rg.h * 0.72, 6, rg.color, '#0f172a', 2);
      ctx.fillStyle = rg.trim;
      ctx.fillRect(-rg.w * 0.25, -rg.h * 0.34, rg.w * 0.5, 5);
      ctx.restore();
    }
  }

  // Bullets / Tracers / Grenades / Flames
  for (const b of state.bullets) {
    drawBullet(ctx, b, elapsed);
  }

  // Particles
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.max);
    ctx.globalAlpha = alpha;
    if (p.shape === 'decal') {
      ctx.save();
      ctx.globalAlpha = Math.min(0.82, alpha * 0.9);
      ctx.translate(p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.01, p.size), Math.max(1.3, p.size * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.shape === 'ring') {
      const expand = 1 + (1 - alpha) * 2.1;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, 6 * alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * expand, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'shell') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = '#d4a017';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-3.2, -1.5, 6.4, 3);
      ctx.strokeRect(-3.2, -1.5, 6.4, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-2.4, -1.2, 3.6, 0.9);
      ctx.restore();
    } else if (p.shape === 'debris') {
      const sz = p.size;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (p.debrisKind === 'wood') {
        ctx.moveTo(-sz * 1.1, -sz * 0.32);
        ctx.lineTo(sz * 1.1, -sz * 0.22);
        ctx.lineTo(sz * 0.8, sz * 0.38);
        ctx.lineTo(-sz * 0.9, sz * 0.3);
      } else if (p.debrisKind === 'metal') {
        ctx.moveTo(-sz * 0.8, -sz * 0.65);
        ctx.lineTo(sz * 0.95, -sz * 0.1);
        ctx.lineTo(sz * 0.3, sz * 0.72);
        ctx.lineTo(-sz * 0.7, sz * 0.45);
      } else {
        ctx.moveTo(-sz * 0.7, -sz * 0.55);
        ctx.lineTo(sz * 0.6, -sz * 0.65);
        ctx.lineTo(sz * 0.85, sz * 0.3);
        ctx.lineTo(-sz * 0.2, sz * 0.72);
        ctx.lineTo(-sz * 0.8, sz * 0.2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (p.shape === 'starburst') {
      const spikes = p.spikes || 7;
      const outer = p.size * (0.85 + (1 - alpha) * 0.45);
      const inner = outer * 0.42;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.5);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      // Bold comic ink outer burst
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes;
        const r = i % 2 === 0 ? outer : inner;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
      // Hot white comic inner star
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes + 0.12;
        const r = (i % 2 === 0 ? outer : inner) * 0.56;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fillStyle = p.coreColor || '#ffffff';
      ctx.fill();
      ctx.restore();
    } else if (p.shape === 'streak') {
      const spd = Math.hypot(p.vx, p.vy);
      const len = Math.max(p.size * 0.7, Math.min(28, p.size * 0.65 + spd * 0.032));
      const thickness = Math.max(1.4, p.size * 0.28 * alpha);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.01, len * 0.65), Math.max(0.01, thickness), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.coreColor || '#ffffff';
      ctx.beginPath();
      ctx.ellipse(len * 0.14, 0, Math.max(0.01, len * 0.38), Math.max(0.7, thickness * 0.45), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.shape === 'droplet') {
      const spd = Math.hypot(p.vx, p.vy);
      const stretch = Math.min(2.6, 1.15 + spd * 0.0042);
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, alpha * 1.15);
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.01, p.size * stretch), Math.max(1.1, p.size * 0.56), 0, 0, Math.PI * 2);
      ctx.fill();
      if (p.coreColor) {
        ctx.fillStyle = p.coreColor;
        ctx.beginPath();
        ctx.ellipse(p.size * 0.2, -p.size * 0.12, Math.max(0.01, p.size * stretch * 0.38), Math.max(0.6, p.size * 0.2), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (p.shape === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || Math.atan2(p.vy, p.vx));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.9, -Math.max(0.9, p.size * 0.22), p.size * 1.8, Math.max(1.8, p.size * 0.44));
      ctx.restore();
    } else if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    } else {
      // Soft radial smoke/dust puff instead of hard flat disc
      const pg = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, p.size * 1.35);
      pg.addColorStop(0, p.color);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Floating combat texts
  for (const f of state.floaters) {
    const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
    ctx.globalAlpha = alpha;
    ctx.save();
    ctx.translate(f.x, f.y);
    // Pop-in: numbers land oversized and settle, so a fresh hit reads at a
    // glance even in a crowd of older floaters.
    const age = 1 - clamp01(f.life / Math.max(0.01, f.maxLife));
    const pop = 1 + 0.34 * Math.exp(-age * 7);
    const sc = (f.scale || 1) * pop;
    ctx.scale(sc, sc);
    ctx.lineJoin = 'round';
    ctx.font = '900 15px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#162b45';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  ctx.restore(); // end world transform

  // Real Biome Weather Layer (60fps mobile-friendly screen-space streaks & embers)
  if (L.biome === 'frontier' || L.biome === 'citadel') {
    const rainCount = lowDetail ? 34 : L.biome === 'citadel' ? 74 : 52;
    ctx.strokeStyle = L.biome === 'citadel' ? 'rgba(195, 220, 255, 0.22)' : 'rgba(220, 232, 240, 0.19)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < rainCount; i++) {
      const rx = (((hash(i * 53.7) * W - elapsed * 240 - cam * 0.4) % W) + W) % W;
      const ry = (((hash(i * 97.1) * H + elapsed * (L.biome === 'citadel' ? 780 : 620)) % H) + H) % H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 26);
    }
    ctx.stroke();
  } else if (L.biome === 'scrapyard') {
    // Horizontal blowing dust haze streaks
    ctx.strokeStyle = 'rgba(235, 178, 122, 0.14)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const dx = (((hash(i * 61.3) * W - elapsed * 420 - cam * 0.5) % W) + W) % W;
      const dy = (hash(i * 83.9) * H + Math.sin(elapsed * 2 + i) * 14) % H;
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx + 46 + (i % 3) * 28, dy + 2);
    }
    ctx.stroke();
    // Glowing rising embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const ex = (((hash(i * 41.7) * W - elapsed * (55 + (i % 4) * 22) - cam * 0.35) % W) + W) % W;
      const ey = (((hash(i * 73.1) * H - elapsed * (28 + (i % 3) * 14)) % H) + H) % H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 175, 65, 0.65)' : 'rgba(255, 110, 40, 0.5)';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.3 + (i % 2) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Foreground Silhouetted Parallax (1.24x camera speed) kept to extreme top/bottom perimeter for depth without occluding sightlines
  if (L.biome === 'frontier' || L.biome === 'scrapyard' || L.biome === 'citadel') {
    ctx.save();
    const fgShift = cam * 1.24;
    const beamStep = 560;
    const startIdx = Math.floor(fgShift / beamStep) - 1;
    const endIdx = Math.ceil((fgShift + W) / beamStep) + 1;
    ctx.fillStyle = L.biome === 'citadel' ? 'rgba(6, 10, 18, 0.56)' : 'rgba(10, 12, 16, 0.48)';
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const sx = idx * beamStep - fgShift;
      // Top catenary conduit / girder bracket
      ctx.fillRect(sx - 6, 0, 12, 24);
      ctx.strokeStyle = L.biome === 'citadel' ? 'rgba(8, 13, 22, 0.5)' : 'rgba(12, 14, 18, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, 14);
      ctx.quadraticCurveTo(sx + beamStep * 0.5, 34, sx + beamStep, 14);
      ctx.stroke();
      // Subtle low-edge stanchion tip on ground foreground
      ctx.fillRect(sx + 160, H - 16, 14, 16);
    }
    ctx.restore();
  }

  // Screen-space tactical crosshair when aiming with mouse
  if (state.isPlaying && state.showCrosshair) {
    const mx = state.mouseScreenX;
    const my = state.mouseScreenY;
    const col = (player.activeReloadBuffT || 0) > 0 ? '#facc15' : player.airTime ? '#fde047' : WEAPONS[player.activeWeapon].color;
    // Reticle blooms with recoil and settles back — shot timing is readable
    // from the crosshair alone, without watching the muzzle.
    const bloom = Math.min(7, (player.recoil || 0) * 0.9) + (player.muzzleFlash > 0 ? 2 : 0);
    const ringR = 10 + bloom * 0.55;
    const gap = 6 + bloom;
    const armEnd = 16 + bloom;
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.moveTo(-armEnd, 0);
    ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);
    ctx.lineTo(armEnd, 0);
    ctx.moveTo(0, -armEnd);
    ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);
    ctx.lineTo(0, armEnd);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // AAA Hitmarker X confirmation on target strikes / crits / eliminations
  if (state.isPlaying && (state.hitmarkerT || 0) > 0) {
    const hAlpha = Math.min(1, (state.hitmarkerT || 0) / 0.14);
    const kind = state.hitmarkerKind || 'hit';
    let hx = state.mouseScreenX;
    let hy = state.mouseScreenY;
    if (!state.showCrosshair) {
      if (state.lockedTarget) {
        hx = (state.lockedTarget.x - cam) * view.scale + view.ox;
        hy = state.lockedTarget.y * view.scale + view.top;
      } else {
        const px = player.x + player.w / 2 + Math.cos(player.aimAngle) * 120;
        const py = player.y + 22 + Math.sin(player.aimAngle) * 120;
        hx = (px - cam) * view.scale + view.ox;
        hy = py * view.scale + view.top;
      }
    }
    // Arms kick outward as the marker fades, so hit → crit → kill differ in
    // motion and label, not colour alone (colour-blind safe).
    const kick = (1 - hAlpha) * 3.5;
    const spread = (kind === 'kill' ? 6 : kind === 'crit' ? 5 : 4) + kick;
    const arm = (kind === 'kill' ? 14 : kind === 'crit' ? 12 : 9) + kick;
    const hmCol = kind === 'kill' ? '#ef4444' : kind === 'crit' ? '#facc15' : '#f8fafc';
    ctx.save();
    ctx.translate(hx, hy);
    ctx.globalAlpha = hAlpha;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = kind === 'kill' ? 4.4 : 3.4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(sx * spread, sy * spread);
      ctx.lineTo(sx * arm, sy * arm);
      ctx.stroke();
    }
    ctx.strokeStyle = hmCol;
    ctx.lineWidth = kind === 'kill' ? 2.4 : 1.8;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(sx * spread, sy * spread);
      ctx.lineTo(sx * arm, sy * arm);
      ctx.stroke();
    }
    if (kind === 'kill') {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + (1 - hAlpha) * 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (kind !== 'hit') {
      ctx.font = '900 9px "Archivo Black", system-ui';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      const label = kind === 'kill' ? 'KILL' : 'CRIT';
      ctx.strokeText(label, 0, arm + 13);
      ctx.fillStyle = hmCol;
      ctx.fillText(label, 0, arm + 13);
    }
    ctx.restore();
  }

  // Directional incoming damage arc around screen center
  if (state.isPlaying && (state.damageIndicatorT || 0) > 0 && state.damageIndicatorAngle !== undefined) {
    const da = Math.min(1, (state.damageIndicatorT || 0) / 0.85);
    const rad = Math.min(W, H) * 0.24;
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.rotate(state.damageIndicatorAngle);
    ctx.globalAlpha = da * 0.88;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, rad, -0.34, 0.34);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(0, 0, rad, -0.34, 0.34);
    ctx.stroke();
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath();
    ctx.moveTo(rad + 12, 0);
    ctx.lineTo(rad + 2, -6);
    ctx.lineTo(rad + 2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Tactical Ballistic Focus optic vignette (subtle rangefinder brackets)
  if (state.focusActive) {
    ctx.fillStyle = grads.focus;
    ctx.fillRect(0, 0, W, H);

    const pad = 26;
    const len = 30;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.8;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [W - pad, pad, -1, 1],
      [pad, H - pad, 1, -1],
      [W - pad, H - pad, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * len);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * len, cy);
      ctx.stroke();
    }
  }

  // Dynamic additive explosion blast flash & shockwave ring illuminating the scene briefly
  if ((state.blastFlash || 0) > 0) {
    const bf = state.blastFlash || 0;
    const ba = Math.min(0.28, bf * 1.4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 196, 110, ${ba})`;
    ctx.fillRect(0, 0, W, H);
    const prog = Math.max(0, Math.min(1, 1 - bf / 0.18));
    const maxR = Math.hypot(W, H) * 0.55;
    const sr = Math.max(24, prog * maxR);
    ctx.strokeStyle = `rgba(254, 215, 170, ${((1 - prog) * 0.28).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, (1 - prog) * 14);
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, sr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Low-HP crimson tactical pulse vignette
  if (state.lowHpPulse) {
    const pulse = 0.22 + (Math.sin(elapsed * 5.2) * 0.5 + 0.5) * 0.24;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = grads.lowHp;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Grounded cinematic lens vignette + warm/cool subtle film grain
  ctx.fillStyle = grads.cinema;
  ctx.fillRect(0, 0, W, H);

  // Film grain is a full-screen pattern fill — the single priciest decorative
  // pass at high DPR, so it is the first thing dropped over the pixel budget.
  const tex = lowDetail ? null : getProceduralTextures(ctx);
  if (tex?.grain) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.translate((Math.floor(elapsed * 24) * 37) % 128, (Math.floor(elapsed * 24) * 59) % 128);
    ctx.fillStyle = tex.grain;
    ctx.fillRect(-128, -128, W + 256, H + 256);
    ctx.restore();
  }

  // Cinematic Boss Intro Letterbox Bars
  if ((state.bossIntroT || 0) > 0) {
    const bt = state.bossIntroT || 0;
    const progress = 1 - Math.max(0, Math.min(1, bt / 2.4));
    const ease = progress < 0.18 ? progress / 0.18 : progress > 0.82 ? (1 - progress) / 0.18 : 1;
    const barH = Math.round(Math.min(54, H * 0.085) * ease);
    if (barH > 1) {
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.fillRect(0, barH - 1.5, W, 1.5);
      ctx.fillRect(0, H - barH, W, 1.5);
    }
  }

  // Slow-Motion Cinematic Kill Cam Frame (Boss Eliminations & Multi-Kill Headshots)
  if ((state.killCamT || 0) > 0) {
    const kt = state.killCamT || 0;
    const kMax = Math.max(0.1, state.killCamMax || 1);
    const prog = 1 - Math.max(0, Math.min(1, kt / kMax));
    const ease = prog < 0.14 ? prog / 0.14 : prog > 0.72 ? (1 - prog) / 0.28 : 1;
    const accent = state.killCamAccent || '#facc15';
    const barH = Math.round(Math.min(62, H * 0.1) * ease);
    if (barH > 2) {
      ctx.save();
      // Subtle desaturating contrast border vignette
      const kv = ctx.createRadialGradient(
        W * 0.5,
        H * 0.5,
        Math.min(W, H) * 0.24,
        W * 0.5,
        H * 0.5,
        Math.max(W, H) * 0.72
      );
      kv.addColorStop(0, 'rgba(0,0,0,0)');
      kv.addColorStop(1, `rgba(6, 9, 13, ${(0.46 * ease).toFixed(3)})`);
      ctx.fillStyle = kv;
      ctx.fillRect(0, 0, W, H);

      // Center optical lens bracket
      const bw = Math.min(190, W * 0.28) * (1.06 - ease * 0.06);
      const bh = Math.min(130, H * 0.24) * (1.06 - ease * 0.06);
      const bl = 18;
      ctx.strokeStyle = accent;
      ctx.globalAlpha = ease * 0.65;
      ctx.lineWidth = 2;
      const bx0 = W * 0.5 - bw * 0.5;
      const by0 = H * 0.5 - bh * 0.5;
      const bx1 = W * 0.5 + bw * 0.5;
      const by1 = H * 0.5 + bh * 0.5;
      ctx.beginPath();
      ctx.moveTo(bx0, by0 + bl); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + bl, by0);
      ctx.moveTo(bx1 - bl, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by0 + bl);
      ctx.moveTo(bx0, by1 - bl); ctx.lineTo(bx0, by1); ctx.lineTo(bx0 + bl, by1);
      ctx.moveTo(bx1 - bl, by1); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by1 - bl);
      ctx.stroke();

      // Letterbox bars + hairline accent rules
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.72 * ease;
      ctx.fillRect(0, barH - 2, W, 2);
      ctx.fillRect(0, H - barH, W, 2);

      // Clean display label nestled inside the lower letterbox bar
      if (state.killCamLabel && ease > 0.35) {
        ctx.globalAlpha = ease;
        ctx.fillStyle = '#f8fafc';
        ctx.font = '900 13px "Archivo Black", system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`KILL CAM · ${state.killCamLabel}`, W * 0.5, H - barH * 0.5);
      }
      ctx.restore();
    }
  }

  // Dynamic Biome Weather overlay (rain + lightning flash in Frontier/Citadel, embers in Scrapyard)
  if (state.isPlaying && state.bloom !== false) {
    ctx.save();
    if (L.biome === 'scrapyard') {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      for (let i = 0; i < 24; i++) {
        const px = ((i * 97 + elapsed * (32 + (i % 4) * 9)) % (W + 40)) - 20;
        const py = H - ((i * 61 + elapsed * (45 + (i % 5) * 14)) % (H + 20));
        ctx.fillRect(px, py, 2.2, 2.2);
      }
    } else {
      const isHeavyStorm = L.biome === 'citadel';
      const drops = lowDetail ? 22 : isHeavyStorm ? 54 : 30;
      ctx.strokeStyle = isHeavyStorm ? 'rgba(186, 230, 253, 0.32)' : 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = isHeavyStorm ? 1.4 : 1.1;
      ctx.beginPath();
      for (let i = 0; i < drops; i++) {
        const rx = ((i * 73.7 - elapsed * 210 + W * 3) % (W + 60)) - 30;
        const ry = ((i * 119.3 + elapsed * 580) % (H + 40)) - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 7, ry + 18);
      }
      ctx.stroke();
      // Ground rain splash ticks along lower horizon
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const sx = (i * 107.4 + elapsed * 73) % (W + 20);
        const sy = H - 18 - (i % 4) * 14;
        const sProg = (elapsed * 3.8 + i * 0.7) % 1;
        if (sProg < 0.45) {
          const sp = sProg * 14;
          ctx.moveTo(sx - sp * 0.7, sy);
          ctx.lineTo(sx - sp, sy - 4);
          ctx.moveTo(sx + sp * 0.7, sy);
          ctx.lineTo(sx + sp, sy - 4);
        }
      }
      ctx.stroke();
      // Subtle rare lightning silhouette flash in Citadel storm
      if (isHeavyStorm && Math.sin(elapsed * 0.7) > 0.996) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
        ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.restore();
  }

  // Comic radial speed lines overlay (boss phase shifts, finishers, overdrive surge, parries)
  if ((state.speedLineT || 0) > 0) {
    const sAlpha = Math.min(0.62, (state.speedLineT || 0) * 1.15);
    ctx.save();
    ctx.globalAlpha = sAlpha;
    ctx.strokeStyle = '#ffffff';
    ctx.translate(W * 0.5, H * 0.5);
    const maxR = Math.hypot(W, H) * 0.62;
    const minR = Math.min(W, H) * 0.26;
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + Math.sin(elapsed * 18 + i) * 0.04;
      const r0 = minR + ((i * 37) % 60);
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * maxR, Math.sin(ang) * maxR);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Slow-Mo Death Cam overlay (crimson desaturating vignette + closing cinema bars)
  if ((state.deathCamT || 0) > 0) {
    const dt = state.deathCamT || 0;
    const dMax = Math.max(0.1, state.deathCamMax || 0.95);
    const prog = 1 - Math.max(0, Math.min(1, dt / dMax));
    const ease = Math.min(1, prog * 2.2);
    const barH = Math.round(Math.min(78, H * 0.14) * ease);
    ctx.save();
    const dv = ctx.createRadialGradient(
      W * 0.5,
      H * 0.5,
      Math.min(W, H) * 0.16,
      W * 0.5,
      H * 0.5,
      Math.max(W, H) * 0.72
    );
    dv.addColorStop(0, `rgba(127, 29, 29, ${(0.08 * ease).toFixed(3)})`);
    dv.addColorStop(1, `rgba(10, 4, 6, ${(0.72 * ease).toFixed(3)})`);
    ctx.fillStyle = dv;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#050304';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);
    ctx.fillStyle = '#ef4444';
    ctx.globalAlpha = 0.85 * ease;
    ctx.fillRect(0, barH - 2, W, 2);
    ctx.fillRect(0, H - barH, W, 2);
    if (prog > 0.22) {
      const textAlpha = Math.min(1, (prog - 0.22) / 0.35);
      ctx.globalAlpha = textAlpha;
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 15px "Archivo Black", system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MIA · SIGNAL LOST', W * 0.5, H - barH * 0.5);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawWorldProp(
  ctx: CanvasRenderingContext2D,
  pr: WorldProp,
  pal: (typeof BIOMES)['frontier'],
  elapsed: number
) {
  ctx.save();
  const x = pr.x;
  const y = pr.y; // ground base y
  const w = pr.w;
  const h = pr.h;
  const top = y - h;
  const flash = (pr.hitFlash || 0) > 0;
  const tex = getProceduralTextures(ctx);

  // Subtle ambient ground contact shadow
  ctx.fillStyle = 'rgba(6, 9, 13, 0.42)';
  ctx.fillRect(x - 4, y - 3, w + 8, 6);

  if (pr.kind === 'train_engine' || pr.kind === 'train_car') {
    const isEngine = pr.kind === 'train_engine';
    // Steel track sleepers & iron rail under train
    ctx.fillStyle = '#291e16';
    for (let sx = x - 14; sx < x + w + 10; sx += 18) {
      ctx.fillRect(sx, y - 4, 9, 5);
    }
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x - 16, y - 6, w + 32, 3);

    // Bogie wheel assemblies (cast iron flanged wheels)
    const wheelXs = isEngine
      ? [x + 26, x + 56, x + w - 58, x + w - 26]
      : [x + 24, x + 52, x + w - 52, x + w - 24];
    for (const wx of wheelXs) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(wx, y - 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(wx, y - 12, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(wx, y - 12, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Underframe chassis beam
    roundedRect(ctx, x + 6, y - 24, w - 12, 10, 2, '#1e293b', '#090d12', 1.6);

    const hullFill = flash
      ? '#e2e8f0'
      : isEngine
      ? pr.variant === 1
        ? '#7f1d1d'
        : '#334155'
      : pal.id === 'scrapyard'
      ? '#6b4226'
      : '#3f4d36';
    const bodyTop = top + (isEngine ? 8 : 4);
    const bodyH = y - 24 - bodyTop;
    roundedRect(ctx, x + 4, bodyTop, w - 8, bodyH, 4, hullFill, '#0b0f14', 2);

    if (tex.steel && !flash) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = tex.steel;
      ctx.fillRect(x + 6, bodyTop + 2, w - 12, bodyH - 4);
      ctx.restore();
    }

    // Corrugation ribs & livery stripe
    ctx.fillStyle = isEngine ? '#d97706' : '#cbd5e1';
    ctx.globalAlpha = 0.78;
    ctx.fillRect(x + 6, bodyTop + bodyH * 0.56, w - 12, 7);
    ctx.globalAlpha = 1;

    if (isEngine) {
      // Raised cab section + lit armored cab window
      const cabW = Math.min(72, w * 0.34);
      const cabX = x + 14;
      roundedRect(ctx, cabX, top, cabW, 24, 3, '#1e293b', '#090d12', 1.8);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.fillRect(cabX + 10, top + 6, 22, 11);
      ctx.fillRect(cabX + 38, top + 6, 20, 11);
      // Exhaust stack & subtle diesel plume
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + w * 0.55, top - 6, 12, 14);
      const plumeT = (elapsed * 0.45) % 1;
      ctx.fillStyle = `rgba(38, 44, 52, ${(1 - plumeT) * 0.36})`;
      ctx.beginPath();
      ctx.arc(x + w * 0.55 - plumeT * 28, top - 12 - plumeT * 34, 8 + plumeT * 14, 0, Math.PI * 2);
      ctx.fill();
      // Radiator louvers
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      for (let lx = x + w * 0.44; lx < x + w - 28; lx += 8) {
        ctx.beginPath();
        ctx.moveTo(lx, bodyTop + 12);
        ctx.lineTo(lx, bodyTop + bodyH * 0.5);
        ctx.stroke();
      }
      // Front hazard cowcatcher & warm locomotive headlamp
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + w - 12, y - 34, 8, 18);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x + w - 4, bodyTop + 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
      const headBeam = ctx.createLinearGradient(x + w, bodyTop + 16, x + w + 95, bodyTop + 16);
      headBeam.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      headBeam.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = headBeam;
      ctx.beginPath();
      ctx.moveTo(x + w, bodyTop + 11);
      ctx.lineTo(x + w + 95, bodyTop - 6);
      ctx.lineTo(x + w + 95, bodyTop + 38);
      ctx.lineTo(x + w, bodyTop + 21);
      ctx.closePath();
      ctx.fill();
    } else {
      // Sliding armored freight door + side steel ribs
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.6)';
      ctx.lineWidth = 2;
      for (let rx = x + 22; rx < x + w - 16; rx += 28) {
        ctx.beginPath();
        ctx.moveTo(rx, bodyTop + 4);
        ctx.lineTo(rx, bodyTop + bodyH - 4);
        ctx.stroke();
      }
      const dw = Math.min(62, w * 0.36);
      roundedRect(ctx, x + w / 2 - dw / 2, bodyTop + 8, dw, bodyH - 12, 2, '#27313d', '#0b0f14', 1.8);
      // Roof walkway lip
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 12, bodyTop - 4, w - 24, 5);
    }
  } else if (pr.kind === 'house') {
    const wallTop = top + 34;
    const wallH = y - wallTop;
    const wallCol = flash
      ? '#f1f5f9'
      : pal.id === 'scrapyard'
      ? '#8a6b52'
      : pal.id === 'citadel'
      ? '#3d4654'
      : '#78716c';
    // Concrete foundation step
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 2, y - 10, w + 4, 10);
    // Exterior wall
    roundedRect(ctx, x + 4, wallTop, w - 8, wallH - 10, 2, wallCol, '#0f172a', 2);
    if (tex.concrete && !flash) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = tex.concrete;
      ctx.fillRect(x + 5, wallTop + 2, w - 10, wallH - 14);
      ctx.restore();
    }
    // Horizontal siding planks
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    for (let sy = wallTop + 14; sy < y - 14; sy += 12) {
      ctx.beginPath();
      ctx.moveTo(x + 5, sy);
      ctx.lineTo(x + w - 5, sy);
      ctx.stroke();
    }
    // Chimney & pitched gable roof overhang
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + w * 0.72, top - 6, 16, 26);
    ctx.fillStyle = '#451a17';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 10, wallTop + 4);
    ctx.lineTo(x + w / 2, top);
    ctx.lineTo(x + w + 10, wallTop + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Recessed doorway + warm lit/shuttered windows
    const doorX = x + w * 0.18;
    roundedRect(ctx, doorX, y - 54, 26, 44, 2, '#291d16', '#0f172a', 1.8);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(doorX + 20, y - 34, 3, 4);
    for (let wx = x + w * 0.48; wx < x + w - 34; wx += 36) {
      const lit = hash(wx + pr.x) > 0.35;
      roundedRect(ctx, wx, wallTop + 18, 22, 24, 2, lit ? 'rgba(251, 191, 36, 0.55)' : '#1e293b', '#0f172a', 1.8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx + 10, wallTop + 18, 2, 24);
      ctx.fillRect(wx, wallTop + 29, 22, 2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 2, wallTop + 42, 26, 4);
    }
  } else if (pr.kind === 'building') {
    const bCol = flash
      ? '#f1f5f9'
      : pr.variant === 1
      ? '#3f4552'
      : pal.id === 'scrapyard'
      ? '#5c4b41'
      : '#374151';
    roundedRect(ctx, x, top, w, h, 3, bCol, '#0b0f14', 2.2);
    if (tex.concrete && !flash) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = tex.concrete;
      ctx.fillRect(x + 2, top + 2, w - 4, h - 4);
      ctx.restore();
    }
    // Roof parapet + industrial AC / comms dish
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 3, top - 6, w + 6, 8);
    roundedRect(ctx, x + w * 0.65, top - 20, 28, 14, 2, '#475569', '#0f172a', 1.6);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.68, top - 16, 10, 8);
    // Floor cornices & lit/dark tactical windows
    for (let fy = top + 20; fy < y - 62; fy += 42) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(x + 2, fy + 30, w - 4, 4);
      for (let wx = x + 16; wx < x + w - 28; wx += 34) {
        const lit = hash(wx * 3.1 + fy) > 0.52;
        roundedRect(
          ctx,
          wx,
          fy,
          18,
          22,
          2,
          lit ? (pal.id === 'citadel' ? 'rgba(56, 189, 248, 0.42)' : 'rgba(251, 191, 36, 0.45)') : '#111827',
          '#0f172a',
          1.5
        );
      }
    }
    // Ground-floor corrugated shuttered roll-up bay door
    const bayW = Math.min(54, w * 0.34);
    roundedRect(ctx, x + w * 0.5 - bayW / 2, y - 54, bayW, 54, 2, '#1f2937', '#090d12', 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.4;
    for (let gy = y - 46; gy < y - 4; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5 - bayW / 2 + 3, gy);
      ctx.lineTo(x + w * 0.5 + bayW / 2 - 3, gy);
      ctx.stroke();
    }
  } else if (pr.kind === 'bunker') {
    // Sloped reinforced poured-concrete pillbox
    ctx.fillStyle = flash ? '#f8fafc' : '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, top + 6);
    ctx.lineTo(x + w - 12, top + 6);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Steel roof cap & gun slit
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 10, top, w - 20, 9);
    ctx.fillStyle = '#090d12';
    ctx.fillRect(x + 18, top + 16, w - 36, 9);
    // Hazard corner band
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + 10, y - 10, w - 20, 5);
  } else if (pr.kind === 'car') {
    const bodyCol = flash ? '#ffffff' : pr.variant === 1 ? '#7f1d1d' : pr.variant === 2 ? '#1e3a8a' : '#475569';
    // Main sedan body + cab roof
    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = '#0b0f14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 12);
    ctx.lineTo(x + 6, y - 30);
    ctx.lineTo(x + w * 0.25, y - 32);
    ctx.lineTo(x + w * 0.36, top);
    ctx.lineTo(x + w * 0.72, top);
    ctx.lineTo(x + w * 0.84, y - 30);
    ctx.lineTo(x + w - 4, y - 27);
    ctx.lineTo(x + w - 3, y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tinted glass cabin
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.28, y - 30);
    ctx.lineTo(x + w * 0.38, top + 4);
    ctx.lineTo(x + w * 0.69, top + 4);
    ctx.lineTo(x + w * 0.8, y - 29);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(x + w * 0.4, top + 6, 12, 12);
    // Headlight & tail light
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x + w - 7, y - 25, 4, 6);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x + 4, y - 25, 4, 6);
    // Tires & wheel wells
    for (const wx of [x + 22, x + w - 24]) {
      ctx.fillStyle = '#090d12';
      ctx.beginPath();
      ctx.arc(wx, y - 11, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(wx, y - 11, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pr.kind === 'truck') {
    const cabCol = flash ? '#ffffff' : '#3f4d36';
    // Rear cargo bed frame (canvas/armored military carrier)
    roundedRect(ctx, x + 2, top + 4, w * 0.64, h - 22, 3, flash ? '#ffffff' : '#4b5538', '#0b0f14', 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 2;
    for (let rx = x + 16; rx < x + w * 0.62; rx += 18) {
      ctx.beginPath();
      ctx.moveTo(rx, top + 6);
      ctx.lineTo(rx, y - 20);
      ctx.stroke();
    }
    // Armored cab
    roundedRect(ctx, x + w * 0.66, top + 12, w * 0.31, h - 30, 4, cabCol, '#0b0f14', 2);
    // Windshield + bumper
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.78, top + 17, w * 0.16, 16);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + w - 8, y - 26, 10, 11);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x + w - 4, y - 24, 4, 5);
    // Rugged tires
    for (const wx of [x + 24, x + 52, x + w - 24]) {
      ctx.fillStyle = '#090d12';
      ctx.beginPath();
      ctx.arc(wx, y - 13, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(wx, y - 13, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Stacked military sandbag cover barricade
    const bagW = 24;
    const bagH = 11;
    const rows = Math.max(2, Math.floor(h / bagH));
    for (let r = 0; r < rows; r++) {
      const by = y - (r + 1) * (bagH - 1);
      const inset = r * 4;
      for (let bx = x + inset; bx < x + w - bagW + 4 - inset; bx += bagW - 3) {
        roundedRect(
          ctx,
          bx,
          by,
          bagW,
          bagH,
          5,
          flash ? '#f8fafc' : r % 2 === 0 ? '#786c52' : '#655a43',
          '#1c1917',
          1.4
        );
      }
    }
  }

  // Progressive battle damage / bullet pockmarks on worn tactical cover
  const wear = pr.wear || 0;
  if (wear > 0.05) {
    const holes = Math.min(10, Math.ceil(wear * 10));
    const topY = y - Math.min(h, pr.coverH ?? h);
    for (let i = 0; i < holes; i++) {
      const seed = (pr.x * 0.13 + i * 3.71 + pr.y * 0.07) % 1;
      const seed2 = (pr.x * 0.29 + i * 5.13 + pr.w * 0.11) % 1;
      const hx = x + 6 + Math.abs(seed) * Math.max(8, w - 12);
      const hy = topY + 6 + Math.abs(seed2) * Math.max(8, y - topY - 10);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(hx, hy, 1.8 + (i % 2) * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.beginPath();
      ctx.arc(hx - 0.7, hy - 0.7, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (wear > 0.3) {
      ctx.strokeStyle = `rgba(15, 23, 42, ${Math.min(0.92, 0.45 + wear * 0.5).toFixed(2)})`;
      ctx.lineWidth = wear > 0.65 ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.34, topY + 3);
      ctx.lineTo(x + w * 0.44, topY + (y - topY) * 0.36);
      ctx.lineTo(x + w * 0.33, topY + (y - topY) * 0.62);
      ctx.lineTo(x + w * 0.41, y - 4);
      if (wear > 0.65) {
        ctx.moveTo(x + w * 0.68, topY + 5);
        ctx.lineTo(x + w * 0.58, topY + (y - topY) * 0.44);
        ctx.lineTo(x + w * 0.72, topY + (y - topY) * 0.72);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  p: Platform,
  pal: (typeof BIOMES)['frontier'],
  elapsed: number,
  levelId: number
) {
  ctx.save();
  if (p.type === 'bridge') {
    if (p.state === 'falling') {
      // Respawn telegraph: crisp amber flicker during final 0.8s
      const rem = p.respawn || 0;
      const telegraph = rem > 0 && rem < 0.8;
      ctx.globalAlpha = telegraph ? (Math.sin(elapsed * 32) > 0 ? 0.72 : 0.25) : 0.2;
      ctx.strokeStyle = telegraph ? '#facc15' : '#ff7b29';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = telegraph ? 2.6 : 2;
      ctx.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    const armed = (p.standT || 0) > 0;
    const flash = armed && Math.sin(elapsed * 48) > 0;
    const bx = p.x + (armed ? Math.sin(elapsed * 56) * 2.5 : 0);
    const by = p.y;
    // Industrial steel girder deck
    roundedRect(ctx, bx, by, p.w, p.h, 4, flash ? '#ff922b' : '#334155', '#0f172a', 2.6);
    // Hazard stripes along top edge
    ctx.fillStyle = flash ? '#fff3a6' : '#facc15';
    ctx.fillRect(bx + 3, by + 3, p.w - 6, 7);
    ctx.fillStyle = '#0f172a';
    for (let sx = bx + 5; sx < bx + p.w - 10; sx += 14) {
      ctx.beginPath();
      ctx.moveTo(sx, by + 3);
      ctx.lineTo(sx + 6, by + 3);
      ctx.lineTo(sx + 2, by + 10);
      ctx.lineTo(sx - 4, by + 10);
      ctx.closePath();
      ctx.fill();
    }
    // Steel cross-truss bars underneath deck
    ctx.strokeStyle = armed ? '#ef4444' : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx + 6, by + 11);
    ctx.lineTo(bx + p.w * 0.5, by + p.h - 3);
    ctx.lineTo(bx + p.w - 6, by + 11);
    ctx.stroke();
    // Rivets
    ctx.fillStyle = armed ? '#fef08a' : '#cbd5e1';
    ctx.fillRect(bx + 6, by + p.h - 7, 3, 3);
    ctx.fillRect(bx + p.w - 9, by + p.h - 7, 3, 3);
    ctx.restore();
    return;
  }

  if (p.type === 'crumble' && p.state === 'falling') ctx.globalAlpha = 0.5;
  const wobble = p.type === 'crumble' && (p.standT || 0) > 0 ? Math.sin(elapsed * 50) * 2.5 : 0;
  const x = p.x + wobble;
  const y = p.y;

  const body = p.type === 'secret' ? '#9f1239' : p.type === 'conveyor' ? '#333a42' : pal.dirt;
  const cap = p.type === 'secret' ? '#be123c' : p.type === 'conveyor' ? '#ca8a04' : pal.top;
  const tex = getProceduralTextures(ctx);

  // Subtle underside ambient occlusion shadow on elevated ledges
  if (p.type !== 'earth') {
    const ao = ctx.createLinearGradient(x, y + p.h, x, y + p.h + 14);
    ao.addColorStop(0, 'rgba(0,0,0,0.28)');
    ao.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ao;
    ctx.fillRect(x + 2, y + p.h, Math.max(0, p.w - 4), 14);
  }

  // Main textured concrete / earth / steel volume
  roundedRect(ctx, x, y, p.w, p.h, p.type === 'earth' ? 4 : 3, body, 'rgba(10,14,18,0.82)', 1.6);

  // Procedural surface grain overlay (dirt for ground, metalDeck/steel for conveyors & moving steel decks, concrete for ledges)
  const pat =
    p.type === 'conveyor'
      ? tex.steel
      : p.type === 'moving'
      ? tex.metalDeck || tex.steel
      : p.type === 'earth'
      ? tex.dirt
      : tex.concrete;
  if (pat) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, p.w, p.h, p.type === 'earth' ? 4 : 3);
    ctx.clip();
    ctx.fillStyle = pat;
    ctx.fillRect(x, y, p.w, p.h);
    // Vertical ambient-occlusion darkening toward bottom
    const shade = ctx.createLinearGradient(x, y, x, y + p.h);
    shade.addColorStop(0, 'rgba(255,255,255,0.08)');
    shade.addColorStop(0.28, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, p.w, p.h);
    ctx.restore();
  }

  // Subtle masonry / panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1.2;
  for (let bx = x + 48; bx < x + p.w - 12; bx += 48) {
    ctx.beginPath();
    ctx.moveTo(bx, y + 16);
    ctx.lineTo(bx, y + p.h - 2);
    ctx.stroke();
  }
  if (p.h > 48) {
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 48);
    ctx.lineTo(x + p.w - 2, y + 48);
    ctx.stroke();
  }

  // Grounded overhang turf/concrete lip with wet specular sheen
  const capH = Math.min(14, p.h);
  const capGrad = ctx.createLinearGradient(x, y, x, y + capH);
  capGrad.addColorStop(0, p.type === 'secret' ? '#f43f5e' : pal.topHighlight);
  capGrad.addColorStop(1, cap);
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, p.w, capH, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,12,0.72)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Thin directional top rim highlight (wet surface sheen in rain!)
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x + 3, y + 1.5, Math.max(0, p.w - 6), 2);
  // Dark shadow tucked under the lip
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(x + 1, y + capH, Math.max(0, p.w - 2), 3);

  if (p.type === 'conveyor') {
    const dir = p.dir || 1;
    const shift = ((elapsed * 55 * dir) % 36 + 36) % 36;
    ctx.fillStyle = '#162b45';
    ctx.font = '900 12px system-ui';
    ctx.textAlign = 'center';
    for (let cx = x + 16 + shift; cx < x + p.w - 12; cx += 36) {
      ctx.fillText(dir > 0 ? '›' : '‹', cx, y + 14);
    }
  } else if (p.type === 'moving') {
    if (p.axis === 'y') {
      // Vertical hydraulic elevator piston guide rails + ↕ chevron
      const topLim = (p.baseY ?? p.y) - (p.range ?? 70);
      const botLim = (p.baseY ?? p.y) + (p.range ?? 70) + p.h;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(x + 18, topLim);
      ctx.lineTo(x + 18, botLim);
      ctx.moveTo(x + p.w - 18, topLim);
      ctx.lineTo(x + p.w - 18, botLim);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '900 13px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('↕', x + p.w * 0.5, y + 14);
    } else {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 22, y + p.h + 5, 5, 0, Math.PI * 2);
      ctx.arc(x + p.w - 22, y + p.h + 5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (p.type === 'crumble') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + p.w * 0.28, y + 4);
    ctx.lineTo(x + p.w * 0.36, y + 14);
    ctx.lineTo(x + p.w * 0.31, y + p.h - 2);
    ctx.moveTo(x + p.w * 0.72, y + 4);
    ctx.lineTo(x + p.w * 0.65, y + 15);
    ctx.stroke();
  }

  // Biome terrain grass tufts / rusted scrapyard rebar / citadel deck guide strips on wide surfaces
  if ((p.type === 'earth' || p.type === 'stone') && p.w >= 110) {
    const step = 115;
    for (let dx = x + 36; dx < x + p.w - 30; dx += step) {
      if (pal.id === 'frontier') {
        // Subtle wind-swayed tactical grass blades along turf lip
        const sway = Math.sin(elapsed * 2.8 + dx * 0.05) * 2.2;
        ctx.strokeStyle = pal.topHighlight;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dx, y + 1);
        ctx.lineTo(dx - 3 + sway, y - 6);
        ctx.moveTo(dx + 4, y + 1);
        ctx.lineTo(dx + 5 + sway, y - 8);
        ctx.moveTo(dx + 8, y + 1);
        ctx.lineTo(dx + 10 + sway, y - 5);
        ctx.stroke();
      } else if (pal.id === 'scrapyard') {
        // Bent rusted rebar stub / bolt plate
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dx, y + 2);
        ctx.lineTo(dx + 3, y - 6);
        ctx.lineTo(dx + 8, y - 5);
        ctx.stroke();
      } else if (pal.id === 'citadel') {
        // Recessed floor tactical guidance diode
        ctx.fillStyle = Math.sin(elapsed * 4 + dx * 0.04) > 0.2 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(56, 189, 248, 0.26)';
        ctx.fillRect(dx, y + 3, 7, 2.2);
      }
    }
  }

  // Grounded tactical pines / industrial pylons on earth blocks
  if (p.type === 'earth' && p.h >= 90) {
    const count = Math.floor(p.w / 380);
    for (let i = 0; i < count; i++) {
      const tx = p.x + 130 + i * 380 + hash(p.x + i * 11 + levelId) * 60;
      if (tx < p.x + 60 || tx > p.x + p.w - 80) continue;
      ctx.save();
      ctx.translate(tx, p.y);
      if (pal.id === 'citadel') {
        // Armored beacon pylon
        ctx.fillStyle = '#1f2433';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.fillRect(-6, -64, 12, 64);
        ctx.strokeRect(-6, -64, 12, 64);
        ctx.fillStyle = Math.sin(elapsed * 4 + tx) > 0 ? '#ef4444' : '#7f1d1d';
        ctx.beginPath();
        ctx.arc(0, -68, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Rugged conifer silhouette matching tactical palette
        ctx.fillStyle = pal.id === 'scrapyard' ? '#3d281c' : '#2d241c';
        ctx.fillRect(-4, -26, 8, 26);
        const foliage = pal.id === 'scrapyard' ? '#6b4730' : '#2f4230';
        ctx.fillStyle = foliage;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        for (let tier = 0; tier < 3; tier++) {
          const ty = -22 - tier * 18;
          const tw = 28 - tier * 6;
          ctx.beginPath();
          ctx.moveTo(0, ty - 28);
          ctx.lineTo(tw, ty);
          ctx.lineTo(-tw, ty);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawBarrel(ctx: CanvasRenderingContext2D, b: Barrel, elapsed: number) {
  ctx.save();
  const pulse = b.fuse > 0 ? Math.sin(elapsed * 42) > 0 : false;
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  if (b.fuse > 0) {
    ctx.scale(1.07, 1.07);
    ctx.strokeStyle = 'rgba(255, 82, 82, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32 + Math.sin(elapsed * 30) * 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  const hw = b.w / 2;
  const hh = b.h / 2;
  // Grounded contact shadow
  const bs = ctx.createRadialGradient(0, hh + 2, 2, 0, hh + 2, hw * 1.45);
  bs.addColorStop(0, 'rgba(0,0,0,0.48)');
  bs.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bs;
  ctx.beginPath();
  ctx.ellipse(0, hh + 2, hw * 1.45, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Weathered metallic cylindrical gradient
  const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
  if (b.flash > 0 || pulse) {
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.4, '#ffffff');
    grad.addColorStop(1, '#f59e0b');
  } else {
    grad.addColorStop(0, '#4d1414');
    grad.addColorStop(0.24, '#8f2424');
    grad.addColorStop(0.46, '#c43333');
    grad.addColorStop(0.82, '#691919');
    grad.addColorStop(1, '#2a0909');
  }
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(10,12,14,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, b.w, b.h, 4);
  ctx.fill();
  ctx.stroke();

  // Hazard stripe band
  ctx.fillStyle = '#d49a1a';
  ctx.fillRect(-hw + 1, -7, b.w - 2, 14);
  ctx.fillStyle = 'rgba(12,14,16,0.9)';
  for (let sx = -hw + 2; sx < hw - 2; sx += 9) {
    ctx.beginPath();
    ctx.moveTo(sx, -7);
    ctx.lineTo(sx + 4, -7);
    ctx.lineTo(sx + 1, 7);
    ctx.lineTo(sx - 3, 7);
    ctx.closePath();
    ctx.fill();
  }

  // Ribbed steel hoops
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-hw - 1, -hh + 1, b.w + 2, 4);
  ctx.fillRect(-hw - 1, -9, b.w + 2, 3);
  ctx.fillRect(-hw - 1, 6, b.w + 2, 3);
  ctx.fillRect(-hw - 1, hh - 5, b.w + 2, 4);

  // Specular vertical highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(-hw + 5, -hh + 5, 4, b.h - 10);

  // Flame icon badge
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(0, -3.5);
  ctx.lineTo(3, 2);
  ctx.lineTo(-3, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWeaponPickup(ctx: CanvasRenderingContext2D, wp: WeaponPickup, elapsed: number) {
  const def = WEAPONS[wp.weaponId];
  const isHeavy = wp.weaponId === 'rail' || wp.weaponId === 'grenade' || wp.weaponId === 'flamer';
  const wy = wp.y + Math.sin(elapsed * 3.5 + wp.phase) * 5;
  ctx.save();
  ctx.translate(wp.x, wy);
  // Subtle halo beacon (rotating rarity ring for rare heavy power weapons)
  if (isHeavy) {
    ctx.strokeStyle = wp.weaponId === 'rail' ? 'rgba(192, 132, 252, 0.85)' : 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 29, elapsed * 2.4, elapsed * 2.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = isHeavy ? 'rgba(251, 191, 36, 0.22)' : 'rgba(255,255,255,0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, 26 + Math.sin(elapsed * 4) * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 253, 245, 0.92)';
  ctx.strokeStyle = def.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawWeaponSprite(ctx, wp.weaponId, 0, 0.85);
  ctx.font = '800 10px "Archivo Black", system-ui';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#162b45';
  ctx.strokeText(def.shortName, 0, -28);
  ctx.fillStyle = def.color;
  ctx.fillText(def.shortName, 0, -28);
  if (isHeavy) {
    ctx.font = '800 7px "Inter", system-ui';
    ctx.strokeText('HEAVY', 0, 31);
    ctx.fillStyle = wp.weaponId === 'rail' ? '#d8b4fe' : '#fde047';
    ctx.fillText('HEAVY', 0, 31);
  }
  ctx.restore();
}

const CAPSULE_BADGES: Record<
  WeaponCapsule['payload'],
  { letter: string; bg: string; rim: string; text: string }
> = {
  spread: { letter: 'S', bg: '#dc2626', rim: '#fde047', text: '#ffffff' },
  rail: { letter: 'L', bg: '#7c3aed', rim: '#67e8f9', text: '#ffffff' },
  flamer: { letter: 'F', bg: '#ea580c', rim: '#fef08a', text: '#ffffff' },
  grenade: { letter: 'G', bg: '#b91c1c', rim: '#fbbf24', text: '#fef08a' },
  smg: { letter: 'M', bg: '#0891b2', rim: '#a5f3fc', text: '#ffffff' },
  rapid: { letter: 'R', bg: '#e11d48', rim: '#fde047', text: '#fef08a' },
  drone: { letter: 'D', bg: '#0284c7', rim: '#bae6fd', text: '#ffffff' },
  barrier: { letter: 'B', bg: '#0d9488', rim: '#67e8f9', text: '#fef08a' },
};

function drawWeaponCapsule(ctx: CanvasRenderingContext2D, cap: WeaponCapsule, elapsed: number) {
  ctx.save();
  ctx.translate(cap.x, cap.y);

  if (!cap.broken) {
    // Pulsing energy aura
    const pulse = Math.sin(elapsed * 12 + cap.phase) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 77, 79, ${0.18 + pulse * 0.16})`;
    ctx.beginPath();
    ctx.arc(0, 0, 28 + pulse * 5, 0, Math.PI * 2);
    ctx.fill();

    // Flapping metallic wings (classic Contra winged pod!)
    const flap = Math.sin(elapsed * 20 + cap.phase) * 6;
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -2);
      ctx.lineTo(side * 30, -14 - flap);
      ctx.lineTo(side * 34, 4 - flap * 0.4);
      ctx.lineTo(side * 14, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Armored oval fuselage
    const hull = ctx.createLinearGradient(-16, -12, 16, 12);
    hull.addColorStop(0, '#94a3b8');
    hull.addColorStop(0.45, '#475569');
    hull.addColorStop(1, '#1e293b');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing crimson core eye
    ctx.fillStyle = '#ff4d4f';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5 + pulse * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-1.5, -1.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // High-contrast lettered Contra emblem badge!
    const badge = CAPSULE_BADGES[cap.payload];
    const bob = cap.badgeGrounded ? Math.sin(elapsed * 5 + cap.phase) * 3 : 0;
    ctx.translate(0, bob);
    // Glow ring
    ctx.fillStyle = badge.rim;
    ctx.globalAlpha = 0.28 + Math.sin(elapsed * 10) * 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Outer winged badge plate
    ctx.fillStyle = badge.bg;
    ctx.strokeStyle = badge.rim;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = badge.text;
    ctx.font = '900 18px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(badge.letter, 0, 6.5);
  }
  ctx.restore();
}

function drawTurret(ctx: CanvasRenderingContext2D, t: Turret, elapsed: number) {
  ctx.save();
  ctx.translate(t.x, t.y);
  if (!t.alive) {
    // Charred smoking destroyed bunker crater
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-24, -10, 48, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Scorched jagged rim
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(-16, -10);
    ctx.lineTo(-10, -18);
    ctx.lineTo(-2, -13);
    ctx.lineTo(6, -19);
    ctx.lineTo(14, -12);
    ctx.lineTo(18, -10);
    ctx.closePath();
    ctx.fill();
    // Rising smoke wisps
    for (let i = 0; i < 3; i++) {
      const cycle = (elapsed * 0.75 + i * 0.33 + t.x * 0.01) % 1;
      ctx.fillStyle = `rgba(100, 116, 139, ${(1 - cycle) * 0.38})`;
      ctx.beginPath();
      ctx.arc(Math.sin(elapsed * 2 + i * 2) * 5, -16 - cycle * 36, 5 + cycle * 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const flash = t.flash > 0;
  const charging = t.windup > 0;

  // Armored bunker base pedestal
  ctx.fillStyle = flash ? '#ffffff' : '#334155';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-24, -10, 48, 12, 3);
  ctx.fill();
  ctx.stroke();
  // Hazard stripe across bunker skirt
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-20, -6, 40, 4);
  ctx.fillStyle = '#0f172a';
  for (let sx = -18; sx < 18; sx += 10) {
    ctx.fillRect(sx, -6, 4, 4);
  }

  // Rotating steel cannon barrel
  ctx.save();
  ctx.translate(0, -16);
  ctx.rotate(t.angle);
  ctx.fillStyle = flash ? '#ffffff' : '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(0, -5.5, 29, 11, 2);
  ctx.fill();
  ctx.stroke();
  // Barrel cooling collar & muzzle tip
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(10, -7, 6, 14);
  ctx.fillStyle = charging ? '#ff3b30' : '#0f172a';
  ctx.fillRect(26, -6.5, 5, 13);
  // Telegraph charge flare + 2026 tactical sniper lock laser beam
  if (charging) {
    const tightFlash = t.windup < 0.12 && Math.sin(elapsed * 80) > 0;
    const beamGrad = ctx.createLinearGradient(31, 0, 460, 0);
    beamGrad.addColorStop(0, tightFlash ? 'rgba(255,255,255,0.95)' : 'rgba(255,77,79,0.85)');
    beamGrad.addColorStop(1, 'rgba(255,77,79,0)');
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = tightFlash ? 3.2 : 1.8;
    ctx.setLineDash(tightFlash ? [] : [8, 6]);
    ctx.beginPath();
    ctx.moveTo(31, 0);
    ctx.lineTo(460, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    const cr = 6 + Math.sin(elapsed * 48) * 2.5;
    ctx.fillStyle = tightFlash ? '#ffffff' : '#ff4d4f';
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(31, 0, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(31, 0, cr * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Armored dome housing
  const dome = ctx.createRadialGradient(-4, -22, 3, 0, -16, 18);
  dome.addColorStop(0, flash ? '#ffffff' : '#94a3b8');
  dome.addColorStop(0.55, flash ? '#fef08a' : '#475569');
  dome.addColorStop(1, '#1e293b');
  ctx.fillStyle = dome;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, -16, 16, Math.PI, Math.PI * 2);
  ctx.lineTo(16, -9);
  ctx.lineTo(-16, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Targeting optic sensor eye
  ctx.fillStyle = charging ? '#fef08a' : '#ef4444';
  ctx.beginPath();
  ctx.arc(Math.cos(t.angle) * 6, -16 + Math.sin(t.angle) * 3, 4, 0, Math.PI * 2);
  ctx.fill();

  // Compact HP bar when damaged
  if (t.hp < t.maxHp) {
    const bw = 38;
    ctx.fillStyle = 'rgba(15,23,42,0.9)';
    ctx.fillRect(-bw / 2, -40, bw, 5);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-bw / 2 + 1, -39, Math.max(0, (bw - 2) * (t.hp / t.maxHp)), 3);
  }
  // Tactical lock-on brackets while turret is about to fire
  if (charging) {
    ctx.strokeStyle = 'rgba(255, 77, 79, 0.85)';
    ctx.lineWidth = 2;
    const s = 26;
    ctx.beginPath();
    ctx.moveTo(-s, -36); ctx.lineTo(-s, -42); ctx.lineTo(-s + 6, -42);
    ctx.moveTo(s, -36); ctx.lineTo(s, -42); ctx.lineTo(s - 6, -42);
    ctx.moveTo(-s, 0); ctx.lineTo(-s, 6); ctx.lineTo(-s + 6, 6);
    ctx.moveTo(s, 0); ctx.lineTo(s, 6); ctx.lineTo(s - 6, 6);
    ctx.stroke();
  }
  if (t.hp <= t.maxHp * 0.45) {
    for (let i = 0; i < 2; i++) {
      const cyc = (elapsed * 0.8 + i * 0.5) % 1;
      ctx.fillStyle = `rgba(100,116,139,${(1 - cyc) * 0.45})`;
      ctx.beginPath();
      ctx.arc(Math.sin(elapsed * 3 + i) * 5, -24 - cyc * 28, 4 + cyc * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCombatDrone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsed: number,
  repairing = false
) {
  ctx.save();
  ctx.translate(x, y);
  const accent = repairing ? '#34d399' : '#38bdf8';
  // Subtle hover halo
  ctx.strokeStyle = repairing ? 'rgba(52, 211, 153, 0.65)' : 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 17, elapsed * 5, elapsed * 5 + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Micro swept titanium wings
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-16, -2);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-7, 5);
  ctx.closePath();
  ctx.moveTo(16, -2);
  ctx.lineTo(7, -7);
  ctx.lineTo(7, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Core chassis
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Thruster glow underneath
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 9, 3.2 + Math.sin(elapsed * 28) * 1.1, 0, Math.PI * 2);
  ctx.fill();
  // Glowing AI optic eye
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(-1, -1, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, elapsed: number) {
  ctx.save();
  const crouched = (e.crouchT || 0) > 0;
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2 + (crouched ? 7 : 0);
  ctx.translate(cx, cy);

  // Soft directional ground contact shadow
  if (e.type !== 'flyer') {
    const sg = ctx.createRadialGradient(0, e.h / 2 + 2 - (crouched ? 7 : 0), 2, 0, e.h / 2 + 2 - (crouched ? 7 : 0), e.w * 0.62);
    sg.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, e.h / 2 + 2 - (crouched ? 7 : 0), e.w * 0.62, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Attack telegraph diamond or ? alert cue when player is hiding in cover
  if (e.windup > 0) {
    // Filled diamond + "!" + sonar ring: an incoming attack reads by shape
    // and motion, not by a thin red outline alone.
    const ty = -e.h * 0.68;
    const tr = 8 + Math.sin(elapsed * 42) * 1.6;
    const ringT = (elapsed * 2.6 + e.phase) % 1;
    ctx.strokeStyle = `rgba(255, 59, 48, ${(1 - ringT) * 0.75})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, ty, tr + ringT * 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff3b30';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, ty - tr);
    ctx.lineTo(tr, ty);
    ctx.lineTo(0, ty + tr);
    ctx.lineTo(-tr, ty);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, ty + 0.5);
    ctx.textBaseline = 'alphabetic';
  } else if ((e.alertT || 0) > 0 && e.attackCd > 0.25 && (e.suppressedT || 0) <= 0) {
    ctx.fillStyle = '#fde047';
    ctx.font = '900 12px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, -e.h * 0.66);
  }
  // Tactical Squad Coordinator FLANK badge
  if (e.squadRole === 'flank' && (e.flankCallT || 0) > 0) {
    const fy = e.windup > 0 ? -e.h * 0.68 - 22 : -e.h * 0.66 - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(185, 28, 28, 0.92)';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-20, fy - 9, 40, 12);
    ctx.strokeRect(-20, fy - 9, 40, 12);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FLANK', 0, fy);
    ctx.restore();
  }
  // Diegetic suppression / pinned tactical indicator
  if ((e.suppressedT || 0) > 0) {
    const py = e.windup > 0 ? -e.h * 0.68 - 22 : -e.h * 0.66 - 2;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(-23, py - 9, 46, 12);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-23, py - 9, 46, 12);
    ctx.fillStyle = '#fcd34d';
    ctx.font = '800 8px "Inter", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PINNED', 0, py - 2.5);
    ctx.restore();
  }

  const flip = e.dir >= 0 ? 1 : -1;
  const flash = e.flash > 0;
  const flinch = flash ? Math.min(1, e.flash / 0.14) : 0;
  const breath = e.type !== 'flyer' && e.type !== 'walker' ? 1 + Math.sin(elapsed * 3.6 + e.phase) * 0.026 : 1;
  if (flinch > 0) {
    // Impact ring + knockback shove in the direction the hit travelled, so
    // the player sees which way their shot pushed the enemy.
    ctx.strokeStyle = `rgba(255, 255, 255, ${flinch * 0.8})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, e.w * (0.62 + (1 - flinch) * 0.4), e.h * (0.56 + (1 - flinch) * 0.3), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.translate(Math.max(-6, Math.min(6, e.knockVx * 0.011)) * flinch, -flinch * 1.5);
  }
  ctx.scale(flip * (1 - flinch * 0.08), (crouched ? 0.84 : 1) * breath * (1 + flinch * 0.06));
  if (flinch > 0) {
    ctx.rotate(-0.14 * flinch);
  }

  // Enemy has no vx field; ground speed is speed (×dir) plus knockback.
  // Windup/crouch/suppression plant the feet instead of moonwalking.
  const planted = e.windup > 0 || crouched || (e.suppressedT || 0) > 0;
  const groundSpeed = Math.abs(e.speed) + Math.abs(e.knockVx) * 0.35;
  const moveAmt =
    e.type === 'flyer' ? 1 : Math.min(1, groundSpeed / 90) * (planted ? 0.18 : 1);
  const strideFreq = e.type === 'sprinter' ? 17 : 6.5 + Math.min(5, groundSpeed / 26);
  const stride = Math.sin(elapsed * strideFreq + e.phase) * moveAmt;
  const bob = e.type === 'flyer' ? Math.sin(elapsed * 9 + e.phase) * 3 : Math.abs(stride) * 2.2 + (moveAmt < 0.1 ? Math.sin(elapsed * 2.6 + e.phase) * 0.7 : 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const drawClawArm = (
    sx: number,
    sy: number,
    angle: number,
    len: number,
    skinCol: string,
    sleeveCol: string,
    clawCol = '#cbd5e1'
  ) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    // Sleeve
    ctx.fillStyle = flash ? '#ffffff' : sleeveCol;
    ctx.beginPath();
    ctx.roundRect(-2, -3.2, len * 0.56, 6.4, 2);
    ctx.fill();
    ctx.stroke();
    // Exposed forearm
    ctx.fillStyle = flash ? '#ffffff' : skinCol;
    ctx.beginPath();
    ctx.roundRect(len * 0.48, -2.5, len * 0.52, 5, 2);
    ctx.fill();
    ctx.stroke();
    // Claws
    ctx.strokeStyle = clawCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(len, -1.5);
    ctx.lineTo(len + 4.5, -2.8);
    ctx.moveTo(len, 0.5);
    ctx.lineTo(len + 5, 0.5);
    ctx.moveTo(len, 2);
    ctx.lineTo(len + 4, 3);
    ctx.stroke();
    ctx.restore();
  };

  if (e.type === 'shield') {
    // Elite Riot Shield Trooper with sculpted metallic ballistic armor & tower shield
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    // Boots & legs
    ctx.fillRect(-10 + stride * 4, 12, 8, 12);
    ctx.fillRect(2 - stride * 4, 12, 8, 12);
    // Sculpted armor torso gradient
    const tGrad = ctx.createLinearGradient(0, -10 - bob, 0, 16 - bob);
    tGrad.addColorStop(0, flash ? '#ffffff' : '#64748b');
    tGrad.addColorStop(0.5, flash ? '#ffffff' : '#334155');
    tGrad.addColorStop(1, flash ? '#ffffff' : '#1e293b');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.roundRect(-14, -10 - bob, 26, 26, 4);
    ctx.fill();
    ctx.stroke();
    // Helmet + glowing tactical visor + specular crown
    ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
    ctx.beginPath();
    ctx.arc(-1, -17 - bob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(-3, -21 - bob, 4.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(2, -20 - bob, 8, 4);
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(4, -19.5 - bob, 5, 1.5);
    // Massive glowing ballistic tower shield in front
    if (e.shielded) {
      const shG = ctx.createLinearGradient(10, 0, 21, 0);
      shG.addColorStop(0, '#0f172a');
      shG.addColorStop(0.55, '#1e293b');
      shG.addColorStop(1, '#334155');
      ctx.fillStyle = shG;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(10, -24 - bob * 0.5, 11, 48, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(125,211,252,0.55)';
      ctx.fillRect(13, -15 - bob * 0.5, 5, 12);
    }
  } else if (e.type === 'sniper') {
    // Elite Laser Sniper with crimson lock-on beam during windup
    if (e.windup > 0) {
      const snapFlash = e.windup < 0.16 && Math.sin(elapsed * 85) > 0;
      ctx.save();
      const lg = ctx.createLinearGradient(18, -6, 600, -6);
      lg.addColorStop(0, snapFlash ? 'rgba(255,255,255,0.95)' : 'rgba(255,59,48,0.88)');
      lg.addColorStop(1, 'rgba(255,59,48,0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = snapFlash ? 3.2 : 1.8;
      ctx.setLineDash(snapFlash ? [] : [9, 6]);
      ctx.beginPath();
      ctx.moveTo(18, -6);
      ctx.lineTo(600, -6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.fillStyle = flash ? '#ffffff' : '#365314';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    // Kneeling tactical sniper silhouette
    ctx.beginPath();
    ctx.roundRect(-12, -10, 22, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-10, 12, 20, 8);
    // Hooded head + optic
    ctx.fillStyle = flash ? '#ffffff' : '#1a2e05';
    ctx.beginPath();
    ctx.arc(0, -16, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(5, -16, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.arc(5.6, -16.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
    // Long sniper rifle
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, -8, 28, 4.5);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(6, -12, 10, 3.5);
  } else if (e.type === 'grenadier') {
    // Anti-Cover Mortar Grenadier with glowing shoulder launcher tube!
    if (e.windup > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(8, -18, 12 + Math.sin(elapsed * 18) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.fillStyle = flash ? '#ffffff' : '#422006';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-12, -10 - bob * 0.5, 24, 25, 4);
    ctx.fill();
    ctx.stroke();
    // Orange ammo belt
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-10, -2 - bob * 0.5, 20, 4);
    // Helmet
    ctx.fillStyle = flash ? '#ffffff' : '#78350f';
    ctx.beginPath();
    ctx.arc(0, -16 - bob * 0.5, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(2, -18 - bob * 0.5, 6, 3);
    // Angled heavy mortar tube on shoulder
    ctx.save();
    ctx.translate(4, -8 - bob * 0.5);
    ctx.rotate(-0.68);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, -5, 22, 10);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(18, -5.5, 5, 11);
    ctx.restore();
  } else if (e.type === 'walker') {
    // Heavy Mortar Walker Mech with sculpted metallic armor & glowing 3x weak-point reactor dome!
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    // Twin mech legs
    ctx.fillRect(-18 + stride * 5, 10, 11, 21);
    ctx.strokeRect(-18 + stride * 5, 10, 11, 21);
    ctx.fillRect(7 - stride * 5, 10, 11, 21);
    ctx.strokeRect(7 - stride * 5, 10, 11, 21);
    // Lower armored chassis with metallic gradient
    const wGrad = ctx.createLinearGradient(0, -14 - bob * 0.5, 0, 14 - bob * 0.5);
    wGrad.addColorStop(0, flash ? '#ffffff' : '#64748b');
    wGrad.addColorStop(0.55, flash ? '#ffffff' : '#334155');
    wGrad.addColorStop(1, flash ? '#ffffff' : '#1e293b');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.roundRect(-24, -14 - bob * 0.5, 48, 28, 6);
    ctx.fill();
    ctx.stroke();
    // Top mortar barrel
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-18, -32 - bob * 0.5, 10, 20);
    // Glowing RED/GOLD 3x WEAK-POINT core on upper dome!
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(6, -18 - bob * 0.5, 12, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = e.windup > 0 ? '#fef08a' : '#ff3b30';
    ctx.beginPath();
    ctx.arc(6, -18 - bob * 0.5, 8.5 + Math.sin(elapsed * 12) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(6, -18 - bob * 0.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'flyer') {
    const flap = Math.sin(elapsed * 18 + e.phase) * 14;
    // Veined tattered leather wings
    const wingCol = flash ? '#ffffff' : '#312e81';
    ctx.fillStyle = wingCol;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 4, -2);
      ctx.lineTo(side * 24, -14 - flap);
      ctx.lineTo(side * 28, -2 - flap * 0.7);
      ctx.lineTo(side * 19, 3 - flap * 0.4);
      ctx.lineTo(side * 14, 1 - flap * 0.3);
      ctx.lineTo(side * 7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Armored bio-drone / mutated thorax
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing mutated core
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(0, 1, 5, 0, Math.PI * 2);
    ctx.fill();
    // Mandible talons hanging below
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, 9);
    ctx.lineTo(-6, 15);
    ctx.moveTo(4, 9);
    ctx.lineTo(6, 15);
    ctx.stroke();
    // Fierce optic eye
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(6, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(7, -3, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'brute') {
    const legA = stride * 6;
    const legB = -stride * 6;
    // Heavy armored legs & boots
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillStyle = flash ? '#ffffff' : '#1f2937';
    ctx.fillRect(-13 + legA, 4, 11, 18);
    ctx.strokeRect(-13 + legA, 4, 11, 18);
    ctx.fillRect(2 + legB, 4, 11, 18);
    ctx.strokeRect(2 + legB, 4, 11, 18);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-14 + legA, 18, 15, 7);
    ctx.fillRect(1 + legB, 18, 15, 7);

    // Massive armored riot torso
    ctx.fillStyle = flash ? '#ffffff' : '#334155';
    ctx.beginPath();
    ctx.roundRect(-19, -15 - bob, 38, 25, 6);
    ctx.fill();
    ctx.stroke();
    // Chest hazard plate & glowing infection core
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-13, -10 - bob, 26, 14);
    ctx.fillStyle = e.shielded ? '#f59e0b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -3 - bob, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Spiked pauldrons
    ctx.fillStyle = flash ? '#ffffff' : '#475569';
    ctx.beginPath();
    ctx.roundRect(-22, -16 - bob, 11, 12, 3);
    ctx.roundRect(11, -16 - bob, 11, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Head + cracked riot helmet
    ctx.fillStyle = flash ? '#ffffff' : '#657563';
    ctx.beginPath();
    ctx.arc(2, -21 - bob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(1, -23 - bob, 10.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing cracked visor
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(2, -22 - bob, 9, 4);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(2, -22 - bob, 9, 4);

    // Ballistic steel riot shield
    if (e.shielded) {
      const shGrad = ctx.createLinearGradient(12, 0, 26, 0);
      shGrad.addColorStop(0, '#475569');
      shGrad.addColorStop(0.5, '#cbd5e1');
      shGrad.addColorStop(1, '#334155');
      ctx.fillStyle = shGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(12, -20 - bob, 13, 42, 3);
      ctx.fill();
      ctx.stroke();
      // Viewport slit & hazard stripe
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, -13 - bob, 9, 5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(13, 4 - bob, 11, 6);
    }
  } else if (e.type === 'spitter') {
    const swell = e.windup > 0 ? 3.5 : 0;
    const legA = stride * 5;
    const legB = -stride * 5;
    // Biohazard pressurized acid tank on back
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillRect(-18, -12 - bob, 10, 22);
    ctx.strokeRect(-18, -12 - bob, 10, 22);
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(-16, -6 - bob, 6, 13);
    // Yellow hazmat legs
    ctx.fillStyle = flash ? '#ffffff' : '#a16207';
    ctx.fillRect(-9 + legA, 4, 8, 15);
    ctx.strokeRect(-9 + legA, 4, 8, 15);
    ctx.fillRect(1 + legB, 4, 8, 15);
    ctx.strokeRect(1 + legB, 4, 8, 15);
    // Bloated torn hazmat suit torso
    ctx.fillStyle = flash ? '#ffffff' : '#ca8a04';
    ctx.beginPath();
    ctx.ellipse(0, -2 - bob, 13, 13, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bubbling glowing acid sac rupturing chest
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(6, -1 - bob, 6 + swell * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfccb';
    ctx.beginPath();
    ctx.arc(4, -3 - bob, 2, 0, Math.PI * 2);
    ctx.fill();
    // Cracked gas-mask head
    ctx.fillStyle = flash ? '#ffffff' : '#334155';
    ctx.beginPath();
    ctx.arc(3, -15 - bob, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Filter snout
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(8, -14 - bob, 6, 5);
    ctx.strokeRect(8, -14 - bob, 6, 5);
    // Acid lens goggles
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.arc(6, -16 - bob, 3.2, 0, Math.PI * 2);
    ctx.fill();
    drawClawArm(5, -5 - bob, 0.25 + stride * 0.15, 13, '#84cc16', '#ca8a04');
  } else {
    // Articulated bipedal Z-enemies: shambler, sprinter, spiker, jumper
    const lean =
      e.type === 'sprinter' ? 0.32 : e.type === 'jumper' ? 0.22 : e.type === 'shambler' ? 0.16 : 0.08;
    const palette: Record<string, { skin: string; shirt: string; pants: string; eye: string }> = {
      shambler: { skin: '#6b7e5c', shirt: '#3f4e3d', pants: '#1f2937', eye: '#fef08a' },
      sprinter: { skin: '#8c6d62', shirt: '#7f1d1d', pants: '#18181b', eye: '#ff3b30' },
      spiker: { skin: '#4b5563', shirt: '#3b0764', pants: '#0f172a', eye: '#f97316' },
      jumper: { skin: '#577368', shirt: '#9a3412', pants: '#1c1917', eye: '#fde047' },
    };
    const pal = palette[e.type];
    const legA = stride * (e.type === 'sprinter' ? 9 : 6);
    const legB = -legA;

    // Back arm
    drawClawArm(
      -2,
      -5 - bob,
      e.type === 'shambler' ? 0.1 : -0.35 + stride * 0.25,
      e.type === 'jumper' ? 18 : 16,
      pal.skin,
      pal.shirt
    );

    // Legs (with bent knee look)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillStyle = flash ? '#ffffff' : pal.pants;
    ctx.fillRect(-8 + legB * 0.8, 3, 7, 15);
    ctx.strokeRect(-8 + legB * 0.8, 3, 7, 15);
    ctx.fillRect(1 + legA * 0.8, 3, 7, 15);
    ctx.strokeRect(1 + legA * 0.8, 3, 7, 15);
    // Boots
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-9 + legB * 0.8, 16, 10, 4.5);
    ctx.fillRect(0 + legA * 0.8, 16, 10, 4.5);

    ctx.save();
    ctx.rotate(lean);

    // Jagged dorsal bone spikes for Spiker
    if (e.type === 'spiker') {
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      const spikes = [
        [-8, -15, -14, -27, -2, -16],
        [-2, -18, 2, -31, 6, -18],
        [4, -14, 12, -25, 10, -11],
      ];
      for (const [x1, y1, x2, y2, x3, y3] of spikes) {
        ctx.beginPath();
        ctx.moveTo(x1, y1 - bob);
        ctx.lineTo(x2, y2 - bob);
        ctx.lineTo(x3, y3 - bob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Torso (tattered combat jacket / hoodie with exposed rib/blood detail)
    ctx.fillStyle = flash ? '#ffffff' : pal.shirt;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -11 - bob, 20, 19, 4);
    ctx.fill();
    ctx.stroke();
    // Torn chest / blood smear
    ctx.fillStyle = e.type === 'sprinter' ? '#dc2626' : '#991b1b';
    ctx.fillRect(-2, -6 - bob, 8, 5);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, -5 - bob, 4, 1.3);
    ctx.fillRect(0, -2.5 - bob, 4, 1.3);

    // Head with undead jawline + hair/hood
    ctx.fillStyle = flash ? '#ffffff' : pal.skin;
    ctx.beginPath();
    ctx.arc(2, -17 - bob, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Snarling open jaw
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(3, -13.5 - bob, 6.5, 4);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(4, -13.5 - bob, 4, 1.5);

    // Hood for jumper / tattered hair for others
    if (e.type === 'jumper') {
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.arc(0, -18 - bob, 9.2, Math.PI * 0.72, Math.PI * 2.02);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(1, -20 - bob, 7.6, Math.PI, Math.PI * 2);
      ctx.fill();
    }

    // Glowing infected eye
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(6.5, -18 - bob, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(7, -18 - bob, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Front reaching clawed arm
    drawClawArm(
      4,
      -6 - bob,
      e.type === 'shambler' ? 0.05 + stride * 0.08 : -0.18 + stride * 0.2,
      e.type === 'jumper' ? 19 : 17,
      pal.skin,
      pal.shirt
    );

    ctx.restore();
  }

  // Burn flame indicator
  if (e.burnT > 0) {
    // Three flickering tongues on a fixed phase (Math.random here jittered).
    for (let i = -1; i <= 1; i++) {
      const flick = Math.sin(elapsed * 21 + e.phase + i * 2.1) * 0.5 + 0.5;
      const fx = i * 7 + Math.sin(elapsed * 9 + i) * 1.6;
      const fh = 9 + flick * 7;
      ctx.fillStyle = 'rgba(255, 130, 0, 0.85)';
      ctx.beginPath();
      ctx.moveTo(fx - 4, -e.h / 2 + 2);
      ctx.quadraticCurveTo(fx, -e.h / 2 - fh, fx + 4, -e.h / 2 + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, -e.h / 2 - 1, 2 + flick, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Crisp tactical HP bar when damaged
  if (e.hp < e.maxHp) {
    const bw = Math.max(34, e.w + 8);
    const bx = e.x + e.w / 2 - bw / 2;
    const by = e.y - 18;
    const pct = Math.max(0, Math.min(1, e.hp / e.maxHp));
    ctx.fillStyle = 'rgba(10,14,20,0.92)';
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 7, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pct > 0.5 ? '#f87171' : pct > 0.25 ? '#fb923c' : '#ef4444';
    if (pct > 0) ctx.fillRect(bx + 1, by + 1, Math.max(2, (bw - 2) * pct), 5);
    // Segment ticks: remaining hits are countable, not just a shrinking bar.
    const segments = Math.min(10, Math.max(2, Math.round(e.maxHp)));
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    for (let i = 1; i < segments; i++) {
      ctx.fillRect(bx + (bw / segments) * i - 0.5, by + 1, 1, 5);
    }
  }
}

function drawBoss(ctx: CanvasRenderingContext2D, b: Boss, elapsed: number) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const cx = b.w / 2;
  const damaged = b.hp < b.maxHp * 0.5;
  const pulse = Math.sin(elapsed * 8) * 0.5 + 0.5;

  // Ground contact shadow
  const sg = ctx.createRadialGradient(cx, b.h + 4, 8, cx, b.h + 4, b.w * 0.7);
  sg.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(cx, b.h + 4, b.w * 0.7, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const colors = {
    ironjaw: { armor: '#334155', trim: '#f59e0b', core: '#ff5252', skin: '#566558' },
    matriarch: { armor: '#3b0764', trim: '#a855f7', core: '#a3e635', skin: '#4c1d95' },
    dreadwarden: { armor: '#1f2937', trim: '#dc2626', core: '#38bdf8', skin: '#450a0a' },
  }[b.archetype];
  const bodyCol = b.flash > 0 ? '#ffffff' : colors.armor;

  // Windup threat aura & phase-shift rim flash
  if (b.state === 'windup_charge' || b.state === 'windup_spit' || (b.phaseFlashT || 0) > 0) {
    ctx.strokeStyle = (b.phaseFlashT || 0) > 0 ? 'rgba(250, 204, 21, 0.95)' : 'rgba(255, 59, 48, 0.9)';
    ctx.lineWidth = (b.phaseFlashT || 0) > 0 ? 5.5 : 4;
    ctx.strokeRect(-7, -7, b.w + 14, b.h + 14);
  }
  // Telegraphed Shockwave Slam floor danger band
  if ((b.slamWarnT || 0) > 0) {
    const slamRad = b.phase >= 2 ? 195 : 165;
    const warnX = (b.telegraphX ?? (b.x + cx)) - b.x;
    const floorY = 618 - b.y;
    const blink = 0.45 + 0.35 * Math.sin(elapsed * 26);
    ctx.save();
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.24 * blink).toFixed(3)})`;
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.85 * blink).toFixed(3)})`;
    ctx.lineWidth = 2.5;
    ctx.fillRect(warnX - slamRad, floorY - 12, slamRad * 2, 14);
    ctx.strokeRect(warnX - slamRad, floorY - 12, slamRad * 2, 14);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SLAM ZONE', warnX, floorY - 17);
    ctx.restore();
  }

  // Matriarch mutated leather wings
  if (b.archetype === 'matriarch') {
    const flap = Math.sin(elapsed * 10) * 16;
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : '#581c87';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      const base = side < 0 ? 12 : b.w - 12;
      ctx.beginPath();
      ctx.moveTo(base, b.h * 0.3);
      ctx.lineTo(base + side * 44, b.h * 0.12 - flap);
      ctx.lineTo(base + side * 52, b.h * 0.42 - flap * 0.6);
      ctx.lineTo(base + side * 30, b.h * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Heavy armored legs
  const legSw = Math.sin(elapsed * 7) * (Math.abs(b.vx) > 20 ? 7 : 0);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.fillRect(b.w * 0.16 + legSw, b.h - 24, 22, 24);
  ctx.fillRect(b.w * 0.6 - legSw, b.h - 24, 22, 24);

  // Sculpted metallic juggernaut torso gradient
  const bossGrad = ctx.createLinearGradient(0, 16, 0, b.h - 16);
  if (b.flash > 0) {
    bossGrad.addColorStop(0, '#ffffff');
    bossGrad.addColorStop(1, '#e2e8f0');
  } else {
    bossGrad.addColorStop(0, b.archetype === 'matriarch' ? '#581c87' : '#475569');
    bossGrad.addColorStop(0.45, bodyCol);
    bossGrad.addColorStop(1, '#0f172a');
  }
  ctx.fillStyle = bossGrad;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(6, 16, b.w - 12, b.h - 32, 12);
  ctx.fill();
  ctx.stroke();

  // Heavy riveted shoulder pauldrons with rim sheen
  const pGrad = ctx.createLinearGradient(0, 18, 0, 48);
  pGrad.addColorStop(0, b.flash > 0 ? '#ffffff' : '#64748b');
  pGrad.addColorStop(1, b.flash > 0 ? '#ffffff' : '#1e293b');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.roundRect(-10, 18, 24, 30, 6);
  ctx.roundRect(b.w - 14, 18, 24, 30, 6);
  ctx.fill();
  ctx.stroke();
  // Spikes on pauldrons
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.moveTo(-2, 18);
  ctx.lineTo(4, 2);
  ctx.lineTo(10, 18);
  ctx.moveTo(b.w - 10, 18);
  ctx.lineTo(b.w - 4, 2);
  ctx.lineTo(b.w + 2, 18);
  ctx.fill();
  ctx.stroke();

  // Glowing reactor weak-spot core in chest
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, b.h * 0.48, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.core;
  ctx.globalAlpha = 0.7 + pulse * 0.3;
  ctx.beginPath();
  ctx.arc(cx, b.h * 0.48, 10.5 + (damaged ? 2 : 0), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 2, b.h * 0.48 - 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Armored head / helmet
  ctx.fillStyle = b.flash > 0 ? '#ffffff' : '#1e293b';
  ctx.beginPath();
  ctx.roundRect(b.w * 0.2, 2, b.w * 0.6, 36, 8);
  ctx.fill();
  ctx.stroke();

  // Glowing eyes
  const look = b.dir * 3.5;
  ctx.fillStyle = b.phase >= 2 ? '#ff3b30' : colors.trim;
  ctx.fillRect(b.w * 0.28 + look, 18, 12, 6);
  ctx.fillRect(b.w * 0.56 + look, 18, 12, 6);

  // Mechanical steel jaw with jagged teeth
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(b.w * 0.24, b.h * 0.68, b.w * 0.52, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  for (let i = 0; i < 5; i++) {
    const fx = b.w * 0.29 + i * b.w * 0.09;
    ctx.beginPath();
    ctx.moveTo(fx, b.h * 0.68 + 1);
    ctx.lineTo(fx + 3.5, b.h * 0.68 + 12);
    ctx.lineTo(fx + 7, b.h * 0.68 + 1);
    ctx.closePath();
    ctx.fill();
  }

  // Battle damage fracture lines + thermal venting aura below 50% HP
  if (damaged) {
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(b.w * 0.22, 32);
    ctx.lineTo(b.w * 0.34, 46);
    ctx.lineTo(b.w * 0.28, 62);
    ctx.moveTo(b.w * 0.72, 28);
    ctx.lineTo(b.w * 0.64, 52);
    ctx.stroke();
    ctx.fillStyle = `rgba(251, 146, 60, ${0.35 + pulse * 0.35})`;
    ctx.beginPath();
    ctx.arc(b.w * 0.28, 46, 4 + pulse * 2.5, 0, Math.PI * 2);
    ctx.arc(b.w * 0.68, 40, 3.5 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Armored Core Shutter indicator when outer pods still live
  const anyPodAlive = (b.parts || []).some((pt) => pt.alive);
  if (anyPodAlive) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 18, b.h * 0.48 - 14, 36, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '900 8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ARMOR', cx, b.h * 0.48 + 3);
  } else {
    // Exposed glowing critical core!
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, b.h * 0.48, 22 + Math.sin(elapsed * 14) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Destructible Multi-Part Weapon Pods
  if (b.parts) {
    for (const pt of b.parts) {
      ctx.save();
      ctx.translate(pt.offsetX, pt.offsetY);
      if (pt.alive) {
        const pf = pt.flash > 0;
        ctx.fillStyle = pf ? '#ffffff' : pt.weapon === 'missile' ? '#b91c1c' : pt.weapon === 'plasma' ? '#6d28d9' : '#c2410c';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(0, 0, pt.w, pt.h, 5);
        ctx.fill();
        ctx.stroke();
        // Glowing barrel port
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(pt.w / 2, pt.h / 2, 5, 0, Math.PI * 2);
        ctx.fill();
        // Compact pod HP bar
        ctx.fillStyle = 'rgba(15,23,42,0.9)';
        ctx.fillRect(0, -8, pt.w, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(1, -7, Math.max(0, (pt.w - 2) * (pt.hp / pt.maxHp)), 3);
      } else {
        // Charred destroyed pod mount
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.fillRect(2, 4, pt.w - 4, pt.h - 8);
        ctx.strokeRect(2, 4, pt.w - 4, pt.h - 8);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: RenderPlayerState,
  elapsed: number,
  showLaser = false
) {
  // Evade combat-roll afterimage ghosts in world space
  if (p.evadeTrail && p.evadeTrail.length > 0) {
    for (const tr of p.evadeTrail) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, tr.alpha * 0.38);
      ctx.translate(tr.x + p.w / 2, tr.y + p.h / 2 + 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.save();
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;

  // Flowing tactical scarf in world coordinates
  if (p.scarf.length > 1) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Quadratic through segment midpoints: a flowing ribbon, not a polyline.
    ctx.beginPath();
    ctx.moveTo(p.scarf[0].x, p.scarf[0].y);
    for (let i = 1; i < p.scarf.length - 1; i++) {
      const mx = (p.scarf[i].x + p.scarf[i + 1].x) / 2;
      const my = (p.scarf[i].y + p.scarf[i + 1].y) / 2;
      ctx.quadraticCurveTo(p.scarf[i].x, p.scarf[i].y, mx, my);
    }
    const tail = p.scarf[p.scarf.length - 1];
    ctx.lineTo(tail.x, tail.y);
    ctx.stroke();
    ctx.strokeStyle = p.skin.scarf;
    ctx.lineWidth = 5.5;
    ctx.stroke();
  }

  ctx.translate(cx, cy);

  // Hero readability rim in dark rain + hurt flash ring
  ctx.save();
  // Dark separation halo first so the hero pops against bright sky/props,
  // then the coloured rim; on hurt the rim expands outward as a shock ring.
  ctx.strokeStyle = 'rgba(5,10,16,0.38)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 29, 0, 0, Math.PI * 2);
  ctx.stroke();
  const hurtT = p.hurtPose > 0 ? Math.min(1, p.hurtPose / 0.4) : 0;
  ctx.strokeStyle = hurtT > 0 ? `rgba(248,113,113,${0.35 + hurtT * 0.6})` : 'rgba(125,211,252,0.42)';
  ctx.lineWidth = hurtT > 0 ? 3 : 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 23 + (1 - hurtT) * (hurtT > 0 ? 7 : 0), 30 + (1 - hurtT) * (hurtT > 0 ? 7 : 0), 0, Math.PI * 0.15, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();

  // Soft radial contact shadow
  if (p.grounded) {
    const sg = ctx.createRadialGradient(0, 26, 2, 0, 26, 24);
    sg.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, 26, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Energy shield, active-reload thermal surge, or overdrive aura
  if (p.shield) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.65 + Math.sin(elapsed * 6) * 0.2;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if ((p.activeReloadBuffT || 0) > 0) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.55 + Math.sin(elapsed * 12) * 0.2;
    ctx.beginPath();
    ctx.arc(0, 2, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (p.overdriveT > 0) {
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 36, elapsed * 4, elapsed * 4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Blink during invulnerability or dim slightly when hidden in cover
  if (p.invuln > 0 && !p.dashing) {
    // Smooth pulse instead of hard blink: invulnerable, but never invisible
    // for a whole frame while the player is trying to land a jump.
    ctx.globalAlpha = 0.68 + Math.sin(elapsed * 20) * 0.2;
  } else if (p.hidden) {
    ctx.globalAlpha = 0.8;
  }

  // Compact world-space Cover / Stealth & Reload progress bar above helmet
  if (p.reloading) {
    const bw = 42;
    const pct = Math.max(0, Math.min(1, p.reloadPct ?? 0));
    ctx.fillStyle = 'rgba(10, 14, 18, 0.92)';
    ctx.fillRect(-bw / 2, -39, bw, 7);
    // Sweet-spot bracket inside world-space bar
    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.fillRect(-bw / 2 + 1 + (bw - 2) * 0.42, -38, (bw - 2) * 0.3, 5);
    ctx.fillStyle = pct >= 0.42 && pct <= 0.72 ? '#fde047' : p.inCover ? '#38bdf8' : '#f59e0b';
    ctx.fillRect(-bw / 2 + 1, -38, (bw - 2) * pct, 5);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 8px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('RELOAD', 0, -43);
  } else if (p.inCover) {
    ctx.fillStyle = p.peeking ? '#fbbf24' : p.hidden ? '#34d399' : '#38bdf8';
    ctx.font = '800 9px "Archivo Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(p.peeking ? 'PEEK' : p.hidden ? 'HIDDEN' : 'IN COVER', 0, -34);
    // Subtle diegetic wall-cover brace line when tucked beside a wall
    if (p.coverSide && !p.peeking) {
      ctx.strokeStyle = p.hidden ? 'rgba(52, 211, 153, 0.72)' : 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.coverSide * 19, -12);
      ctx.lineTo(p.coverSide * 19, 20);
      ctx.stroke();
    }
  }

  const stretch = p.dashing
    ? 0.86
    : !p.grounded
    ? Math.max(1, Math.min(1.14, 1 + Math.abs(p.vy) / 3100))
    : 1 - p.landSquash * 0.14;

  const evading = (p.evadeT || 0) > 0;
  const evadeProg = evading ? 1 - Math.max(0, Math.min(1, (p.evadeT || 0) / 0.25)) : 0;
  // Eased roll: slow tuck-in, fast through the middle, soft landing.
  const evadeRot = evading ? easeInOut(evadeProg) * Math.PI * 2 * (p.evadeDir || p.face) : 0;
  const isFlipping = Boolean(p.flipAngle) || evading;
  const speed = Math.abs(p.vx);
  const moveDir = Math.sign(p.vx);
  const strideDir = moveDir !== 0 && moveDir !== p.face ? -1 : 1;
  const runPh = p.run * 2.5 * strideDir;
  const idleBreath = p.grounded && speed <= 22 && !p.crouching ? Math.sin(elapsed * 2.8) * 1.15 : 0;
  const bob = (p.grounded && speed > 22 && !p.crouching ? Math.abs(Math.sin(runPh)) * 3.2 : 0) + idleBreath;
  const crouchAmt = p.crouchBlend ?? (p.crouching ? 1 : 0);
  const crouchDrop = crouchAmt * 9;

  // --- Fluid leg pose -------------------------------------------------------
  // Feet/knees are posed per state and blended, instead of one fixed air
  // stride that snapped at the jump apex. Local +x is the facing direction.
  type LegPose = { hipX: number; hipY: number; kneeX: number; kneeY: number; footX: number; footY: number };
  const blendLeg = (a: LegPose, b: LegPose, t: number): LegPose => ({
    hipX: lerp(a.hipX, b.hipX, t),
    hipY: lerp(a.hipY, b.hipY, t),
    kneeX: lerp(a.kneeX, b.kneeX, t),
    kneeY: lerp(a.kneeY, b.kneeY, t),
    footX: lerp(a.footX, b.footX, t),
    footY: lerp(a.footY, b.footY, t),
  });
  let frontLeg: LegPose;
  let backLeg: LegPose;
  if (isFlipping) {
    // Tuck: knees pulled up/out, feet in — tightens mid-roll, opens to land.
    const tuck = evading ? Math.sin(Math.PI * clamp01(evadeProg)) : Math.abs(Math.sin(p.flipAngle ?? 0));
    frontLeg = { hipX: 4, hipY: 7, kneeX: lerp(8, 12, tuck), kneeY: lerp(14, 9, tuck), footX: lerp(8, 5, tuck), footY: lerp(20, 14, tuck) };
    backLeg = { hipX: -4, hipY: 7, kneeX: lerp(-6, -11, tuck), kneeY: lerp(14, 10, tuck), footX: lerp(-6, -4, tuck), footY: lerp(20, 15, tuck) };
  } else if (p.diving) {
    // Legs extended and together behind the dive line.
    frontLeg = { hipX: 4, hipY: 7, kneeX: 2, kneeY: 16, footX: 1, footY: 25 };
    backLeg = { hipX: -4, hipY: 7, kneeX: -5, kneeY: 16, footX: -6, footY: 24 };
  } else if (p.kicking) {
    // Support leg planted and bent; kicking leg meets the boot/arc overlay.
    frontLeg = { hipX: 4, hipY: 7, kneeX: 13, kneeY: 9, footX: 22, footY: 6 };
    backLeg = { hipX: -4, hipY: 7, kneeX: -7, kneeY: 14, footX: -6, footY: 21 };
  } else if (p.wallSliding && !p.grounded) {
    // Both feet braced toward the wall, knees bent to absorb the slide.
    frontLeg = { hipX: 4, hipY: 7, kneeX: 11, kneeY: 11, footX: 11, footY: 17 };
    backLeg = { hipX: -4, hipY: 7, kneeX: 7, kneeY: 15, footX: 9, footY: 23 };
  } else if (!p.grounded) {
    // Rise (front knee up, back leg trailing) → apex tuck → fall scissor,
    // blended continuously on vy so there is no pose pop at the apex.
    const fallT = smoothstep(-260, 380, p.vy);
    const riseFront: LegPose = { hipX: 4, hipY: 7, kneeX: 12, kneeY: 10, footX: 8, footY: 14 };
    const riseBack: LegPose = { hipX: -4, hipY: 7, kneeX: -5, kneeY: 15, footX: -8, footY: 23 };
    const fallFront: LegPose = { hipX: 4, hipY: 7, kneeX: 9, kneeY: 14, footX: 11, footY: 22 };
    const fallBack: LegPose = { hipX: -4, hipY: 7, kneeX: -9, kneeY: 12, footX: -11, footY: 16 };
    frontLeg = blendLeg(riseFront, fallFront, fallT);
    backLeg = blendLeg(riseBack, fallBack, fallT);
  } else if (p.skid > 0.05 && speed > 22) {
    // Skid: front heel dug in ahead, back leg trailing, weight thrown back.
    const skidT = clamp01(p.skid);
    frontLeg = { hipX: 4, hipY: 7, kneeX: lerp(6, 9, skidT), kneeY: 13, footX: lerp(6, 13, skidT), footY: 21 };
    backLeg = { hipX: -4, hipY: 7, kneeX: lerp(-5, -8, skidT), kneeY: 15, footX: lerp(-6, -12, skidT), footY: lerp(21, 18, skidT) };
  } else if (speed > 22) {
    // Run cycle with real foot lift: a foot rises while it swings forward
    // (cos phase) and plants flat through the push-off half.
    const amp = 0.45 + 0.55 * clamp01(speed / 300);
    const swingA = Math.sin(runPh);
    const swingB = Math.sin(runPh + Math.PI);
    const liftA = Math.max(0, Math.cos(runPh)) * 5.5 * amp;
    const liftB = Math.max(0, Math.cos(runPh + Math.PI)) * 5.5 * amp;
    frontLeg = {
      hipX: 4, hipY: 7,
      kneeX: 4 + swingA * 7 * amp + liftA * 0.7,
      kneeY: 14 - liftA * 0.75,
      footX: 3 + swingA * 11 * amp,
      footY: 21 - liftA,
    };
    backLeg = {
      hipX: -4, hipY: 7,
      kneeX: -4 + swingB * 7 * amp + liftB * 0.7,
      kneeY: 14 - liftB * 0.75,
      footX: -3 + swingB * 11 * amp,
      footY: 21 - liftB,
    };
  } else {
    // Idle stance: feet apart, slight knee bend, weight settled.
    frontLeg = { hipX: 4, hipY: 7, kneeX: 7, kneeY: 14, footX: 7, footY: 21 };
    backLeg = { hipX: -4, hipY: 7, kneeX: -6, kneeY: 14, footX: -7, footY: 21 };
  }
  if (crouchAmt > 0.02 && !isFlipping && !p.diving) {
    // Blend whatever stance is active into the kneeling crouch.
    frontLeg = blendLeg(frontLeg, { hipX: 4, hipY: 12, kneeX: 11.5, kneeY: 13.5, footX: 9, footY: 21 }, crouchAmt);
    backLeg = blendLeg(backLeg, { hipX: -3, hipY: 12, kneeX: -8, kneeY: 19.5, footX: -13, footY: 21 }, crouchAmt);
  }
  // Torso lean follows momentum: into the run, back on skid, nose-down falling.
  const bodyLean = isFlipping || p.diving
    ? 0
    : !p.grounded
      ? lerp(-0.06, 0.12, smoothstep(-260, 420, p.vy))
      : p.skid > 0.05 && speed > 22
        ? -0.2 * clamp01(p.skid)
        : speed > 22
          ? 0.05 + 0.09 * clamp01(speed / 320)
          : 0;

  ctx.save();
  if (p.diving) {
    // Sleek horizontal Killer Bean Bullet-Time Dive pose!
    ctx.translate(0, 4);
    ctx.rotate(p.face * 1.05);
    ctx.scale(p.face * 1.02, 0.92);
  } else if (evading) {
    ctx.translate(0, 6);
    ctx.rotate(evadeRot);
    const tuckScale = 0.9 - Math.sin(Math.PI * clamp01(evadeProg)) * 0.07;
    ctx.scale(p.face * tuckScale, tuckScale);
  } else if (isFlipping) {
    ctx.rotate(p.flipAngle ?? 0);
    const tuckScale = 0.95 - Math.abs(Math.sin(p.flipAngle ?? 0)) * 0.06;
    ctx.scale(p.face * tuckScale, tuckScale);
  } else {
    ctx.scale(p.face * (2 - stretch), stretch);
    if (bodyLean !== 0) ctx.rotate(bodyLean);
  }
  if (p.dashing && !evading && !p.diving) ctx.rotate(0.24);
  if (p.hurtPose > 0 && !isFlipping && !p.diving) ctx.rotate(-0.16 * Math.min(1, p.hurtPose / 0.4));
  if (p.wallSliding && !isFlipping && !p.diving) ctx.rotate(-0.18);
  if (crouchAmt > 0.02 && !isFlipping && !p.diving) ctx.rotate(0.08 * crouchAmt);
  if (p.kicking && !isFlipping && !p.diving) {
    ctx.rotate(-0.14);
    // Crisp crescent roundhouse kick arc!
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(14, 6, 22, -0.75, 0.55);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(14, 6, 25, -0.6, 0.4);
    ctx.stroke();
    // Extended combat boot
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(10, 2, 20, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(24, 3, 7, 5);
    ctx.restore();
  }
  if (p.akimbo && !isFlipping) {
    // Dual-wield golden akimbo cue
    ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.fillRect(-20, -4, 12, 4);
  }
  // Subtle Cover Fire lean-out when peeking past a wall edge
  if (p.inCover && p.peeking && p.coverSide && !isFlipping && !p.diving) {
    ctx.translate(-p.coverSide * p.face * 5.5, 0);
    ctx.rotate(0.07 * (-p.coverSide * p.face));
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Articulated tactical legs with true bent-knee crouch & backpedal support
  const drawLeg = (hipX: number, hipY: number, kneeX: number, kneeY: number, footX: number, footY: number, isFront: boolean) => {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.strokeStyle = isFront ? '#334155' : '#1e293b';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    // Knee pad
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(kneeX + 1, kneeY, 2.8, 0, Math.PI * 2);
    ctx.fill();
    // Combat boot
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(footX - 4.5, footY - 2, 12.5, 6.2, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillRect(footX - 3, footY - 1, 4, 2);
  };
  drawLeg(backLeg.hipX, backLeg.hipY, backLeg.kneeX, backLeg.kneeY, backLeg.footX, backLeg.footY, false);
  drawLeg(frontLeg.hipX, frontLeg.hipY, frontLeg.kneeX, frontLeg.kneeY, frontLeg.footX, frontLeg.footY, true);

  // Upper body shifted cleanly downward when crouching
  ctx.save();
  ctx.translate(0, crouchDrop);

  // Tactical backpack
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-16, -9 - bob, 8, 17, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-14.5, -6 - bob, 4, 2);

  // Armored combat torso & Kevlar plate carrier
  ctx.fillStyle = p.skin.body;
  ctx.beginPath();
  ctx.roundRect(-10, -11 - bob, 20, 22, 4);
  ctx.fill();
  ctx.stroke();

  // Kevlar tactical vest overlay
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-9, -9 - bob, 19, 16, 3);
  ctx.fill();
  ctx.stroke();
  // Vest chest mag pouches + trim stripe
  ctx.fillStyle = '#334155';
  ctx.fillRect(-6, 0 - bob, 5, 5.5);
  ctx.fillRect(0.5, 0 - bob, 5, 5.5);
  ctx.fillStyle = p.skin.trim;
  ctx.fillRect(-8, -7 - bob, 17, 2.2);
  // Shoulder pauldron
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-4, -10 - bob, 10, 7, 2.5);
  ctx.fill();
  ctx.stroke();

  // Belt
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-10, 7 - bob, 20, 4);
  ctx.fillStyle = p.skin.trim;
  ctx.fillRect(2, 7.5 - bob, 5, 3);

  // Head profile
  ctx.fillStyle = p.skin.skin;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(1.5, -18 - bob, 9.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Commlink headset & jaw strap
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-4, -14 - bob, 12, 2.2);

  // Tactical ballistic helmet
  ctx.fillStyle = p.skin.hat;
  ctx.beginPath();
  ctx.arc(0.5, -20.5 - bob, 10.6, Math.PI * 0.9, Math.PI * 2.08);
  ctx.lineTo(10, -20 - bob);
  ctx.lineTo(-9.5, -17 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Helmet rim / rail
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-6, -24.5 - bob, 10, 2.4);

  // Glowing tactical combat visor goggles
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(1.5, -21 - bob, 10, 5.2, 1.5);
  ctx.fill();
  const visorCol = p.overdriveT > 0 ? '#facc15' : p.airTime ? '#fde047' : '#38bdf8';
  // Soft visor halo (plain alpha rect — shadowBlur is too costly per frame)
  ctx.save();
  ctx.globalAlpha *= 0.35;
  ctx.fillStyle = visorCol;
  ctx.fillRect(1.2, -21.6 - bob, 11, 6.4);
  ctx.restore();
  ctx.fillStyle = visorCol;
  ctx.fillRect(2.8, -20 - bob, 7.6, 3.2);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(3.2, -19.8 - bob, 3, 1.2);
  if (p.overdriveT > 0 || p.akimbo) {
    const glintX = 3 + ((elapsed * 18) % 6.2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(glintX, -20 - bob, 1.8, 3.2);
  }

  // Keep weapon arm attached tightly to torso during somersault flips
  const def = WEAPONS[p.activeWeapon];
  const drawGunArm = (pivotX: number, pivotY: number, angle: number, drawLaser: boolean) => {
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(angle);

    if (drawLaser && !def.flame) {
      const laserLen = Math.max(def.barrelLen + 8, Math.min(380, p.laserDist ?? 380));
      const lGrad = ctx.createLinearGradient(def.barrelLen, 0, laserLen, 0);
      lGrad.addColorStop(0, p.airTime ? 'rgba(254, 240, 138, 0.56)' : 'rgba(239, 68, 68, 0.48)');
      lGrad.addColorStop(0.65, p.airTime ? 'rgba(254, 240, 138, 0.22)' : 'rgba(239, 68, 68, 0.16)');
      lGrad.addColorStop(1, p.laserDist !== undefined && p.laserDist < 375 ? (p.airTime ? 'rgba(254,240,138,0.65)' : 'rgba(248,113,113,0.65)') : 'rgba(239, 68, 68, 0)');
      ctx.strokeStyle = lGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(def.barrelLen, -1);
      ctx.lineTo(laserLen, -1);
      ctx.stroke();
      if (p.laserDist !== undefined && p.laserDist < 375) {
        ctx.fillStyle = p.airTime ? '#fef08a' : '#ff4d4f';
        ctx.beginPath();
        ctx.arc(laserLen, -1, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (Math.cos(angle) < 0) {
      ctx.scale(1, -1);
    }

    // Gloved trigger hand & support forearm
    ctx.fillStyle = p.skin.body;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-8, -2, 11, 5.5, 2);
    ctx.fill();
    ctx.stroke();

    drawWeaponSprite(ctx, p.activeWeapon, p.recoil, 1.08, p.weaponSkin);

    // Tactile gloves gripping weapon
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0 - p.recoil * 0.45, 3, 2.8, 0, Math.PI * 2);
    ctx.arc(10 - p.recoil * 0.45, 2.5, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Weapon-distinct crisp comic starburst muzzle flash
    if (p.muzzleFlash > 0) {
      const len = def.barrelLen + 2;
      ctx.save();
      ctx.translate(len, -1);
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(4, 0, 1, 4, 0, def.id === 'shotgun' ? 38 : 30);
      fg.addColorStop(0, 'rgba(255,255,245,0.98)');
      fg.addColorStop(0.28, def.color);
      fg.addColorStop(0.68, 'rgba(255,115,24,0.22)');
      fg.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(4, 0, def.id === 'shotgun' ? 38 : 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      if (def.id === 'shotgun') {
        // Wide serrated buckshot blast cone
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-2, -3);
        ctx.lineTo(18, -16);
        ctx.lineTo(14, -6);
        ctx.lineTo(34, 0);
        ctx.lineTo(14, 6);
        ctx.lineTo(18, 16);
        ctx.lineTo(-2, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (def.id === 'rail') {
        // Twin ionized energy rings + piercing needle
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(-2, -2);
        ctx.lineTo(38, 0);
        ctx.lineTo(-2, 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(8, 0, 4, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(18, 0, 3, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (def.id === 'flamer') {
        // Layered jagged ignition flame tongue
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-2, -6);
        ctx.lineTo(18, -9);
        ctx.lineTo(14, -2);
        ctx.lineTo(30, 0);
        ctx.lineTo(14, 4);
        ctx.lineTo(18, 9);
        ctx.lineTo(-2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Crisp comic 6-spike starburst flash
        ctx.fillStyle = '#fffef0';
        ctx.beginPath();
        ctx.moveTo(-1, -3);
        ctx.lineTo(28, 0);
        ctx.lineTo(-1, 3);
        ctx.lineTo(7, -12);
        ctx.lineTo(2, -2);
        ctx.lineTo(7, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  };

  if (isFlipping) {
    drawGunArm(3, -3 - bob, -0.15 + (p.reloading ? Math.sin((p.reloadPct ?? 0) * Math.PI) * 0.55 : 0), false);
  }

  ctx.restore(); // end crouchDrop
  ctx.restore(); // undo face flip / flipAngle

  if (!isFlipping) {
    const gunPivotX = p.face * 3;
    const gunPivotY = (p.crouching ? 5.5 : -3) - bob * 0.85;
    drawGunArm(gunPivotX, gunPivotY, p.aimAngle + (p.reloading ? Math.sin((p.reloadPct ?? 0) * Math.PI) * 0.55 : 0) + ((p.weaponSwapT || 0) > 0 ? Math.sin((1 - (p.weaponSwapT || 0) / 0.18) * Math.PI) * 0.7 : 0), showLaser);
  }

  ctx.restore();
}

function drawBullet(ctx: CanvasRenderingContext2D, b: Bullet, elapsed: number) {
  ctx.save();
  if (b.flame) {
    const alpha = Math.max(0, b.life / b.maxLife);
    ctx.globalCompositeOperation = alpha > 0.35 ? 'lighter' : 'source-over';
    const r = b.size * (1.38 - alpha * 0.35);
    const fg = ctx.createRadialGradient(b.x, b.y, r * 0.1, b.x, b.y, r);
    if (alpha > 0.55) {
      fg.addColorStop(0, 'rgba(255,250,210,0.92)');
      fg.addColorStop(0.45, 'rgba(255,155,35,0.72)');
      fg.addColorStop(1, 'rgba(220,55,12,0)');
    } else {
      fg.addColorStop(0, `rgba(255,120,25,${alpha * 0.85})`);
      fg.addColorStop(0.55, `rgba(95,30,18,${alpha * 0.55})`);
      fg.addColorStop(1, 'rgba(25,22,20,0)');
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (b.piercing && !b.hostile) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = b.glow;
    ctx.lineWidth = b.size * 2.2;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.moveTo(b.prevX - b.vx * 0.05, b.prevY - b.vy * 0.05);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = b.size * 0.72;
    ctx.beginPath();
    ctx.moveTo(b.prevX - b.vx * 0.035, b.prevY - b.vy * 0.035);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (b.explosive) {
    // Weathered olive-drab 40mm frag shell with metallic nose & amber arming light
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.fillStyle = '#3f4d36';
    ctx.strokeStyle = 'rgba(10,12,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-b.size * 1.1, -b.size * 0.65, b.size * 2.2, b.size * 1.3, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-b.size * 0.85, -b.size * 0.62, b.size * 0.55, b.size * 1.24);
    ctx.fillStyle = Math.sin(elapsed * 28) > 0 ? '#ef4444' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(b.size * 0.6, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (b.weaponId === 'spread' && !b.hostile) {
    // Incandescent plasma-incendiary heavy tracer orb
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.size * 2.1);
    sg.addColorStop(0, 'rgba(255,252,225,0.98)');
    sg.addColorStop(0.38, 'rgba(255,88,52,0.85)');
    sg.addColorStop(1, 'rgba(255,40,10,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.size * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Hot incandescent tracer round (no cartoon black borders!)
  ctx.globalCompositeOperation = 'lighter';
  const tailX = b.prevX - b.vx * 0.018;
  const tailY = b.prevY - b.vy * 0.018;
  const tGrad = ctx.createLinearGradient(tailX, tailY, b.x, b.y);
  tGrad.addColorStop(0, 'rgba(255, 160, 60, 0)');
  tGrad.addColorStop(0.65, b.color);
  tGrad.addColorStop(1, '#ffffff');
  ctx.strokeStyle = tGrad;
  ctx.lineWidth = Math.max(2.2, b.size * (b.hostile ? 1.1 : 0.9));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();

  const hg = ctx.createRadialGradient(b.x, b.y, 0.5, b.x, b.y, b.size * (b.hostile ? 1.9 : 1.5));
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.45, b.color);
  hg.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.size * (b.hostile ? 1.9 : 1.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
