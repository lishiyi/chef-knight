import { ELITE_ENEMY_CONFIG, HP_PER_CHEF_HAT, HP_PER_HALF_CHEF_HAT } from '@/config/constants';
import {
  aggregateRunBlessings,
  areAllTrophiesCollected,
  areAllWeaponsMaxMastered,
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES_BY_ID,
  BIOMES,
  BIOMES_BY_ID,
  type BiomeId,
  BLESSING_SYNERGIES_BY_ID,
  BLESSINGS_BY_ID,
  type BlessingId,
  type BossId,
  computeTrophyBonuses,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  DEFAULT_DUNGEON_DIFFICULTY,
  ENEMIES_BY_ID,
  formatBlessingDescZh,
  formatBlessingTitle,
  formatSynergyDescZh,
  getCurrencySpriteUrl,
  getDifficultyConfig,
  getGoldenHuntBonusGems,
  getTrophyDropChance,
  getWeaponByRefinementBossId,
  getWeaponDef,
  getWeaponMastery,
  getWeaponRefinementDropChance,
  INGREDIENTS,
  NEUTRAL_BLESSING_MODIFIERS,
  resolveBlessingInstantGreenGems,
  rollBlessingChoices,
  TROPHY_BY_SOURCE_ID,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPON_MASTERY_MAX_STARS,
} from '@/data';
import { applyDifficultyToTraps } from '@/game/systems/TrapSystem';
import type { EnemyEntity } from './DungeonEntities';
import {
  type DungeonRoomRuntime,
  type EngineControllerContext,
  MAX_SIDE_ROOMS_PER_LAYER,
  MIN_SIDE_ROOMS_PER_LAYER,
  ROOM_FIRST_VISIT_BONUS_TIERS_SEC,
  ROOM_TRANSITION_COOLDOWN_SEC,
  ROOM_TRANSITION_FREEZE_SEC,
  SANCTUARY_HEAL_HP,
  SANCTUARY_SHIELD_CAP,
  SIDE_ROOM_COUNT_THRESHOLDS,
} from './EngineTypes';
import type { RunEndReason } from './EventBus';
import { triggerHaptic } from './Haptics';
import {
  getDungeonRoomLayout,
  getRoomArrivalPoint,
  OPPOSITE_EXIT_DIRECTION,
  ROOM_KIND_META,
  type RoomExitDirection,
  type RoomExitDoor,
  type RoomWallSlot,
} from './SceneLayout';

/**
 * Dungeon session controller: multi-room exploration, layer progression, Boss & Big Chest
 * spawning, Blessing & Synergy resolution, Trophy drops, and atomic run settlement.
 */
export class DungeonSessionController {
  constructor(private readonly ctx: EngineControllerContext) {}

  private getEffectiveChestGreenGemMult(): number {
    const baseMult =
      this.ctx.effectiveStats.greenGemMult + this.ctx.cachedBlessingMods.chestGemMultBonus;
    const difficultyConfig = getDifficultyConfig(this.ctx.runState.difficulty);
    return difficultyConfig.coinRewardMult === 1
      ? baseMult
      : baseMult * difficultyConfig.coinRewardMult;
  }

  private scaleRunCurrencyReward(baseAmount: number): number {
    const mult = getDifficultyConfig(this.ctx.runState.difficulty).coinRewardMult;
    if (mult === 1 || baseAmount <= 0) {
      return baseAmount;
    }
    const raw = baseAmount * mult + this.ctx.runState.coinRewardCarryFrac;
    const granted = Math.floor(raw + 1e-9);
    this.ctx.runState.coinRewardCarryFrac = Math.max(0, raw - granted);
    return granted;
  }

