/**
 * Lightweight 2D uniform-grid spatial hash for O(1)-amortized neighbor & AoE queries.
 * Reused across frames to avoid GC churn during dense monster waves.
 */

export interface SpatialItem {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export class SpatialHash<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cells = new Map<number, number[]>();
  private readonly activeKeys: number[] = [];
  private itemsRef: readonly T[] = [];

  constructor(cellSize: number = 64) {
    this.cellSize = Math.max(16, cellSize);
    this.invCellSize = 1 / this.cellSize;
  }

  /** Rebuilds the grid from the current entity list without reallocating cell arrays. */
  rebuild(items: readonly T[]): void {
    for (let i = 0; i < this.activeKeys.length; i += 1) {
      const bucket = this.cells.get(this.activeKeys[i]!);
      if (bucket) {
        bucket.length = 0;
      }
    }
    this.activeKeys.length = 0;
    this.itemsRef = items;

    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx]!;
      const cx = Math.floor(item.x * this.invCellSize);
      const cy = Math.floor(item.y * this.invCellSize);
      const key = this.hashCell(cx, cy);
      let bucket = this.cells.get(key);
      if (!bucket) {
        bucket = [];
        this.cells.set(key, bucket);
      }
      if (bucket.length === 0) {
        this.activeKeys.push(key);
      }
      bucket.push(idx);
    }
  }

  /**
   * Visits every item index whose cell overlaps the query circle (x, y, radius).
   * Zero allocations per query.
   */
  queryRadius(
    x: number,
    y: number,
    radius: number,
    visitor: (index: number, item: T) => void,
  ): void {
    const pad = Math.max(0, radius);
    const minCx = Math.floor((x - pad) * this.invCellSize);
    const maxCx = Math.floor((x + pad) * this.invCellSize);
    const minCy = Math.floor((y - pad) * this.invCellSize);
    const maxCy = Math.floor((y + pad) * this.invCellSize);

    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.cells.get(this.hashCell(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const idx = bucket[i]!;
          const item = this.itemsRef[idx];
          if (item) {
            visitor(idx, item);
          }
        }
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.activeKeys.length; i += 1) {
      const bucket = this.cells.get(this.activeKeys[i]!);
      if (bucket) bucket.length = 0;
    }
    this.activeKeys.length = 0;
    this.itemsRef = [];
  }

  private hashCell(cx: number, cy: number): number {
    // Supports world coordinates well beyond [-32768, 32767] cells without collisions.
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }
}
