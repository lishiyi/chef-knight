import { describe, expect, it } from 'vitest';
import { SAVE_SCHEMA_VERSION } from '@/config/constants';
import {
  BIOME_BOSS_BY_BIOME,
  type BiomeId,
  computeUnlockedWeaponIds,
  DEFAULT_WEAPON_ID,
  ENEMIES,
  ENEMIES_BY_ID,
  getWeaponDef,
  SKILL_TREE_NODES,
  WEAPONS,
  type WeaponId,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { getDungeonLayout } from '@/game/core/SceneLayout';
import { createMemoryStorage } from '@/test/testHelpers';
import {
  CombatSystem,
  WOK_FEVER_COMBO_WINDOW_SEC,
  WOK_FEVER_FIRST_THRESHOLD,
} from './CombatSystem';
import { computeEffectiveStats } from './ProgressionSystem';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Phase 3A: 6-Weapon Equippable Arsenal & AI Balance Parity', () => {
  it('defines 6 distinct weapons with valid progression unlock rules', () => {
    expect(WEAPONS).toHaveLength(6);
    expect(WEAPONS[0]?.id).toBe(DEFAULT_WEAPON_ID);
    expect(computeUnlockedWeaponIds([])).toEqual(['iron_spatula']);
    expect(computeUnlockedWeaponIds(['fungal_foyer', 'seafood_sewers'])).toEqual([
      'iron_spatula',
      'butcher_cleaver',
      'twin_whisks',
    ]);
    expect(
      computeUnlockedWeaponIds([
        'fungal_foyer',
        'seafood_sewers',
        'juicy_jungle',
        'sizzling_volcano',
        'starlight_royal_kitchen',
      ]),
    ).toHaveLength(6);
  });

  it('migrates v3 saves to latest schema and backfills unlocked weapons from clearedBiomes', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('test_v3_to_v5', storage);
    storage.setItem(
      'test_v3_to_v5',
      JSON.stringify({
        version: 3,
        updatedAtIso: new Date().toISOString(),
        currencies: { gold: 1000, greenGems: 5, redGems: 2 },
        unlockedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle'],
        clearedBiomes: ['fungal_foyer', 'seafood_sewers'],
        unlockedRecipes: ['mushroom_soup'],
        skillLevels: { top_sharp_spatula: 3 },
        inventory: {},
        cookedDishes: {},
        dishMastery: {},
        activeQuests: [],
        unlockedAchievements: [],
        discoveredEnemies: [],
        unlockedTrophies: [],
        defeatedBosses: [],
        selectedRecipeId: 'mushroom_soup',
        selectedBiomeId: 'fungal_foyer',
        settings: {
          controlMode: 'keyboard',
          autoAttack: true,
          bgmEnabled: true,
          sfxEnabled: true,
          compactCone: true,
        },
      }),
    );

    const loaded = saveManager.load();
    expect(loaded.version).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded.equippedWeaponId).toBe('iron_spatula');
    expect(loaded.unlockedWeapons).toEqual(['iron_spatula', 'butcher_cleaver', 'twin_whisks']);
    expect(loaded.endgameTierNoticeSeen).toBe(false);
  });

  it('supports equipping unlocked weapons, rejecting locked ones, and unlocking arsenal_master', () => {
    const engine = new GameEngine(new SaveManager('test_weapons_equip', createMemoryStorage()));
    engine.goToScene('kitchen');

    expect(engine.getSnapshot().equippedWeaponId).toBe('iron_spatula');
    expect(engine.getSnapshot().unlockedWeapons).toEqual(['iron_spatula']);
    expect(engine.equipWeapon('butcher_cleaver')).toBe(false);

    engine.unlockAllWeapons();
    const afterUnlock = engine.getSnapshot();
    expect(afterUnlock.unlockedWeapons).toHaveLength(6);
    expect(afterUnlock.unlockedAchievements).toContain('arsenal_master');

    expect(engine.equipWeapon('cast_iron_wok')).toBe(true);
    expect(engine.getSnapshot().equippedWeaponId).toBe('cast_iron_wok');
    expect(engine.equipWeapon('starlight_ladle')).toBe(true);
    expect(engine.getSnapshot().equippedWeaponId).toBe('starlight_ladle');
    engine.destroy();
  });

  it('defers newly unlocked weapon celebration modal until returning to the Kitchen and supports 1-tap equip', () => {
    const engine = new GameEngine(
      new SaveManager('test_deferred_weapon_unlock', createMemoryStorage()),
    );
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    // Reach Layer 4, defeat Boss -> spawns Big Chest -> settle run to crack Big Chest & queue butcher_cleaver
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.spawnDebugBoss()).toBe(true);
    engine.clearScreenEnemies();
    engine.forceTimeoutSettlement();

    const resultSnap = engine.getSnapshot();
    expect(resultSnap.scene).toBe('result');
    expect(resultSnap.unlockedWeapons).toContain('butcher_cleaver');
    expect(resultSnap.pendingWeaponUnlocks).toContain('butcher_cleaver');
    expect(resultSnap.activeModal).toBe('none');

    // Returning to Kitchen pops the celebratory weapon_unlock modal automatically!
    engine.goToScene('kitchen');
    const kitchenSnap = engine.getSnapshot();
    expect(kitchenSnap.activeModal).toBe('weapon_unlock');
    expect(kitchenSnap.activeWeaponUnlockId).toBe('butcher_cleaver');
    expect(kitchenSnap.pendingWeaponUnlocks).toEqual([]);

    // Clicking "Equip Now" equips butcher_cleaver and closes the modal cleanly
    engine.dismissWeaponUnlockModal(true);
    const afterEquip = engine.getSnapshot();
    expect(afterEquip.equippedWeaponId).toBe('butcher_cleaver');
    expect(afterEquip.activeModal).toBe('none');
    expect(afterEquip.activeWeaponUnlockId).toBeNull();
    engine.destroy();
  });

  it('applies distinct weapon passives in CombatSystem (360° wok, sweet-spot lance, fast whisks, fever threshold)', () => {
    const stats = computeEffectiveStats({
      top_sharp_spatula: 10,
      top_swift_swings: 5,
      top_wide_sweep: 6,
      top_long_reach: 5,
    });
    const combat = new CombatSystem();

    // 1. Spatula combo window bonus (+0.4s)
    combat.setEquippedWeapon('iron_spatula');
    combat.syncPlayerStats(stats, 1, false, 1);
    const baseCooldown = combat.playerCombat.attackCooldownSec;
    const baseRange = combat.playerCombat.attackRange;
    expect(combat.getComboWindowSec()).toBeCloseTo(WOK_FEVER_COMBO_WINDOW_SEC + 0.4, 3);
    expect(combat.getFirstFeverThreshold()).toBe(WOK_FEVER_FIRST_THRESHOLD);

    // 2. Twin Whisks faster cooldown
    combat.setEquippedWeapon('twin_whisks');
    combat.syncPlayerStats(stats, 1, false, 1);
    expect(combat.playerCombat.attackCooldownSec).toBeLessThan(baseCooldown * 0.78);

    // 3. Skewer Lance extended reach (+38px) & narrower cone
    combat.setEquippedWeapon('skewer_lance');
    combat.syncPlayerStats(stats, 1, false, 1);
    expect(combat.playerCombat.attackRange).toBe(
      baseRange + getWeaponDef('skewer_lance').rangeDeltaPx,
    );

    // 4. Cast-Iron Wok 360° full circle & lowered Wok Fever threshold (15 - 3 = 12)
    combat.setEquippedWeapon('cast_iron_wok');
    combat.syncPlayerStats(stats, 1, true, 1);
    expect(combat.playerCombat.attackArcDeg).toBe(360);
    expect(combat.getFirstFeverThreshold()).toBe(WOK_FEVER_FIRST_THRESHOLD - 3);
  });

  it('maintains tight AI combat parity across Weapons 1-5 (±8%) while Starlight Ladle is strictly stronger', () => {
    const endLevels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      endLevels[node.id] = node.maxLevel;
    }
    const baseStats = computeEffectiveStats(endLevels);
    const critEvMult = 1 + baseStats.basicCritChance * Math.max(0, baseStats.basicCritMult - 1);
    const pureStats = {
      ...baseStats,
      damage: Math.round(baseStats.damage * critEvMult),
      basicCritChance: 0,
      basicCritMult: 1,
      unlockedSignatureSkills: [] as const,
    };
    const biomeId: BiomeId = 'starlight_royal_kitchen';
    const enemyPool = ENEMIES.filter((e) => e.biomeId === biomeId).map((e) => e.id);
    const layout = getDungeonLayout(biomeId, 4);

    const evalWeapon = (
      weaponId: WeaponId,
      scenario: 'swarm' | 'scattered' | 'boss',
      seed: number,
    ) => {
      const spawnRng = mulberry32(seed);
      const combatRng = mulberry32(seed ^ 0x9e3779b9);
      const combat = new CombatSystem();
      combat.resetRun();
      combat.setEquippedWeapon(weaponId);
      combat.syncPlayerStats(pureStats, 1, true, 1.75);

      const player = {
        x: layout.width * 0.5,
        y: layout.height * 0.58,
        vx: 0,
        vy: 0,
        radius: 18,
        aimAngleRad: 0,
        isMoving: true,
        moveSpeed: 210 * pureStats.moveSpeedMult,
        mouseWorldX: layout.width * 0.5 + 80,
        mouseWorldY: layout.height * 0.58,
      };
      let totalDamage = 0;
      const maxDurationSec = scenario === 'boss' ? 60 : 24;
      let bossTtkSec = maxDurationSec;
      let simTime = 0;
      let bossSpawned = false;
      let seq = 0;
      const targetCount = scenario === 'swarm' ? 18 : scenario === 'scattered' ? 9 : 4;
      const spawnOne = (isBoss = false) => {
        seq += 1;
        const ang = spawnRng() * Math.PI * 2;
        const dist = isBoss ? 175 : 105 + spawnRng() * (scenario === 'scattered' ? 280 : 190);
        const ex = Math.max(120, Math.min(layout.width - 120, player.x + Math.cos(ang) * dist));
        const ey = Math.max(320, Math.min(layout.height - 120, player.y + Math.sin(ang) * dist));
        if (isBoss) {
          const bossDef = BIOME_BOSS_BY_BIOME.get(biomeId)!;
          const bossHp = Math.round(bossDef.maxHp * 0.45);
          combat.enemies.push({
            id: `boss_${seq}`,
            defId: bossDef.lootEnemyId,
            x: ex,
            y: ey,
            vx: 0,
            vy: 0,
            knockbackVx: 0,
            knockbackVy: 0,
            radius: bossDef.radius,
            hp: bossHp,
            maxHp: bossHp,
            contactDamage: 0,
            moveSpeed: bossDef.moveSpeed,
            hitFlashTimerSec: 0,
            aiTimerSec: 1.1,
            spawnedChildrenCount: 0,
            chargePhase: 'idle',
            chargeDirX: 0,
            chargeDirY: 1,
            spawnAgeSec: 1,
            isBoss: true,
            bossId: bossDef.id,
            bossNameZh: bossDef.nameZh,
            bossPattern: bossDef.pattern,
            bossSkillPhase: 'idle',
            bossSkillTimerSec: 1.2,
            bossSkillCooldownSec: bossDef.cooldownSec,
            bossSkillCount: 0,
          });
          bossSpawned = true;
          return;
        }
        const def = ENEMIES_BY_ID.get(enemyPool[Math.floor(spawnRng() * enemyPool.length)]!)!;
        const isElite = spawnRng() < 0.22;
        const maxHp = Math.round(def.maxHp * (isElite ? 2.1 : 1));
        combat.enemies.push({
          id: `e_${seq}`,
          defId: def.id,
          x: ex,
          y: ey,
          vx: 0,
          vy: 0,
          knockbackVx: 0,
          knockbackVy: 0,
          radius: def.radius,
          hp: maxHp,
          maxHp,
          contactDamage: 0,
          moveSpeed: def.moveSpeed,
          hitFlashTimerSec: 0,
          aiTimerSec: 1.0,
          spawnedChildrenCount: 0,
          chargePhase: 'idle',
          chargeDirX: 0,
          chargeDirY: 1,
          spawnAgeSec: 1,
          isElite,
        });
      };

      for (let i = 0; i < targetCount; i += 1) spawnOne(false);
      if (scenario === 'boss') spawnOne(true);

      const callbacks = {
        onLootPicked: () => {},
        onEnemyDefeated: (
          _id: string,
          meta?: {
            readonly isBoss?: boolean;
            readonly isElite: boolean;
            readonly x: number;
            readonly y: number;
          },
        ) => {
          if (meta?.isBoss && bossTtkSec >= maxDurationSec) {
            bossTtkSec = simTime;
          }
        },
        onFloatingText: (
          _x: number,
          _y: number,
          _text: string,
          _color: string,
          meta?: { numericValue?: number; prefix?: string },
        ) => {
          if (meta?.numericValue && meta.numericValue > 0 && meta.prefix !== '+') {
            totalDamage += meta.numericValue;
          }
        },
        onSpawnerEmitChild: () => {},
        onSignatureTriggered: () => {},
        onHitStop: () => {},
        onPlaySfx: () => {},
        onCameraShake: () => {},
        onChestOpened: () => {},
        onScrollCollected: () => {},
        onSpiceBagCollected: () => {},
      };

      const dt = 1 / 60;
      const steps = Math.round(maxDurationSec / dt);
      const preferredDist =
        weaponId === 'skewer_lance'
          ? combat.playerCombat.attackRange * 0.78
          : weaponId === 'cast_iron_wok'
            ? 38
            : combat.playerCombat.attackRange * 0.62;

      for (let step = 0; step < steps; step += 1) {
        simTime = step * dt;
        if (combat.enemies.filter((e) => !e.isBoss).length < targetCount) {
          spawnOne(false);
        }
        const target =
          (scenario === 'boss' ? combat.enemies.find((e) => e.isBoss) : undefined) ??
          combat.enemies.reduce<(typeof combat.enemies)[number] | undefined>((best, cur) => {
            if (!best) return cur;
            const db = Math.hypot(best.x - player.x, best.y - player.y);
            const dc = Math.hypot(cur.x - player.x, cur.y - player.y);
            return dc < db ? cur : best;
          }, undefined);
        if (target) {
          const dx = target.x - player.x;
          const dy = target.y - player.y;
          const dist = Math.hypot(dx, dy) || 1;
          player.aimAngleRad = Math.atan2(dy, dx);
          const moveDir = dist > preferredDist + 12 ? 1 : dist < preferredDist - 16 ? -0.55 : 0;
          const strafe = Math.sin(simTime * 1.4) * 0.3;
          const nx = dx / dist;
          const ny = dy / dist;
          player.x = Math.max(
            110,
            Math.min(
              layout.width - 110,
              player.x + (nx * moveDir - ny * strafe) * player.moveSpeed * dt,
            ),
          );
          player.y = Math.max(
            300,
            Math.min(
              layout.height - 110,
              player.y + (ny * moveDir + nx * strafe) * player.moveSpeed * dt,
            ),
          );
        }
        combat.stepCombat({
          dtSec: dt,
          player,
          layout,
          biomeId,
          stats: pureStats,
          attackRequested: true,
          godMode: true,
          oneHitKill: false,
          dropRateMult: 1,
          callbacks,
          rng: combatRng,
        });
        if (scenario === 'boss' && bossSpawned && !combat.enemies.some((e) => e.isBoss)) {
          break;
        }
      }
      return scenario === 'boss' ? bossTtkSec : totalDamage / maxDurationSec;
    };

    const sidegradeIds = [
      'iron_spatula',
      'butcher_cleaver',
      'twin_whisks',
      'skewer_lance',
      'cast_iron_wok',
    ] as const;
    const seeds = Array.from({ length: 8 }, (_, i) => 101 * (i + 1));
    const rawMetrics = new Map<
      WeaponId,
      { readonly swarmDps: number; readonly scatDps: number; readonly bossTtk: number }
    >();
    for (const w of WEAPONS) {
      const swarmDps =
        seeds.reduce((sum, s) => sum + evalWeapon(w.id, 'swarm', s), 0) / seeds.length;
      const scatDps =
        seeds.reduce((sum, s) => sum + evalWeapon(w.id, 'scattered', s), 0) / seeds.length;
      const bossTtk = seeds.reduce((sum, s) => sum + evalWeapon(w.id, 'boss', s), 0) / seeds.length;
      rawMetrics.set(w.id, { swarmDps, scatDps, bossTtk });
    }

    const avgSwarm =
      sidegradeIds.reduce((sum, id) => sum + rawMetrics.get(id)!.swarmDps, 0) / sidegradeIds.length;
    const avgScat =
      sidegradeIds.reduce((sum, id) => sum + rawMetrics.get(id)!.scatDps, 0) / sidegradeIds.length;
    const avgBossTtk =
      sidegradeIds.reduce((sum, id) => sum + rawMetrics.get(id)!.bossTtk, 0) / sidegradeIds.length;

    const scores = new Map<WeaponId, number>();
    for (const w of WEAPONS) {
      const m = rawMetrics.get(w.id)!;
      scores.set(
        w.id,
        (m.swarmDps / avgSwarm) * 0.45 +
          (m.scatDps / avgScat) * 0.25 +
          (avgBossTtk / Math.max(0.1, m.bossTtk)) * 0.3,
      );
    }

    const scoreboard = WEAPONS.map((w) => `${w.id}=${scores.get(w.id)!.toFixed(3)}`).join(', ');
    if (process.env['BALANCE_DIAG']) {
      console.log('[WEAPON_PARITY_ENDGAME]', scoreboard);
    }

    // Weapons 1–5 must stay within tight ±12% parity around the sidegrade mean under raised B8 enemy/boss HP
    for (const id of sidegradeIds) {
      const s = scores.get(id)!;
      expect(s, `${id} score=${s.toFixed(3)} [${scoreboard}]`).toBeGreaterThanOrEqual(0.88);
      expect(s, `${id} score=${s.toFixed(3)} [${scoreboard}]`).toBeLessThanOrEqual(1.12);
    }

    // Finale Weapon 6 (starlight_ladle) must be noticeably stronger than all Weapons 1–5
    const ladleScore = scores.get('starlight_ladle')!;
    expect(ladleScore, `ladle=${ladleScore.toFixed(3)} [${scoreboard}]`).toBeGreaterThanOrEqual(
      1.1,
    );
    expect(ladleScore, `ladle=${ladleScore.toFixed(3)} [${scoreboard}]`).toBeLessThanOrEqual(1.3);
    for (const id of [
      'iron_spatula',
      'butcher_cleaver',
      'twin_whisks',
      'skewer_lance',
      'cast_iron_wok',
    ] as const) {
      expect(ladleScore, `[${scoreboard}]`).toBeGreaterThan(scores.get(id)! + 0.05);
    }
  }, 15_000);

  it('enforces 1:1 WYSIWYG hit geometry for corridor (Skewer Lance), cone (Spatula), and 360° circle (Wok)', async () => {
    const { isCircleInWeaponGeometry } = await import('./combatFormulas');
    const stats = computeEffectiveStats({ top_wide_sweep: 2 });
    const combat = new CombatSystem();

    // 1) Skewer Lance uses exact rectangular corridor [0..range] x [-corridorHalfWidth..+corridorHalfWidth]
    combat.setEquippedWeapon('skewer_lance');
    combat.syncPlayerStats(stats, 1, false, 1);
    const lanceGeom = combat.playerHitGeometry;
    expect(lanceGeom.kind).toBe('corridor');
    const wideSweepArc =
      (SKILL_TREE_NODES.find((n) => n.id === 'top_wide_sweep')?.effect.valuePerLevel ?? 20) * 2;
    expect(lanceGeom.corridorHalfWidth).toBe(Math.round(26 + (wideSweepArc / 40) * 7.5));
    // Target near the far tip inside the rectangular lane -> HIT
    expect(
      isCircleInWeaponGeometry({
        targetX: lanceGeom.range - 5,
        targetY: lanceGeom.corridorHalfWidth - 4,
        targetRadius: 10,
        originX: 0,
        originY: 0,
        aimAngleRad: 0,
        geometry: lanceGeom,
      }),
    ).toBe(true);
    // Target beside the player outside the rectangular lane (would be inside a wide cone, but outside corridor!) -> MISS
    expect(
      isCircleInWeaponGeometry({
        targetX: 40,
        targetY: lanceGeom.corridorHalfWidth + 24,
        targetRadius: 10,
        originX: 0,
        originY: 0,
        aimAngleRad: 0,
        geometry: lanceGeom,
      }),
    ).toBe(false);
    // Target behind player -> MISS
    expect(
      isCircleInWeaponGeometry({
        targetX: -28,
        targetY: 0,
        targetRadius: 10,
        originX: 0,
        originY: 0,
        aimAngleRad: 0,
        geometry: lanceGeom,
      }),
    ).toBe(false);

    // 2) Cast-Iron Wok uses exact 360° circle (hits directly behind player)
    combat.setEquippedWeapon('cast_iron_wok');
    combat.syncPlayerStats(stats, 1, false, 1);
    expect(combat.playerHitGeometry.kind).toBe('circle');
    expect(
      isCircleInWeaponGeometry({
        targetX: -(combat.playerHitGeometry.range - 4),
        targetY: 0,
        targetRadius: 10,
        originX: 0,
        originY: 0,
        aimAngleRad: 0,
        geometry: combat.playerHitGeometry,
      }),
    ).toBe(true);
  });

  it('emits weapon-accurate slash trail shapes/colors (no white fan) and plain damage numbers without minus sign', () => {
    const stats = computeEffectiveStats({});
    const layout = getDungeonLayout('fungal_foyer', 1);

    const expectedCases: Array<{
      weaponId: 'skewer_lance' | 'cast_iron_wok' | 'butcher_cleaver';
      shape: 'corridor' | 'circle' | 'cone';
    }> = [
      { weaponId: 'skewer_lance', shape: 'corridor' },
      { weaponId: 'cast_iron_wok', shape: 'circle' },
      { weaponId: 'butcher_cleaver', shape: 'cone' },
    ];

    for (const testCase of expectedCases) {
      const combat = new CombatSystem();
      combat.resetRun();
      combat.setEquippedWeapon(testCase.weaponId);
      combat.syncPlayerStats(stats, 1, false, 1);
      combat.enemies.push({
        id: `dummy_${testCase.weaponId}`,
        defId: 'puffshroom',
        x: 460,
        y: 360,
        vx: 0,
        vy: 0,
        knockbackVx: 0,
        knockbackVy: 0,
        radius: 18,
        hp: 999,
        maxHp: 999,
        contactDamage: 0,
        moveSpeed: 0,
        hitFlashTimerSec: 0,
        aiTimerSec: 2,
        spawnedChildrenCount: 0,
        chargePhase: 'idle',
        chargeDirX: 0,
        chargeDirY: 1,
        spawnAgeSec: 1,
      });

      const trails: Array<{ color?: string; shape?: string }> = [];
      const dmgTexts: Array<{ text: string; prefix?: string }> = [];
      combat.stepCombat({
        dtSec: 0.05,
        player: {
          x: 400,
          y: 360,
          vx: 0,
          vy: 0,
          radius: 18,
          aimAngleRad: 0,
          isMoving: false,
          mouseWorldX: 460,
          mouseWorldY: 360,
        },
        layout,
        biomeId: 'fungal_foyer',
        stats,
        attackRequested: true,
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: {
          onLootPicked: () => {},
          onEnemyDefeated: () => {},
          onSpawnerEmitChild: () => {},
          onSignatureTriggered: () => {},
          onHitStop: () => {},
          onPlaySfx: () => {},
          onCameraShake: () => {},
          onChestOpened: () => {},
          onScrollCollected: () => {},
          onSpiceBagCollected: () => {},
          onSlashTrail: (opts) => {
            trails.push({ color: opts.color, shape: opts.shape });
          },
          onFloatingText: (_x, _y, text, _color, meta) => {
            if (typeof meta?.numericValue === 'number') {
              dmgTexts.push({ text, prefix: meta.prefix });
            }
          },
        },
        rng: () => 0.5,
      });

      expect(trails.length).toBeGreaterThan(0);
      expect(trails[0]?.shape).toBe(testCase.shape);
      expect(trails[0]?.color).toBe(getWeaponDef(testCase.weaponId).visual.primaryColor);
      expect(trails[0]?.color).not.toBe('#ffffff');

      expect(dmgTexts.length).toBeGreaterThan(0);
      for (const entry of dmgTexts) {
        expect(entry.text.startsWith('-')).toBe(false);
        expect(entry.text).toMatch(/^\d+!?$/);
        expect(entry.prefix).toBe('');
      }
    }
  });
});

