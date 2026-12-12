export const roster = ["You", "Rook", "Flint", "Vale", "Crow"];
export class Match {
  constructor(limit = 10) {
    this.limit = limit;
    this.scores = new Map(roster.map((n) => [n, 0]));
    this.winner = null;
    this.deaths = 0;
  }
  point(name) {
    if (this.winner || !this.scores.has(name)) return;
    const next = this.scores.get(name) + 1;
    this.scores.set(name, next);
    if (next >= this.limit) this.winner = name;
  }
  get table() {
    return [...this.scores.entries()].sort((a, b) => b[1] - a[1]);
  }
  spawn(world, opponents) {
    let best = null,
      max = -Infinity;
    for (const p of world.spawns) {
      if (world.blocked(p.x, p.z, 0.26)) continue;
      const score = Math.min(
        ...opponents.map(
          (q) => q.distanceTo(p) + (world.sightClear(q, p) ? 0 : 2),
        ),
      );
      if (!best || score > max) {
        best = p;
        max = score;
      }
    }
    return (best ?? world.spawns[0]).clone();
  }
}
export function findOpponent(actor, actors, player, world) {
  let best = null,
    value = Infinity;
  for (const other of actors) {
    if (other === actor || other.kind !== "bot" || other.dead) continue;
    consider(other);
  }
  if (player) consider({ pos: player });
  function consider(other) {
    let cost = actor.pos.distanceTo(other.pos);
    if (!world.sightClear(actor.pos, other.pos)) cost += 11;
    if (actor.rival?.pos === other.pos) cost -= 1;
    if (cost < value) {
      best = other;
      value = cost;
    }
  }
  return best;
}
