import { useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import { DebugPanel } from '@/debug/DebugPanel';
import { createDebugActions } from '@/debug/debugActions';
import { GameEngine, type ReadonlyGameSnapshot } from '@/game/core';
import { AchievementsModal } from '@/ui/AchievementsModal';
import { BiomeSelectModal } from '@/ui/BiomeSelectModal';
import { CookingModal } from '@/ui/CookingModal';
import { EndingModal } from '@/ui/EndingModal';
import { HUD } from '@/ui/HUD';
import { IntroComicModal } from '@/ui/IntroComicModal';
import { InventoryBar } from '@/ui/InventoryBar';
import { QuestPanel } from '@/ui/QuestPanel';
import { ResultScreen } from '@/ui/ResultScreen';
import { SkillTreeModal } from '@/ui/SkillTreeModal';
import { TitleScreen } from '@/ui/TitleScreen';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useMemo(() => new GameEngine(), []);
  const debugActions = useMemo(() => createDebugActions(engine), [engine]);

  const [snapshot, setSnapshot] = useState<ReadonlyGameSnapshot>(() =>
    engine.getSnapshot(),
  );
  const [debugOpen, setDebugOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = engine.subscribeSnapshot(setSnapshot);
    const canvas = canvasRef.current;
    if (canvas) {
      engine.attachCanvas(canvas);
    }
    engine.start();

    return () => {
      unsubscribe();
      engine.stop();
      engine.detachCanvas();
    };
  }, [engine]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F1' || event.code === 'Backquote') {
        event.preventDefault();
        setDebugOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        engine.openModal('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [engine]);

  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-stone-950 select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="max-h-full max-w-full cursor-crosshair rounded-lg shadow-2xl"
        style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
      />

      <HUD
        snapshot={snapshot}
        debugOpen={debugOpen}
        onGoToScene={(scene) => engine.goToScene(scene)}
        onOpenQuests={() => engine.openModal('quests')}
        onOpenSkillTree={() => engine.openModal('skill_tree')}
        onOpenBiomes={() => engine.openModal('biomes')}
        onOpenCooking={() => engine.openModal('cooking')}
        onOpenAchievements={() => engine.openModal('achievements')}
        onSetControlMode={(mode) => engine.setControlMode(mode)}
        onSetAutoAttack={(enabled) => engine.setAutoAttack(enabled)}
        onToggleMuted={() => engine.setMuted(!snapshot.muted)}
        onToggleBgm={() => engine.setBgmEnabled(!snapshot.bgmEnabled)}
        onToggleDebug={() => setDebugOpen((prev) => !prev)}
      />

      {snapshot.scene === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20">
          <TitleScreen
            snapshot={snapshot}
            onEnterKitchen={() => engine.startAdventureFromTitle()}
            onReplayIntro={() => {
              engine.goToScene('kitchen');
              engine.openModal('intro');
            }}
            onResetSave={() => engine.clearSave()}
          />
        </div>
      )}

      {snapshot.scene === 'result' && snapshot.activeModal !== 'ending' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-[#140b06]/60 p-4 backdrop-blur-xs">
          <ResultScreen
            snapshot={snapshot}
            onReturnToKitchen={() => engine.goToScene('kitchen')}
            onRetryDungeon={() => engine.goToScene('dungeon')}
          />
        </div>
      )}

      <InventoryBar snapshot={snapshot} />
      <IntroComicModal
        open={snapshot.activeModal === 'intro'}
        onContinue={() => engine.dismissIntroComic()}
      />
      <CookingModal
        open={snapshot.activeModal === 'cooking'}
        snapshot={snapshot}
        onSelectRecipe={(recipeId) => engine.selectRecipe(recipeId)}
        onClose={() => engine.openModal('none')}
      />
      <QuestPanel
        open={snapshot.activeModal === 'quests'}
        snapshot={snapshot}
        onClaimQuest={(questId) => engine.claimQuest(questId)}
        onClose={() => engine.openModal('none')}
      />
      <SkillTreeModal
        open={snapshot.activeModal === 'skill_tree'}
        snapshot={snapshot}
        onPurchaseSkill={(nodeId) => engine.purchaseSkill(nodeId)}
        onClose={() => engine.openModal('none')}
      />
      <BiomeSelectModal
        open={snapshot.activeModal === 'biomes'}
        snapshot={snapshot}
        onEnterBiome={(biomeId) => engine.enterBiomeDungeon(biomeId)}
        onClose={() => engine.openModal('none')}
      />
      <AchievementsModal
        open={snapshot.activeModal === 'achievements'}
        snapshot={snapshot}
        onClose={() => engine.openModal('none')}
      />
      <EndingModal
        open={snapshot.activeModal === 'ending'}
        onContinueEndless={() => {
          engine.openModal('none');
          engine.goToScene('kitchen');
        }}
      />

      <DebugPanel
        open={debugOpen}
        onClose={() => setDebugOpen(false)}
        snapshot={snapshot}
        actions={debugActions}
      />
    </main>
  );
}
