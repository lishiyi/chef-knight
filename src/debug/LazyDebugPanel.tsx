import { useMemo } from 'react';
import type { GameEngine, ReadonlyGameSnapshot } from '@/game/core';
import { GameEngineDebugAdapter } from '@/game/core/GameEngineDebugAdapter';
import { DebugPanel } from './DebugPanel';
import { createDebugActions } from './debugActions';

interface LazyDebugPanelProps {
  readonly engine: GameEngine;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * Lazy-mounted wrapper so neither DebugPanel nor debugActions is ever downloaded
 * or executed in production unless debug mode is explicitly enabled.
 */
export function LazyDebugPanel({ engine, snapshot, open, onClose }: LazyDebugPanelProps) {
  const actions = useMemo(() => {
    engine.attachDebugAdapter(GameEngineDebugAdapter);
    return createDebugActions(engine);
  }, [engine]);
  return <DebugPanel open={open} onClose={onClose} snapshot={snapshot} actions={actions} />;
}
