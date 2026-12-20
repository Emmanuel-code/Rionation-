import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Crosshair,
  Download,
  Hammer,
  Home,
  Lock,
  Music,
  Play,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Star,
  Target,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  SWEEP_BONUS_COINS,
  ensureDailyState,
  generateDailyMissions,
  getTodayDateKey,
} from '../game/bounties';
import { BIOMES, BIOME_ORDER, TOTAL_LEVELS } from '../game/levels';
import {
  PERK_BRANCHES,
  PERKS,
  canUnlockPerk,
  computeCombatBonuses,
} from '../game/perks';
import { drawWeaponSprite } from '../game/renderer';
import { importSaveBackup } from '../game/storage';
import { MISSION_STORIES, STORY_PREMISE, getMissionStory } from '../game/story';
import type {
  BountyTier,
  CustomLevelJSON,
  GraphicsSettings,
  HudSnapshot,
  ParticleDensity,
  PerkId,
  SaveData,
  SkinDef,
  WeaponSkinDef,
  WeaponSkinId,
} from '../game/types';
import { SKINS, WEAPON_SKINS, getWeaponSkin } from '../game/weapons';

const KEYART_SRC = '/src/assets/images/operation_iron_horizon_keyart_1797790262796.jpg';
const HANDLER_SRC = '/src/assets/images/cmdr_mira_hayes_portrait_1797790262109.jpg';

function WeaponFinishPreview({ weaponSkin, compact = false }: { weaponSkin: WeaponSkinDef; compact?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = compact ? 112 : 210;
    const h = compact ? 48 : 80;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (compact) {
      ctx.save();
      ctx.translate(w * 0.44, h * 0.56);
      drawWeaponSprite(ctx, 'rail', 0, 1.35, weaponSkin);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(w * 0.36, h * 0.48);
      drawWeaponSprite(ctx, 'rail', 0, 2.05, weaponSkin);
      ctx.restore();
    }
  }, [weaponSkin, compact]);

  return (
    <div
      className={`relative rounded-lg border border-white/15 flex items-center justify-center overflow-hidden ${
        compact ? 'h-12 w-28 shrink-0' : 'h-20 w-full'
      }`}
      style={{
        background: `radial-gradient(circle at 60% 35%, ${weaponSkin.accentColor}2e 0%, #0b1118 85%)`,
      }}
    >
      <canvas
        ref={canvasRef}
        className={compact ? 'w-[112px] h-[48px]' : 'w-[210px] h-[80px]'}
        aria-hidden="true"
      />
    </div>
  );
}

function OperatorArmorPreview({ skin, equipped }: { skin: SkinDef; equipped: boolean }) {
  return (
    <div
      className="relative h-20 rounded-lg border border-white/15 flex items-center justify-center overflow-hidden"
      style={{
        background: `radial-gradient(circle at 50% 35%, ${skin.body}55 0%, #0b1118 85%)`,
      }}
    >
      <svg viewBox="0 0 110 72" className="w-24 h-16 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]" aria-hidden="true">
        {/* Flowing tactical scarf */}
        <path
          d="M 46 42 Q 25 40 12 49 Q 25 53 45 48 Z"
          fill={skin.scarf}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Armored shoulders & chest plate */}
        <rect x="36" y="42" width="38" height="24" rx="6" fill={skin.body} stroke="#0f172a" strokeWidth="2.2" />
        <rect x="39" y="45" width="32" height="15" rx="3" fill="#1e293b" stroke="#0f172a" strokeWidth="1.6" />
        <rect x="41" y="47" width="28" height="3" fill={skin.trim} />
        {/* Neck & face */}
        <circle cx="56" cy="27" r="12" fill={skin.skin} stroke="#0f172a" strokeWidth="2" />
        {/* Tactical ballistic helmet */}
        <path
          d="M 42 26 A 14 14 0 0 1 70 25 L 70 28 L 42 29 Z"
          fill={skin.hat}
          stroke="#0f172a"
          strokeWidth="2"
        />
        {/* Helmet rail */}
        <rect x="46" y="18" width="14" height="3" rx="1" fill="#1e293b" />
        {/* Illuminated combat visor */}
        <rect x="54" y="22" width="15" height="7" rx="2" fill="#0f172a" />
        <rect x="56" y="23.5" width="11.5" height="4" rx="1" fill={equipped ? '#fde047' : '#38bdf8'} />
        <rect x="57" y="24" width="4.5" height="1.5" fill="#ffffff" opacity="0.7" />
      </svg>
    </div>
  );
}

