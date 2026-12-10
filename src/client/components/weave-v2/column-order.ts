/**
 * The order of the lives' columns in the storyline (M84). A shared event is a knot in the first
 * of its lives' columns, and the other lives' threads bend across to it, so a life that stands
 * between them and is not in the event is crossed once per thread. Each event is the set of lives
 * (by number) that take part in it.
 */

/** How many threads cross a column that is not in the event, over every shared event. */
export function crossings(
  order: readonly number[],
  events: readonly (readonly number[])[],
): number {
  const columnOf = new Map(order.map((life, column) => [life, column]));
  let total = 0;
  for (const lives of events) {
    const columns = lives.flatMap((life) => columnOf.get(life) ?? []);
    const knot = Math.min(...columns);
    for (const column of columns) {
      for (let between = knot + 1; between < column; between += 1) {
        total += columns.includes(between) ? 0 : 1;
      }
    }
  }
  return total;
}

/**
 * The busiest life first (it takes part in the most events, a tie to the lower number), then
 * adjacent swaps for as long as one lowers `crossings`. Each swap lowers a whole number, so it
 * ends, and the same events always give the same order.
 */
export function orderColumns(
  lives: readonly number[],
  events: readonly (readonly number[])[],
): number[] {
  const busy = (life: number) => events.filter((event) => event.includes(life)).length;
  let order = [...lives].sort((a, b) => busy(b) - busy(a) || a - b);
  for (let improved = true; improved;) {
    improved = false;
    for (let at = 0; at + 1 < order.length; at += 1) {
      const swapped = [
        ...order.slice(0, at),
        ...order.slice(at + 1, at + 2),
        ...order.slice(at, at + 1),
        ...order.slice(at + 2),
      ];
      if (crossings(swapped, events) < crossings(order, events)) {
        order = swapped;
        improved = true;
      }
    }
  }
  return order;
}
