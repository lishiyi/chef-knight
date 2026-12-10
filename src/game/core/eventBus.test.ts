import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@/game/core/EventBus';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';

describe('EventBus exception isolation', () => {
  it('isolates a throwing listener so subsequent listeners still execute and emit does not throw', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    const bus = new EventBus(onError);
    const callOrder: string[] = [];

    bus.on('loot:picked', (payload) => {
      callOrder.push(`first:${payload.ingredientId}`);
    });
    bus.on('loot:picked', () => {
      callOrder.push('throwing');
      throw new Error('boom inside listener');
    });
    bus.on('loot:picked', (payload) => {
      callOrder.push(`third:${payload.quantity}`);
    });

    expect(() => {
      bus.emit('loot:picked', { ingredientId: 'mushroom', quantity: 3 });
    }).not.toThrow();

    expect(callOrder).toEqual(['first:mushroom', 'throwing', 'third:3']);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('loot:picked', expect.any(Error));

    errorSpy.mockRestore();
  });

  it('still removes a throwing once() listener and tolerates a throwing errorHandler', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus(() => {
      throw new Error('errorHandler also threw');
    });
    const afterCalls = vi.fn();
    let onceCalls = 0;

    bus.once('chest:opened', () => {
      onceCalls += 1;
      throw new Error('once failure');
    });
    bus.on('chest:opened', afterCalls);

    expect(() => {
      bus.emit('chest:opened', { greenGems: 2, isBigChest: false });
      bus.emit('chest:opened', { greenGems: 5, isBigChest: true });
    }).not.toThrow();

    expect(onceCalls).toBe(1);
    expect(afterCalls).toHaveBeenCalledTimes(2);
    expect(bus.listenerCount('chest:opened')).toBe(1);

    errorSpy.mockRestore();
  });

  it('prevents a throwing listener on GameEngine.eventBus from breaking subsequent listeners', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const engine = new GameEngine(new SaveManager('test_eventbus_isolation', null));
    const healthyHandler = vi.fn();

    engine.eventBus.on('currency:changed', () => {
      throw new Error('faulty subscriber');
    });
    engine.eventBus.on('currency:changed', healthyHandler);

    expect(() => {
      engine.eventBus.emit('currency:changed', { currency: 'gold', delta: 10, total: 10 });
    }).not.toThrow();

    expect(healthyHandler).toHaveBeenCalledWith({ currency: 'gold', delta: 10, total: 10 });
    expect(errorSpy).toHaveBeenCalled();

    engine.destroy();
    errorSpy.mockRestore();
  });
});
