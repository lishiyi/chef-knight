import { useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import { DebugPanel } from '@/debug/DebugPanel';
import { createDebugActions } from '@/debug/debugActions';
import { GameEngine, type ReadonlyGameSnapshot } from '@/game/core';
import { CookingModal } from '@/ui/CookingModal';
import { HUD } from '@/ui/HUD';
import { InventoryBar } from '@/ui/InventoryBar';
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
  const [cookingOpen, setCookingOpen] = useState(false);
  const [skillTreeOpen, setSkillTreeOpen] = useState(false);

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

  // Global debug hotkey: F1 or Backquote (`)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F1' || event.code === 'Backquote') {
        event.preventDefault();
        setDebugOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-stone-950 select-none">
      {/* Canvas 2D viewport container */}
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="max-h-full max-w-full rounded-lg shadow-2xl"
        style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
      />

      {/* Top HUD */}
      <HUD
        snapshot={snapshot}
        debugOpen={debugOpen}
        onGoToScene={(scene) => engine.goToScene(scene)}
        onToggleDebug={() => setDebugOpen((prev) => !prev)}
      />

      {/* Centered scene modal overlays */}
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
        {snapshot.scene === 'title' && (
          <TitleScreen
            snapshot={snapshot}
            onEnterKitchen={() => engine.goToScene('kitchen')}
          />
        )}
        {snapshot.scene === 'result' && (
          <ResultScreen
            snapshot={snapshot}
            onReturnToKitchen={() => engine.goToScene('kitchen')}
          />
        )}
      </div>

      {/* Bottom inventory bar & auxiliary modals */}
      <InventoryBar snapshot={snapshot} />
      <CookingModal
        open={cookingOpen}
        snapshot={snapshot}
        onClose={() => setCookingOpen(false)}
      />
      <SkillTreeModal
        open={skillTreeOpen}
        snapshot={snapshot}
        onClose={() => setSkillTreeOpen(false)}
      />

      {/* Collapsible Developer Debug Panel (F1 / `) */}
      <DebugPanel
        open={debugOpen}
        onClose={() => setDebugOpen(false)}
        snapshot={snapshot}
        actions={debugActions}
      />
    </main>
  );
}
