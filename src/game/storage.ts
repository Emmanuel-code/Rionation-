import { createDailyState, ensureDailyState, getTodayDateKey } from './bounties';
import { sanitizePerks } from './perks';
import type { CustomLevelJSON, GraphicsSettings, SaveData, ShakeIntensity, WeaponSkinId } from './types';
import { WEAPON_SKINS } from './weapons';

const STORAGE_KEY = 'rionation-trigger-frontier-v1';

export const DEFAULT_GRAPHICS: GraphicsSettings = {
  shakeIntensity: 'high',
  shakeScale: 1,
  particleDensity: 'high',
  floatingDamage: true,
};

export function shakeScaleFromPreset(preset: ShakeIntensity): number {
  if (preset === 'off') return 0;
  if (preset === 'low') return 0.45;
  return 1;
}

export function presetFromShakeScale(scale: number): ShakeIntensity {
  if (scale <= 0.02) return 'off';
  if (scale <= 0.6) return 'low';
  return 'high';
}

export function resolveGraphicsSettings(rawGfx?: Partial<GraphicsSettings> | null): GraphicsSettings {
  const rawPreset: ShakeIntensity =
    rawGfx?.shakeIntensity === 'off' || rawGfx?.shakeIntensity === 'low' || rawGfx?.shakeIntensity === 'high'
      ? rawGfx.shakeIntensity
      : DEFAULT_GRAPHICS.shakeIntensity;
  const hasNumericScale = typeof rawGfx?.shakeScale === 'number' && Number.isFinite(rawGfx.shakeScale);
  const shakeScale = hasNumericScale
    ? Math.round(Math.max(0, Math.min(1, rawGfx!.shakeScale!)) * 100) / 100
    : shakeScaleFromPreset(rawPreset);
  const shakeIntensity = hasNumericScale ? presetFromShakeScale(shakeScale) : rawPreset;
  const particleDensity =
    rawGfx?.particleDensity === 'low' || rawGfx?.particleDensity === 'medium' || rawGfx?.particleDensity === 'high'
      ? rawGfx.particleDensity
      : DEFAULT_GRAPHICS.particleDensity;
  const floatingDamage =
    typeof rawGfx?.floatingDamage === 'boolean'
      ? rawGfx.floatingDamage
      : DEFAULT_GRAPHICS.floatingDamage;

  return {
    shakeIntensity,
    shakeScale,
    particleDensity,
    floatingDamage,
  };
}

function sanitizeWeaponSkinId(raw?: string): WeaponSkinId {
  if (raw && WEAPON_SKINS.some((s) => s.id === raw)) {
    return raw as WeaponSkinId;
  }
  return 'standard';
}

export const DEFAULT_SAVE: SaveData = {
  unlocked: 1,
  stars: {},
  bestScores: {},
  secrets: {},
  coins: 0,
  totalKills: 0,
  totalStomps: 0,
  bestCombo: 0,
  bestSurvivalWave: 0,
  bestSurvivalScore: 0,
  bestSurvivalKills: 0,
  skins: { frontier: true },
  skin: 'frontier',
  weaponSkins: { standard: true },
  weaponSkin: 'standard',
  perks: {},
  daily: createDailyState(getTodayDateKey(), 0),
  muted: false,
  music: true,
  graphics: { ...DEFAULT_GRAPHICS },
  customLevels: [],
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SAVE,
        weaponSkins: { standard: true },
        perks: {},
        daily: createDailyState(getTodayDateKey(), 0),
        graphics: { ...DEFAULT_GRAPHICS },
        customLevels: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged: SaveData = {
      ...DEFAULT_SAVE,
      ...parsed,
      unlocked: Math.max(1, Math.min(15, Math.floor(parsed.unlocked ?? 1))),
      bestSurvivalWave: Math.max(0, Math.floor(Number(parsed.bestSurvivalWave) || 0)),
      bestSurvivalScore: Math.max(0, Math.floor(Number(parsed.bestSurvivalScore) || 0)),
      bestSurvivalKills: Math.max(0, Math.floor(Number(parsed.bestSurvivalKills) || 0)),
      stars: parsed.stars || {},
      bestScores: parsed.bestScores || {},
      secrets: parsed.secrets || {},
      skins: { frontier: true, ...(parsed.skins || {}) },
      weaponSkins: { standard: true, ...(parsed.weaponSkins || {}) },
      weaponSkin: sanitizeWeaponSkinId(parsed.weaponSkin),
      perks: sanitizePerks(parsed.perks as Record<string, unknown> | undefined),
      daily: parsed.daily || createDailyState(getTodayDateKey(), 0),
      graphics: resolveGraphicsSettings(parsed.graphics),
      customLevels: Array.isArray(parsed.customLevels) ? parsed.customLevels : [],
    };
    return ensureDailyState(merged).save;
  } catch {
    return {
      ...DEFAULT_SAVE,
      weaponSkins: { standard: true },
      perks: {},
      daily: createDailyState(getTodayDateKey(), 0),
      graphics: { ...DEFAULT_GRAPHICS },
      customLevels: [],
    };
  }
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

export function upsertCustomLevel(save: SaveData, level: CustomLevelJSON): SaveData {
  const next = save.customLevels.filter((l) => l.id !== level.id);
  next.unshift(level);
  const updated: SaveData = { ...save, customLevels: next.slice(0, 12) };
  writeSave(updated);
  return updated;
}

export function deleteCustomLevel(save: SaveData, id: string): SaveData {
  const updated: SaveData = {
    ...save,
    customLevels: save.customLevels.filter((l) => l.id !== id),
  };
  writeSave(updated);
  return updated;
}

export function importSaveBackup(rawJson: string): SaveData | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<SaveData>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.unlocked !== 'number') {
      return null;
    }
    const merged: SaveData = {
      ...DEFAULT_SAVE,
      ...parsed,
      unlocked: Math.max(1, Math.min(15, Math.floor(parsed.unlocked))),
      coins: Math.max(0, Math.floor(Number(parsed.coins) || 0)),
      totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
      totalStomps: Math.max(0, Math.floor(Number(parsed.totalStomps) || 0)),
      bestCombo: Math.max(0, Math.floor(Number(parsed.bestCombo) || 0)),
      bestSurvivalWave: Math.max(0, Math.floor(Number(parsed.bestSurvivalWave) || 0)),
      bestSurvivalScore: Math.max(0, Math.floor(Number(parsed.bestSurvivalScore) || 0)),
      bestSurvivalKills: Math.max(0, Math.floor(Number(parsed.bestSurvivalKills) || 0)),
      stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
      bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
      secrets: parsed.secrets && typeof parsed.secrets === 'object' ? parsed.secrets : {},
      skins: { frontier: true, ...(parsed.skins || {}) },
      weaponSkins: { standard: true, ...(parsed.weaponSkins || {}) },
      weaponSkin: sanitizeWeaponSkinId(parsed.weaponSkin),
      perks: sanitizePerks(parsed.perks as Record<string, unknown> | undefined),
      daily: parsed.daily || createDailyState(getTodayDateKey(), 0),
      graphics: resolveGraphicsSettings(parsed.graphics),
      customLevels: Array.isArray(parsed.customLevels) ? parsed.customLevels.slice(0, 12) : [],
    };
    const next = ensureDailyState(merged).save;
    writeSave(next);
    return next;
  } catch {
    return null;
  }
}
