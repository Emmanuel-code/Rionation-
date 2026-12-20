import { useEffect, useState } from 'react';
import { Flame, Hammer, Map, Play, Radio, Settings, Shield, Sparkles, Target, Volume2, VolumeX, Zap } from 'lucide-react';
import { countClaimableBounties, generateDailyMissions } from '../game/bounties';
import { PERKS } from '../game/perks';
import type { SaveData } from '../game/types';
import { TOTAL_LEVELS } from '../game/levels';
import { SKINS, getWeaponSkin } from '../game/weapons';

import TITLE_KEYART_SRC from '../assets/images/operation_iron_horizon_keyart_1797790262796.jpg';

interface TitleScreenProps {
  save: SaveData;
  isTouch: boolean;
  onPlay: () => void;
  onPlaySurvival: () => void;
  onOpenLevels: () => void;
  onOpenStory: () => void;
  onOpenBounties: () => void;
  onOpenMastery: () => void;
  onOpenBuilder: () => void;
  onOpenArmory: () => void;
  onOpenStore: () => void;
  onOpenAbout: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  save,
  isTouch,
  onPlay,
  onPlaySurvival,
  onOpenLevels,
  onOpenStory,
  onOpenBounties,
  onOpenMastery,
  onOpenBuilder,
  onOpenArmory,
  onOpenStore,
  onOpenAbout,
  onOpenSettings,
  onToggleMute,
}: TitleScreenProps) {
  const [keyArtOk, setKeyArtOk] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPlay]);

  const completed = Object.keys(save.stars).length;
  const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  const readyBounties = countClaimableBounties(save);
  const equippedSuit = SKINS.find((s) => s.id === save.skin) || SKINS[0];
  const equippedWeaponSkin = getWeaponSkin(save.weaponSkin);
  const perksUnlocked = PERKS.filter((p) => !!save.perks?.[p.id]).length;
  const dailyDefs = generateDailyMissions(save.daily?.dateKey);
  const dailyCompleted = dailyDefs.filter((def) => {
    const prog = save.daily?.missions?.find((m) => m.id === def.id);
    return !!prog && prog.current >= def.target;
  }).length;

  return (
    <div className="title-screen fixed inset-0 z-20 flex flex-col items-center justify-between safe-hud px-4 sm:px-6 py-3 sm:py-6 pointer-events-none overflow-y-auto">
      {/* Atmospheric blended key-art vignette layer over the live frontier canvas */}
      {keyArtOk && (
        <img
          src={TITLE_KEYART_SRC}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setKeyArtOk(false)}
          className="fixed inset-0 w-full h-full object-cover opacity-28 mix-blend-screen pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#070b10]/72 via-[#0b1118]/32 to-[#070b10]/88"
      />

      {/* Top clean unboxed campaign telemetry + audio toggle */}
      <div className="relative z-10 w-full max-w-6xl flex items-center justify-between gap-4 pointer-events-auto shrink-0">
        <div className="text-xs sm:text-sm font-semibold tracking-wide font-mono-num text-slate-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          <span>{completed}/{TOTAL_LEVELS} Sectors</span>
          <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
          <span>{totalStars} Stars</span>
          {save.bestSurvivalWave > 0 && (
            <>
              <span className="hidden sm:inline mx-2 text-slate-500" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-rose-300">Wave {save.bestSurvivalWave}</span>
            </>
          )}
          <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
          <span className="text-amber-300">{save.coins} Credits</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="game-btn-secondary w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={save.muted ? 'Unmute audio' : 'Mute audio'}
            className="game-btn-secondary w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
          >
            {save.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Center metallic tactical title lockup over live rain-swept frontier */}
      <div className="relative z-10 flex flex-col items-center text-center pointer-events-auto my-auto py-2">
        <svg
          viewBox="0 0 640 148"
          className="w-[min(560px,88vw)] max-h-[24dvh] sm:max-h-none h-auto drop-shadow-[0_14px_32px_rgba(0,0,0,0.85)]"
          role="img"
          aria-label="RIONATION: Trigger Frontier"
        >
          <defs>
            <linearGradient id="steelText" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="46%" stopColor="#cbd5e1" />
              <stop offset="52%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
            <linearGradient id="amberRule" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(217,119,6,0)" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="rgba(217,119,6,0)" />
            </linearGradient>
          </defs>

          {/* Optical crosshair crest */}
          <line x1="242" y1="20" x2="304" y2="20" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
          <line x1="336" y1="20" x2="398" y2="20" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
          <circle cx="320" cy="20" r="5.5" fill="none" stroke="#f59e0b" strokeWidth="1.8" />
          <circle cx="320" cy="20" r="1.6" fill="#f8fafc" />

          {/* Brushed steel main wordmark */}
          <text
            x="320"
            y="94"
            textAnchor="middle"
            fontFamily="'Archivo Black', system-ui, sans-serif"
            fontSize="78"
            letterSpacing="2"
            fill="url(#steelText)"
            stroke="rgba(8,12,16,0.9)"
            strokeWidth="6.5"
            paintOrder="stroke fill"
          >
            RIONATION
          </text>

          {/* Hairline amber rule + sub-title */}
          <rect x="108" y="108" width="424" height="2" fill="url(#amberRule)" />
          <text
            x="320"
            y="134"
            textAnchor="middle"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="700"
            fontSize="18"
            letterSpacing="9"
            fill="#f1f5f9"
          >
            TRIGGER FRONTIER
          </text>
        </svg>

        <p className="mt-2 sm:mt-3 max-w-lg text-xs sm:text-sm text-slate-200/90 leading-snug text-balance drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
          Operation Iron Horizon — Breach the Syndicate frontier and stop the Singularity Warhead.
        </p>

        {/* Unboxed Operator Loadout Strip */}
        <div className="title-loadout mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-medium text-slate-300/95 font-mono-num drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-1.5 rounded-[1px] border border-white/30"
              style={{ backgroundColor: equippedSuit.trim }}
              aria-hidden="true"
            />
            <span>{equippedSuit.name}</span>
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-1.5 rounded-[1px] border border-white/30"
              style={{ backgroundColor: equippedWeaponSkin.accentColor }}
              aria-hidden="true"
            />
            <span>{equippedWeaponSkin.name}</span>
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="text-sky-300">Mastery {perksUnlocked}/{PERKS.length}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className={readyBounties > 0 ? 'text-amber-300' : 'text-emerald-300'}>
            Bounties {dailyCompleted}/{dailyDefs.length}
          </span>
        </div>

        <div className="mt-4 sm:mt-5 flex flex-col items-center gap-3 w-full max-w-xl">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={onPlay}
              className="game-btn-primary w-full sm:w-72 min-h-[56px] px-7 py-4 rounded-xl text-base sm:text-lg font-display tracking-wider flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-5 h-5 fill-current" />
              {completed > 0 ? `Continue · Stage ${Math.min(TOTAL_LEVELS, save.unlocked)}` : 'Play Campaign'}
            </button>
            <button
              type="button"
              onClick={onPlaySurvival}
              className="game-btn-secondary w-full sm:w-52 min-h-[52px] px-5 py-3.5 rounded-xl text-sm sm:text-base font-display tracking-wider flex items-center justify-center gap-2 whitespace-nowrap shrink-0 border-rose-400/50 hover:border-rose-300 text-rose-100"
            >
              <Flame className="w-5 h-5 text-rose-400 shrink-0" />
              Endless Survival
            </button>
          </div>

          <div className={`hub-actions flex flex-wrap items-center justify-center gap-2 ${moreOpen ? 'hub-more-open' : ''}`}>
            <button
              type="button"
              onClick={onOpenLevels}
              className="game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Map className="w-4 h-4 opacity-80" />
              Sectors
            </button>
            <button
              type="button"
              onClick={onOpenStory}
              className="hub-extra game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Radio className="w-4 h-4 text-amber-400" />
              Briefing
            </button>
            <button
              type="button"
              onClick={onOpenBounties}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                readyBounties > 0 ? 'game-btn-gold' : 'game-btn-secondary'
              }`}
            >
              <Target className={`w-4 h-4 ${readyBounties > 0 ? 'opacity-95' : 'text-emerald-400'}`} />
              {readyBounties > 0 ? `Bounties (${readyBounties})` : 'Bounties'}
            </button>
            <button
              type="button"
              onClick={onOpenMastery}
              className="hub-extra game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Zap className="w-4 h-4 text-sky-400" />
              Mastery
            </button>
            <button
              type="button"
              onClick={onOpenBuilder}
              className="hub-extra game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Hammer className="w-4 h-4 opacity-90" />
              Builder
            </button>
            <button
              type="button"
              onClick={onOpenArmory}
              className="game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Shield className="w-4 h-4 opacity-80" />
              Armory
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {moreOpen ? 'Less' : 'More'}
            </button>
            <button
              type="button"
              onClick={onOpenStore}
              className="hub-extra game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              Store
            </button>
            <button
              type="button"
              onClick={onOpenAbout}
              className="hub-extra game-btn-secondary min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span className="font-bold text-amber-400">EF/BS</span>
              Creators
            </button>
          </div>
        </div>
      </div>

      {/* Quiet bottom control guidance */}
      <div className="title-guidance relative z-10 px-4 py-1.5 text-slate-300/90 text-[11px] sm:text-xs font-medium tracking-wide text-center shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        {isTouch
          ? 'D-Pad + Roll · Lock Target · Tap Enemy or Drag to Aim · Fire / Jump · Active Reload · Recon'
          : 'A/D Move · Space Jump · Shift Roll · Mouse or W/S Aim · Tab Lock · S Cover · R Active Reload · Z Recon · C Focus'}
      </div>
    </div>
  );
}
