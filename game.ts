// The rules of Minesweeper, kept free of React so they can be tested on their own.

export type Level = "beginner" | "intermediate" | "expert";

export type Status = "ready" | "playing" | "won" | "lost";

export const LEVELS: Record<Level, { name: string; rows: number; cols: number; mines: number }> = {
  beginner: { name: "Beginner", rows: 9, cols: 9, mines: 10 },
  intermediate: { name: "Intermediate", rows: 16, cols: 16, mines: 40 },
  expert: { name: "Expert", rows: 16, cols: 30, mines: 99 },
};

export const LEVEL_ORDER: Level[] = ["beginner", "intermediate", "expert"];

/** A cell's bits: it holds a mine, it is open, it carries a flag. */
export const MINE = 1;
export const OPEN = 2;
export const FLAG = 4;

export type Game = {
  level: Level;
  rows: number;
  cols: number;
  mines: number;
  /** One number per cell, row by row, made of the bits above. */
  cells: number[];
  /** The mines are laid on the first open, away from it, so the first click is always safe. */
  laid: boolean;
  status: Status;
  /** The cell whose mine went off, or -1. */
  exploded: number;
  /** Time played, banked at each move; the clock adds the time since. */
  elapsedMs: number;
  /** Counts every move and new game, so a stored copy can be told from an older one. */
  seq: number;
};

export function newGame(level: Level, seq: number): Game {
  const { rows, cols, mines } = LEVELS[level];
  return {
    level,
    rows,
    cols,
    mines,
    cells: new Array<number>(rows * cols).fill(0),
    laid: false,
    status: "ready",
    exploded: -1,
    elapsedMs: 0,
    seq: seq + 1,
  };
}

export function neighbors(game: Pick<Game, "rows" | "cols">, index: number): number[] {
  const row = Math.floor(index / game.cols);
  const col = index % game.cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < game.rows && c >= 0 && c < game.cols) out.push(r * game.cols + c);
    }
  }
  return out;
}

/** How many mines touch the cell. */
export function countAt(game: Game, index: number): number {
  let count = 0;
  for (const next of neighbors(game, index)) if (game.cells[next] & MINE) count++;
  return count;
}

export function flagsAround(game: Game, index: number): number {
  let count = 0;
  for (const next of neighbors(game, index)) if (game.cells[next] & FLAG) count++;
  return count;
}

export function flagCount(game: Game): number {
  return game.cells.reduce((sum, cell) => sum + (cell & FLAG ? 1 : 0), 0);
}

/** Mines still to find, as the counter shows it: the mines less the flags, below zero when overflagged. */
export function minesLeft(game: Game): number {
  return game.mines - flagCount(game);
}

/**
 * Lays the mines anywhere but the first cell opened and its neighbors, so the first click opens an area.
 * When the board is too crowded for that, only the first cell itself is kept clear.
 */
