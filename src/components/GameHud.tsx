import { useCallback, useRef, useState } from 'react';
import {
  Bomb,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUp,
  Crosshair,
  HeartPulse,
  Map as MapIcon,
  PersonStanding,
  RefreshCcw,
  Eye,
  Heart,
  Key,
  Pause,
  Radio,
  RotateCw,
  Shield,
  Target,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { FieldPerkId, HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';

import HANDLER_PORTRAIT_SRC from '../assets/images/cmdr_mira_hayes_portrait_1797790262109.jpg';

interface GameHudProps {
  hud: HudSnapshot;
  isTouch: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onCycleWeapon: () => void;
  onTouchInput: (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', active: boolean) => void;
  onTouchJumpDown: () => void;
  onTouchJumpUp: () => void;
  onTouchReload: () => void;
  onTouchEvade: () => void;
  onTouchDrone: () => void;
  onTouchKick: () => void;
  onCycleSpecialAmmo: () => void;
  onThrowGadget: () => void;
  onCycleGadget: () => void;
  onToggleGrapple: () => void;
  onToggleMountTurret: () => void;
  onChooseFieldPerk: (id: FieldPerkId) => void;
  onTouchToggleZoom: () => void;
  onLockTarget: () => void;
  onDismissStory: () => void;
}

export function GameHud({
  hud,
  isTouch,
  onToggleMute,
  onPause,
  onSelectWeapon,
  onCycleWeapon,
  onTouchInput,
  onTouchJumpDown,
  onTouchJumpUp,
  onTouchReload,
  onTouchEvade,
  onTouchDrone,
  onTouchKick,
  onCycleSpecialAmmo,
  onThrowGadget,
  onCycleGadget,
  onToggleGrapple,
  onToggleMountTurret,
  onChooseFieldPerk,
  onTouchToggleZoom,
  onLockTarget,
  onDismissStory,
}: GameHudProps) {
  const activeDef = WEAPONS[hud.activeWeapon];
  const ammoVal = hud.ammo[hud.activeWeapon];

  const [held, setHeld] = useState({
    left: false,
    right: false,
    up: false,
    down: false,
    shoot: false,
    focus: false,
  });
  const [jumpHeld, setJumpHeld] = useState(false);
  const [portraitOk, setPortraitOk] = useState(true);

  const setDirButton = useCallback(
    (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', active: boolean) => {
      setHeld((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
      onTouchInput(key, active);
    },
    [onTouchInput]
  );

  // Multi-touch bookkeeping: track every pointer holding each button, so a
  // second thumb landing on (or lifting off) FIRE/◀/▶ never drops the input
  // while the first thumb is still down. Keyboard hold uses pointerId -1.
  const heldPointers = useRef(new Map<string, Set<number>>());
  const pressHold = useCallback(
    (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', pointerId: number) => {
      let set = heldPointers.current.get(key);
      if (!set) {
        set = new Set();
        heldPointers.current.set(key, set);
      }
      const wasEmpty = set.size === 0;
      set.add(pointerId);
      if (wasEmpty) setDirButton(key, true);
    },
    [setDirButton]
  );
  const releaseHold = useCallback(
    (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', pointerId: number) => {
      const set = heldPointers.current.get(key);
      if (!set) return;
      set.delete(pointerId);
      if (set.size === 0) setDirButton(key, false);
    },
    [setDirButton]
  );

  const bindHold = (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic/expired pointer */ }
      pressHold(key, e.pointerId);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      releaseHold(key, e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => releaseHold(key, e.pointerId),
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => releaseHold(key, e.pointerId),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        pressHold(key, -1);
      }
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        releaseHold(key, -1);
      }
    },
    onBlur: () => releaseHold(key, -1),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // Tap actions fire on pointer-down for zero latency, but stay operable by
  // keyboard/assistive tech: a click with no recent pointer-down (Enter/Space
  // or switch control) still activates, and the timestamp guard stops the
  // compatibility click after a real tap from double-firing (e.g. cycling
  // the weapon twice).
  const lastTapAt = useRef(0);
  const bindTap = (action: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      lastTapAt.current = Date.now();
      action();
    },
    onClick: () => {
      if (Date.now() - lastTapAt.current > 400) action();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const jumpPointers = useRef(new Set<number>());
  const pressJump = useCallback(() => {
    // Callers add their pointer first, so the first thumb makes size 1.
    if (jumpPointers.current.size <= 1) {
      setJumpHeld(true);
      onTouchJumpDown();
    }
  }, [onTouchJumpDown]);
  const releaseJump = useCallback(
    (pointerId: number) => {
      jumpPointers.current.delete(pointerId);
      if (jumpPointers.current.size === 0) {
        setJumpHeld(false);
        onTouchJumpUp();
      }
    },
    [onTouchJumpUp]
  );

  const renderCenterObjective = (compact: boolean) => (
    <div className={`flex flex-col items-center gap-0.5 ${compact ? 'w-full max-w-[300px]' : 'min-w-[230px]'}`}>
      <div className="flex items-center justify-center gap-1.5 flex-wrap whitespace-nowrap">
        <span
          className={`${compact ? 'text-[10px]' : 'text-xs'} font-display tracking-wider text-white drop-shadow-[0_1.5px_0_#162b45] font-mono-num`}
        >
          {hud.isSurvival
            ? compact
              ? `WAVE ${hud.survivalWave} · ${
                  hud.survivalRestT > 0
                    ? `NEXT ${Math.ceil(hud.survivalRestT)}s`
                    : `${hud.survivalEnemiesLeft} LEFT`
                }`
              : `WAVE ${hud.survivalWave} · ${hud.survivalWaveLabel.toUpperCase()}`
            : hud.isCustom
            ? hud.levelName
            : compact
            ? `S${hud.levelId} · ${hud.levelName}`
            : `STAGE ${hud.levelId} · ${hud.levelName}`}
        </span>
        {hud.mutator.id !== 'standard' && (
          <span
            className="px-1.5 py-0.5 rounded text-[8px] font-extrabold text-[#0f172a] border border-[#0f172a]"
            style={{ backgroundColor: hud.mutator.color }}
            title={hud.mutator.desc}
          >
            {hud.mutator.label}
          </span>
        )}
        {hud.lockdownActive ? (
          <span className="px-1.5 py-0.5 rounded text-[8px] font-extrabold bg-rose-600 text-white border border-[#0f172a] animate-pulse">
            LOCKDOWN · {hud.lockdownEnemiesLeft} LEFT
          </span>
        ) : hud.ambushActive ? (
          <span className="px-1.5 py-0.5 rounded text-[8px] font-extrabold bg-rose-600 text-white border border-[#0f172a] animate-pulse">
            AMBUSH!
          </span>
        ) : null}
      </div>
      {hud.bossLevel && hud.boss?.alive ? (
        <div className={compact ? 'w-full max-w-[250px]' : 'w-72'}>
          <div className={`${compact ? 'h-2.5' : 'h-3'} rounded-sm bg-black/70 border border-white/20 overflow-hidden`}>
            <div
              className="h-full bg-gradient-to-r from-[#b91c1c] to-[#f59e0b] transition-[width] duration-150"
              style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
            />
          </div>
          <div className={`${compact ? 'text-[9px]' : 'text-[10px]'} font-bold text-center text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] mt-0.5 font-mono-num`}>
            {hud.boss.name} · {hud.boss.hp}/{hud.boss.maxHp} ·{' '}
            {hud.bossPartsAlive > 0 ? `${hud.bossPartsAlive} PODS` : 'CORE EXPOSED'}
          </div>
        </div>
      ) : (
        <div
          className={`${compact ? 'w-36 h-1.5' : 'w-56 h-2'} rounded-sm bg-black/55 border border-white/20 overflow-hidden`}
          role="progressbar"
          aria-label="Stage progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hud.progressPct)}
        >
          <div
            className={`h-full transition-[width] duration-150 ${
              hud.isSurvival
                ? hud.survivalRestT > 0
                  ? 'bg-gradient-to-r from-[#10b981] to-[#34d399]'
                  : 'bg-gradient-to-r from-[#ef4444] to-[#f59e0b]'
                : 'bg-gradient-to-r from-[#65a30d] to-[#d97706]'
            }`}
            style={{ width: `${hud.progressPct}%` }}
          />
        </div>
      )}
      {!compact && (hud.isSurvival || hud.objective) && (
        <div className="text-[10px] font-medium text-slate-300/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] tracking-wide font-mono-num">
          {hud.isSurvival
            ? hud.survivalRestT > 0
              ? `Wave Cleared · Next Wave in ${Math.ceil(hud.survivalRestT)}s · Best Wave ${hud.survivalBestWave}`
              : `${hud.survivalEnemiesLeft} Hostiles Left · Best Wave ${hud.survivalBestWave} · ${hud.kills} KOs`
            : hud.objective}
        </div>
      )}
    </div>
  );

  const showMobilePad = isTouch && hud.mode === 'PLAYING';
  const lowMag = hud.mag <= Math.max(1, Math.floor(hud.magMax * 0.25));
  const healthPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const reserveAmmo = ammoVal < 0 ? '∞' : ammoVal;

  return (
    <div className={`fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-hud ${isTouch ? 'touch-hud' : ''}`}>
      {/* Damage flash overlay */}
      <div
        className={`fixed inset-0 pointer-events-none damage-vignette ${
          hud.damageFlash ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Modern mobile-shooter touch layer: route minimap, bottom health,
          weapon card. Original layout for this 2D game; desktop HUD intact. */}
      {showMobilePad && (
        <>
          <div className="touch-minimap" aria-label={`Stage progress ${Math.round(hud.progressPct)} percent`}>
            <div className="touch-minimap-head">
              <MapIcon className="w-3.5 h-3.5" />
              <span>{hud.isSurvival ? `WAVE ${hud.survivalWave}` : `STAGE ${hud.levelId}`}</span>
              <span className="touch-minimap-kills">{hud.kills} KO</span>
            </div>
            <div className="touch-route" aria-hidden="true">
              <span className="touch-route-fill" style={{ width: `${hud.progressPct}%` }} />
              <span className="touch-route-dot" style={{ left: `${hud.progressPct}%` }} />
              <span className="touch-route-flag">⚑</span>
            </div>
            <div className="touch-minimap-objective">
              {hud.lockdownActive
                ? `LOCKDOWN · ${hud.lockdownEnemiesLeft} LEFT`
                : hud.bossLevel && hud.boss?.alive
                  ? hud.boss.name
                  : hud.objective || hud.levelName}
            </div>
          </div>

          <div className="touch-health" role="progressbar" aria-label="Health" aria-valuemin={0} aria-valuemax={hud.maxHealth} aria-valuenow={hud.health}>
            <HeartPulse className="touch-health-icon" />
            <div className="touch-health-main">
              <div className="touch-health-track">
                <div className={`touch-health-fill ${healthPct <= 34 ? 'is-low' : ''}`} style={{ width: `${healthPct}%` }} />
                {Array.from({ length: Math.max(0, hud.maxHealth - 1) }).map((_, i) => (
                  <span key={i} className="touch-health-seg" style={{ left: `${((i + 1) / hud.maxHealth) * 100}%` }} />
                ))}
              </div>
              <div className="touch-focus-track" aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, hud.focus))}%` }} />
              </div>
            </div>
            <span className="touch-health-num">{hud.health}<small>/{hud.maxHealth}</small></span>
            {hud.shield && <Shield className="w-4 h-4 text-sky-300" aria-label="Shield active" />}
            {hud.hasKey && <Key className="w-4 h-4 text-amber-300" aria-label="Key held" />}
          </div>

          <button
            type="button"
            {...bindTap(onCycleWeapon)}
            className="touch-weapon-card pointer-events-auto"
            aria-label={`Weapon ${activeDef.name}, magazine ${hud.mag} of ${hud.magMax}, reserve ${reserveAmmo}. Tap to switch weapon`}
          >
            <span className="touch-weapon-name" style={{ color: activeDef.color }}>{activeDef.shortName}</span>
            <span className={`touch-weapon-ammo ${lowMag ? 'is-low' : ''}`}>
              {hud.reloading ? 'RELOADING' : hud.mag}<small>{hud.reloading ? ` ${Math.round(hud.reloadPct * 100)}%` : ` / ${reserveAmmo}`}</small>
            </span>
            <span className="touch-weapon-mag" aria-hidden="true">
              <span style={{ width: `${hud.reloading ? hud.reloadPct * 100 : (hud.mag / Math.max(1, hud.magMax)) * 100}%` }} />
            </span>
            <span className="touch-weapon-switch"><RefreshCcw className="w-3 h-3" /> SWITCH</span>
          </button>
        </>
      )}

      {/* TOP PERIMETER CLUSTER */}
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          {/* Left: Health + Meters + Mag/Cover Status + Weapons */}
          <div className="hud-left-cluster flex flex-col gap-1 min-w-0">
            <div className="hud-chip rounded-lg px-2 py-1 flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-0.5" role="img" aria-label={`Health ${hud.health} of ${hud.maxHealth}`}>
                {Array.from({ length: hud.maxHealth }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                      i < hud.health
                        ? 'text-red-500 fill-red-600'
                        : 'text-white/15 fill-white/10'
                    }`}
                  />
                ))}
              </div>
              {hud.shield && (
                <span className="flex items-center text-xs font-bold text-sky-400 pl-1.5 border-l border-white/15">
                  <Shield className="w-3.5 h-3.5 fill-sky-500/40" />
                </span>
              )}
              {hud.hasKey && (
                <span className="flex items-center text-xs font-bold text-amber-400 pl-1.5 border-l border-white/15">
                  <Key className="w-3.5 h-3.5" />
                </span>
              )}
              <div
                className="flex items-center gap-1 pl-1.5 border-l border-white/15"
                title="Focus Bullet-Time"
              >
                <span
                  className={`text-[8px] sm:text-[9px] font-bold tracking-wider ${
                    hud.focusActive ? 'text-sky-300' : 'text-slate-400'
                  }`}
                >
                  FOCUS
                </span>
                <div className="w-8 sm:w-12 h-1.5 rounded-sm bg-black/60 border border-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.focusActive ? 'bg-sky-300' : 'bg-sky-500'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.focus))}%` }}
                  />
                </div>
              </div>
              <div
                className="hud-meter-secondary flex items-center gap-1 pl-1.5 border-l border-white/15"
                title="Overdrive Surge"
              >
                <span className="text-[8px] sm:text-[9px] font-bold tracking-wider text-amber-400">
                  SURGE
                </span>
                <div className="w-7 sm:w-10 h-1.5 rounded-sm bg-black/60 border border-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.overdriveT > 0 ? 'bg-amber-300 animate-pulse' : 'bg-amber-600'
                    }`}
                    style={{
                      width: `${hud.overdriveT > 0 ? 100 : Math.max(0, Math.min(100, hud.overdriveCharge))}%`,
                    }}
                  />
                </div>
              </div>

              <div
                className="flex items-center gap-1 pl-1.5 border-l border-white/15"
                title="Tactical Evade Roll (Shift)"
              >
                <span
                  className={`text-[8px] sm:text-[9px] font-bold tracking-wider ${
                    hud.evading
                      ? 'text-cyan-300'
                      : hud.evadeReadyPct >= 100
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                  }`}
                >
                  ROLL
                </span>
                <div className="w-7 sm:w-9 h-1.5 rounded-sm bg-black/60 border border-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.evading
                        ? 'bg-cyan-300'
                        : hud.evadeReadyPct >= 100
                        ? 'bg-emerald-400'
                        : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.evadeReadyPct))}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={onTouchDrone}
                className="hud-meter-secondary flex items-center gap-1 pl-1.5 border-l border-white/15 pointer-events-auto"
                title="Deploy Combat/Repair Drone (G)"
              >
                <span
                  className={`text-[8px] sm:text-[9px] font-bold tracking-wider whitespace-nowrap ${
                    hud.droneT > 0
                      ? hud.droneRepairing
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                      : hud.droneCharge >= 100
                        ? 'text-sky-300'
                        : 'text-slate-400'
                  }`}
                >
                  {hud.droneT > 0 ? `DRONE ${Math.ceil(hud.droneT)}s` : hud.droneCharge >= 100 ? 'DRONE' : 'DRONE'}
                </span>
                {hud.droneT <= 0 && (
                  <div className="w-7 sm:w-9 h-1.5 rounded-sm bg-black/60 border border-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-75 ${
                        hud.droneCharge >= 100 ? 'bg-sky-400' : 'bg-slate-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.droneCharge))}%` }}
                    />
                  </div>
                )}
              </button>

              {/* Magazine & Cover / Zoom Readout */}
              <div className="flex items-center gap-1.5 pl-1.5 border-l border-white/15 font-mono-num text-[9px] sm:text-[10px] font-bold">
                {hud.reloading ? (
                  <span className="text-amber-300">
                    RELOAD {Math.round(hud.reloadPct * 100)}%
                  </span>
                ) : (
                  <span className={lowMag ? 'text-rose-400' : 'text-slate-200'}>
                    AMMO {hud.mag}/{hud.magMax}
                  </span>
                )}
                {hud.activeReloadBuffT > 0 && (
                  <span className="px-1 py-0.2 rounded text-[8px] font-extrabold tracking-wider bg-amber-400 text-slate-950">
                    +30%
                  </span>
                )}
                {hud.akimbo && (
                  <span className="px-1 py-0.2 rounded text-[8px] font-extrabold tracking-wider bg-yellow-400 text-slate-950">
                    AKIMBO
                  </span>
                )}
                <button
                  type="button"
                  onClick={onCycleSpecialAmmo}
                  title="Cycle Special Ammo (X)"
                  className={`pointer-events-auto px-1.5 py-0.2 rounded text-[8px] font-extrabold tracking-wider border whitespace-nowrap ${
                    hud.specialAmmo === 'ap'
                      ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                      : hud.specialAmmo === 'ricochet'
                        ? 'bg-sky-400/25 border-sky-300 text-sky-200'
                        : hud.specialAmmo === 'explosive'
                          ? 'bg-rose-500/25 border-rose-300 text-rose-200'
                          : 'bg-black/45 border-white/20 text-slate-300'
                  }`}
                >
                  {hud.specialAmmo === 'ap'
                    ? `AP ${hud.specialAmmoCounts?.ap ?? 0}`
                    : hud.specialAmmo === 'ricochet'
                      ? `RIC ${hud.specialAmmoCounts?.ricochet ?? 0}`
                      : hud.specialAmmo === 'explosive'
                        ? `EXP ${hud.specialAmmoCounts?.explosive ?? 0}`
                        : isTouch ? 'AMMO' : 'STD [X]'}
                </button>
                <button
                  type="button"
                  onClick={onCycleGadget}
                  title="Switch Gadget (Y) · Throw (B)"
                  className="pointer-events-auto px-1.5 py-0.2 rounded text-[8px] font-extrabold tracking-wider border border-orange-400/50 bg-orange-950/60 text-orange-200 whitespace-nowrap font-mono-num"
                >
                  {(hud.gadgetType || 'frag').toUpperCase()} {hud.gadgetCounts?.[hud.gadgetType || 'frag'] ?? 0}{isTouch ? '' : ' [B]'}
                </button>
                {hud.inSmoke && (
                  <span className="px-1 py-0.2 rounded text-[8px] font-extrabold tracking-wider bg-slate-300 text-slate-950">
                    SMOKE
                  </span>
                )}
                {hud.mountedTurret && (
                  <span className="px-1 py-0.2 rounded text-[8px] font-extrabold tracking-wider bg-amber-400 text-slate-950 font-mono-num">
                    MINIGUN {hud.turretAmmoPct ?? 0}%
                  </span>
                )}
                {hud.inCover && (
                  <span
                    className={`px-1 py-0.2 rounded text-[8px] font-extrabold tracking-wider ${
                      hud.peeking
                        ? 'bg-amber-400 text-slate-950'
                        : hud.hidden
                          ? 'bg-emerald-600/85 text-white'
                          : 'bg-sky-600/80 text-white'
                    }`}
                  >
                    {hud.peeking ? 'PEEK' : hud.hidden ? 'HIDDEN' : 'IN COVER'}
                  </span>
                )}
                {hud.zoomOut && (
                  <span className="px-1 py-0.2 rounded text-[8px] font-extrabold bg-cyan-500/80 text-slate-950">
                    RECON
                  </span>
                )}
              </div>
            </div>

            {/* Weapon Slots — scrollable on narrow phones */}
            <div className="weapon-slots flex items-center gap-1 pointer-events-auto overflow-x-auto no-scrollbar max-w-[54vw] sm:max-w-none">
              {WEAPON_ORDER.map((wId) => {
                const def = WEAPONS[wId];
                const usable = wId === 'pistol' || hud.ammo[wId] > 0;
                if (!usable && !hud.unlockedWeapons.includes(wId)) return null;
                const isActive = hud.activeWeapon === wId;
                return (
                  <button
                    key={wId}
                    type="button"
                    disabled={!usable}
                    onClick={() => onSelectWeapon(wId)}
                    className={`px-2 py-0.5 sm:py-1 rounded-md border text-[10px] sm:text-[11px] font-semibold transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 backdrop-blur-sm ${
                      isActive
                        ? 'bg-amber-600/90 text-white border-amber-300/70'
                        : usable
                        ? 'bg-[#0d1218]/75 text-slate-200 border-white/15 hover:border-amber-400/50'
                        : 'bg-black/40 text-slate-500 border-white/5 cursor-not-allowed'
                    }`}
                  >
                    <Crosshair
                      className="w-2.5 h-2.5 sm:hidden"
                      style={{ color: isActive ? '#fff' : def.color }}
                    />
                    <span className="hidden sm:inline font-mono-num opacity-65">{def.keyNum}</span>
                    <span>{def.shortName}</span>
                    {def.ammoMax > 0 && (
                      <span
                        className="font-mono-num text-[9px] sm:text-[10px]"
                        style={{ color: isActive ? '#fef08a' : undefined }}
                      >
                        {hud.ammo[wId]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Desktop Stage Progress / Boss Bar */}
          <div className="hidden lg:flex mt-0.5">{renderCenterObjective(false)}</div>

          {/* Right: Grade, Score, Coins, Desktop Recon/Reload Controls + Mute/Pause */}
          <div className="hud-right-cluster flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              <div className="hud-chip rounded-lg px-2 sm:px-3 py-1 flex items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-sm font-bold font-mono-num">
                <span
                  className={`px-1.5 py-0.5 rounded-sm text-[10px] sm:text-xs font-display ${
                    hud.sectorGrade === 'S'
                      ? 'bg-amber-500 text-black'
                      : hud.sectorGrade === 'A'
                      ? 'bg-emerald-600 text-white'
                      : hud.sectorGrade === 'B'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-600 text-white'
                  }`}
                >
                  {hud.sectorGrade}
                </span>
                <span className="text-slate-100">{String(hud.score).padStart(6, '0')}</span>
                <span className="hidden sm:inline text-amber-400">{hud.coins} CR</span>
              </div>
              {!isTouch && (
                <>
                  <button
                    type="button"
                    onClick={onTouchReload}
                    title="Reload Magazine (R)"
                    className={`pointer-events-auto hud-chip h-8 sm:h-9 px-2 rounded-lg flex items-center gap-1 text-[10px] font-bold hover:border-amber-400/50 ${
                      hud.reloading ? 'border-amber-400 text-amber-300' : ''
                    }`}
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${hud.reloading ? 'animate-spin' : ''}`} />
                    <span>R</span>
                  </button>
                  <button
                    type="button"
                    onClick={onTouchToggleZoom}
                    title="Toggle Recon Zoom (Z)"
                    className={`pointer-events-auto hud-chip h-8 sm:h-9 px-2 rounded-lg flex items-center gap-1 text-[10px] font-bold hover:border-cyan-400/50 ${
                      hud.zoomOut ? 'border-cyan-400 text-cyan-300' : ''
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Z</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="pointer-events-auto hud-chip w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center hover:border-amber-400/50"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                aria-label="Pause game"
                className="pointer-events-auto hud-chip w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center hover:border-amber-400/50"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Live Variety Style Rank Meter (D → C → B → A → S → SSS) */}
            {(hud.combo >= 2 || (hud.stylePct ?? 0) > 8) && (
              <div
                key={hud.combo}
                className="combo-pop hud-chip rounded-xl px-2.5 py-1 flex flex-col items-end bg-[#162b45] text-white border-[#ffd54f]"
              >
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`text-base sm:text-xl font-display leading-none ${
                      hud.styleRank === 'SSS'
                        ? 'text-rose-400'
                        : hud.styleRank === 'S'
                          ? 'text-amber-300'
                          : 'text-[#ffd54f]'
                    }`}
                  >
                    {hud.styleRank}
                  </span>
                  {hud.combo >= 2 && (
                    <span className="text-xs sm:text-sm font-mono-num font-extrabold">×{hud.combo}</span>
                  )}
                </div>
                <div className="w-16 sm:w-20 h-1 rounded-full bg-white/20 overflow-hidden mt-0.5">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      hud.styleRank === 'SSS' ? 'bg-rose-400' : 'bg-[#ffd54f]'
                    }`}
                    style={{ width: `${Math.max(hud.comboTimer * 100, hud.stylePct ?? 0)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Active power timers */}
            {(hud.featherT > 0 || hud.magnetT > 0 || hud.overdriveT > 0 || hud.droneT > 0 || hud.activeReloadBuffT > 0) && (
              <div className="flex items-center gap-1 text-[9px] sm:text-[11px] font-extrabold font-mono-num flex-wrap justify-end">
                {hud.activeReloadBuffT > 0 && (
                  <span className="bg-amber-400 text-[#0f172a] border border-[#162b45] px-1.5 py-0.5 rounded-md">
                    HOT MAG {Math.ceil(hud.activeReloadBuffT)}s
                  </span>
                )}
                {hud.droneT > 0 && (
                  <span className="bg-sky-500 text-white border border-[#162b45] px-1.5 py-0.5 rounded-md">
                    DRONE {Math.ceil(hud.droneT)}s
                  </span>
                )}
                {hud.overdriveT > 0 && (
                  <span className="bg-rose-500 text-white border border-[#162b45] px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                    <Zap className="w-3 h-3" /> {Math.ceil(hud.overdriveT)}s
                  </span>
                )}
                {hud.featherT > 0 && (
                  <span className="bg-purple-500 text-white border border-[#162b45] px-1.5 py-0.5 rounded-md">
                    3× {Math.ceil(hud.featherT)}s
                  </span>
                )}
                {hud.magnetT > 0 && (
                  <span className="bg-amber-400 text-[#162b45] border border-[#162b45] px-1.5 py-0.5 rounded-md">
                    MAGNET {Math.ceil(hud.magnetT)}s
                  </span>
                )}
              </div>
            )}

            {/* AAA Kill-Feed Tactical Medal Stack */}
            {hud.medals.length > 0 && (
              <div className="flex flex-col items-end gap-1 mt-0.5">
                {hud.medals.map((m) => (
                  <div
                    key={m.id}
                    className="medal-slide hud-chip rounded-md px-2 py-0.5 text-[9px] sm:text-[10px] font-display tracking-wider uppercase flex items-center gap-1.5 border-white/20"
                  >
                    <span
                      className="w-1.5 h-3 rounded-[1px]"
                      style={{ backgroundColor: m.color }}
                      aria-hidden="true"
                    />
                    <span style={{ color: m.color }}>{m.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Always-visible Compact Boss / Lockdown / Stage Progress bar on phones & tablets */}
        <div className={`hud-center-compact flex lg:hidden justify-center w-full ${isTouch && !(hud.bossLevel && hud.boss?.alive) ? 'touch-hide' : ''}`}>{renderCenterObjective(true)}</div>
      </div>

      {/* Tactical Radio Comms Briefing Banner (tappable to dismiss) */}
      {hud.missionStory && hud.mode === 'PLAYING' && !hud.bossIntro && (
        <div className="mission-banner self-center w-full max-w-lg px-2 mt-1 pointer-events-auto">
          <button
            type="button"
            onClick={onDismissStory}
            className="w-full text-left hud-chip rounded-xl px-3 py-2.5 flex items-center gap-3 shadow-xl border border-amber-400/35 hover:border-amber-300/60 transition-colors"
          >
            {portraitOk ? (
              <img
                src={HANDLER_PORTRAIT_SRC}
                alt="Commander Mira Hayes"
                referrerPolicy="no-referrer"
                onError={() => setPortraitOk(false)}
                className="w-11 h-11 rounded-lg object-cover border border-amber-400/50 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-slate-800 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Radio className="w-5 h-5 text-amber-400" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-bold tracking-wider text-amber-300">
                {hud.missionStory.sender} · {hud.missionStory.callsign}
              </div>
              <div className="text-xs sm:text-[13px] text-slate-100 leading-snug mt-0.5">
                {hud.missionStory.text}
              </div>
            </div>
            <X className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      )}

      {/* Cinematic Boss Intro Title Card */}
      {hud.bossIntro && hud.mode === 'PLAYING' && (
        <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center text-center px-6 py-3 pointer-events-none boss-banner-in z-20">
          <div className="text-[10px] sm:text-xs font-bold tracking-[0.28em] uppercase text-amber-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {hud.bossIntro.subtitle}
          </div>
          <div className="mt-1 text-2xl sm:text-4xl font-display tracking-wider text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]">
            {hud.bossIntro.name}
          </div>
          <div className="mt-1.5 w-48 sm:w-64 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
        </div>
      )}

      {/* Transient center-top toast */}
      {hud.toast && !hud.bossIntro && (
        <div className="self-center -mt-auto mb-auto pt-2">
          <div className="px-3.5 py-1 rounded-md bg-black/75 backdrop-blur-sm text-amber-300 border border-amber-400/50 text-[11px] sm:text-xs font-bold tracking-widest shadow-lg text-center">
            {hud.toast}
          </div>
        </div>
      )}

      {/* Gears-Style Active Reload Sweet-Spot Bar */}
      {hud.mode === 'PLAYING' && hud.reloading && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 w-[210px] sm:w-[244px] px-3 py-1.5 rounded-lg hud-chip border pointer-events-none ${
            hud.activeReloadFailed ? 'border-rose-500/70' : 'border-amber-400/50'
          } ${showMobilePad ? 'bottom-[136px] sm:bottom-[148px]' : 'bottom-5'}`}
        >
          <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-bold font-mono-num mb-1">
            <span className={hud.activeReloadFailed ? 'text-rose-400' : 'text-amber-300'}>
              {hud.activeReloadFailed ? 'JAMMED · SLOW' : isTouch ? 'TAP RELOAD IN GOLD' : 'PRESS [R] IN GOLD'}
            </span>
            <span className="text-slate-300">{Math.round(hud.reloadPct * 100)}%</span>
          </div>
          <div className="relative h-2.5 rounded-sm bg-black/80 border border-white/20 overflow-hidden">
            {/* Sweet spot 42%-72% */}
            <div
              className={`absolute inset-y-0 ${
                hud.activeReloadFailed ? 'bg-slate-600/45' : 'bg-amber-400/40 border-x border-amber-300/80'
              }`}
              style={{ left: '42%', width: '30%' }}
            />
            {/* Progress fill */}
            <div
              className="h-full bg-slate-200/35"
              style={{ width: `${Math.max(0, Math.min(100, hud.reloadPct * 100))}%` }}
            />
            {/* Needle */}
            <div
              className={`absolute inset-y-0 w-1 -translate-x-1/2 ${
                hud.reloadPct >= 0.42 && hud.reloadPct <= 0.72 && !hud.activeReloadFailed
                  ? 'bg-amber-300'
                  : 'bg-white'
              }`}
              style={{ left: `${Math.max(0, Math.min(100, hud.reloadPct * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* PURE ARCADE BUTTON CONTROLS FOR MOBILE — NO ANALOG STICKS, NO DASH */}
      {showMobilePad && (
        <div className="touch-controls flex items-end justify-between w-full gap-1.5 sm:gap-2 pb-1">
          {/* LEFT THUMB: Pure Crisp Directional Tactile D-Pad Buttons */}
          <div className="move-pad pointer-events-auto grid grid-cols-3 gap-1 sm:gap-1.5 w-[150px] sm:w-[162px] shrink-0">
            <div />
            <button
              type="button"
              {...bindHold('up')}
              aria-label="Aim Up"
              aria-pressed={held.up}
              className={`touch-zone h-12 rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform ${
                held.up
                  ? 'bg-amber-500 text-slate-950 border-amber-200 scale-95'
                  : 'bg-black/55 text-slate-100 border-white/25'
              }`}
            >
              <ChevronUp className="w-6 h-6" strokeWidth={3} />
              <span className="btn-label">AIM</span>
            </button>
            <div />

            <button
              type="button"
              {...bindHold('left')}
              aria-label="Move Left"
              aria-pressed={held.left}
              className={`touch-zone h-14 rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform ${
                held.left
                  ? 'bg-amber-500 text-slate-950 border-amber-200 scale-95'
                  : 'bg-black/55 text-slate-100 border-white/25'
              }`}
            >
              <ChevronLeft className="w-7 h-7" strokeWidth={3} />
              <span className="btn-label">MOVE</span>
            </button>

            <button
              type="button"
              {...bindHold('down')}
              aria-label="Duck and Hide in Cover"
              aria-pressed={held.down}
              className={`touch-zone h-14 rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform ${
                held.down
                  ? hud.hidden
                    ? 'bg-emerald-500 text-slate-950 border-emerald-200 scale-95'
                    : 'bg-sky-500 text-slate-950 border-sky-200 scale-95'
                  : 'bg-black/55 text-slate-100 border-white/25'
              }`}
            >
              <ChevronDown className="w-6 h-6" strokeWidth={3} />
              <span className="btn-label">
                {hud.inCover ? (hud.peeking ? 'PEEK' : 'COVER') : 'CROUCH'}
              </span>
            </button>

            <button
              type="button"
              {...bindHold('right')}
              aria-label="Move Right"
              aria-pressed={held.right}
              className={`touch-zone h-14 rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform ${
                held.right
                  ? 'bg-amber-500 text-slate-950 border-amber-200 scale-95'
                  : 'bg-black/55 text-slate-100 border-white/25'
              }`}
            >
              <ChevronRight className="w-7 h-7" strokeWidth={3} />
              <span className="btn-label">MOVE</span>
            </button>
          </div>

          {/* RIGHT THUMB: Tactical Utility Buttons (RELOAD / ZOOM / GUN / LOCK / SLOW) + FIRE & JUMP */}
          <div className="action-cluster pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2">
            <div className="utility-row flex items-center gap-1 sm:gap-1.5 flex-wrap justify-end">
              <button
                type="button"
                {...bindTap(onTouchReload)}
                aria-label={`Reload magazine, ${hud.mag} of ${hud.magMax} rounds loaded`}
                className={`btn-reload touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center leading-tight active:scale-95 shadow-[0_4px_12px_rgba(0,0,0,0.45)] ${
                  hud.reloading
                    ? 'bg-amber-900/75 text-amber-200 border-amber-300'
                    : lowMag
                    ? 'bg-rose-900/75 text-rose-100 border-rose-400 animate-pulse'
                    : 'bg-black/60 text-slate-100 border-white/25'
                }`}
              >
                {hud.reloading && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-amber-400/35 pointer-events-none"
                    style={{ height: `${Math.round(hud.reloadPct * 100)}%` }}
                  />
                )}
                <RotateCw className={`w-4 h-4 mb-0.5 ${hud.reloading ? 'animate-spin' : ''}`} />
                <span className="text-[8px] font-extrabold tracking-wider">RELOAD</span>
                <span className="text-[8px] font-bold font-mono-num">{hud.mag}/{hud.magMax}</span>
              </button>

              <button
                type="button"
                {...bindTap(onTouchToggleZoom)}
                aria-label="Toggle Recon Zoom"
                aria-pressed={hud.zoomOut}
                className={`utility-secondary touch-zone w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center leading-tight active:scale-95 shadow-[0_4px_12px_rgba(0,0,0,0.45)] ${
                  hud.zoomOut
                    ? 'bg-cyan-500/85 text-slate-950 border-cyan-200'
                    : 'bg-black/60 text-slate-100 border-white/25'
                }`}
              >
                <Eye className="w-3.5 h-3.5 mb-0.5" />
                <span className="text-[7px] font-bold tracking-wider">ZOOM</span>
              </button>

              <button
                type="button"
                {...bindTap(onCycleWeapon)}
                aria-label={`Switch weapon, current ${activeDef.shortName}`}
                className="btn-weapon touch-zone w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl bg-black/60 backdrop-blur-sm border border-white/25 text-slate-100 flex flex-col items-center justify-center leading-tight active:scale-95 active:border-amber-400 shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
              >
                <span className="text-[8px] font-extrabold tracking-wide">WEAPON ⇄</span>
                <span className="text-[8px] font-bold tracking-wide">{activeDef.shortName.slice(0, 4).toUpperCase()}</span>
                <span className="text-[8px] font-mono-num text-amber-300">
                  {ammoVal < 0 ? '∞' : ammoVal}
                </span>
              </button>

              <button
                type="button"
                {...bindTap(onLockTarget)}
                aria-label="Cycle Target Lock"
                aria-pressed={!!hud.lockedTargetName}
                className={`utility-secondary touch-zone w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center leading-tight active:scale-95 shadow-[0_4px_12px_rgba(0,0,0,0.45)] ${
                  hud.lockedTargetName
                    ? 'bg-amber-500/85 text-slate-950 border-amber-200'
                    : 'bg-black/60 text-slate-100 border-white/25'
                }`}
              >
                <Target className="w-3.5 h-3.5 mb-0.5" />
                <span className="text-[7px] font-bold tracking-wider truncate max-w-[38px]">
                  {hud.lockedTargetName ? hud.lockedTargetName.replace(/^!\s*/, '').slice(0, 6) : 'LOCK'}
                </span>
              </button>

              <button
                type="button"
                {...bindTap(onTouchEvade)}
                aria-label={`Combat evade roll, ${hud.evadeReadyPct}% ready`}
                className={`btn-roll touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95 ${
                  hud.evading
                    ? 'bg-cyan-400 text-slate-950 border-cyan-100'
                    : hud.evadeReadyPct >= 100
                    ? 'bg-emerald-950/75 text-emerald-200 border-emerald-400/55'
                    : 'bg-black/60 text-slate-400 border-white/15'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-emerald-400/20 pointer-events-none"
                  style={{ height: `${hud.evadeReadyPct}%` }}
                />
                <span className="relative z-10 font-display text-[9px]">ROLL</span>
                <span className="relative z-10 font-mono-num text-[7px] opacity-85">{hud.evadeReadyPct}%</span>
              </button>

              <button
                type="button"
                {...bindTap(onTouchDrone)}
                aria-label="Deploy Companion Drone"
                className={`utility-secondary touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95 ${
                  hud.droneT > 0
                    ? hud.droneRepairing
                      ? 'bg-emerald-500/85 text-slate-950 border-emerald-200'
                      : 'bg-sky-500/85 text-slate-950 border-sky-200'
                    : hud.droneCharge >= 100
                      ? 'bg-sky-950/80 text-sky-200 border-sky-400/65'
                      : 'bg-black/60 text-slate-400 border-white/15'
                }`}
              >
                {hud.droneT <= 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-sky-400/25 pointer-events-none"
                    style={{ height: `${hud.droneCharge}%` }}
                  />
                )}
                <span className="relative z-10 font-display text-[8px]">DRONE</span>
                <span className="relative z-10 font-mono-num text-[7px] opacity-90">
                  {hud.droneT > 0 ? `${Math.ceil(hud.droneT)}s` : `${hud.droneCharge}%`}
                </span>
              </button>

              <button
                type="button"
                {...bindTap(onTouchKick)}
                aria-label="Melee Kick and Parry"
                className={`utility-secondary touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95 ${
                  hud.kicking
                    ? 'bg-amber-400 text-slate-950 border-amber-100'
                    : (hud.kickReadyPct ?? 100) >= 100
                      ? 'bg-rose-950/75 text-rose-200 border-rose-400/55'
                      : 'bg-black/60 text-slate-400 border-white/15'
                }`}
              >
                <span className="relative z-10 font-display text-[9px]">KICK</span>
                <span className="relative z-10 font-mono-num text-[7px] opacity-85">PARRY</span>
              </button>

              <button
                type="button"
                {...bindTap(onThrowGadget)}
                aria-label={`Throw ${(hud.gadgetType || 'frag')} gadget, ${hud.gadgetCounts?.[hud.gadgetType || 'frag'] ?? 0} left`}
                className="btn-frag touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm bg-orange-950/75 text-orange-200 border-orange-400/55 flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95"
              >
                <Bomb className="w-4 h-4" />
                <span className="btn-label">{(hud.gadgetType || 'frag').toUpperCase()}</span>
                <span className="font-mono-num text-[7px] opacity-90">{hud.gadgetCounts?.[hud.gadgetType || 'frag'] ?? 0}</span>
              </button>

              <button
                type="button"
                {...bindTap(onToggleGrapple)}
                aria-label="Grapple Hook"
                aria-pressed={hud.grappling}
                className={`utility-secondary touch-zone relative overflow-hidden w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95 ${
                  hud.grappling
                    ? 'bg-sky-400 text-slate-950 border-sky-100'
                    : (hud.grappleReadyPct ?? 100) >= 100
                      ? 'bg-sky-950/75 text-sky-200 border-sky-400/55'
                      : 'bg-black/60 text-slate-400 border-white/15'
                }`}
              >
                <span className="font-display text-[7px]">GRAPPLE</span>
                <span className="font-mono-num text-[7px] opacity-85">{hud.grappleReadyPct ?? 100}%</span>
              </button>

              {(hud.nearTurret || hud.mountedTurret) && (
                <button
                  type="button"
                  {...bindTap(onToggleMountTurret)}
                  aria-label={hud.mountedTurret ? 'Exit Turret' : 'Mount Turret'}
                  className="touch-zone w-12 h-11 sm:h-12 rounded-xl border border-amber-300 bg-amber-500 text-slate-950 flex flex-col items-center justify-center text-[8px] font-display shadow-[0_4px_12px_rgba(0,0,0,0.45)] active:scale-95"
                >
                  {hud.mountedTurret ? 'EXIT' : 'MOUNT'}
                </button>
              )}

              <button
                type="button"
                {...bindHold('focus')}
                aria-label="Hold Focus slow motion"
                aria-pressed={held.focus || hud.focusActive}
                className={`utility-secondary touch-zone w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl border backdrop-blur-sm flex flex-col items-center justify-center text-[8px] font-bold tracking-wide shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform ${
                  held.focus || hud.focusActive
                    ? 'bg-sky-500/85 text-slate-950 border-sky-200 scale-95'
                    : 'bg-sky-950/65 text-sky-200 border-sky-400/45'
                }`}
              >
                SLOW-MO
              </button>
            </div>

            {/* Primary row: Crisp Tactile FIRE Button & JUMP / DROP Button */}
            <div className="primary-actions flex items-end gap-2 sm:gap-2.5">
              <button
                type="button"
                {...bindHold('shoot')}
                aria-label="Fire Weapon"
                aria-pressed={held.shoot}
                className={`fire-btn touch-zone w-[80px] h-[80px] sm:w-[84px] sm:h-[84px] rounded-2xl border backdrop-blur-sm flex flex-col items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-transform ${
                  held.shoot
                    ? 'scale-95 translate-y-0.5 bg-amber-500 text-slate-950 border-amber-200'
                    : 'bg-amber-600/85 text-white border-amber-300/60'
                }`}
              >
                <Crosshair className="w-9 h-9" strokeWidth={2.4} />
                <span className="btn-label fire-label">SHOOT</span>
              </button>

              <button
                type="button"
                {...bindHold('down')}
                aria-label="Crouch and hide in cover"
                aria-pressed={held.down}
                className={`crouch-btn touch-zone ${held.down ? 'is-held' : ''}`}
              >
                <PersonStanding className="w-6 h-6" />
                <span className="btn-label">{hud.inCover ? (hud.peeking ? 'PEEK' : 'COVER') : 'CROUCH'}</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic/expired pointer */ }
                  jumpPointers.current.add(e.pointerId);
                  pressJump();
                }}
                onPointerUp={(e) => releaseJump(e.pointerId)}
                onPointerCancel={(e) => releaseJump(e.pointerId)}
                onLostPointerCapture={(e) => releaseJump(e.pointerId)}
                onKeyDown={(e) => {
                  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                    e.preventDefault();
                    jumpPointers.current.add(-1);
                    pressJump();
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    releaseJump(-1);
                  }
                }}
                onBlur={() => releaseJump(-1)}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={held.down ? 'Drop through ledge' : 'Jump'}
                aria-pressed={jumpHeld}
                className={`jump-btn touch-zone w-[80px] h-[80px] sm:w-[84px] sm:h-[84px] rounded-2xl border backdrop-blur-sm text-white flex flex-col items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-transform ${
                  jumpHeld
                    ? 'scale-95 translate-y-0.5 bg-red-800/90 border-red-300'
                    : 'bg-red-700/85 border-red-300/50'
                }`}
              >
                <ChevronsUp className="w-7 h-7" strokeWidth={2.6} />
                <span className="btn-label">{held.down ? 'DROP' : 'JUMP'}</span>
                {held.down && (
                  <span className="text-[9px] font-extrabold opacity-90 leading-none">▼</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick 1 of 3 Mid-Run Field Perks Overlay */}
      {hud.perkChoices && hud.perkChoices.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-4 pointer-events-auto">
          <div className="w-full max-w-2xl">
            <div className="text-center mb-5">
              <div className="text-xs font-extrabold tracking-[0.22em] text-amber-300 uppercase">
                Field Upgrade Available
              </div>
              <h2 className="font-display text-2xl sm:text-3xl text-white mt-1">
                Choose One Tactical Perk
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hud.perkChoices.map((perk, idx) => (
                <button
                  key={perk.id}
                  type="button"
                  onClick={() => onChooseFieldPerk(perk.id)}
                  className="group text-left p-4 bg-slate-900/95 hover:bg-slate-800/95 border border-white/15 hover:border-white/50 rounded-xl transition-all flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  style={{ borderTopWidth: 4, borderTopColor: perk.accent }}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                      <span className="font-bold tracking-wider" style={{ color: perk.accent }}>
                        {perk.short}
                      </span>
                      <span>[{idx + 1}]</span>
                    </div>
                    <div className="font-display text-lg text-white mt-1.5 group-hover:translate-x-0.5 transition-transform">
                      {perk.title}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                      {perk.desc}
                    </p>
                  </div>
                  <div
                    className="text-[11px] font-extrabold tracking-wider uppercase"
                    style={{ color: perk.accent }}
                  >
                    Equip Perk →
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
