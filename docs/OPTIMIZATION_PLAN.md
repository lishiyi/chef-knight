# OPTIMIZATION_PLAN.md — chef-knight

Execute **ONE Session per fresh AGY chat**. Commit and stop after verifying the assigned Session.

---

## Session 2: Lazy-Load Heavy Modals & Extract `ModalHost`
- **Goal**: Reduce initial bundle parse time and slim `src/App.tsx` (24 KB) by lazy-loading non-first-paint modals via `React.lazy` + `Suspense`, mirroring `src/debug/LazyDebugPanel.tsx`.
- **Allowed Files (Scope Guard)**:
  - `src/App.tsx`
  - `src/ui/ModalHost.tsx` (new)
  - Optional minor export adjustment ONLY if a modal lacks default/named compatibility (no internal modal rewrites).
- **Target Modals to Lazy-Load**:
  - `SkillTreeModal`, `TrophyCabinetModal`, `CookingModal`, `SettingsModal`, `BlessingModal`, `AchievementsModal`, `BiomeSelectModal`, `EndingModal`, `WeaponUnlockModal`, `AddToHomeScreenModal`, `IntroComicModal`.
- **Requirements**:
  - Mount each lazy modal conditionally (only when open) inside `<Suspense fallback={null}>` (or minimal non-janky backdrop) so chunks load on demand.
  - Keep `HUD`, `TitleScreen`, `TouchJoystick`, `RotateOverlay`, `UpdateBanner`, `ErrorBoundary` eager.
  - Zero gameplay, prop, or keyboard-shortcut regressions.
- **Forbidden**: Do not touch `src/game/*`, `src/data/*`, `vite.config.ts`, or modal internals.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/App.tsx src/ui/ModalHost.tsx`
  - `npm run build` (confirm separate lazy modal chunks appear with 0 circular chunk warnings)
  - `npx playwright test e2e/boot.spec.ts --reporter=line`

---

## Session 3: Save Export/Import & Dual-Slot Rolling Backup
- **Goal**: Prevent progress loss across PWA cache clears or device switches by adding rolling backup recovery in `SaveManager` and copy/import save string controls in `SettingsModal`.
- **Allowed Files (Scope Guard)**:
  - `src/game/core/SaveManager.ts`
  - `src/ui/SettingsModal.tsx`
  - `src/data/i18n.ts` (add minimal labels if i18n is used in `SettingsModal`)
  - `src/game/core/saveBackup.test.ts` (new, focused unit test)
- **Requirements**:
  - **Rolling backup**: On every valid save write, rotate the previous valid raw payload to a secondary `localStorage` backup key (`<primaryKey>:backup`). On load, if the primary slot fails JSON parse or schema validation, transparently fall back to the backup slot.
  - **Export / Import API**: Add pure `exportSaveString(): string` (versioned base64/JSON envelope with lightweight checksum or strict schema check) and `importSaveString(raw: string): { ok: boolean; error?: string }` in `SaveManager`. Validate before overwriting primary/backup; never corrupt existing save on invalid input.
  - **Settings UI**: Add compact Export (copy to clipboard + feedback) and Import (paste + confirm + reload/hydrate) section in `SettingsModal.tsx`, matching existing styling and mobile layout.
- **Forbidden**: Do not change existing save schema fields or migration logic for valid saves. Do not touch `GameEngine.ts` unless a single getter/reload hook is strictly needed (use grep + minimal edit).
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/core/SaveManager.ts src/ui/SettingsModal.tsx src/game/core/saveBackup.test.ts`
  - `npx vitest run src/game/core/saveBackup.test.ts src/game/core/architectureOptimizations.test.ts --reporter=dot`

---

## Session 4A: Split `SkillTreeModal.tsx` (Zero Behavior Change)
- **Goal**: Break `src/ui/SkillTreeModal.tsx` (48 KB) into maintainable, memoized components to prevent full 44-node tree re-renders on hover/selection and shrink future AI context cost.
- **Allowed Files (Scope Guard)**:
  - `src/ui/SkillTreeModal.tsx`
  - `src/ui/skillTree/SkillNodeButton.tsx` (new, wrapped in `React.memo`)
  - `src/ui/skillTree/SkillDetailPanel.tsx` (new, wrapped in `React.memo`)
  - `src/ui/skillTree/skillTreeLayout.ts` (new, pure layout/connector helper if present)
- **Requirements**:
  - Pure structural extraction + `React.memo` on leaf node buttons.
  - Preserve exact DOM structure, `data-testid` / ARIA labels, keyboard/touch interactions, and visual styling.
- **Forbidden**: Do not alter skill tree balance, unlock rules, `src/data/upgrades.ts`, or `ProgressionSystem.ts`.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/ui/SkillTreeModal.tsx src/ui/skillTree/`
  - `npx vitest run src/game/core/mobileOptimizations.test.ts --reporter=dot`

---

## Session 4B: Split `EntityRenderer.ts` (Zero Behavior Change)
- **Goal**: Decompose `src/game/render/EntityRenderer.ts` (84 KB) into focused sub-renderers while keeping all hot-path caches and zero per-frame allocations intact.
- **Allowed Files (Scope Guard)**:
  - `src/game/render/EntityRenderer.ts` (thin facade delegating to sub-renderers)
  - `src/game/render/entities/PlayerRenderer.ts` (new)
  - `src/game/render/entities/EnemyBossRenderer.ts` (new)
  - `src/game/render/entities/LootScrollRenderer.ts` (new)
- **Requirements**:
  - Keep existing exported class/method signatures of `EntityRenderer` 100% backward-compatible so `CanvasRenderer.ts` needs zero edits.
  - Preserve all pre-allocated scratch buffers, offscreen/LRU caches, and draw order.
- **Forbidden**: Do not modify `CanvasRenderer.ts`, `AssetManager.ts`, or any visual/gameplay behavior.
- **Local Verification**:
  - `npx tsc --noEmit`
  - `npx biome check src/game/render/EntityRenderer.ts src/game/render/entities/`
  - `npx vitest run src/game/core/graphicsAudioPolish.test.ts src/game/core/architectureOptimizations.test.ts --reporter=dot`