  /** Selects one of the 3 pending between-layer temporary stove blessings and resumes the run. */
  selectBlessing(blessingId: BlessingId): boolean {
    if (this.ctx.sceneMachine.state !== 'dungeon' || this.ctx.runState.settled) {
      return false;
    }
    const offered = this.ctx.runState.pendingBlessingChoices.find(
      (choice) => choice.id === blessingId,
    );
    if (!offered) {
      return false;
    }
    const def = BLESSINGS_BY_ID.get(offered.id);
    if (!def) {
      return false;
    }
    const tier = def.tiers[offered.rarity];

    this.ctx.runState.activeBlessings.push(offered);
    this.ctx.runState.pendingBlessingChoices = [];
    this.ctx.activeModal = 'none';

    const player = this.ctx.movementSystem.getPlayerState();

    // Apply instant pickup effects immediately
    if (tier.instantTimeSec && tier.instantTimeSec > 0) {
      this.ctx.runState.timeRemainingSec += tier.instantTimeSec;
      if (this.ctx.runState.timeRemainingSec > this.ctx.runState.durationSec) {
        this.ctx.runState.durationSec = this.ctx.runState.timeRemainingSec;
      }
    }
    if (tier.instantHealHats && tier.instantHealHats > 0) {
      const healTarget = Math.round(tier.instantHealHats * HP_PER_CHEF_HAT);
      const actualHealed = this.ctx.combatSystem.healPlayerAmount(healTarget);
      if (
        tier.overflowShieldOnExcess &&
        healTarget - actualHealed >= HP_PER_HALF_CHEF_HAT &&
        this.ctx.runState.shieldCharges < SANCTUARY_SHIELD_CAP
      ) {
        this.ctx.runState.shieldCharges += 1;
        this.ctx.renderer.effects.spawnFloatingText({
          x: player.x,
          y: player.y - player.radius - 44,
          text: '🛡️ 满血转盾！',
          color: '#7dd3fc',
          isCrit: true,
          durationSec: 1.2,
        });
      }
    }
    if (tier.instantSpiceBags && tier.instantSpiceBags > 0) {
      this.ctx.creditSpiceBags(tier.instantSpiceBags);
    }
    const instantGems = resolveBlessingInstantGreenGems(tier, this.ctx.runState.biomeId);
    if (instantGems > 0) {
      this.ctx.creditGreenGems(instantGems);
    }
    if (tier.instantShieldCharges && tier.instantShieldCharges > 0) {
      this.ctx.runState.shieldCharges += tier.instantShieldCharges;
    }
    if (tier.resetSignatureCooldowns) {
      this.ctx.combatSystem.resetSignatureCooldowns();
    }

    const prevSynergies = new Set(this.ctx.cachedBlessingMods.activeSynergyIds);
    this.ctx.cachedBlessingMods = aggregateRunBlessings(this.ctx.runState.activeBlessings);
    this.ctx.combatSystem.syncPlayerStats(
      this.ctx.effectiveStats,
      this.ctx.damageDebugMult,
      this.ctx.saveData.settings.compactCone,
      this.ctx.getLayerDamageMult(),
      this.ctx.cachedBlessingMods,
    );
    this.ctx.combatSystem.grantTransitionInvulnerability(0.6);

    const title = formatBlessingTitle(def, offered.rarity);
    const newlyUnlockedSynId = this.ctx.cachedBlessingMods.activeSynergyIds.find(
      (id) => !prevSynergies.has(id),
    );
    const newlyUnlockedSyn = newlyUnlockedSynId
      ? BLESSING_SYNERGIES_BY_ID.get(newlyUnlockedSynId)
      : undefined;

    if (newlyUnlockedSyn) {
      // Tempest Breach immediately grants its descent time + heal bonus on awakening so picking it at L4 is never dead
      if (newlyUnlockedSyn.id === 'synergy_tempest_breach') {
        if (this.ctx.cachedBlessingMods.tempestDescentTimeSec > 0) {
          this.ctx.runState.timeRemainingSec += this.ctx.cachedBlessingMods.tempestDescentTimeSec;
          if (this.ctx.runState.timeRemainingSec > this.ctx.runState.durationSec) {
            this.ctx.runState.durationSec = this.ctx.runState.timeRemainingSec;
          }
        }
        if (this.ctx.cachedBlessingMods.tempestDescentHealHats > 0) {
          this.ctx.combatSystem.healPlayerAmount(
            this.ctx.cachedBlessingMods.tempestDescentHealHats * HP_PER_CHEF_HAT,
          );
        }
      }

      const synCopy = formatSynergyDescZh(newlyUnlockedSyn, this.ctx.runState.biomeId);
      this.ctx.synergyToastSeq += 1;
      this.ctx.synergyToast = {
        id: this.ctx.synergyToastSeq,
        synergyId: newlyUnlockedSyn.id,
        nameZh: newlyUnlockedSyn.nameZh,
        icon: newlyUnlockedSyn.icon,
        pair: newlyUnlockedSyn.pair,
        shortDescZh: synCopy.shortDescZh,
        accentColor: newlyUnlockedSyn.accentColor,
      };
      this.ctx.synergyToastTimerSec = 2.2;
      this.ctx.sound.play('upgrade', { pitchScale: 1.12, volumeScale: 0.9 });
      triggerHaptic([14, 20, 18], this.ctx.saveData.settings.hapticsEnabled);
      this.ctx.renderer.effects.spawnShockwave({
        x: player.x,
        y: player.y,
        radius: 82,
        color: newlyUnlockedSyn.accentColor,
        durationSec: 0.34,
      });
      this.ctx.renderer.effects.spawnBurst({
        x: player.x,
        y: player.y,
        color: newlyUnlockedSyn.accentColor,
        count: 16,
        speed: 145,
        size: 4.5,
        lifeSec: 0.52,
        shape: 'spark',
      });
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - player.radius - 28,
        text: `连携：${newlyUnlockedSyn.icon} ${newlyUnlockedSyn.nameZh}`,
        color: '#fde68a',
        isCrit: false,
        durationSec: 1.25,
      });
    } else {
      this.ctx.sound.play('upgrade');
      triggerHaptic(16, this.ctx.saveData.settings.hapticsEnabled);
      this.ctx.renderer.effects.spawnBurst({
        x: player.x,
        y: player.y,
        color:
          offered.rarity === 'epic'
            ? '#fb923c'
            : offered.rarity === 'rare'
              ? '#c084fc'
              : offered.rarity === 'uncommon'
                ? '#60a5fa'
                : '#fde047',
        count: offered.rarity === 'epic' ? 22 : 14,
        speed: 145,
        size: 5,
        lifeSec: 0.55,
        shape: 'spark',
      });
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - player.radius - 26,
        text: `${def.icon} ${title}`,
        color:
          offered.rarity === 'epic'
            ? '#fb923c'
            : offered.rarity === 'rare'
              ? '#d8b4fe'
              : offered.rarity === 'uncommon'
                ? '#93c5fd'
                : '#fef08a',
        isCrit: offered.rarity === 'rare' || offered.rarity === 'epic',
      });
      const descZh = formatBlessingDescZh(def, offered.rarity, this.ctx.runState.biomeId);
      this.ctx.showNotice(`${def.icon} 获得灶火祝福「${title}」：${descZh}`);
    }
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Returns current room's 4-directional exit doors (empty in kitchen). */
  getCurrentRoomExits(): readonly RoomExitDoor[] {
    return this.ctx.activeLayout.roomExits ?? [];
  }

  /** Public helper to enter a specific connected dungeon room by its unique slot/room ID. */
  enterRoomById(targetRoomId: string): boolean {
    if (
      this.ctx.sceneMachine.state !== 'dungeon' ||
      this.ctx.runState.settled ||
      this.areRoomDoorsLocked()
    ) {
      return false;
    }
    const door = this.ctx.activeLayout.roomExits?.find((d) => d.targetRoomId === targetRoomId);
    if (!door) return false;
    if (this.ctx.layerRooms.get(door.targetRoomId)?.sealed) {
      return false;
    }
    this.transitionToRoom(door);
    return true;
  }

  /** Public helper to enter an adjacent dungeon room in the given cardinal direction (first unsealed door on multi-door walls). */
  enterAdjacentRoom(direction: RoomExitDirection): boolean {
    if (
      this.ctx.sceneMachine.state !== 'dungeon' ||
      this.ctx.runState.settled ||
      this.areRoomDoorsLocked()
    ) {
      return false;
    }
    const door = this.ctx.activeLayout.roomExits?.find(
      (d) => d.direction === direction && !this.ctx.layerRooms.get(d.targetRoomId)?.sealed,
    );
    if (!door) return false;
    this.transitionToRoom(door);
    return true;
  }

  areRoomDoorsLocked(): boolean {
    if (this.ctx.runState.bossSpawned) {
      return true;
    }
    if (this.ctx.currentRoomId !== 'hub' && this.ctx.combatSystem.enemies.length > 0) {
      return true;
    }
    return false;
  }

  getSealedRoomIds(): readonly string[] {
    const sealed: string[] = [];
    for (const room of this.ctx.layerRooms.values()) {
      if (room.sealed) sealed.push(room.id);
    }
    return sealed;
  }

  initializeCurrentLayerRooms(biomeId: BiomeId, layerIndex: 1 | 2 | 3 | 4): void {
    this.ctx.layerRooms.clear();
    this.ctx.currentRoomId = 'hub';
    this.ctx.sound.setRoomAcoustics('hub');
    this.ctx.roomTransitionCooldownSec = 0.45;
    this.ctx.roomTransitionFreezeSec = 0;

    // Randomly spawn 1–4 side chambers per layer (50% / 34% / 11% / 5%), strictly on West/East walls.
    const countRoll = Math.random();
    let sideCount = MAX_SIDE_ROOMS_PER_LAYER;
    for (let i = 0; i < SIDE_ROOM_COUNT_THRESHOLDS.length; i += 1) {
      if (countRoll < SIDE_ROOM_COUNT_THRESHOLDS[i]!) {
        sideCount = MIN_SIDE_ROOMS_PER_LAYER + i;
        break;
      }
    }

    interface SideRoomSlotSpec {
      readonly id: 'west' | 'east' | 'west_top' | 'west_bottom' | 'east_top' | 'east_bottom';
      readonly direction: 'west' | 'east';
      readonly wallSlot: RoomWallSlot;
      readonly gx: -1 | 1;
      readonly gy: -1 | 0 | 1;
    }

    let chosenSlots: SideRoomSlotSpec[];
    if (sideCount === 1) {
      chosenSlots =
        Math.random() < 0.5
          ? [{ id: 'west', direction: 'west', wallSlot: 'center', gx: -1, gy: 0 }]
          : [{ id: 'east', direction: 'east', wallSlot: 'center', gx: 1, gy: 0 }];
    } else if (sideCount === 2) {
      chosenSlots =
        Math.random() < 0.5
          ? [
              { id: 'west', direction: 'west', wallSlot: 'center', gx: -1, gy: 0 },
              { id: 'east', direction: 'east', wallSlot: 'center', gx: 1, gy: 0 },
            ]
          : [
              { id: 'east', direction: 'east', wallSlot: 'center', gx: 1, gy: 0 },
              { id: 'west', direction: 'west', wallSlot: 'center', gx: -1, gy: 0 },
            ];
    } else if (sideCount === 3) {
      const doubleOnWest = Math.random() < 0.5;
      chosenSlots = doubleOnWest
        ? [
            { id: 'west_top', direction: 'west', wallSlot: 'top', gx: -1, gy: -1 },
            { id: 'west_bottom', direction: 'west', wallSlot: 'bottom', gx: -1, gy: 1 },
            { id: 'east', direction: 'east', wallSlot: 'center', gx: 1, gy: 0 },
          ]
        : [
            { id: 'west', direction: 'west', wallSlot: 'center', gx: -1, gy: 0 },
            { id: 'east_top', direction: 'east', wallSlot: 'top', gx: 1, gy: -1 },
            { id: 'east_bottom', direction: 'east', wallSlot: 'bottom', gx: 1, gy: 1 },
          ];
    } else {
      chosenSlots = [
        { id: 'west_top', direction: 'west', wallSlot: 'top', gx: -1, gy: -1 },
        { id: 'west_bottom', direction: 'west', wallSlot: 'bottom', gx: -1, gy: 1 },
        { id: 'east_top', direction: 'east', wallSlot: 'top', gx: 1, gy: -1 },
        { id: 'east_bottom', direction: 'east', wallSlot: 'bottom', gx: 1, gy: 1 },
      ];
    }

    // Strictly distinct side room themes across all 4 types (never repeat within a layer):
    // Layer 1: first 2 rooms prioritize treasure / curio in random order, 3rd-4th shuffle lair / sanctuary.
    // Layer 2-4: Fisher-Yates shuffle all 4 types and slice to sideCount.
    type SideRoomKind = 'treasure' | 'curio' | 'lair' | 'sanctuary';
    const allKinds: readonly SideRoomKind[] = ['treasure', 'curio', 'lair', 'sanctuary'];
    const distinctPool: SideRoomKind[] =
      layerIndex === 1
        ? [
            ...(Math.random() < 0.5
              ? (['treasure', 'curio'] as const)
              : (['curio', 'treasure'] as const)),
            ...(Math.random() < 0.5
              ? (['lair', 'sanctuary'] as const)
              : (['sanctuary', 'lair'] as const)),
          ]
        : (() => {
            const shuffled: SideRoomKind[] = [...allKinds];
            for (let i = shuffled.length - 1; i > 0; i -= 1) {
              const j = Math.floor(Math.random() * (i + 1));
              const tmp = shuffled[i]!;
              shuffled[i] = shuffled[j]!;
              shuffled[j] = tmp;
            }
            return shuffled;
          })();
    const sidePool: SideRoomKind[] = distinctPool.slice(0, sideCount);

    const hubExitSpecs = chosenSlots.map((slot, idx) => ({
      direction: slot.direction,
      wallSlot: slot.wallSlot,
      targetRoomId: slot.id,
      targetKind: sidePool[idx]!,
    }));
    const hubLayout = getDungeonRoomLayout({
      biomeId,
      layerIndex,
      roomKind: 'hub',
      exitSpecs: hubExitSpecs,
    });

    this.ctx.layerRooms.set('hub', {
      id: 'hub',
      gx: 0,
      gy: 0,
      kind: 'hub',
      layout: hubLayout,
      visited: true,
      bonusTimeClaimed: true,
      sanctuaryRewardClaimed: true,
      populated: true,
      sealed: false,
      enemies: [],
      chests: [],
      curios: [],
      scrolls: [],
      seasoningBags: [],
      emberCharcoalDrops: [],
      lootDrops: [],
      traps: [],
      descentPortal: null,
    });

    for (let i = 0; i < chosenSlots.length; i += 1) {
      const slot = chosenSlots[i]!;
      const kind = sidePool[i]!;
      const sideLayout = getDungeonRoomLayout({
        biomeId,
        layerIndex,
        roomKind: kind,
        exitSpecs: [
          {
            direction: OPPOSITE_EXIT_DIRECTION[slot.direction],
            wallSlot: 'center',
            targetRoomId: 'hub',
            targetKind: 'hub',
          },
        ],
      });
      this.ctx.layerRooms.set(slot.id, {
        id: slot.id,
        gx: slot.gx,
        gy: slot.gy,
        kind,
        layout: sideLayout,
        visited: false,
        bonusTimeClaimed: false,
        sanctuaryRewardClaimed: false,
        populated: false,
        sealed: false,
        enemies: [],
        chests: [],
        curios: [],
        scrolls: [],
        seasoningBags: [],
        emberCharcoalDrops: [],
        lootDrops: [],
        traps: [],
        descentPortal: null,
      });
    }

    this.ctx.loadSceneLayout(hubLayout);
    this.populateCurrentLayerObjects();
  }

  saveCurrentRoomEntities(): void {
    const room = this.ctx.layerRooms.get(this.ctx.currentRoomId);
    if (!room) return;
    room.enemies = [...this.ctx.combatSystem.enemies];
    room.chests = [...this.ctx.combatSystem.chests];
    room.curios = [...this.ctx.combatSystem.curios];
    room.scrolls = [...this.ctx.combatSystem.scrolls];
    room.seasoningBags = [...this.ctx.combatSystem.seasoningBags];
    room.emberCharcoalDrops = [...this.ctx.combatSystem.emberCharcoalDrops];
    room.lootDrops = [...this.ctx.combatSystem.lootDrops];
    room.traps = [...this.ctx.combatSystem.traps];
    room.descentPortal = this.ctx.combatSystem.descentPortal;
  }

  restoreRoomEntities(room: DungeonRoomRuntime): void {
    this.ctx.combatSystem.clearLayerEntities();
    this.ctx.combatSystem.enemies.push(...room.enemies);
    this.ctx.combatSystem.chests.push(...room.chests);
    this.ctx.combatSystem.curios.push(...room.curios);
    this.ctx.combatSystem.scrolls.push(...room.scrolls);
    this.ctx.combatSystem.seasoningBags.push(...room.seasoningBags);
    this.ctx.combatSystem.emberCharcoalDrops.push(...room.emberCharcoalDrops);
    this.ctx.combatSystem.lootDrops.push(...room.lootDrops);
    this.ctx.combatSystem.traps.push(...room.traps);
    this.ctx.combatSystem.descentPortal = room.descentPortal;
  }

  transitionToRoom(door: RoomExitDoor): void {
    const targetRoom = this.ctx.layerRooms.get(door.targetRoomId);
    if (!targetRoom || targetRoom.sealed) return;

    const prevRoomId = this.ctx.currentRoomId;
    const prevRoom = this.ctx.layerRooms.get(prevRoomId);
    this.saveCurrentRoomEntities();

    // Returning from a cleared side room to the hub permanently seals that side room's door
    let sealedPrevNameZh: string | null = null;
    if (prevRoom && prevRoom.kind !== 'hub' && targetRoom.kind === 'hub') {
      prevRoom.sealed = true;
      sealedPrevNameZh = ROOM_KIND_META[prevRoom.kind].nameZh;
    }

    this.ctx.currentRoomId = targetRoom.id;
    targetRoom.visited = true;

    this.ctx.activeLayout = targetRoom.layout;
    this.ctx.kitchenWalkTarget = null;
    const arrival = getRoomArrivalPoint(targetRoom.layout, door.direction, prevRoomId);
    this.ctx.movementSystem.placeAtPoint(arrival.x, arrival.y, targetRoom.layout);
    const player = this.ctx.movementSystem.getPlayerState();
    this.ctx.renderer.camera.snapTo(
      player.x,
      player.y,
      targetRoom.layout.width,
      targetRoom.layout.height,
    );

    if (!targetRoom.populated && targetRoom.kind !== 'hub') {
      targetRoom.populated = true;
      this.ctx.combatSystem.clearLayerEntities();
      this.ctx.spawnSystem.populateSideRoomObjects({
        roomKind: targetRoom.kind,
        biomeId: this.ctx.runState.biomeId,
        layerIndex: this.ctx.runState.layerIndex,
        layout: targetRoom.layout,
        playerX: player.x,
        playerY: player.y,
        greenGemMult: this.getEffectiveChestGreenGemMult(),
        enemies: this.ctx.combatSystem.enemies,
        chests: this.ctx.combatSystem.chests,
        curios: this.ctx.combatSystem.curios,
        seasoningBags: this.ctx.combatSystem.seasoningBags,
        onEliteSpawned: (elite) => {
          this.handleEliteSpawnedEffect(elite);
        },
      });
      this.saveCurrentRoomEntities();
    } else {
      this.restoreRoomEntities(targetRoom);
    }

    this.ctx.roomTransitionCooldownSec = ROOM_TRANSITION_COOLDOWN_SEC;
    this.ctx.roomTransitionFreezeSec = ROOM_TRANSITION_FREEZE_SEC;
    this.ctx.combatSystem.grantTransitionInvulnerability(0.55);
    this.ctx.renderer.triggerIrisTransition(0.5, 0.5, 0.22);
    this.ctx.sound.play('portal', { pitchScale: 1.25, volumeScale: 0.65 });
    const targetAcoustics = targetRoom.kind === 'sanctuary' ? 'hub' : targetRoom.kind;
    this.ctx.sound.setRoomAcoustics(targetAcoustics);

    if (!targetRoom.bonusTimeClaimed && targetRoom.kind !== 'hub') {
      let claimedSideRoomsThisLayer = 0;
      for (const room of this.ctx.layerRooms.values()) {
        if (room.kind !== 'hub' && room.bonusTimeClaimed) {
          claimedSideRoomsThisLayer += 1;
        }
      }
      const tierIdx = Math.min(
        claimedSideRoomsThisLayer,
        ROOM_FIRST_VISIT_BONUS_TIERS_SEC.length - 1,
      );
      const bonusSec = ROOM_FIRST_VISIT_BONUS_TIERS_SEC[tierIdx]!;
      targetRoom.bonusTimeClaimed = true;
      this.ctx.runState.timeRemainingSec += bonusSec;
      this.ctx.runState.durationSec = Math.max(
        this.ctx.runState.durationSec,
        this.ctx.runState.timeRemainingSec,
      );
      this.ctx.runState.roomsExplored += 1;
      const meta = ROOM_KIND_META[targetRoom.kind];
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - 36,
        text: `+${bonusSec}s 探索${meta.nameZh}！`,
        color: '#fde047',
        durationSec: 1.35,
      });
      this.ctx.showNotice(
        `${meta.icon} 发现${meta.nameZh}！探索续时 +${bonusSec}s · 击败室内怪物开启返回门`,
      );
    } else if (sealedPrevNameZh) {
      this.ctx.showNotice(`✓ 「${sealedPrevNameZh}」已探索封门，继续征战主厅！`);
    }

    // Returning to Hub on Layer 4 after completing kill quota spawns the Boss immediately
    if (
      targetRoom.kind === 'hub' &&
      this.ctx.runState.layerIndex === 4 &&
      this.ctx.runState.layerKills >= this.getLayerKillTarget() &&
      !this.ctx.runState.bossSpawned &&
      !this.ctx.runState.bigChestSpawned
    ) {
      this.spawnLayer4Boss();
    }

    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
  }

  collectAllRoomsRemainingLoot(options?: { readonly includeScrollsAndSpices?: boolean }): void {
    const includeExtras = options?.includeScrollsAndSpices ?? false;
    this.ctx.combatSystem.collectAllRemainingLoot((id, qty) => this.ctx.creditIngredient(id, qty));
    if (includeExtras) {
      this.ctx.combatSystem.collectAllRemainingSpiceBags((qty) => this.ctx.creditSpiceBags(qty));
      this.ctx.combatSystem.collectAllRemainingEmberCharcoal((qty) =>
        this.ctx.creditEmberCharcoal(qty),
      );
      this.ctx.combatSystem.collectAllRemainingScrolls((recipeId) => {
        if (this.ctx.unlockRecipe(recipeId)) {
          this.ctx.runState.unlockedRecipeIds.push(recipeId);
        }
      });
    }
    for (const [roomId, room] of this.ctx.layerRooms) {
      if (roomId === this.ctx.currentRoomId) continue;
      for (const drop of room.lootDrops) {
        if (drop.quantity > 0) {
          this.ctx.creditIngredient(drop.ingredientId, drop.quantity);
        }
      }
      room.lootDrops.length = 0;
      if (includeExtras) {
        for (const bag of room.seasoningBags) {
          if (!bag.collected && bag.quantity > 0) {
            bag.collected = true;
            this.ctx.creditSpiceBags(bag.quantity);
          }
        }
        room.seasoningBags.length = 0;
        for (const drop of room.emberCharcoalDrops) {
          if (!drop.collected && drop.quantity > 0) {
            drop.collected = true;
            this.ctx.creditEmberCharcoal(drop.quantity);
          }
        }
        room.emberCharcoalDrops.length = 0;
        for (const scroll of room.scrolls) {
          if (!scroll.collected) {
            scroll.collected = true;
            if (this.ctx.unlockRecipe(scroll.recipeId)) {
              this.ctx.runState.unlockedRecipeIds.push(scroll.recipeId);
            }
          }
        }
        room.scrolls.length = 0;
      }
    }
  }

  populateCurrentLayerObjects(): void {
    const player = this.ctx.movementSystem.getPlayerState();
    const difficultyConfig = getDifficultyConfig(this.ctx.runState.difficulty);
    this.ctx.spawnSystem.populateLayerObjects({
      biomeId: this.ctx.runState.biomeId,
      layerIndex: this.ctx.runState.layerIndex,
      layout: this.ctx.activeLayout,
      playerX: player.x,
      playerY: player.y,
      unlockedRecipes: this.ctx.saveData.unlockedRecipes,
      excludedScrollRecipeIds: this.ctx.runState.seenScrollRecipeIds,
      scrollPityBonus: this.ctx.scrollMissStreak * 0.2,
      onScrollSpawned: (recipeId) => {
        this.ctx.runState.seenScrollRecipeIds.add(recipeId);
      },
      onScrollOutcome: (spawned) => {
        this.ctx.scrollMissStreak = spawned ? 0 : this.ctx.scrollMissStreak + 1;
      },
      chestSpawnBonus:
        this.ctx.effectiveStats.chestSpawnBonus + this.ctx.cachedBlessingMods.extraChestsPerLayer,
      greenGemMult: this.getEffectiveChestGreenGemMult(),
      floorSpiceChanceBonus: this.ctx.effectiveStats.floorSpiceChanceBonus,
      emberCharcoalDropBonusChance: this.ctx.effectiveStats.emberCharcoalDropBonusChance,
      difficultyConfig,
      chests: this.ctx.combatSystem.chests,
      scrolls: this.ctx.combatSystem.scrolls,
      traps: this.ctx.combatSystem.traps,
      seasoningBags: this.ctx.combatSystem.seasoningBags,
      curios: this.ctx.combatSystem.curios,
    });

    applyDifficultyToTraps(this.ctx.combatSystem.traps, difficultyConfig);
  }

  getLayerKillTarget(): number {
    const layer = BIOMES_BY_ID.get(this.ctx.runState.biomeId)?.layers[
      this.ctx.runState.layerIndex - 1
    ];
    const base = layer?.clearKillTarget ?? 10;
    return Math.max(
      4,
      Math.round(
        base * this.ctx.effectiveStats.portalQuotaMult * this.ctx.cachedBlessingMods.quotaMult,
      ),
    );
  }

  checkLayerObjectiveProgress(): void {
    const target = this.getLayerKillTarget();
    if (this.ctx.runState.layerKills < target) {
      return;
    }

    if (this.ctx.runState.layerIndex < 4) {
      const nextLayer = (this.ctx.runState.layerIndex + 1) as 2 | 3 | 4;
      if (this.ctx.currentRoomId === 'hub') {
        if (!this.ctx.combatSystem.descentPortal) {
          this.ctx.combatSystem.descentPortal = this.ctx.spawnSystem.createDescentPortal({
            layout: this.ctx.activeLayout,
            targetLayer: nextLayer,
          });
          this.ctx.sound.play('portal');
          this.ctx.showNotice(`🌀 击杀达标！中央传送门已开启，站定 0.45s 进入第 ${nextLayer} 层`);
        }
      } else {
        const hubRoom = this.ctx.layerRooms.get('hub');
        if (hubRoom && !hubRoom.descentPortal) {
          hubRoom.descentPortal = this.ctx.spawnSystem.createDescentPortal({
            layout: hubRoom.layout,
            targetLayer: nextLayer,
          });
          this.ctx.sound.play('portal');
          this.ctx.showNotice(`🌀 击杀达标！主厅中央传送门已开启，返回主厅进入第 ${nextLayer} 层`);
        }
      }
    } else if (!this.ctx.runState.bossSpawned && !this.ctx.runState.bigChestSpawned) {
      if (this.ctx.currentRoomId === 'hub') {
        this.spawnLayer4Boss();
      } else {
        this.ctx.showNotice('👑 击杀达标！生态头领已在主战厅现身，返回主厅迎战！');
      }
    }
  }

  spawnLayer4Boss(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (this.ctx.combatSystem.enemies.some((e) => e.isBoss)) {
      return false;
    }
    const boss = this.ctx.spawnSystem.spawnBiomeBoss({
      biomeId: this.ctx.runState.biomeId,
      layout: this.ctx.activeLayout,
      enemies: this.ctx.combatSystem.enemies,
      overridePos,
    });
    if (!boss) {
      this.spawnLayer4BigChest();
      return false;
    }
    this.ctx.runState.bossSpawned = true;
    this.ctx.sound.setBossActive(true);
    this.ctx.sound.play('hammer');
    this.ctx.sound.play('portal');
    this.ctx.renderer.camera.triggerShake(6.5, 0.28);
    this.ctx.renderer.effects.spawnShockwave({
      x: boss.x,
      y: boss.y,
      radius: Math.max(82, boss.radius * 2.3),
      color: '#ef4444',
      durationSec: 0.55,
    });
    this.ctx.renderer.effects.spawnBurst({
      x: boss.x,
      y: boss.y,
      color: '#facc15',
      count: 22,
      speed: 185,
      size: 5.5,
      lifeSec: 0.62,
      shape: 'spark',
    });
    const bossName = boss.bossNameZh ?? '生态头领';
    this.ctx.showLayerBanner(`👑 ${bossName} 现身！`);
    this.ctx.showNotice(`👑 ${bossName} 现身！击败头领即可自动拾取全场道具并凯旋通关`);
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  spawnLayer4BigChest(
    overrideHp?: number,
    overridePos?: { readonly x: number; readonly y: number },
  ): void {
    this.ctx.runState.bigChestSpawned = true;
    this.ctx.spawnSystem.spawnBigChest({
      biomeId: this.ctx.runState.biomeId,
      layerIndex: this.ctx.runState.layerIndex,
      layout: this.ctx.activeLayout,
      greenGemMult: this.getEffectiveChestGreenGemMult(),
      chests: this.ctx.combatSystem.chests,
      overrideHp,
      overridePos,
    });
    this.ctx.sound.play('portal');
    this.ctx.showNotice(
      overrideHp === 1
        ? '👑 头领已击败！一刀击破黄金大宝箱通关（时间到也会自动爆开）'
        : '👑 第 4 层黄金大宝箱已出现！击破宝箱并清扫剩余怪物即可通关',
    );
  }

  handleRunTimeout(): boolean {
    if (this.ctx.runState.bossDefeated) {
      if (this.ctx.runState.bigChestSpawned && !this.ctx.runState.bigChestOpened) {
        this.ctx.combatSystem.forceOpenUnopenedBigChest({
          onChestOpened: (chest) => {
            this.ctx.creditGreenGems(chest.greenGems);
          },
          onSpiceBagCollected: (qty) => {
            this.ctx.creditSpiceBags(qty);
          },
          onPlaySfx: (kind, worldX, options) => {
            this.ctx.sound.play(kind, { ...options, pan: this.ctx.computeStereoPan(worldX) });
          },
          onCameraShake: (intensity, sec) => {
            this.ctx.renderer.camera.triggerShake(intensity, sec);
          },
          onParticles: (opts) => {
            this.ctx.renderer.effects.spawnBurst(opts);
          },
          onFloatingText: (x, y, text, color, meta) => {
            this.ctx.renderer.effects.spawnFloatingText({ x, y, text, color, ...meta });
          },
        });
        this.ctx.runState.bigChestOpened = true;
      }
      return this.settleRun('biome_cleared');
    }
    return this.settleRun('timeout');
  }

  advanceToNextLayer(offerBlessing: boolean = false): void {
    if (this.ctx.runState.layerIndex >= 4) return;
    // Auto-collect any remaining floor loot drops across all rooms before clearing layer entities
    this.collectAllRoomsRemainingLoot();

    const nextLayer = (this.ctx.runState.layerIndex + 1) as 2 | 3 | 4;
    this.ctx.runState.layerIndex = nextLayer;
    this.ctx.runState.layerKills = 0;
    this.ctx.runState.layerKillTimeRecoveredSec = 0;
    this.ctx.runState.layerTreasureVaultSpiceClaimed = false;

    // Chrono Warp Gate skill + Tempest Breach synergy: restore countdown time & heal on layer descent
    const portalRefundSec = this.ctx.effectiveStats.portalTimeRefundSec;
    const totalDescentTimeBonus =
      portalRefundSec + this.ctx.cachedBlessingMods.tempestDescentTimeSec;
    if (totalDescentTimeBonus > 0) {
      this.ctx.runState.timeRemainingSec += totalDescentTimeBonus;
      if (this.ctx.runState.timeRemainingSec > this.ctx.runState.durationSec) {
        this.ctx.runState.durationSec = this.ctx.runState.timeRemainingSec;
      }
      if (portalRefundSec > 0) {
        const p = this.ctx.movementSystem.getPlayerState();
        this.ctx.renderer.effects.spawnFloatingText({
          x: p.x,
          y: p.y - p.radius - 28,
          text: `⏱️ 折跃回时 +${portalRefundSec}s`,
          color: '#38bdf8',
          isCrit: true,
        });
      }
    }
    if (this.ctx.cachedBlessingMods.tempestDescentHealHats > 0) {
      this.ctx.combatSystem.healPlayerAmount(
        this.ctx.cachedBlessingMods.tempestDescentHealHats * HP_PER_CHEF_HAT,
      );
    }

    // Canonical Steam Chef Knight rule: Layers 1–4 share one continuous countdown timer.
    this.ctx.combatSystem.clearLayerEntities();
    this.ctx.combatSystem.syncPlayerStats(
      this.ctx.effectiveStats,
      this.ctx.damageDebugMult,
      this.ctx.saveData.settings.compactCone,
      this.ctx.getLayerDamageMult(),
      this.ctx.cachedBlessingMods,
    );
    this.ctx.combatSystem.grantTransitionInvulnerability();
    this.ctx.spawnSystem.resetForNextLayer();
    this.initializeCurrentLayerRooms(this.ctx.runState.biomeId, nextLayer);
    this.ctx.renderer.triggerIrisTransition(0.5, 0.5, 0.32);
    this.ctx.sound.play('portal');
    if (nextLayer === 4) {
      this.ctx.sound.preloadBossBgm();
    }

    if (
      this.ctx.cachedBlessingMods.tempestDescentTimeSec > 0 ||
      this.ctx.cachedBlessingMods.tempestDescentHealHats > 0
    ) {
      const p = this.ctx.movementSystem.getPlayerState();
      this.ctx.renderer.effects.spawnFloatingText({
        x: p.x,
        y: p.y - p.radius - 28,
        text: `⏱️ 疾风破阵 +${this.ctx.cachedBlessingMods.tempestDescentTimeSec}s · +${this.ctx.cachedBlessingMods.tempestDescentHealHats}帽`,
        color: '#d8b4fe',
        isCrit: true,
      });
    }

    const biome = BIOMES_BY_ID.get(this.ctx.runState.biomeId);
    const bonusPct = Math.round((this.ctx.getLayerDamageMult() - 1) * 100);
    this.ctx.showLayerBanner(
      `${biome?.nameZh ?? this.ctx.runState.biomeId} · 第 ${nextLayer}/4 层 · 过门增伤 +${bonusPct}%`,
    );

    this.ctx.eventBus.emit('layer:advanced', {
      biomeId: this.ctx.runState.biomeId,
      layerIndex: nextLayer,
    });
    this.ctx.showNotice(`⬇️ 已进入第 ${nextLayer}/4 层！总倒计时延续 · 过门增伤 +${bonusPct}%`);

    if (offerBlessing) {
      const hp = this.ctx.combatSystem.playerHealth;
      const hpRatio = hp.max > 0 ? hp.current / hp.max : 1;
      const equippedWeapon = getWeaponDef(this.ctx.saveData.equippedWeaponId);
      const choices = rollBlessingChoices({
        nextLayer,
        offeredIdsThisRun: this.ctx.runState.offeredBlessingIds,
        activeBlessingIds: new Set(this.ctx.runState.activeBlessings.map((b) => b.id)),
        preferredBlessingIds: new Set(equippedWeapon.preferredBlessings),
        hpRatio,
      });
      for (const c of choices) {
        this.ctx.runState.offeredBlessingIds.add(c.id);
      }
      this.ctx.runState.pendingBlessingChoices = choices;
      this.ctx.activeModal = 'blessing';
      this.ctx.input.clearAll();
      this.ctx.sound.play('ui_open');
    }

    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
  }

  settleRun(reason: RunEndReason): boolean {
    if (this.ctx.runState.settled || this.ctx.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const finalReason: RunEndReason =
      this.ctx.runState.bigChestOpened || this.ctx.runState.bossDefeated ? 'biome_cleared' : reason;
    this.ctx.runState.settled = true;
    this.ctx.runState.active = false;
    this.ctx.runState.pendingBlessingChoices = [];
    this.ctx.runState.activeBlessings = [];
    this.ctx.runState.offeredBlessingIds.clear();
    this.ctx.runState.shieldCharges = 0;
    this.ctx.cachedBlessingMods = NEUTRAL_BLESSING_MODIFIERS;
    this.ctx.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);

    // Auto-collect all unpicked floor loot drops across all rooms before resetting the dungeon
    this.collectAllRoomsRemainingLoot({
      includeScrollsAndSpices: finalReason === 'biome_cleared',
    });
    this.ctx.layerRooms.clear();
    this.ctx.currentRoomId = 'hub';
    this.ctx.sound.setRoomAcoustics('hub');

    const biome = BIOMES_BY_ID.get(this.ctx.runState.biomeId);
    const triggeredEnding = false;
    let newlyUnlockedBiomeId: BiomeId | null = null;

    if (finalReason === 'biome_cleared' && biome) {
      // Layer 4 clear counts toward clear_layers quests as well
      this.ctx.progressionSystem.recordMetric(this.ctx.saveData.activeQuests, 'clear_layers', 1, {
        biomeId: biome.id,
      });

      let biomeProgressionChanged = false;
      if (!this.ctx.saveData.clearedBiomes.includes(biome.id)) {
        this.ctx.saveData.clearedBiomes.push(biome.id);
        biomeProgressionChanged = true;
      }
      if (
        this.ctx.runState.difficulty === 'spicy' &&
        !this.ctx.saveData.spicyClearedBiomes.includes(biome.id)
      ) {
        this.ctx.saveData.spicyClearedBiomes.push(biome.id);
      }
      const nextBiome = BIOMES.find((b) => b.unlockByClearingBiome === biome.id);
      if (nextBiome && !this.ctx.saveData.unlockedBiomes.includes(nextBiome.id)) {
        this.ctx.saveData.unlockedBiomes.push(nextBiome.id);
        this.ctx.saveData.selectedBiomeId = nextBiome.id;
        newlyUnlockedBiomeId = nextBiome.id;
        biomeProgressionChanged = true;
      }
      if (biomeProgressionChanged) {
        this.ctx.invalidateDerivedCaches({ skills: true, feast: true, critic: true });
      }
      this.ctx.unlockAchievement(biome.clearAchievementId);
      this.ctx.syncUnlockedWeapons(true);
    }

    // Per-run quest refresh: rotate incomplete quests while preserving completed claimable ones
    this.ctx.progressionSystem.refreshQuestsForNewRun(
      this.ctx.saveData.activeQuests,
      this.ctx.saveData.unlockedBiomes.length,
    );

    // Personal Best Records per biome (best clear remaining time & best single-run kills)
    const runBiomeId = this.ctx.runState.biomeId;
    const prevRec = this.ctx.saveData.biomeBestRecords[runBiomeId];
    const clearRemSec =
      finalReason === 'biome_cleared'
        ? Math.max(0, Math.round(this.ctx.runState.timeRemainingSec * 10) / 10)
        : undefined;
    const newKillsRecord =
      this.ctx.runState.enemiesDefeated > 0 &&
      this.ctx.runState.enemiesDefeated > (prevRec?.bestRunKills ?? 0);
    const newClearTimeRecord =
      clearRemSec !== undefined &&
      (prevRec?.bestClearRemainingSec === undefined || clearRemSec > prevRec.bestClearRemainingSec);
    if (this.ctx.runState.enemiesDefeated > 0 || clearRemSec !== undefined) {
      const nextBestKills = Math.max(prevRec?.bestRunKills ?? 0, this.ctx.runState.enemiesDefeated);
      const nextBestClear =
        clearRemSec !== undefined
          ? Math.max(prevRec?.bestClearRemainingSec ?? -1, clearRemSec)
          : prevRec?.bestClearRemainingSec;
      this.ctx.saveData.biomeBestRecords[runBiomeId] =
        nextBestClear !== undefined
          ? { bestRunKills: nextBestKills, bestClearRemainingSec: nextBestClear }
          : { bestRunKills: nextBestKills };
    }

    // Daily Featured Weapon ("今日趁手神兵") first-run spice bounty once 10+ kills or biome cleared
    if (
      this.ctx.runState.featuredWeaponBonusActive &&
      this.ctx.saveData.dailyFeaturedWeaponClaimedDay !== this.ctx.runState.featuredWeaponDay &&
      (finalReason === 'biome_cleared' || this.ctx.runState.enemiesDefeated >= 10)
    ) {
      this.ctx.saveData.dailyFeaturedWeaponClaimedDay = this.ctx.runState.featuredWeaponDay;
      this.ctx.saveData.seasoningBags += 1;
      this.ctx.runState.spiceBagsCollected += 1;
      const featuredDef = getWeaponDef(this.ctx.saveData.equippedWeaponId);
      this.ctx.showNotice(
        `🔥 今日趁手神兵「${featuredDef.nameZh}」首战赏金：额外获赠 +1 🌶️ 香料袋！`,
      );
    }

    this.ctx.saveData.totalRunsCompleted += 1;
    this.ctx.saveManager.save(this.ctx.saveData);

    this.ctx.lastRunSummary = {
      biomeId: this.ctx.runState.biomeId,
      difficulty: this.ctx.runState.difficulty,
      reachedLayer: this.ctx.runState.layerIndex,
      reason: finalReason,
      enemiesDefeated: this.ctx.runState.enemiesDefeated,
      elitesDefeated: this.ctx.runState.elitesDefeated,
      greenGemsCollected: this.ctx.runState.greenGemsCollected,
      spiceBagsCollected: this.ctx.runState.spiceBagsCollected,
      emberCharcoalGained: this.ctx.runState.emberCharcoalGained,
      collectedIngredients: { ...this.ctx.runState.collectedIngredients },
      unlockedRecipeIds: [...this.ctx.runState.unlockedRecipeIds],
      newlyUnlockedBiomeId,
      triggeredEnding,
      damageBreakdown: this.ctx.combatSystem.getDamageBreakdown(),
      ...(clearRemSec !== undefined ? { clearRemainingSec: clearRemSec } : {}),
      ...(newClearTimeRecord ? { newClearTimeRecord: true } : {}),
      ...(newKillsRecord ? { newKillsRecord: true } : {}),
    };

    this.ctx.eventBus.emit('run:ended', {
      biomeId: this.ctx.runState.biomeId,
      reason: finalReason,
      reachedLayer: this.ctx.runState.layerIndex,
    });

    this.ctx.combatSystem.setDifficulty(DEFAULT_DUNGEON_DIFFICULTY);
    this.ctx.combatSystem.resetRun();
    this.ctx.spawnSystem.resetRun();
    this.ctx.renderer.effects.clear();
    this.ctx.eventBus.clearScope('run');

    this.ctx.sceneMachine.transition('result', this);
    if (!(finalReason === 'biome_cleared' && this.ctx.runState.bossDefeated)) {
      this.ctx.sound.play(finalReason === 'biome_cleared' ? 'result_victory' : 'result_return');
    }
    if (triggeredEnding) {
      this.ctx.activeModal = 'ending';
    }
    this.ctx.markSnapshotDirty();
    this.ctx.flushSnapshotNow();
    return true;
  }

  handleEliteSpawnedEffect(elite: EnemyEntity): void {
    const pan = this.ctx.computeStereoPan(elite.x);
    this.ctx.sound.play('crit', { pan, pitchScale: 1.25, volumeScale: 0.78 });
    this.ctx.renderer.effects.spawnShockwave({
      x: elite.x,
      y: elite.y,
      radius: Math.max(48, elite.radius * 2.2),
      color: '#facc15',
      durationSec: 0.42,
    });
    this.ctx.renderer.effects.spawnBurst({
      x: elite.x,
      y: elite.y,
      color: '#fde047',
      count: 14,
      speed: 145,
      size: 5,
      lifeSec: 0.5,
      shape: 'spark',
    });
    this.ctx.renderer.effects.spawnFloatingText({
      x: elite.x,
      y: elite.y - elite.radius - 26,
      text: '👑 精英食材怪！',
      color: '#fde047',
      isCrit: true,
    });
  }

  handleEnemyDefeatedMeta(
    enemyDefId: string,
    meta?: {
      readonly isElite: boolean;
      readonly isBoss?: boolean;
      readonly bossId?: BossId;
      readonly x: number;
      readonly y: number;
    },
  ): void {
    this.ctx.runState.enemiesDefeated += 1;

    // Bestiary persistent kill counters
    if (meta?.isBoss) {
      const resolvedBossId = meta.bossId ?? BIOME_BOSS_BY_BIOME.get(this.ctx.runState.biomeId)?.id;
      if (resolvedBossId) {
        this.ctx.saveData.bossKillCounts[resolvedBossId] =
          (this.ctx.saveData.bossKillCounts[resolvedBossId] ?? 0) + 1;
        this.ctx.saveManager.markDirty();
      }
    } else if (enemyDefId && ENEMIES_BY_ID.has(enemyDefId)) {
      this.ctx.saveData.enemyKillCounts[enemyDefId] =
        (this.ctx.saveData.enemyKillCounts[enemyDefId] ?? 0) + 1;
      this.ctx.saveManager.markDirty();
    }

    // Weapon Mastery persistent weighted kill counter (enemy = +1, boss = +10; composes featured weapon & difficulty)
    const equippedWeapon = getWeaponDef(this.ctx.saveData.equippedWeaponId);
    const prevWeaponKills = this.ctx.saveData.weaponKillCounts[equippedWeapon.id] ?? 0;
    const baseKillWeight = meta?.isBoss ? WEAPON_MASTERY_BOSS_KILL_WEIGHT : 1;
    const difficultyConfig = getDifficultyConfig(this.ctx.runState.difficulty);
    const featuredMult = this.ctx.runState.featuredWeaponBonusActive
      ? DAILY_FEATURED_WEAPON_MASTERY_MULT
      : 1;
    const totalMasteryMult = featuredMult * difficultyConfig.weaponMasteryMult;
    let weaponKillWeight = baseKillWeight;
    if (totalMasteryMult !== 1) {
      const rawGain = baseKillWeight * totalMasteryMult + this.ctx.runState.masteryCarryFrac;
      weaponKillWeight = Math.floor(rawGain + 1e-9);
      this.ctx.runState.masteryCarryFrac = Math.max(0, rawGain - weaponKillWeight);
    }
    const nextWeaponKills = prevWeaponKills + weaponKillWeight;
    this.ctx.saveData.weaponKillCounts[equippedWeapon.id] = nextWeaponKills;
    this.ctx.saveManager.markDirty();
    const prevMasteryStars = getWeaponMastery(prevWeaponKills).stars;
    const nextMastery = getWeaponMastery(nextWeaponKills);
    if (nextMastery.stars > prevMasteryStars) {
      this.ctx.combatSystem.setEquippedWeaponProgress(
        nextWeaponKills,
        (this.ctx.saveData.refinedWeapons[equippedWeapon.id] ?? 0) > 0,
      );
      this.ctx.recomputeStats();
      const starsText = '★'.repeat(nextMastery.stars);
      const globalDetail =
        nextMastery.stars === 3 ? '全局普攻 +0.75% · 移速 +1.5%' : '全局普攻 +0.75%';
      this.ctx.showNotice(
        `${equippedWeapon.icon} 兵器精通提升！「${equippedWeapon.nameZh}」达成 ${starsText}（${globalDetail} · 专属 ${equippedWeapon.masteryPerStar.perStarDescZh}）`,
      );
      if (
        nextMastery.stars >= WEAPON_MASTERY_MAX_STARS &&
        areAllWeaponsMaxMastered(this.ctx.saveData.weaponKillCounts)
      ) {
        this.ctx.unlockAchievement('weapon_mastery_legend');
      }
    }

    // Momentum Dash blessing: recover countdown time per kill up to per-layer cap
    const killBonusSec = this.ctx.cachedBlessingMods.killTimeBonusSec;
    const killCapSec = this.ctx.cachedBlessingMods.killTimeLayerCapSec;
    if (
      killBonusSec > 0 &&
      killCapSec > 0 &&
      this.ctx.runState.layerKillTimeRecoveredSec < killCapSec
    ) {
      const grant = Math.min(
        killBonusSec,
        killCapSec - this.ctx.runState.layerKillTimeRecoveredSec,
      );
      if (grant > 0) {
        this.ctx.runState.layerKillTimeRecoveredSec += grant;
        this.ctx.runState.timeRemainingSec += grant;
        if (this.ctx.runState.timeRemainingSec > this.ctx.runState.durationSec) {
          this.ctx.runState.durationSec = this.ctx.runState.timeRemainingSec;
        }
      }
    }

    if (meta?.isBoss) {
      this.ctx.runState.bossDefeated = true;
      // Stop Boss BGM directly instead of switching back to normal dungeon BGM
      this.ctx.sound.setSceneMusic('none');
      this.ctx.sound.triggerBossDefeatSweep({ pan: this.ctx.computeStereoPan(meta.x) });
      this.ctx.sound.play('result_victory');
      for (const room of this.ctx.layerRooms.values()) {
        if (room.id !== 'hub') {
          room.sealed = true;
        }
      }
      const bossDef = meta.bossId
        ? BIOME_BOSSES_BY_ID.get(meta.bossId)
        : BIOME_BOSS_BY_BIOME.get(this.ctx.runState.biomeId);
      const bonusGems = this.scaleRunCurrencyReward(bossDef?.bonusGreenGems ?? 2);
      this.ctx.creditGreenGems(bonusGems);
      this.ctx.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 54,
        text: `+${bonusGems}`,
        color: '#4ade80',
        isCrit: true,
        iconUrl: getCurrencySpriteUrl('greenGems'),
      });
      triggerHaptic([28, 24, 52], this.ctx.saveData.settings.hapticsEnabled);
      this.ctx.triggerSlowMo(0.75);
      this.ctx.renderer.camera.triggerZoomPulse(1.08, 0.72);
      this.ctx.combatSystem.grantTransitionInvulnerability(3.0);
      this.ctx.runState.victorySettleTimerSec = 1.45;
      this.ctx.showLayerBanner('👑 头领击破 · 凯旋结算中！');
      this.ctx.showNotice('🏆 头领已击败！正在回收全场道具，即将进入结算…');
      this.ctx.markSnapshotDirty();
    } else if (meta?.isElite) {
      this.ctx.runState.elitesDefeated += 1;
      this.ctx.runState.layerKills += ELITE_ENEMY_CONFIG.killQuotaValue;
      const biomeOrder = BIOMES_BY_ID.get(this.ctx.runState.biomeId)?.order ?? 1;
      const baseEliteGems =
        biomeOrder >= ELITE_ENEMY_CONFIG.bonusGreenGemsLateMinBiomeOrder
          ? ELITE_ENEMY_CONFIG.bonusGreenGemsLate
          : ELITE_ENEMY_CONFIG.bonusGreenGemsBase;
      const bonusGems = this.scaleRunCurrencyReward(baseEliteGems);
      this.ctx.creditGreenGems(bonusGems);
      this.ctx.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 44,
        text: `+${bonusGems}`,
        color: '#4ade80',
        iconUrl: getCurrencySpriteUrl('greenGems'),
      });
      triggerHaptic([18, 22, 38], this.ctx.saveData.settings.hapticsEnabled);
    } else {
      this.ctx.runState.layerKills += 1;
    }

    // Golden Hunt synergy: Elites & Biome Bosses burst +2 extra ingredients & biome-scaled Green Gems
    if (
      (meta?.isBoss || meta?.isElite) &&
      (this.ctx.cachedBlessingMods.goldenHuntExtraIngredients > 0 ||
        this.ctx.cachedBlessingMods.goldenHuntExtraGems > 0)
    ) {
      const enemyDef = ENEMIES_BY_ID.get(enemyDefId);
      const biomeIngredients = INGREDIENTS.filter(
        (ing) => ing.biomeId === this.ctx.runState.biomeId,
      );
      const bonusIngId =
        enemyDef?.guaranteedDrop.ingredientId ??
        biomeIngredients[biomeIngredients.length - 1]?.id ??
        'mushroom';
      if (this.ctx.cachedBlessingMods.goldenHuntExtraIngredients > 0) {
        this.ctx.creditIngredient(
          bonusIngId,
          this.ctx.cachedBlessingMods.goldenHuntExtraIngredients,
        );
      }
      const goldenHuntGems =
        this.ctx.cachedBlessingMods.goldenHuntExtraGems > 0
          ? getGoldenHuntBonusGems(this.ctx.runState.biomeId)
          : 0;
      if (goldenHuntGems > 0) {
        this.ctx.creditGreenGems(goldenHuntGems);
      }
      this.ctx.renderer.effects.spawnBurst({
        x: meta.x,
        y: meta.y,
        color: '#fbbf24',
        count: 16,
        speed: 170,
        size: 4.5,
        lifeSec: 0.48,
        shape: 'confetti',
      });
      this.ctx.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 68,
        text: `👑 黄金猎宴 +${this.ctx.cachedBlessingMods.goldenHuntExtraIngredients}食材 +${goldenHuntGems}绿宝石`,
        color: '#fde047',
        isCrit: true,
        iconUrl: getCurrencySpriteUrl('greenGems'),
      });
    }

    // Exclusive Boss Weapon Refinement Material Drop (4% base + 1% pity, guaranteed on 30th defeat).
    // Mutually exclusive with Boss Trophy: when a refinement material drops, skip Boss Trophy roll this kill.
    let bossDroppedRefinementMaterial = false;
    if (meta?.isBoss) {
      const bossId = meta.bossId ?? BIOME_BOSS_BY_BIOME.get(this.ctx.runState.biomeId)?.id;
      const refinementWeapon = getWeaponByRefinementBossId(bossId);
      if (
        refinementWeapon &&
        (this.ctx.saveData.weaponRefinementMaterials[refinementWeapon.id] ?? 0) === 0 &&
        (this.ctx.saveData.refinedWeapons[refinementWeapon.id] ?? 0) === 0
      ) {
        const currentMiss = this.ctx.saveData.weaponRefinementPityCounts[refinementWeapon.id] ?? 0;
        const dropChance = getWeaponRefinementDropChance(currentMiss);
        if (Math.random() < dropChance) {
          bossDroppedRefinementMaterial = true;
          this.ctx.saveData.weaponRefinementMaterials[refinementWeapon.id] = 1;
          this.ctx.saveData.weaponRefinementPityCounts[refinementWeapon.id] = 0;
          this.ctx.saveManager.markDirty();
          const sourceBoss = bossId ? BIOME_BOSSES_BY_ID.get(bossId) : undefined;
          const refDef = refinementWeapon.refinement;
          this.ctx.trophyToastSeq += 1;
          this.ctx.trophyToast = {
            id: this.ctx.trophyToastSeq,
            trophyId: refDef.materialId,
            nameZh: refDef.materialNameZh,
            sourceNameZh: sourceBoss?.nameZh ?? '生态头领',
            isBoss: true,
            isNew: true,
            kind: 'refinement',
            weaponId: refinementWeapon.id,
          };
          this.ctx.trophyToastTimerSec = 4.6;
          this.ctx.trophyFlashTimerSec = 0.9;
          this.ctx.sound.play('result_victory');
          this.ctx.sound.play('upgrade');
          this.ctx.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 135,
            color: '#fef08a',
            durationSec: 0.45,
          });
          this.ctx.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 210,
            color: '#f59e0b',
            durationSec: 0.72,
          });
          this.ctx.renderer.effects.spawnBurst({
            x: meta.x,
            y: meta.y - 16,
            color: '#fde047',
            count: 36,
            speed: 230,
            size: 5.5,
            lifeSec: 0.85,
            shape: 'spark',
          });
          this.ctx.renderer.effects.spawnFloatingText({
            x: meta.x,
            y: meta.y - 76,
            text: `✨ 精炼秘材「${refDef.materialNameZh}」！`,
            color: '#fef08a',
            isCrit: true,
            durationSec: 1.85,
          });
          this.ctx.showNotice(
            `✨ 获得精炼秘材「${refDef.materialNameZh}」！回厨房兵器架可精炼「${refinementWeapon.nameZh}」`,
          );
          this.ctx.markSnapshotDirty();
        } else {
          this.ctx.saveData.weaponRefinementPityCounts[refinementWeapon.id] = currentMiss + 1;
          this.ctx.saveManager.markDirty();
        }
      }
    }

    // Rare Monster/Boss Trophy Drop with hidden bad-luck protection (35th elite / 14th boss guaranteed)
    if (!bossDroppedRefinementMaterial && (meta?.isBoss || meta?.isElite)) {
      const sourceId = meta.isBoss
        ? (meta.bossId ?? BIOME_BOSS_BY_BIOME.get(this.ctx.runState.biomeId)?.id)
        : enemyDefId;
      const trophy = sourceId ? TROPHY_BY_SOURCE_ID.get(sourceId) : undefined;
      if (trophy && (this.ctx.saveData.collectedTrophies[trophy.id] ?? 0) === 0) {
        const currentMiss = this.ctx.saveData.trophyPityCounts[trophy.id] ?? 0;
        const dropChance = getTrophyDropChance(trophy.sourceKind, currentMiss);
        if (Math.random() < dropChance) {
          const prevCompleted = new Set(
            computeTrophyBonuses(Object.keys(this.ctx.saveData.collectedTrophies))
              .completedBiomeIds,
          );
          const isNew = true;
          this.ctx.saveData.collectedTrophies[trophy.id] = 1;
          this.ctx.saveData.trophyPityCounts[trophy.id] = 0;
          this.ctx.saveManager.markDirty();
          const nextCompleted = computeTrophyBonuses(
            Object.keys(this.ctx.saveData.collectedTrophies),
          ).completedBiomeIds;
          const newlyCompletedBiomeId = nextCompleted.find((b) => !prevCompleted.has(b));
          const biomeSetCompletedNameZh = newlyCompletedBiomeId
            ? BIOMES_BY_ID.get(newlyCompletedBiomeId)?.nameZh
            : undefined;
          if (newlyCompletedBiomeId) {
            this.ctx.recomputeStats();
          }
          if (areAllTrophiesCollected(Object.keys(this.ctx.saveData.collectedTrophies))) {
            this.ctx.unlockAchievement('curio_grand_curator');
          }
          this.ctx.trophyToastSeq += 1;
          this.ctx.trophyToast = {
            id: this.ctx.trophyToastSeq,
            trophyId: trophy.id,
            nameZh: trophy.nameZh,
            sourceNameZh: trophy.sourceNameZh,
            isBoss: trophy.sourceKind === 'boss',
            isNew,
            ...(biomeSetCompletedNameZh ? { biomeSetCompletedNameZh } : {}),
          };
          this.ctx.trophyToastTimerSec = 4.6;
          this.ctx.trophyFlashTimerSec = 0.9;
          this.ctx.sound.play('result_victory');
          this.ctx.sound.play('upgrade');
          this.ctx.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 135,
            color: '#fef08a',
            durationSec: 0.45,
          });
          this.ctx.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 210,
            color: '#f59e0b',
            durationSec: 0.72,
          });
          this.ctx.renderer.effects.spawnBurst({
            x: meta.x,
            y: meta.y - 16,
            color: '#fde047',
            count: 36,
            speed: 230,
            size: 5.5,
            lifeSec: 0.85,
            shape: 'spark',
          });
          this.ctx.renderer.effects.spawnFloatingText({
            x: meta.x,
            y: meta.y - 76,
            text: biomeSetCompletedNameZh
              ? `👑 稀世奇珍「${trophy.nameZh}」· 全区套装激活！`
              : `✨ 稀世奇珍「${trophy.nameZh}」！`,
            color: '#fef08a',
            isCrit: true,
            durationSec: 1.85,
          });
          this.ctx.showNotice(
            biomeSetCompletedNameZh
              ? `👑 集齐「${biomeSetCompletedNameZh}」全 4 件奇珍！套装祝福已激活`
              : isNew
                ? `✨ 获得新奇珍「${trophy.nameZh}」！已陈列至厨房展示柜`
                : `✨ 再次获得奇珍「${trophy.nameZh}」！`,
          );
          this.ctx.markSnapshotDirty();
        } else {
          this.ctx.saveData.trophyPityCounts[trophy.id] = currentMiss + 1;
          this.ctx.saveManager.markDirty();
        }
      }
    }

    // Side-room clear check: unlock return door to Hub once all guards are defeated
    if (this.ctx.currentRoomId !== 'hub') {
      const aliveInRoom = this.ctx.combatSystem.enemies.some((e) => e.hp > 0);
      if (!aliveInRoom) {
        const currentRoom = this.ctx.layerRooms.get(this.ctx.currentRoomId);
        if (currentRoom?.kind === 'sanctuary' && !currentRoom.sanctuaryRewardClaimed) {
          currentRoom.sanctuaryRewardClaimed = true;
          const healedHp = this.ctx.combatSystem.healPlayerAmount(SANCTUARY_HEAL_HP);
          const shieldBefore = this.ctx.runState.shieldCharges;
          const shieldAfter =
            shieldBefore < SANCTUARY_SHIELD_CAP
              ? Math.min(SANCTUARY_SHIELD_CAP, shieldBefore + 1)
              : shieldBefore;
          const shieldGained = shieldAfter - shieldBefore;
          this.ctx.runState.shieldCharges = shieldAfter;
          this.ctx.combatSystem.resetSignatureCooldowns();

          const player = this.ctx.movementSystem.getPlayerState();
          this.ctx.sound.play('upgrade', { pitchScale: 1.1, volumeScale: 0.85 });
          this.ctx.sound.play('portal', { pitchScale: 1.35, volumeScale: 0.68 });
          triggerHaptic([14, 18, 22], this.ctx.saveData.settings.hapticsEnabled);
          this.ctx.renderer.effects.spawnShockwave({
            x: player.x,
            y: player.y,
            radius: 92,
            color: '#34d399',
            durationSec: 0.42,
          });
          this.ctx.renderer.effects.spawnBurst({
            x: player.x,
            y: player.y,
            color: '#34d399',
            count: 20,
            speed: 145,
            size: 4.5,
            lifeSec: 0.58,
            shape: 'spark',
          });
          const healText = healedHp > 0 ? `生命 +${healedHp}` : '生命已满';
          const shieldText = shieldGained > 0 ? `护盾 +${shieldGained}` : '护盾已满';
          this.ctx.renderer.effects.spawnFloatingText({
            x: player.x,
            y: player.y - player.radius - 28,
            text: `🍲 暖汤补给！${healText} · ${shieldText} · 绝技就绪`,
            color: '#6ee7b7',
            isCrit: true,
            durationSec: 1.65,
          });
          this.ctx.showLayerBanner(
            `🍲 暖汤补给！生命 +${SANCTUARY_HEAL_HP} · 护盾 +1 · 绝技就绪 · 返回门已开`,
          );
          this.ctx.showNotice(
            `🍲 暖汤驿站休整完成！${healText} · ${shieldText} · 绝技就绪 · 返回主厅之门已解锁`,
          );
        } else {
          this.ctx.sound.play('portal', { pitchScale: 1.35, volumeScale: 0.72 });
          this.ctx.showLayerBanner('🔓 密室清剿完成 · 返回主厅之门已开启');
          this.ctx.showNotice('🔓 室内怪物已清剿！返回主厅之门已解锁');
        }
        this.ctx.markSnapshotDirty();
      }
    }
  }
}