function GraphicsSettingsPanel({
  graphics,
  onUpdateGraphics,
}: {
  graphics: GraphicsSettings;
  onUpdateGraphics: (patch: Partial<GraphicsSettings>) => void;
}) {
  const { shakeIntensity, shakeScale, particleDensity, floatingDamage } = graphics;
  const resolvedScale =
    typeof shakeScale === 'number'
      ? shakeScale
      : shakeIntensity === 'off'
      ? 0
      : shakeIntensity === 'low'
      ? 0.45
      : 1;
  const shakePct = Math.round(resolvedScale * 100);
  const shakeTierLabel =
    shakePct === 0 ? 'Off' : shakePct <= 35 ? 'Subtle' : shakePct <= 65 ? 'Medium' : 'Full';

  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-left space-y-3">
      <div className="text-[11px] font-bold tracking-wider text-slate-400 flex items-center gap-1.5 uppercase">
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        Graphics &amp; Impact Feedback
      </div>

      {/* Continuous Screen Shake Intensity Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="screen-shake-slider" className="text-xs font-semibold text-slate-200">
            Screen Shake Intensity
          </label>
          <span className="text-xs font-bold font-mono-num tabular-nums text-amber-300">
            {shakePct}% · {shakeTierLabel}
          </span>
        </div>
        <div className="min-h-[44px] flex items-center gap-2.5">
          <input
            id="screen-shake-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={shakePct}
            aria-label="Screen Shake Intensity"
            onChange={(e) => {
              const pct = Number(e.target.value);
              onUpdateGraphics({ shakeScale: Math.max(0, Math.min(1, pct / 100)) });
            }}
            className="w-full h-2 rounded-lg bg-slate-800 accent-amber-400 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between gap-1.5">
          {(
            [
              [0, 'Off'],
              [0.5, '50%'],
              [1, '100%'],
            ] as Array<[number, string]>
          ).map(([presetVal, label]) => {
            const active = Math.abs(resolvedScale - presetVal) < 0.03;
            return (
              <button
                key={label}
                type="button"
                onClick={() => onUpdateGraphics({ shakeScale: presetVal })}
                className={`flex-1 py-1.5 rounded-md text-[11px] font-bold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-600 text-white border-amber-300/60'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/30'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-xs font-semibold text-slate-200">Impact Particles</span>
        <div className="flex items-center gap-1">
          {(
            [
              ['low', 'Low'],
              ['medium', 'Med'],
              ['high', 'High'],
            ] as Array<[ParticleDensity, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onUpdateGraphics({ particleDensity: val })}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold border transition-colors whitespace-nowrap ${
                particleDensity === val
                  ? 'bg-amber-600 text-white border-amber-300/60'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/30'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200">Damage Numbers</span>
        <button
          type="button"
          onClick={() => onUpdateGraphics({ floatingDamage: !floatingDamage })}
          aria-pressed={floatingDamage}
          className={`px-3 py-1.5 rounded-md text-[11px] font-bold border transition-colors whitespace-nowrap ${
            floatingDamage
              ? 'bg-emerald-600 text-white border-emerald-400/50'
              : 'bg-white/5 text-slate-400 border-white/10'
          }`}
        >
          {floatingDamage ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  save: SaveData;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onUpdateGraphics: (patch: Partial<GraphicsSettings>) => void;
  onClose: () => void;
}

export function SettingsModal({
  save,
  onToggleMute,
  onToggleMusic,
  onUpdateGraphics,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/70 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-md p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-left">
            <Settings className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display text-xl text-slate-100 leading-tight">Settings</h2>
              <p className="text-[11px] text-slate-400">Audio, camera shake &amp; impact FX</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-secondary px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="game-btn-secondary min-h-[44px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              Sound: {save.muted ? 'Off' : 'On'}
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              className="game-btn-secondary min-h-[44px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Music className="w-4 h-4" />
              Music: {save.music ? 'On' : 'Off'}
            </button>
          </div>

          <GraphicsSettingsPanel
            graphics={save.graphics}
            onUpdateGraphics={onUpdateGraphics}
          />
        </div>
      </div>
    </div>
  );
}

interface PauseModalProps {
  hud: HudSnapshot;
  isTestingCustom: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onReturnToBuilder: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onUpdateGraphics: (patch: Partial<GraphicsSettings>) => void;
}

export function PauseModal({
  hud,
  isTestingCustom,
  onResume,
  onRestart,
  onMenu,
  onReturnToBuilder,
  onToggleMute,
  onToggleMusic,
  onUpdateGraphics,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/60 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-md p-4 sm:p-6 text-center max-h-[90dvh] overflow-y-auto">
        <div className="text-xs font-bold tracking-widest text-slate-400">
          {hud.isSurvival
            ? `ENDLESS SURVIVAL · WAVE ${hud.survivalWave}`
            : hud.isCustom
            ? 'CUSTOM STAGE'
            : `STAGE ${hud.levelId} · ${hud.biomeName}`}
        </div>
        <h2 className="font-display text-3xl mt-1 text-slate-100">Paused</h2>
        <p className="text-sm text-slate-400 mt-1">
          {hud.isSurvival
            ? `${hud.survivalWaveLabel} · Best Wave ${hud.survivalBestWave}`
            : hud.levelName}
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="game-btn-primary w-full py-3 rounded-xl font-display text-sm flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="game-btn-secondary w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> {hud.isSurvival ? 'Restart Survival' : 'Restart Stage'}
          </button>
          {isTestingCustom && (
            <button
              type="button"
              onClick={onReturnToBuilder}
              className="game-btn-gold w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
            >
              <Hammer className="w-4 h-4" /> Back to Builder
            </button>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onToggleMute}
              className="game-btn-secondary min-h-[44px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              Sound: {hud.muted ? 'Off' : 'On'}
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              className="game-btn-secondary min-h-[44px] py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Music className="w-3.5 h-3.5" />
              Music: {hud.music ? 'On' : 'Off'}
            </button>
          </div>

          <div className="mt-1">
            <GraphicsSettingsPanel
              graphics={hud.graphics}
              onUpdateGraphics={onUpdateGraphics}
            />
          </div>

          <button
            type="button"
            onClick={onMenu}
            className="mt-1 text-xs font-bold text-slate-400 hover:text-white py-2 flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" /> Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface EndModalProps {
  hud: HudSnapshot;
  isVictory: boolean;
  isTestingCustom: boolean;
  onPrimary: () => void;
  onRestart: () => void;
  onReturnToBuilder: () => void;
  onLevels: () => void;
  onMenu: () => void;
}

export function EndModal({
  hud,
  isVictory,
  isTestingCustom,
  onPrimary,
  onRestart,
  onReturnToBuilder,
  onLevels,
  onMenu,
}: EndModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/65 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-md p-4 sm:p-6 text-center max-h-[90dvh] overflow-y-auto">
        <div
          className={`text-xs font-bold tracking-widest ${
            isVictory ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {hud.isSurvival
            ? 'ENDLESS SURVIVAL'
            : isVictory
            ? hud.isLastLevel
              ? 'CAMPAIGN COMPLETE'
              : 'SECTOR CLEAR'
            : 'MIA / DOWNED'}
        </div>
        <h2 className="font-display text-3xl mt-1 text-slate-100">
          {hud.isSurvival
            ? `Wave ${hud.survivalWave} Fallen`
            : isVictory
            ? hud.bossLevel
              ? 'Boss Eliminated'
              : 'Extraction Reached'
            : 'Try Again'}
        </h2>
        {hud.isSurvival ? (
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mt-2">
            Held out to Wave {hud.survivalWave} · Best Record: Wave {hud.survivalBestWave} (
            {hud.survivalBestScore.toLocaleString()} pts)
          </p>
        ) : (
          !hud.isCustom && (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mt-2">
              {isVictory
                ? hud.isLastLevel
                  ? STORY_PREMISE.epilogue
                  : getMissionStory(hud.levelId).victoryNote
                : `Objective: ${getMissionStory(hud.levelId).objective}`}
            </p>
          )
        )}

        {isVictory && !hud.isSurvival && (
          <div className="flex items-center justify-center gap-2 my-3">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-9 h-9 ${
                  s <= hud.starsEarned
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-white/15 fill-white/10'
                }`}
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-4 gap-2 my-4 py-3 border-y border-white/10 font-mono-num">
          <div>
            <div className="text-[10px] font-bold text-slate-400">
              {hud.isSurvival ? 'Wave' : 'Grade'}
            </div>
            <div className="text-lg font-display text-amber-400">
              {hud.isSurvival ? hud.survivalWave : hud.sectorGrade}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400">Score</div>
            <div className="text-lg font-bold text-slate-100">{hud.score}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400">Kills</div>
            <div className="text-lg font-bold text-emerald-400">{hud.kills}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400">Crits</div>
            <div className="text-lg font-bold text-sky-400">{hud.crits}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onPrimary}
            className="game-btn-primary w-full py-3 rounded-xl font-display text-sm flex items-center justify-center gap-2"
          >
            {isVictory && !hud.isCustom && !hud.isSurvival && !hud.isLastLevel ? (
              <>
                Next Sector <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" /> {hud.isSurvival ? 'Play Survival Again' : 'Deploy Again'}
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-2">
            {isTestingCustom ? (
              <button
                type="button"
                onClick={onReturnToBuilder}
                className="game-btn-gold py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Hammer className="w-3.5 h-3.5" /> Edit Level
              </button>
            ) : (
              <button
                type="button"
                onClick={onLevels}
                className="game-btn-secondary py-2.5 rounded-xl font-bold text-xs"
              >
                Sector Select
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="game-btn-secondary py-2.5 rounded-xl font-bold text-xs"
            >
              Replay
            </button>
          </div>
          <button
            type="button"
            onClick={onMenu}
            className="text-xs font-bold text-slate-400 hover:text-white py-1.5"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface LevelSelectModalProps {
  save: SaveData;
  onSelectCampaign: (levelId: number) => void;
  onPlayCustom: (lvl: CustomLevelJSON) => void;
  onOpenBuilder: () => void;
  onClose: () => void;
}

export function LevelSelectModal({
  save,
  onSelectCampaign,
  onPlayCustom,
  onOpenBuilder,
  onClose,
}: LevelSelectModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/70 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl text-slate-100">Campaign & Custom Sectors</h2>
            <p className="text-xs text-slate-400">
              {Object.keys(save.stars).length}/{TOTAL_LEVELS} cleared · Boss at every 5th stage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-secondary px-4 py-2 rounded-lg text-xs font-bold"
          >
            Back
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6 space-y-4">
          {BIOME_ORDER.map((biomeId, bIdx) => {
            const pal = BIOMES[biomeId];
            return (
              <div
                key={biomeId}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-display text-base text-slate-100">
                      {bIdx + 1}. {pal.name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {pal.subtitle} · Boss: {pal.bossName}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[0, 1, 2, 3, 4].map((offset) => {
                    const num = bIdx * 5 + offset + 1;
                    const locked = num > save.unlocked;
                    const stars = save.stars[num] || 0;
                    const isBoss = offset === 4;
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={locked}
                        onClick={() => onSelectCampaign(num)}
                        className={`rounded-lg border p-2.5 text-center transition-colors ${
                          locked
                            ? 'bg-black/30 border-white/5 text-slate-600 cursor-not-allowed'
                            : isBoss
                            ? 'bg-red-950/60 border-red-400/45 text-slate-100 hover:bg-red-900/60'
                            : 'bg-white/[0.06] border-white/15 text-slate-100 hover:border-amber-400/60 hover:bg-white/[0.1]'
                        }`}
                      >
                        <div className="font-display text-lg leading-none flex items-center justify-center gap-1">
                          {locked ? <Lock className="w-4 h-4" /> : num}
                        </div>
                        <div className="text-[10px] font-bold mt-1 text-amber-400 h-3.5">
                          {stars > 0 ? '★'.repeat(stars) : isBoss ? 'BOSS' : 'PLAY'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Saved Custom Levels */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-display text-base text-amber-200">Custom Sectors</h3>
                <p className="text-xs text-slate-400">
                  Created in the Level Builder ({save.customLevels.length} saved)
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenBuilder}
                className="game-btn-gold px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                <Hammer className="w-3.5 h-3.5" /> Open Builder
              </button>
            </div>
            {save.customLevels.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                No saved custom sectors yet. Build one with barrels, weapons, and Z-enemies!
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {save.customLevels.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onPlayCustom(lvl)}
                    className="rounded-lg border border-white/15 bg-black/35 p-3 text-left hover:border-amber-400/60"
                  >
                    <div className="font-display text-sm text-slate-100 truncate">{lvl.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {BIOMES[lvl.biome].name} · {lvl.items.length} objects
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ArmoryModalProps {
  save: SaveData;
  initialTab?: 'suits' | 'weapons' | 'mastery';
  onBuyOrEquip: (skinId: string) => void;
  onBuyOrEquipWeaponSkin: (weaponSkinId: WeaponSkinId) => void;
  onUnlockPerk: (perkId: PerkId) => void;
  onImportSave?: (next: SaveData) => void;
  onClose: () => void;
}

export function ArmoryModal({
  save,
  initialTab = 'suits',
  onBuyOrEquip,
  onBuyOrEquipWeaponSkin,
  onUnlockPerk,
  onImportSave,
  onClose,
}: ArmoryModalProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'suits' | 'weapons' | 'mastery'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const bonuses = computeCombatBonuses(save.perks);
  const unlockedPerksCount = PERKS.filter((p) => !!save.perks?.[p.id]).length;

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rionation-save-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('Save backup exported.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const imported = importSaveBackup(String(reader.result || ''));
      if (!imported) {
        setBackupMsg('Invalid save backup file.');
        return;
      }
      onImportSave?.(imported);
      setBackupMsg(`Restored: Stage ${imported.unlocked} unlocked, ${imported.coins} CR.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/70 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl text-slate-100">Operator Armory</h2>
            <p className="text-xs text-slate-400 font-mono-num">
              {save.coins} CR · {save.totalKills} Kills · {save.totalStomps} Stomps · Best Combo ×
              {save.bestCombo}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="game-btn-secondary min-h-[40px] px-2.5 py-2 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Export Save Backup JSON"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            {onImportSave && (
              <>
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="game-btn-secondary min-h-[40px] px-2.5 py-2 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Import Save Backup JSON"
                >
                  <Upload className="w-3.5 h-3.5" /> Import
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportBackup}
                />
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="game-btn-secondary min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
            >
              Back
            </button>
          </div>
        </div>

        {/* Clean segmented category switcher */}
        <div className="px-5 sm:px-6 pt-3 pb-1 flex items-center gap-2 border-b border-white/10 bg-black/20 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('suits')}
            className={`min-h-[44px] px-4 py-2 text-xs font-display tracking-wide border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'suits'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" /> Operator Suits
          </button>
          <button
            type="button"
            onClick={() => setTab('weapons')}
            className={`min-h-[44px] px-4 py-2 text-xs font-display tracking-wide border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'weapons'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" /> Weapon Finishes
          </button>
          <button
            type="button"
            onClick={() => setTab('mastery')}
            className={`min-h-[44px] px-4 py-2 text-xs font-display tracking-wide border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'mastery'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> Mastery Tree ({unlockedPerksCount}/{PERKS.length})
          </button>
        </div>

        {backupMsg && (
          <div className="px-5 py-1.5 bg-amber-950/50 border-b border-amber-400/20 text-xs font-bold text-amber-300 text-center">
            {backupMsg}
          </div>
        )}

        {tab === 'suits' ? (
          <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {SKINS.map((sk) => {
              const owned = !!save.skins[sk.id];
              const equipped = save.skin === sk.id;
              const canAfford = save.coins >= sk.cost;
              return (
                <div
                  key={sk.id}
                  className="rounded-xl border border-white/12 bg-white/[0.04] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <OperatorArmorPreview skin={sk} equipped={equipped} />
                    <div className="font-display text-sm text-slate-100 mt-2.5 flex items-center justify-between gap-2">
                      <span>{sk.name}</span>
                      {equipped && <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {owned ? 'Unlocked' : `${sk.cost} Credits`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={equipped || (!owned && !canAfford)}
                    onClick={() => onBuyOrEquip(sk.id)}
                    className={`w-full min-h-[44px] py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-700/80 text-white border border-emerald-400/50 cursor-default'
                        : owned
                        ? 'game-btn-secondary'
                        : canAfford
                        ? 'game-btn-gold'
                        : 'bg-black/30 text-slate-500 border border-white/5 cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </>
                    ) : owned ? (
                      'Equip'
                    ) : (
                      `Buy (${sk.cost})`
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : tab === 'weapons' ? (
          <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {WEAPON_SKINS.map((wsk) => {
              const owned = !!save.weaponSkins?.[wsk.id] || wsk.id === 'standard';
              const equipped = (save.weaponSkin || 'standard') === wsk.id;
              const canAfford = save.coins >= wsk.cost;
              return (
                <div
                  key={wsk.id}
                  className="rounded-xl border border-white/12 bg-white/[0.04] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <WeaponFinishPreview weaponSkin={wsk} />
                    <div className="font-display text-sm text-slate-100 mt-2.5 flex items-center justify-between gap-2">
                      <span>{wsk.name}</span>
                      {equipped && <Crosshair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">{wsk.subtitle}</div>
                    <div className="text-[11px] text-amber-300/90 font-mono-num mt-1">
                      {owned ? 'Unlocked' : wsk.unlockHint}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={equipped || (!owned && !canAfford)}
                    onClick={() => onBuyOrEquipWeaponSkin(wsk.id)}
                    className={`w-full min-h-[44px] py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-700/80 text-white border border-emerald-400/50 cursor-default'
                        : owned
                        ? 'game-btn-secondary'
                        : canAfford
                        ? 'game-btn-gold'
                        : 'bg-black/30 text-slate-500 border border-white/5 cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </>
                    ) : owned ? (
                      'Equip Finish'
                    ) : (
                      `Unlock (${wsk.cost} CR)`
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
            {/* Live combat loadout mastery summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 text-xs font-mono-num text-slate-300">
              <div>
                <span className="text-sky-300 font-semibold">Max Armor: {5 + bonuses.bonusMaxHp} HP</span>
                <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                <span className="text-amber-300 font-semibold">
                  Ammo Cap: +{Math.round((bonuses.ammoCapMult - 1) * 100)}%
                </span>
                <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                <span className="text-rose-300 font-semibold">
                  Crit Chance: +{Math.round(bonuses.critChance * 100)}%
                </span>
              </div>
              <div className="text-slate-400">
                Shield Deploy: {bonuses.startShield ? 'Active' : 'Standard'} · Mag Size: +
                {Math.round((bonuses.magMult - 1) * 100)}%
              </div>
            </div>

            {/* 3-branch interconnected mastery tree */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PERK_BRANCHES.map((branch) => {
                const nodes = PERKS.filter((p) => p.branch === branch.id);
                const BranchIcon =
                  branch.id === 'armor' ? Shield : branch.id === 'ammo' ? Crosshair : Target;
                return (
                  <div key={branch.id} className="space-y-2.5">
                    <div className="pb-2 border-b border-white/10">
                      <div className="font-display text-sm text-slate-100 flex items-center gap-1.5">
                        <BranchIcon className="w-4 h-4 shrink-0" style={{ color: branch.accentHex }} />
                        <span>{branch.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{branch.subtitle}</p>
                    </div>

                    <div className="flex flex-col">
                      {nodes.map((node, idx) => {
                        const owned = !!save.perks?.[node.id];
                        const check = canUnlockPerk(save, node.id);
                        const prereqMet = !node.prereq || !!save.perks?.[node.prereq];
                        const canBuy = check.ok;
                        return (
                          <div key={node.id} className="flex flex-col items-center">
                            {idx > 0 && (
                              <div
                                aria-hidden="true"
                                className={`w-0.5 h-3.5 transition-colors ${
                                  owned
                                    ? 'bg-emerald-400'
                                    : prereqMet
                                    ? 'bg-amber-400/70'
                                    : 'bg-white/15'
                                }`}
                              />
                            )}
                            <div
                              className={`w-full rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                                owned
                                  ? 'border-emerald-400/45 bg-emerald-950/20'
                                  : canBuy
                                  ? 'border-amber-400/45 bg-amber-950/15'
                                  : 'border-white/12 bg-white/[0.04]'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                                  <span className="text-slate-400">Tier {node.tier}</span>
                                  <span
                                    className={
                                      owned
                                        ? 'text-emerald-300 font-semibold'
                                        : prereqMet
                                        ? 'text-amber-300 font-semibold'
                                        : 'text-slate-500'
                                    }
                                  >
                                    {owned ? 'Mastered' : `${node.cost} CR`}
                                  </span>
                                </div>
                                <div className="font-display text-sm text-slate-100 mt-1">
                                  {node.name}
                                </div>
                                <p className="text-[11px] text-slate-300 leading-snug mt-1">
                                  {node.effect}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={!canBuy}
                                onClick={() => onUnlockPerk(node.id)}
                                className={`w-full min-h-[44px] py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                  owned
                                    ? 'bg-emerald-700/80 text-white border border-emerald-400/50 cursor-default'
                                    : canBuy
                                    ? 'game-btn-gold'
                                    : 'bg-black/35 text-slate-500 border border-white/10 cursor-not-allowed'
                                }`}
                              >
                                {owned ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" /> Unlocked
                                  </>
                                ) : !prereqMet ? (
                                  <>
                                    <Lock className="w-3.5 h-3.5" /> Requires Tier {node.tier - 1}
                                  </>
                                ) : (
                                  `Upgrade (${node.cost} CR)`
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const TIER_LABEL: Record<BountyTier, { label: string; tone: string }> = {
  recon: { label: 'RECON CONTRACT', tone: 'text-sky-300' },
  tactical: { label: 'TACTICAL BOUNTY', tone: 'text-amber-300' },
  elite: { label: 'ELITE BOUNTY', tone: 'text-rose-300' },
};

interface BountiesModalProps {
  save: SaveData;
  onClaimMission: (missionId: string) => string | null;
  onClaimSweep: () => string | null;
  onDeploy: () => void;
  onClose: () => void;
}

export function BountiesModal({
  save,
  onClaimMission,
  onClaimSweep,
  onDeploy,
  onClose,
}: BountiesModalProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const todayKey = getTodayDateKey();
  const syncedSave = ensureDailyState(save, todayKey).save;
  const defs = generateDailyMissions(todayKey);
  const progressMap = new Map(syncedSave.daily.missions.map((m) => [m.id, m]));
  const claimedCount = defs.filter((d) => progressMap.get(d.id)?.claimed).length;
  const canClaimSweep = !syncedSave.daily.fullClearClaimed && claimedCount === defs.length;

  const handleClaim = (missionId: string) => {
    const msg = onClaimMission(missionId);
    if (msg) setNotice(msg);
  };

  const handleSweep = () => {
    const msg = onClaimSweep();
    if (msg) setNotice(msg);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/75 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-bold tracking-wider text-amber-400 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" /> Daily Tactical Contracts
            </div>
            <h2 className="font-display text-xl sm:text-2xl text-slate-100 mt-0.5">
              Bounties &amp; Weapon Finishes
            </h2>
            <p className="text-xs text-slate-400 font-mono-num">
              {todayKey} · {syncedSave.coins} CR · {syncedSave.daily.completedDays} Sweeps Completed
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDeploy}
              className="game-btn-primary min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Deploy
            </button>
            <button
              type="button"
              onClick={onClose}
              className="game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
            >
              Back
            </button>
          </div>
        </div>

        {notice && (
          <div className="px-5 py-2 bg-emerald-950/60 border-b border-emerald-400/25 text-xs font-bold text-emerald-300 text-center">
            {notice}
          </div>
        )}

        <div className="overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Grand Daily Sweep Banner */}
          <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-r from-amber-950/45 via-slate-900/80 to-slate-900/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-bold tracking-wider text-amber-300 font-mono-num">
                DAILY FULL SWEEP · {claimedCount}/{defs.length} CONTRACTS CLAIMED
              </div>
              <div className="font-display text-base text-slate-100">
                Grand Bounty: +{SWEEP_BONUS_COINS} Credits &amp; Elite Weapon Finish
              </div>
              <div className="w-full max-w-sm h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-200"
                  style={{ width: `${Math.round((claimedCount / defs.length) * 100)}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              disabled={!canClaimSweep}
              onClick={handleSweep}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                syncedSave.daily.fullClearClaimed
                  ? 'bg-emerald-700/80 text-white border border-emerald-400/40 cursor-default'
                  : canClaimSweep
                  ? 'game-btn-gold'
                  : 'bg-black/35 text-slate-500 border border-white/10 cursor-not-allowed'
              }`}
            >
              {syncedSave.daily.fullClearClaimed ? (
                <>
                  <Check className="w-4 h-4" /> Sweep Claimed
                </>
              ) : canClaimSweep ? (
                `Claim +${SWEEP_BONUS_COINS} CR & Finish`
              ) : (
                'Complete All 3'
              )}
            </button>
          </div>

          {/* 3 Daily Tactical Contracts */}
          <div className="space-y-3">
            {defs.map((def) => {
              const prog = progressMap.get(def.id) || { id: def.id, current: 0, claimed: false };
              const done = prog.current >= def.target;
              const pct = Math.min(100, Math.round((prog.current / Math.max(1, def.target)) * 100));
              const tier = TIER_LABEL[def.tier];
              const skinDef = def.rewardSkin ? getWeaponSkin(def.rewardSkin) : null;
              const alreadyOwnedSkin = skinDef ? !!syncedSave.weaponSkins?.[skinDef.id] : false;

              return (
                <div
                  key={def.id}
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    done && !prog.claimed
                      ? 'border-amber-400/45 bg-amber-950/20'
                      : 'border-white/12 bg-white/[0.04]'
                  }`}
                >
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wider">
                      <span className={tier.tone}>{tier.label}</span>
                      <span className="font-mono-num text-slate-200">
                        {prog.current} / {def.target}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-base text-slate-100">{def.title}</h3>
                      <p className="text-xs text-slate-400 leading-snug mt-0.5">{def.hint}</p>
                    </div>
                    <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          done ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-xs font-mono-num text-amber-300">
                      Reward: +{def.rewardCoins} CR
                      {skinDef && (
                        <span className="text-slate-300">
                          {' '}
                          · {alreadyOwnedSkin ? `${skinDef.name} Owned (+95 CR Salvage)` : `${skinDef.name} Finish`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    {skinDef && <WeaponFinishPreview weaponSkin={skinDef} compact />}
                    <button
                      type="button"
                      disabled={prog.claimed || !done}
                      onClick={() => handleClaim(def.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                        prog.claimed
                          ? 'bg-emerald-700/80 text-white border border-emerald-400/45 cursor-default'
                          : done
                          ? 'game-btn-gold'
                          : 'bg-black/35 text-slate-500 border border-white/10 cursor-not-allowed'
                      }`}
                    >
                      {prog.claimed ? (
                        <>
                          <Check className="w-4 h-4" /> Claimed
                        </>
                      ) : done ? (
                        `Claim +${def.rewardCoins} CR`
                      ) : (
                        'In Progress'
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface StoryModalProps {
  save: SaveData;
  onSelectCampaign: (levelId: number) => void;
  onClose: () => void;
}

export function StoryModal({ save, onSelectCampaign, onClose }: StoryModalProps) {
  const nextStage = Math.min(TOTAL_LEVELS, save.unlocked || 1);
  const [keyArtOk, setKeyArtOk] = useState(true);
  const [handlerOk, setHandlerOk] = useState(true);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e1b2d]/75 safe-hud p-3">
      <div className="game-panel rounded-3xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10">
          <div>
            <div className="text-xs font-bold tracking-wider text-amber-400 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" /> Mission Briefing Dossier
            </div>
            <h2 className="font-display text-xl sm:text-2xl text-slate-100 mt-0.5 text-balance">
              {STORY_PREMISE.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-secondary px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
          >
            Back
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6 space-y-5 text-left">
          {/* 16:9 Operation Key Art Banner with measured scrim */}
          <div className="relative rounded-2xl overflow-hidden border border-white/15 aspect-[16/7] min-h-[150px] bg-slate-900">
            {keyArtOk ? (
              <img
                src={KEYART_SRC}
                alt="Vanguard trooper overlooking the Iron Horizon frontier rail fortress"
                referrerPolicy="no-referrer"
                onError={() => setKeyArtOk(false)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-amber-950/50 flex items-center justify-center">
                <Radio className="w-10 h-10 text-amber-400/60" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 flex items-end gap-3.5">
              {handlerOk ? (
                <img
                  src={HANDLER_SRC}
                  alt="Commander Mira Hayes"
                  referrerPolicy="no-referrer"
                  onError={() => setHandlerOk(false)}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-amber-400/50 shadow-lg shrink-0"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-800 border border-amber-400/40 flex items-center justify-center shrink-0">
                  <Radio className="w-6 h-6 text-amber-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-amber-300 truncate">
                  {STORY_PREMISE.hero} · {STORY_PREMISE.handler}
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-snug line-clamp-3 mt-0.5">
                  {STORY_PREMISE.synopsis}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {STORY_PREMISE.acts.map((a) => (
              <div
                key={a.act}
                className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-1"
              >
                <div className="text-xs font-display text-amber-300">{a.act}</div>
                <div className="text-[11px] font-semibold text-slate-400">{a.sector}</div>
                <p className="text-xs text-slate-300 leading-relaxed pt-1">{a.summary}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm text-slate-100">Horizon Radio Logs</h3>
              <button
                type="button"
                onClick={() => onSelectCampaign(nextStage)}
                className="game-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Deploy Stage {nextStage}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MISSION_STORIES.map((m) => {
                const locked = m.id > save.unlocked;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectCampaign(m.id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      locked
                        ? 'bg-black/25 border-white/5 text-slate-600 cursor-not-allowed'
                        : 'bg-white/[0.04] border-white/12 text-slate-200 hover:border-amber-400/50 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-display text-amber-300">
                        {locked ? `STAGE ${m.id} · CLASSIFIED` : m.callsign}
                      </span>
                      {locked && <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-300 mt-0.5">
                      {locked ? 'Complete earlier sectors to decrypt mission intel.' : m.objective}
                    </div>
                    {!locked && (
                      <p className="text-[11px] text-slate-400 leading-snug mt-1">{m.briefing}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


export function StoreModal({
  save,
  onUpdateSave,
  onClose,
}: {
  save: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onClose: () => void;
}) {
  const [offerings, setOfferings] = useState<import('../game/revenuecat').RCOfferingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    import('../game/revenuecat').then(async (rc) => {
      const items = await rc.fetchRevenueCatOfferings();
      setOfferings(items);
      setLoading(false);
    });
  }, []);

  const handleBuy = async (pkgId: string) => {
    setLoading(true);
    const rc = await import('../game/revenuecat');
    const res = await rc.purchaseRevenueCatPackage(pkgId, save, onUpdateSave);
    setToast(res.message);
    setLoading(false);
  };

  const handleRestore = async () => {
    setLoading(true);
    const rc = await import('../game/revenuecat');
    const res = await rc.restoreRevenueCatPurchases(save, onUpdateSave);
    setToast(res.message);
    setLoading(false);
  };

  const isVipActive = save.isVip || (save.vipExpiresAt && save.vipExpiresAt > Date.now());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md pointer-events-auto overflow-y-auto">
      <div className="game-panel rounded-2xl max-w-xl w-full p-6 space-y-5 text-left border border-amber-400/35 relative">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">
              RevenueCat Store &amp; Billing
            </div>
            <h2 className="font-display text-xl text-white">Armory Store &amp; VIP Pass</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            aria-label="Close store"
          >
            ✕
          </button>
        </div>

        {isVipActive && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
              <Sparkles className="w-4 h-4" />
              <span>VIP BATTLE PASS ACTIVE · 2× DAILY CREDITS &amp; UNLOCKED BONUSES</span>
            </div>
          </div>
        )}

        {toast && (
          <div className="rounded-xl border border-sky-400/40 bg-sky-500/15 p-3 text-xs text-sky-200 font-bold">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400 font-mono-num animate-pulse">
            Connecting to RevenueCat Billing Gateway...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {offerings.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 relative ${
                  pkg.popular
                    ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/15 to-black/40'
                    : 'border-white/12 bg-black/35'
                }`}
              >
                {pkg.popular && (
                  <span className="absolute -top-2.5 right-3 bg-amber-400 text-slate-950 font-display text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider font-extrabold">
                    Most Popular
                  </span>
                )}
                <div>
                  <div className="text-sm font-display text-white">{pkg.title}</div>
                  <div className="text-base font-mono-num font-extrabold text-amber-300 mt-0.5">
                    {pkg.price}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mt-2">{pkg.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleBuy(pkg.id)}
                  className={`w-full py-2.5 rounded-xl text-xs font-display tracking-wider uppercase flex items-center justify-center gap-1.5 ${
                    pkg.popular ? 'game-btn-gold' : 'game-btn-secondary'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" /> Purchase Package
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handleRestore}
            className="text-xs font-bold text-slate-400 hover:text-white underline"
          >
            Restore Purchases
          </button>
          <div className="text-[11px] text-slate-500 font-mono-num">
            Credits Balance: <span className="text-amber-300 font-bold">{save.coins} CR</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AboutCreatorsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md pointer-events-auto overflow-y-auto">
      <div className="game-panel rounded-2xl max-w-lg w-full p-6 space-y-6 text-left border border-amber-400/35 relative">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">
              Leadership &amp; Studio Credits
            </div>
            <h2 className="font-display text-xl text-white">About Game Creators</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="game-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            aria-label="Close creators modal"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 via-black/40 to-transparent p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/25 border border-amber-400/50 flex items-center justify-center text-amber-300 font-display text-lg shrink-0">
              EF
            </div>
            <div>
              <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                Game Creator &amp; Founder
              </div>
              <div className="font-display text-lg text-white">Emmanuel Jimah Bakeri</div>
              <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                Visionary game architect, gameplay director, and creator behind RIONATION: Trigger Frontier.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-sky-400/35 bg-gradient-to-r from-sky-500/15 via-black/40 to-transparent p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-sky-500/25 border border-sky-400/50 flex items-center justify-center text-sky-300 font-display text-lg shrink-0">
              BS
            </div>
            <div>
              <div className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">
                Chief Executive Officer (CEO)
              </div>
              <div className="font-display text-lg text-white">Bright Saaka</div>
              <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                Executive leadership, studio strategy, and global publishing operations.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs text-slate-300 leading-relaxed space-y-2">
            <div className="font-display text-slate-100 uppercase tracking-wider text-[11px] text-amber-300">
              Studio Mission &amp; Technology
            </div>
            <p>
              RIONATION: Trigger Frontier combines tactical cover mechanics, precision mobile touch controls inspired by elite tactical shooters, and high-performance HTML5 canvas rendering.
            </p>
            <p className="text-[11px] text-slate-400 pt-1">
              © 2026 RIONATION Studios. All rights reserved. Powered by RevenueCat Billing &amp; AI Studio.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="game-btn-primary w-full py-3 rounded-xl text-xs font-extrabold tracking-wider uppercase"
        >
          Return to Title
        </button>
      </div>
    </div>
  );
}