export function layMines(cells: number[], game: Pick<Game, "rows" | "cols" | "mines">, first: number, random: () => number = Math.random): number[] {
  const keepClear = new Set([first, ...neighbors(game, first)]);
  let spots = cells.flatMap((_, index) => (keepClear.has(index) ? [] : [index]));
  if (spots.length < game.mines) spots = cells.flatMap((_, index) => (index === first ? [] : [index]));
  // A partial Fisher-Yates shuffle picks the mines' cells without repeats.
  for (let i = 0; i < game.mines && i < spots.length; i++) {
    const j = i + Math.floor(random() * (spots.length - i));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const next = cells.slice();
  for (let i = 0; i < game.mines && i < spots.length; i++) next[spots[i]] |= MINE;
  return next;
}

/** Opens the cells from `start` outward through every cell with no mine around it. */
function flood(game: Game, cells: number[], start: number): void {
  const queue = [start];
  while (queue.length > 0) {
    const index = queue.pop() as number;
    if (cells[index] & (OPEN | FLAG)) continue;
    cells[index] |= OPEN;
    if (cells[index] & MINE) continue;
    let count = 0;
    const around = neighbors(game, index);
    for (const next of around) if (cells[next] & MINE) count++;
    if (count === 0) for (const next of around) if (!(cells[next] & (OPEN | FLAG))) queue.push(next);
  }
}

function settle(game: Game, cells: number[], elapsedMs: number): Game {
  const hit = cells.findIndex((cell) => (cell & MINE) !== 0 && (cell & OPEN) !== 0);
  if (hit >= 0) {
    // A mine went off: every mine shows, and the flags stay where they were so a wrong one can be seen.
    const shown = cells.map((cell) => (cell & MINE && !(cell & FLAG) ? cell | OPEN : cell));
    return { ...game, cells: shown, status: "lost", exploded: hit, elapsedMs, seq: game.seq + 1 };
  }
  const safeLeft = cells.some((cell) => !(cell & MINE) && !(cell & OPEN));
  if (!safeLeft) {
    // Cleared: the mines left unflagged get their flags.
    const flagged = cells.map((cell) => (cell & MINE ? (cell | FLAG) & ~OPEN : cell));
    return { ...game, cells: flagged, status: "won", exploded: -1, elapsedMs, seq: game.seq + 1 };
  }
  return { ...game, cells, status: "playing", elapsedMs, seq: game.seq + 1 };
}

function isOver(game: Game): boolean {
  return game.status === "won" || game.status === "lost";
}

/**
 * Opens one cell. An open number with as many flags around it as its count opens its other neighbors
 * (a chord). Anything that changes nothing gives back the same game.
 */
export function open(game: Game, index: number, elapsedMs: number, random: () => number = Math.random): Game {
  if (isOver(game) || index < 0 || index >= game.cells.length) return game;
  const cell = game.cells[index];
  if (cell & FLAG) return game;
  if (cell & OPEN) return chord(game, index, elapsedMs);
  let cells = game.cells;
  let laid = game.laid;
  if (!laid) {
    cells = layMines(cells, game, index, random);
    laid = true;
  } else {
    cells = cells.slice();
  }
  flood(game, cells, index);
  return settle({ ...game, laid }, cells, elapsedMs);
}

export function chord(game: Game, index: number, elapsedMs: number): Game {
  if (isOver(game) || !game.laid) return game;
  const cell = game.cells[index];
  if (!(cell & OPEN) || cell & MINE) return game;
  const count = countAt(game, index);
  if (count === 0 || flagsAround(game, index) !== count) return game;
  const closed = neighbors(game, index).filter((next) => !(game.cells[next] & (OPEN | FLAG)));
  if (closed.length === 0) return game;
  const cells = game.cells.slice();
  for (const next of closed) flood(game, cells, next);
  return settle(game, cells, elapsedMs);
}

/** Puts a flag on a closed cell or takes it off; open cells and finished games are left alone. */
export function toggleFlag(game: Game, index: number, elapsedMs: number): Game {
  if (isOver(game) || index < 0 || index >= game.cells.length) return game;
  const cell = game.cells[index];
  if (cell & OPEN) return game;
  const cells = game.cells.slice();
  cells[index] = cell ^ FLAG;
  return { ...game, cells, elapsedMs: game.status === "playing" ? elapsedMs : game.elapsedMs, seq: game.seq + 1 };
}

function isLevel(value: unknown): value is Level {
  return value === "beginner" || value === "intermediate" || value === "expert";
}

function isStatus(value: unknown): value is Status {
  return value === "ready" || value === "playing" || value === "won" || value === "lost";
}

/** A stored game, or null when the stored value is not one. */
export function asGame(value: unknown): Game | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (!isLevel(record.level)) return null;
  const { rows, cols, mines } = LEVELS[record.level];
  const cells = record.cells;
  if (!Array.isArray(cells) || cells.length !== rows * cols) return null;
  if (!cells.every((cell) => Number.isInteger(cell) && cell >= 0 && cell <= 7)) return null;
  const laid = record.laid === true;
  const placed = cells.reduce((sum: number, cell: number) => sum + (cell & MINE ? 1 : 0), 0);
  if (laid ? placed !== mines : placed !== 0) return null;
  const status = isStatus(record.status) ? record.status : laid ? "playing" : "ready";
  const exploded = typeof record.exploded === "number" && Number.isInteger(record.exploded) ? record.exploded : -1;
  const elapsedMs = typeof record.elapsedMs === "number" && record.elapsedMs >= 0 ? record.elapsedMs : 0;
  const seq = typeof record.seq === "number" ? record.seq : 0;
  return { level: record.level, rows, cols, mines, cells: cells.slice(), laid, status, exploded, elapsedMs, seq };
}

export type Best = Partial<Record<Level, number>>;

export function asBest(value: unknown): Best {
  const best: Best = {};
  if (!value || typeof value !== "object") return best;
  const record = value as Record<string, unknown>;
  for (const level of LEVEL_ORDER) {
    const ms = record[level];
    if (typeof ms === "number" && Number.isFinite(ms) && ms > 0) best[level] = ms;
  }
  return best;
}

/** Whole seconds as m:ss, the way the clock shows them. */
export function clock(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
