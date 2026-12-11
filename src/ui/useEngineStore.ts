import { useCallback, useRef, useSyncExternalStore } from 'react';
import type {
  ColdGameSnapshot,
  GameEngine,
  HotGameSnapshot,
  ReadonlyGameSnapshot,
  SnapshotChannel,
} from '@/game/core';

/**
 * Zero-allocation shallow equality check for plain selected slice objects.
 * Uses `Object.is` per field so NaN and -0/+0 behave identically to React.
 */
export function shallowObjectEqual<T extends Record<string, unknown>>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  let countA = 0;
  for (const key in a) {
    countA += 1;
    if (!Object.is(a[key], b[key])) {
      return false;
    }
  }
  let countB = 0;
  for (const _key in b) {
    countB += 1;
  }
  return countA === countB;
}

/**
 * Wraps a slice selector returning a small plain object so repeated calls for the same
 * snapshot or shallow-equal selected fields ALWAYS return the exact same cached reference.
 * Prevents React 19 `useSyncExternalStore` tearing warnings and infinite re-render loops.
 */
export function createStableShallowSelector<S, T extends Record<string, unknown>>(
  selector: (source: S) => T,
): (source: S) => T {
  let prevSource: S | null = null;
  let hasPrev = false;
  let prevResult: T | null = null;

  return (source: S): T => {
    if (hasPrev && prevSource === source && prevResult !== null) {
      return prevResult;
    }
    const next = selector(source);
    if (prevResult !== null && shallowObjectEqual(prevResult, next)) {
      prevSource = source;
      hasPrev = true;
      return prevResult;
    }
    prevSource = source;
    hasPrev = true;
    prevResult = next;
    return next;
  };
}

/**
 * Subscribes to a primitive or already-cached immutable sub-reference on the engine snapshot.
 * `selector` MUST return a primitive or a direct cached sub-object from the snapshot (never a fresh object literal).
 */
export function useEngineSlice<T>(
  engine: GameEngine,
  selector: (snapshot: ReadonlyGameSnapshot) => T,
  channel: SnapshotChannel = 'any',
): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore(channel, onStoreChange),
    [engine, channel],
  );
  const getSnapshot = useCallback(
    () => selector(engine.getPublishedSnapshot()),
    [engine, selector],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes specifically to the high-frequency HotGameSnapshot channel. */
export function useEngineHotSlice<T>(engine: GameEngine, selector: (hot: HotGameSnapshot) => T): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('hot', onStoreChange),
    [engine],
  );
  const getSnapshot = useCallback(() => selector(engine.getHotSnapshot()), [engine, selector]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes specifically to the low-frequency ColdGameSnapshot channel (never wakes on 20Hz dungeon ticks). */
export function useEngineColdSlice<T>(
  engine: GameEngine,
  selector: (cold: ColdGameSnapshot) => T,
): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('cold', onStoreChange),
    [engine],
  );
  const getSnapshot = useCallback(() => selector(engine.getColdSnapshot()), [engine, selector]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Subscribes to a plain object of selected fields from the full snapshot with React 19-safe
 * shallow-equality caching so `getSnapshot()` always returns a stable object reference
 * whenever no selected field changed.
 */
export function useEngineShallowSlice<T extends Record<string, unknown>>(
  engine: GameEngine,
  selector: (snapshot: ReadonlyGameSnapshot) => T,
  channel: SnapshotChannel = 'any',
): T {
  const cacheRef = useRef<{ snap: ReadonlyGameSnapshot | null; value: T | null }>({
    snap: null,
    value: null,
  });

  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore(channel, onStoreChange),
    [engine, channel],
  );

  const getSnapshot = useCallback((): T => {
    const snap = engine.getPublishedSnapshot();
    const cache = cacheRef.current;
    if (cache.snap === snap && cache.value !== null) {
      return cache.value;
    }
    const next = selector(snap);
    if (cache.value !== null && shallowObjectEqual(cache.value, next)) {
      cache.snap = snap;
      return cache.value;
    }
    cache.snap = snap;
    cache.value = next;
    return next;
  }, [engine, selector]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes to a shallow-cached object slice from the HotGameSnapshot channel. */
export function useEngineHotShallowSlice<T extends Record<string, unknown>>(
  engine: GameEngine,
  selector: (hot: HotGameSnapshot) => T,
): T {
  const cacheRef = useRef<{ hot: HotGameSnapshot | null; value: T | null }>({
    hot: null,
    value: null,
  });

  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('hot', onStoreChange),
    [engine],
  );

  const getSnapshot = useCallback((): T => {
    const hot = engine.getHotSnapshot();
    const cache = cacheRef.current;
    if (cache.hot === hot && cache.value !== null) {
      return cache.value;
    }
    const next = selector(hot);
    if (cache.value !== null && shallowObjectEqual(cache.value, next)) {
      cache.hot = hot;
      return cache.value;
    }
    cache.hot = hot;
    cache.value = next;
    return next;
  }, [engine, selector]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes to a shallow-cached object slice from the ColdGameSnapshot channel. */
export function useEngineColdShallowSlice<T extends Record<string, unknown>>(
  engine: GameEngine,
  selector: (cold: ColdGameSnapshot) => T,
): T {
  const cacheRef = useRef<{ cold: ColdGameSnapshot | null; value: T | null }>({
    cold: null,
    value: null,
  });

  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('cold', onStoreChange),
    [engine],
  );

  const getSnapshot = useCallback((): T => {
    const cold = engine.getColdSnapshot();
    const cache = cacheRef.current;
    if (cache.cold === cold && cache.value !== null) {
      return cache.value;
    }
    const next = selector(cold);
    if (cache.value !== null && shallowObjectEqual(cache.value, next)) {
      cache.cold = cold;
      return cache.value;
    }
    cache.cold = cold;
    cache.value = next;
    return next;
  }, [engine, selector]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Subscribes to the full ReadonlyGameSnapshot (intended ONLY for actively open modals,
 * title/result screens, or debug panel — never for always-mounted root/HUD shells).
 */
export function useEngineFullSnapshot(
  engine: GameEngine,
  channel: SnapshotChannel = 'any',
): ReadonlyGameSnapshot {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore(channel, onStoreChange),
    [engine, channel],
  );
  const getSnapshot = useCallback(() => engine.getPublishedSnapshot(), [engine]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes specifically to the high-frequency RogueliteHotSnapshot slice. */
export function useRogueliteHotSlice<T>(
  engine: GameEngine,
  selector: (hot: HotGameSnapshot['rogueliteHot']) => T,
): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('hot', onStoreChange),
    [engine],
  );
  const getSnapshot = useCallback(
    () => selector(engine.getHotSnapshot().rogueliteHot),
    [engine, selector],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Subscribes specifically to the low-frequency RogueliteColdSnapshot slice (never wakes on 20Hz combat ticks). */
export function useRogueliteColdSlice<T>(
  engine: GameEngine,
  selector: (cold: ColdGameSnapshot['rogueliteCold']) => T,
): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribeStore('cold', onStoreChange),
    [engine],
  );
  const getSnapshot = useCallback(
    () => selector(engine.getColdSnapshot().rogueliteCold),
    [engine, selector],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
