import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { TitleScreen } from './components/TitleScreen';
import { audio } from './game/audio';
import { GameEngine } from './game/engine';

const LevelBuilder = lazy(() =>
  import('./components/LevelBuilder').then((m) => ({ default: m.LevelBuilder }))
);
const ArmoryModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.ArmoryModal }))
);
const EndModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.EndModal }))
);
const LevelSelectModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.LevelSelectModal }))
);
const PauseModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.PauseModal }))
);
const StoryModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.StoryModal }))
);
const BountiesModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.BountiesModal }))
);
const SettingsModal = lazy(() =>
  import('./components/Overlays').then((m) => ({ default: m.SettingsModal }))
);
import { claimDailyMission, claimDailySweep } from './game/bounties';
import { TOTAL_LEVELS, createStarterCustomLevel } from './game/levels';
import { purchasePerk } from './game/perks';
import { deleteCustomLevel, loadSave, upsertCustomLevel } from './game/storage';
import type {
  CustomLevelJSON,
  GraphicsSettings,
  HudSnapshot,
  PerkId,
  SaveData,
  WeaponId,
  WeaponSkinId,
} from './game/types';
import { useMobileState } from './game/useMobileState';
import { SKINS, WEAPON_SKINS } from './game/weapons';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [customDraft, setCustomDraft] = useState<CustomLevelJSON>(() => createStarterCustomLevel());
  const [dismissRotate, setDismissRotate] = useState(false);
  const [showStoryModal, setShowStoryModal] = useState(false);
  const [showBountiesModal, setShowBountiesModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [armoryTab, setArmoryTab] = useState<'suits' | 'weapons' | 'mastery'>('suits');
  const { isTouch, isPortrait } = useMobileState();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(
      canvas,
      (snap) => setHud(snap),
      (nextSave) => setSave(nextSave)
    );
    engineRef.current = engine;
    setSave(engine.getSave());

    return () => {
      engine.destroy();
      engineRef.current = null;
      audio.dispose();
    };
  }, []);

  const handlePlayCampaign = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const target = Math.min(TOTAL_LEVELS, eng.getSave().unlocked || 1);
    eng.startCampaignLevel(target);
  }, []);

  const handlePlaySurvival = useCallback(() => {
    engineRef.current?.startSurvivalMode();
  }, []);

  const handleSelectCampaign = useCallback((levelId: number) => {
    engineRef.current?.startCampaignLevel(levelId);
  }, []);

  const handlePlayCustomFromSelect = useCallback((lvl: CustomLevelJSON) => {
    setCustomDraft(lvl);
    engineRef.current?.startCustomLevel(lvl, false);
  }, []);

  const handlePlaytestCustom = useCallback((lvl: CustomLevelJSON) => {
    setCustomDraft(lvl);
    engineRef.current?.startCustomLevel(lvl, true);
  }, []);

  const handleSaveCustomLevel = useCallback((lvl: CustomLevelJSON) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = upsertCustomLevel(eng.getSave(), lvl);
    eng.setSave(next);
  }, []);

  const handleDeleteCustomLevel = useCallback((id: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = deleteCustomLevel(eng.getSave(), id);
    eng.setSave(next);
  }, []);

  const handleBuyOrEquipSkin = useCallback((skinId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const skin = SKINS.find((s) => s.id === skinId);
    if (!skin) return;
    const cur = eng.getSave();
    const owned = !!cur.skins[skinId];
    if (owned) {
      eng.setSave({ ...cur, skin: skinId });
      return;
    }
    if (cur.coins < skin.cost) return;
    eng.setSave({
      ...cur,
      coins: cur.coins - skin.cost,
      skins: { ...cur.skins, [skinId]: true },
      skin: skinId,
    });
  }, []);

  const handleBuyOrEquipWeaponSkin = useCallback((weaponSkinId: WeaponSkinId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const wsk = WEAPON_SKINS.find((s) => s.id === weaponSkinId);
    if (!wsk) return;
    const cur = eng.getSave();
    const owned = !!cur.weaponSkins?.[weaponSkinId] || weaponSkinId === 'standard';
    if (owned) {
      audio.unlock();
      audio.checkpoint();
      eng.setSave({ ...cur, weaponSkin: weaponSkinId });
      return;
    }
    if (cur.coins < wsk.cost) return;
    audio.unlock();
    audio.victory();
    eng.setSave({
      ...cur,
      coins: cur.coins - wsk.cost,
      weaponSkins: { ...cur.weaponSkins, [weaponSkinId]: true },
      weaponSkin: weaponSkinId,
    });
  }, []);

  const handleClaimBounty = useCallback((missionId: string): string | null => {
    const eng = engineRef.current;
    if (!eng) return null;
    const res = claimDailyMission(eng.getSave(), missionId);
    if (!res) return null;
    audio.unlock();
    audio.victory();
    eng.setSave(res.nextSave);
    if (res.unlockedSkin) {
      return `Claimed +${res.coinsGranted} CR · Unlocked & Equipped ${res.unlockedSkin.name}!`;
    }
    return res.duplicateBonusCoins > 0
      ? `Claimed +${res.coinsGranted} CR (includes +${res.duplicateBonusCoins} CR salvage)!`
      : `Claimed +${res.coinsGranted} Credits!`;
  }, []);

  const handleClaimSweep = useCallback((): string | null => {
    const eng = engineRef.current;
    if (!eng) return null;
    const res = claimDailySweep(eng.getSave());
    if (!res) return null;
    audio.unlock();
    audio.victory();
    eng.setSave(res.nextSave);
    if (res.unlockedSkin) {
      return `Grand Sweep Complete! +${res.coinsGranted} CR · Unlocked ${res.unlockedSkin.name}!`;
    }
    return `Grand Sweep Complete! +${res.coinsGranted} Credits!`;
  }, []);

  const handleUnlockPerk = useCallback((perkId: PerkId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = purchasePerk(eng.getSave(), perkId);
    if (!next) return;
    audio.unlock();
    audio.victory();
    eng.setSave(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleToggleMusic = useCallback(() => {
    engineRef.current?.toggleMusic();
  }, []);

  const handleUpdateGraphics = useCallback((patch: Partial<GraphicsSettings>) => {
    engineRef.current?.updateGraphics(patch);
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartLevel();
  }, []);

  const handleNextOrReplay = useCallback(() => {
    if (!hud) return;
    if (hud.mode === 'VICTORY' && !hud.isCustom && !hud.isLastLevel) {
      engineRef.current?.nextLevel();
    } else {
      engineRef.current?.restartLevel();
    }
  }, [hud]);

  const handleSelectWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.switchWeapon(id);
  }, []);

  const handleCycleWeapon = useCallback(() => {
    engineRef.current?.cycleWeapon(1);
  }, []);

  const handleTouchInput = useCallback(
    (key: 'left' | 'right' | 'up' | 'down' | 'shoot' | 'focus', active: boolean) => {
      engineRef.current?.setTouchInput(key, active);
    },
    []
  );

  const handleTouchJumpDown = useCallback(() => {
    engineRef.current?.touchJumpDown();
  }, []);

  const handleTouchJumpUp = useCallback(() => {
    engineRef.current?.touchJumpUp();
  }, []);

  const handleTouchReload = useCallback(() => {
    engineRef.current?.touchReload();
  }, []);

  const handleTouchEvade = useCallback(() => {
    engineRef.current?.touchEvade();
  }, []);

  const handleTouchDrone = useCallback(() => {
    engineRef.current?.touchDrone();
  }, []);

  const handleTouchKick = useCallback(() => {
    engineRef.current?.touchKick();
  }, []);

  const handleCycleSpecialAmmo = useCallback(() => {
    engineRef.current?.cycleSpecialAmmo();
  }, []);

  const handleThrowGadget = useCallback(() => {
    engineRef.current?.throwGadget();
  }, []);

  const handleCycleGadget = useCallback(() => {
    engineRef.current?.cycleGadget();
  }, []);

  const handleToggleGrapple = useCallback(() => {
    engineRef.current?.toggleGrapple();
  }, []);

  const handleToggleMountTurret = useCallback(() => {
    engineRef.current?.toggleMountTurret();
  }, []);

  const handleChooseFieldPerk = useCallback((id: import('./game/types').FieldPerkId) => {
    engineRef.current?.chooseFieldPerk(id);
  }, []);

  const handleTouchToggleZoom = useCallback(() => {
    engineRef.current?.touchToggleZoom();
  }, []);

  const handleLockTarget = useCallback(() => {
    engineRef.current?.cycleTargetLock();
  }, []);

  const handleOpenMode = useCallback((mode: 'TITLE' | 'LEVEL_SELECT' | 'ARMORY' | 'BUILDER') => {
    engineRef.current?.setMode(mode);
  }, []);

  const mode = hud?.mode ?? 'TITLE';
  const isTestingCustom = engineRef.current?.isTestingCustom() ?? false;
  const showRotatePrompt = isTouch && isPortrait && !dismissRotate && mode !== 'BUILDER';

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0d1218] select-none">
      {/* Isolated live 2D game canvas */}
      <canvas
        ref={canvasRef}
        className={`fixed inset-0 block w-full h-full ${
          mode === 'PLAYING' && !isTouch ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {mode === 'TITLE' && !showStoryModal && !showBountiesModal && !showSettingsModal && (
        <TitleScreen
          save={save}
          isTouch={isTouch}
          onPlay={handlePlayCampaign}
          onPlaySurvival={handlePlaySurvival}
          onOpenLevels={() => handleOpenMode('LEVEL_SELECT')}
          onOpenStory={() => setShowStoryModal(true)}
          onOpenBounties={() => setShowBountiesModal(true)}
          onOpenMastery={() => {
            setArmoryTab('mastery');
            handleOpenMode('ARMORY');
          }}
          onOpenBuilder={() => handleOpenMode('BUILDER')}
          onOpenArmory={() => {
            setArmoryTab('suits');
            handleOpenMode('ARMORY');
          }}
          onOpenSettings={() => setShowSettingsModal(true)}
          onToggleMute={handleToggleMute}
        />
      )}

      <Suspense fallback={null}>
        {mode === 'TITLE' && showStoryModal && (
          <StoryModal
            save={save}
            onSelectCampaign={(id) => {
              setShowStoryModal(false);
              handleSelectCampaign(id);
            }}
            onClose={() => setShowStoryModal(false)}
          />
        )}

        {mode === 'TITLE' && showBountiesModal && (
          <BountiesModal
            save={save}
            onClaimMission={handleClaimBounty}
            onClaimSweep={handleClaimSweep}
            onDeploy={() => {
              setShowBountiesModal(false);
              handlePlayCampaign();
            }}
            onClose={() => setShowBountiesModal(false)}
          />
        )}

        {mode === 'TITLE' && showSettingsModal && (
          <SettingsModal
            save={save}
            onToggleMute={handleToggleMute}
            onToggleMusic={handleToggleMusic}
            onUpdateGraphics={handleUpdateGraphics}
            onClose={() => setShowSettingsModal(false)}
          />
        )}

        {hud &&
          (mode === 'PLAYING' ||
            mode === 'PAUSED' ||
            mode === 'VICTORY' ||
            mode === 'GAME_OVER') && (
            <GameHud
              hud={hud}
              isTouch={isTouch}
              onToggleMute={handleToggleMute}
              onPause={handlePause}
              onSelectWeapon={handleSelectWeapon}
              onCycleWeapon={handleCycleWeapon}
              onTouchInput={handleTouchInput}
              onTouchJumpDown={handleTouchJumpDown}
              onTouchJumpUp={handleTouchJumpUp}
              onTouchReload={handleTouchReload}
              onTouchEvade={handleTouchEvade}
              onTouchDrone={handleTouchDrone}
              onTouchKick={handleTouchKick}
              onCycleSpecialAmmo={handleCycleSpecialAmmo}
              onThrowGadget={handleThrowGadget}
              onCycleGadget={handleCycleGadget}
              onToggleGrapple={handleToggleGrapple}
              onToggleMountTurret={handleToggleMountTurret}
              onChooseFieldPerk={handleChooseFieldPerk}
              onTouchToggleZoom={handleTouchToggleZoom}
              onLockTarget={handleLockTarget}
              onDismissStory={() => engineRef.current?.dismissStory()}
            />
          )}

        {hud && mode === 'PAUSED' && (
          <PauseModal
            hud={hud}
            isTestingCustom={isTestingCustom}
            onResume={handleResume}
            onRestart={handleRestart}
            onMenu={() => handleOpenMode('TITLE')}
            onReturnToBuilder={() => handleOpenMode('BUILDER')}
            onToggleMute={handleToggleMute}
            onToggleMusic={handleToggleMusic}
            onUpdateGraphics={handleUpdateGraphics}
          />
        )}

        {hud && (mode === 'VICTORY' || mode === 'GAME_OVER') && (
          <EndModal
            hud={hud}
            isVictory={mode === 'VICTORY'}
            isTestingCustom={isTestingCustom}
            onPrimary={handleNextOrReplay}
            onRestart={handleRestart}
            onReturnToBuilder={() => handleOpenMode('BUILDER')}
            onLevels={() => handleOpenMode('LEVEL_SELECT')}
            onMenu={() => handleOpenMode('TITLE')}
          />
        )}

        {mode === 'LEVEL_SELECT' && (
          <LevelSelectModal
            save={save}
            onSelectCampaign={handleSelectCampaign}
            onPlayCustom={handlePlayCustomFromSelect}
            onOpenBuilder={() => handleOpenMode('BUILDER')}
            onClose={() => handleOpenMode('TITLE')}
          />
        )}

        {mode === 'ARMORY' && (
          <ArmoryModal
            save={save}
            initialTab={armoryTab}
            onBuyOrEquip={handleBuyOrEquipSkin}
            onBuyOrEquipWeaponSkin={handleBuyOrEquipWeaponSkin}
            onUnlockPerk={handleUnlockPerk}
            onImportSave={(next) => engineRef.current?.setSave(next)}
            onClose={() => handleOpenMode('TITLE')}
          />
        )}

        {mode === 'BUILDER' && (
          <LevelBuilder
            initialLevel={customDraft}
            savedLevels={save.customLevels}
            onChangeDraft={setCustomDraft}
            onSaveLevel={handleSaveCustomLevel}
            onDeleteLevel={handleDeleteCustomLevel}
            onPlaytest={handlePlaytestCustom}
            onExit={() => handleOpenMode('TITLE')}
          />
        )}
      </Suspense>

      {showRotatePrompt && (
        <div className="fixed inset-x-3 bottom-3 z-50 pointer-events-auto flex justify-center">
          <div className="game-panel rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm w-full shadow-2xl">
            <div className="w-10 h-10 rounded-xl bg-amber-600/25 border border-amber-400/45 text-amber-300 flex items-center justify-center shrink-0">
              <RotateCw className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="font-display text-sm text-slate-100 leading-tight">
                Rotate for best view
              </div>
              <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                Landscape gives full run-and-gun sightlines.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissRotate(true)}
              className="game-btn-secondary px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
