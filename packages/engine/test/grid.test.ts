import { describe, expect, it } from 'vitest';
import {
  adjacentGoalSpots,
  allEdges,
  getSpot,
  GRID,
  neighborsByDir,
} from '../src/grid';

describe('grid topology', () => {
  it('has 200 field spots (11 even rows of 10 + 10 odd rows of 9) plus 6 goal spots', () => {
    const field = GRID.filter((s) => s.type !== 'goal');
    const goals = GRID.filter((s) => s.type === 'goal');
    expect(field).toHaveLength(11 * 10 + 10 * 9);
    expect(goals).toHaveLength(6);
  });

  it('marks gate spots only on end rows, columns 3-6', () => {
    const gates = GRID.filter((s) => s.type === 'gate');
    expect(gates).toHaveLength(8);
    for (const g of gates) {
      expect([0, 20]).toContain(g.row);
      expect(g.col).toBeGreaterThanOrEqual(3);
      expect(g.col).toBeLessThanOrEqual(6);
    }
  });

  it('gives interior spots 6 neighbors', () => {
    const n = neighborsByDir('f-10-4');
    expect(Object.keys(n).sort()).toEqual(['DL', 'DR', 'L', 'R', 'UL', 'UR']);
  });

  it('computes hex offsets correctly for even and odd rows', () => {
    // Even row 10, col 4: up-left goes to odd row 9 col 3, up-right col 4.
    const even = neighborsByDir('f-10-4');
    expect(even.UL?.id).toBe('f-9-3');
    expect(even.UR?.id).toBe('f-9-4');
    // Odd row 9, col 4: up-left goes to even row 8 col 4, up-right col 5.
    const odd = neighborsByDir('f-9-4');
    expect(odd.UL?.id).toBe('f-8-4');
    expect(odd.UR?.id).toBe('f-8-5');
  });

  it('clips neighbors at board edges', () => {
    const corner = neighborsByDir('f-0-0');
    expect(corner.L).toBeUndefined();
    expect(corner.UL).toBeUndefined();
    expect(corner.UR).toBeUndefined();
    expect(corner.R?.id).toBe('f-0-1');
    expect(corner.DL).toBeUndefined(); // odd row 1 has no col -1
    expect(corner.DR?.id).toBe('f-1-0');
  });

  it('goal spots have no outgoing neighbors', () => {
    expect(neighborsByDir('gt-0')).toEqual({});
    expect(neighborsByDir('gb-2')).toEqual({});
  });

  it('maps goal adjacency to end-row gate columns {3+g, 4+g}', () => {
    expect(adjacentGoalSpots('f-0-3').map((s) => s.id)).toEqual(['gt-0']);
    expect(adjacentGoalSpots('f-0-4').map((s) => s.id)).toEqual(['gt-0', 'gt-1']);
    expect(adjacentGoalSpots('f-0-5').map((s) => s.id)).toEqual(['gt-1', 'gt-2']);
    expect(adjacentGoalSpots('f-0-6').map((s) => s.id)).toEqual(['gt-2']);
    expect(adjacentGoalSpots('f-0-2')).toEqual([]);
    expect(adjacentGoalSpots('f-20-4').map((s) => s.id)).toEqual(['gb-0', 'gb-1']);
    expect(adjacentGoalSpots('f-10-4')).toEqual([]);
  });

  it('produces each mesh edge exactly once', () => {
    const edges = allEdges();
    const keys = new Set(edges.map(([a, b]) => `${a.id}|${b.id}`));
    expect(keys.size).toBe(edges.length);
    // Symmetry check: neighbor relation is mutual.
    for (const s of GRID) {
      for (const n of Object.values(neighborsByDir(s.id))) {
        expect(Object.values(neighborsByDir(n.id)).map((x) => x.id)).toContain(s.id);
      }
    }
  });

  it('throws on unknown spot ids', () => {
    expect(() => getSpot('nope')).toThrow();
  });
});