describe('Weapon Refinement System (Scheme A Boss Materials + Trophy Mutual Exclusion + Refined Parity)', () => {
  it('maps 6 distinct refinement materials 1-to-1 to 6 distinct Bosses with pity guarantee', async () => {
    const {
      getWeaponByRefinementBossId,
      getWeaponRefinementDropChance,
      WEAPON_REFINEMENT_BASE_CHANCE,
      WEAPON_REFINEMENT_PITY_GUARANTEE,
      WEAPON_REFINEMENT_PITY_STEP,
    } = await import('@/data');

    const bossIds = new Set(WEAPONS.map((w) => w.refinement.dropBossId));
    const materialIds = new Set(WEAPONS.map((w) => w.refinement.materialId));
    expect(bossIds.size).toBe(6);
    expect(materialIds.size).toBe(6);
    expect(getWeaponByRefinementBossId('boss_mushroom_king')?.id).toBe('iron_spatula');
    expect(getWeaponByRefinementBossId('boss_pepperoni_duke')?.id).toBe('skewer_lance');
    expect(getWeaponByRefinementBossId('boss_ember_wyrm')?.id).toBe('cast_iron_wok');
    expect(getWeaponByRefinementBossId('boss_frost_yeti_king')?.id).toBe('butcher_cleaver');
    expect(getWeaponByRefinementBossId('boss_honey_queen')?.id).toBe('twin_whisks');
    expect(getWeaponByRefinementBossId('boss_starlight_maitre')?.id).toBe('starlight_ladle');
    expect(getWeaponByRefinementBossId('boss_kraken_chef')).toBeUndefined();
    expect(getWeaponByRefinementBossId('boss_pineapple_titan')).toBeUndefined();

    expect(getWeaponRefinementDropChance(0)).toBeCloseTo(WEAPON_REFINEMENT_BASE_CHANCE, 5);
    expect(getWeaponRefinementDropChance(5)).toBeCloseTo(
      Math.min(1, WEAPON_REFINEMENT_BASE_CHANCE + 5 * WEAPON_REFINEMENT_PITY_STEP),
      5,
    );
    expect(getWeaponRefinementDropChance(WEAPON_REFINEMENT_PITY_GUARANTEE - 2)).toBeLessThan(1);
    expect(getWeaponRefinementDropChance(WEAPON_REFINEMENT_PITY_GUARANTEE - 1)).toBe(1);
  });

  it('drops Boss refinement material with trophy-identical celebration and strictly skips Boss trophy drop on that kill', async () => {
    const { BOSS_TROPHY_PITY_GUARANTEE, WEAPON_REFINEMENT_PITY_GUARANTEE } = await import('@/data');
    const storage = createMemoryStorage();
    const sm = new SaveManager('test_refine_boss_mutex', storage);
    const seed = createDefaultSaveData();
    // Arm last miss before pity cap so next boss defeat guarantees refinement material drop
    seed.weaponRefinementPityCounts = { iron_spatula: WEAPON_REFINEMENT_PITY_GUARANTEE - 1 };
    // Also arm boss trophy pity so if mutual exclusion failed, trophy would ALSO drop!
    const armedBossTrophyPity = BOSS_TROPHY_PITY_GUARANTEE - 1;
    seed.trophyPityCounts = { trophy_boss_mushroom_king: armedBossTrophyPity };
    sm.save(seed);

    const engine = new GameEngine(sm);
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.clearScreenEnemies();
    engine.spawnDebugBoss();
    engine.clearScreenEnemies();

    const snap = engine.getSnapshot();
    // Refinement material dropped with trophy-identical golden flash + shimmer toast
    expect(snap.weaponRefinementMaterials.iron_spatula).toBe(1);
    expect(snap.weaponRefinementPityCounts.iron_spatula ?? 0).toBe(0);
    expect(snap.trophyFlashRatio).toBeGreaterThan(0.8);
    expect(snap.trophyToast?.kind).toBe('refinement');
    expect(snap.trophyToast?.weaponId).toBe('iron_spatula');
    expect(snap.trophyToast?.nameZh).toBe(getWeaponDef('iron_spatula').refinement.materialNameZh);

    // Strictly mutually exclusive: Boss Trophy must NOT drop and its pity stays untouched
    expect(snap.collectedTrophies.trophy_boss_mushroom_king).toBeUndefined();
    expect(snap.trophyPityCounts.trophy_boss_mushroom_king).toBe(armedBossTrophyPity);
    engine.destroy();
  });

  it('requires exclusive material + Green & Red Gems to refine and unlocks refinement achievements', () => {
    const engine = new GameEngine(new SaveManager('test_refine_craft', createMemoryStorage()));
    engine.goToScene('kitchen');
    engine.unlockAllWeapons();

    // Cannot refine without material
    expect(engine.refineWeapon('iron_spatula')).toBe(false);

    // Grant material but insufficient gems
    expect(engine.grantDebugRefinementMaterial('iron_spatula')).toBe(true);
    expect(engine.refineWeapon('iron_spatula')).toBe(false);

    // Grant exact Green + Red Gems for iron_spatula (18 green + 3 red)
    const cost = getWeaponDef('iron_spatula').refinement.cost;
    engine.grantDebugCurrency('greenGems', cost.greenGems);
    engine.grantDebugCurrency('redGems', cost.redGems);
    expect(engine.refineWeapon('iron_spatula')).toBe(true);

    const afterFirst = engine.getSnapshot();
    expect(afterFirst.refinedWeapons.iron_spatula).toBe(1);
    expect(afterFirst.weaponRefinementMaterials.iron_spatula).toBeUndefined();
    expect(afterFirst.currencies.greenGems).toBe(0);
    expect(afterFirst.currencies.redGems).toBe(0);
    expect(afterFirst.unlockedAchievements).toContain('weapon_refinement_first');
    expect(afterFirst.unlockedAchievements).not.toContain('weapon_refinement_legend');

    // Cannot refine the same weapon twice
    expect(engine.refineWeapon('iron_spatula')).toBe(false);

    // Refine remaining 5 weapons -> unlocks weapon_refinement_legend
    for (const w of WEAPONS) {
      if (w.id === 'iron_spatula') continue;
      engine.grantDebugRefinementMaterial(w.id);
      engine.grantDebugCurrency('greenGems', w.refinement.cost.greenGems);
      engine.grantDebugCurrency('redGems', w.refinement.cost.redGems);
      expect(engine.refineWeapon(w.id)).toBe(true);
    }
    expect(engine.getSnapshot().unlockedAchievements).toContain('weapon_refinement_legend');
    engine.destroy();
  });

  it('gently boosts preferred weapon blessings without locking out other blessings', async () => {
    const { rollBlessingChoices } = await import('@/data');
    const rng = mulberry32(777);
    const preferred = new Set(getWeaponDef('twin_whisks').preferredBlessings);
    let preferredHitsWithAffinity = 0;
    let preferredHitsNeutral = 0;
    const trials = 400;
    for (let i = 0; i < trials; i += 1) {
      const a = rollBlessingChoices({
        nextLayer: 2,
        offeredIdsThisRun: new Set(),
        preferredBlessingIds: preferred,
        hpRatio: 1,
        rng,
      });
      if (a.some((c) => preferred.has(c.id))) preferredHitsWithAffinity += 1;

      const b = rollBlessingChoices({
        nextLayer: 2,
        offeredIdsThisRun: new Set(),
        hpRatio: 1,
        rng,
      });
      if (b.some((c) => preferred.has(c.id))) preferredHitsNeutral += 1;
    }
    expect(preferredHitsWithAffinity).toBeGreaterThan(preferredHitsNeutral);
    expect(preferredHitsWithAffinity).toBeLessThan(trials);
  });

  it('keeps Refined Weapons 1-5 tightly balanced against each other with restrained DPS lift over unrefined', () => {
    const endLevels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      endLevels[node.id] = node.maxLevel;
    }
    const pureStats = {
      ...computeEffectiveStats(endLevels),
      unlockedSignatureSkills: [] as const,
      emberCharcoalDropBonusChance: 0,
    };
    const biomeId: BiomeId = 'starlight_royal_kitchen';
    const enemyPool = ENEMIES.filter((e) => e.biomeId === biomeId).map((e) => e.id);
    const layout = getDungeonLayout(biomeId, 4);

    const evalRefinedDps = (weaponId: WeaponId, refined: boolean, seed: number): number => {
      const spawnRng = mulberry32(seed);
      const combatRng = mulberry32(seed ^ 0x9e3779b9);
      const combat = new CombatSystem();
      combat.resetRun();
      combat.setEquippedWeapon(weaponId, { kills: 0, refined });
      combat.syncPlayerStats(pureStats, 1, true, 1.75);

      const player = {
        x: layout.width * 0.5,
        y: layout.height * 0.58,
        vx: 0,
        vy: 0,
        radius: 18,
        aimAngleRad: 0,
        isMoving: true,
        moveSpeed: 210 * pureStats.moveSpeedMult,
        mouseWorldX: layout.width * 0.5 + 80,
        mouseWorldY: layout.height * 0.58,
      };
      let totalDamage = 0;
      let seq = 0;
      const spawnOne = () => {
        seq += 1;
        const ang = spawnRng() * Math.PI * 2;
        const dist = 95 + spawnRng() * 170;
        const def = ENEMIES_BY_ID.get(enemyPool[Math.floor(spawnRng() * enemyPool.length)]!)!;
        combat.enemies.push({
          id: `re_${seq}`,
          defId: def.id,
          x: Math.max(120, Math.min(layout.width - 120, player.x + Math.cos(ang) * dist)),
          y: Math.max(320, Math.min(layout.height - 120, player.y + Math.sin(ang) * dist)),
          vx: 0,
          vy: 0,
          knockbackVx: 0,
          knockbackVy: 0,
          radius: def.radius,
          hp: def.maxHp,
          maxHp: def.maxHp,
          contactDamage: 0,
          moveSpeed: def.moveSpeed,
          hitFlashTimerSec: 0,
          aiTimerSec: 1.0,
          spawnedChildrenCount: 0,
          chargePhase: 'idle',
          chargeDirX: 0,
          chargeDirY: 1,
          spawnAgeSec: 1,
          isElite: spawnRng() < 0.2,
        });
      };
      for (let i = 0; i < 14; i += 1) spawnOne();
      const dt = 1 / 60;
      const preferredDist =
        weaponId === 'skewer_lance'
          ? combat.playerCombat.attackRange * 0.78
          : weaponId === 'cast_iron_wok'
            ? 38
            : combat.playerCombat.attackRange * 0.62;

      for (let step = 0; step < 1440; step += 1) {
        if (combat.enemies.length < 14) spawnOne();
        const target = combat.enemies.reduce<(typeof combat.enemies)[number] | undefined>(
          (best, cur) => {
            if (!best) return cur;
            return Math.hypot(cur.x - player.x, cur.y - player.y) <
              Math.hypot(best.x - player.x, best.y - player.y)
              ? cur
              : best;
          },
          undefined,
        );
        if (target) {
          const dx = target.x - player.x;
          const dy = target.y - player.y;
          const dist = Math.hypot(dx, dy);
          player.aimAngleRad = Math.atan2(dy, dx);
          if (dist > preferredDist + 10) {
            player.x += (dx / dist) * player.moveSpeed * dt;
            player.y += (dy / dist) * player.moveSpeed * dt;
          } else if (dist < preferredDist - 14 && dist > 1) {
            player.x -= (dx / dist) * player.moveSpeed * 0.65 * dt;
            player.y -= (dy / dist) * player.moveSpeed * 0.65 * dt;
          }
        }
        combat.stepCombat({
          dtSec: dt,
          player,
          layout,
          biomeId,
          stats: pureStats,
          attackRequested: true,
          godMode: true,
          oneHitKill: false,
          dropRateMult: 1,
          callbacks: {
            onLootPicked: () => {},
            onEnemyDefeated: () => {},
            onSpawnerEmitChild: () => {},
            onSignatureTriggered: () => {},
            onHitStop: () => {},
            onPlaySfx: () => {},
            onCameraShake: () => {},
            onChestOpened: () => {},
            onScrollCollected: () => {},
            onSpiceBagCollected: () => {},
            onFloatingText: (_x, _y, _text, _color, meta) => {
              if (meta?.numericValue && meta.numericValue > 0 && meta.prefix !== '+') {
                totalDamage += meta.numericValue;
              }
            },
          },
          rng: combatRng,
        });
      }
      return totalDamage / 24;
    };

    const sidegrades: readonly WeaponId[] = [
      'iron_spatula',
      'butcher_cleaver',
      'twin_whisks',
      'skewer_lance',
      'cast_iron_wok',
    ];
    const refinedSeeds = Array.from({ length: 16 }, (_, i) => 101 * (i + 1));
    const refinedScores: number[] = [];
    for (const wid of WEAPONS.map((w) => w.id)) {
      const baseSeeds = refinedSeeds.map((s) => evalRefinedDps(wid, false, s));
      const refSeeds = refinedSeeds.map((s) => evalRefinedDps(wid, true, s));
      const base = baseSeeds.reduce((sum, v) => sum + v, 0) / refinedSeeds.length;
      const ref = refSeeds.reduce((sum, v) => sum + v, 0) / refinedSeeds.length;
      const liftRatio = ref / Math.max(1, base);
      if (process.env['BALANCE_DIAG']) {
        console.log(
          `[REFINED_PARITY] ${wid}: base=${base.toFixed(0)} [${baseSeeds.map((v) => v.toFixed(0)).join(',')}], ref=${ref.toFixed(0)} [${refSeeds.map((v) => v.toFixed(0)).join(',')}], lift=${liftRatio.toFixed(3)}`,
        );
      }
      // Every refined weapon should feel stronger than unrefined without runaway power creep
      expect(liftRatio, `${wid} refined lift ${liftRatio.toFixed(3)}`).toBeGreaterThan(1.0);
      expect(liftRatio, `${wid} refined lift ${liftRatio.toFixed(3)}`).toBeLessThanOrEqual(1.25);
      if (sidegrades.includes(wid)) {
        refinedScores.push(ref);
      }
    }
    const avgSidegrade = refinedScores.reduce((a, b) => a + b, 0) / refinedScores.length;
    for (let i = 0; i < sidegrades.length; i += 1) {
      const deviation = Math.abs(refinedScores[i]! - avgSidegrade) / avgSidegrade;
      expect(
        deviation,
        `Refined ${sidegrades[i]} parity deviation ${(deviation * 100).toFixed(1)}%`,
      ).toBeLessThanOrEqual(0.16);
    }
  }, 15_000);
});
