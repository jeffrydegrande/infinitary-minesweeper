import type { PanelProps, PanelSummaryPart } from "@infinitary/contracts";
import { Button, MicroLabel, RowMenu } from "@infinitary/ui";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import styles from "./board.css";
import {
  asBest,
  asGame,
  type Best,
  clock,
  countAt,
  FLAG,
  type Game,
  type Level,
  LEVEL_ORDER,
  LEVELS,
  MINE,
  minesLeft,
  newGame,
  OPEN,
  open,
  toggleFlag,
} from "./game";

/** Where the game is drawn: docked on a rail, or on a card on the stage. */
export type Place = "rail" | "card";

/** The rail is 300 px wide: a board wider than this many columns plays on a card instead. */
const RAIL_COLUMNS = 16;

/** How long a touch rests on a cell before it plants a flag. */
const LONG_PRESS_MS = 400;

const MOVES: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  k: [-1, 0],
  j: [1, 0],
  h: [0, -1],
  l: [0, 1],
  w: [-1, 0],
  s: [1, 0],
  a: [0, -1],
  d: [0, 1],
};

export const BOARD_CARD = { id: "board", view: "board", title: "Minesweeper", width: "wide" } as const;

type View = { game: Game; since: number };

function describe(game: Game, index: number): string {
  const row = Math.floor(index / game.cols) + 1;
  const col = (index % game.cols) + 1;
  const cell = game.cells[index];
  let what = "closed";
  if (cell & FLAG) what = "flagged";
  else if (cell & OPEN && cell & MINE) what = "a mine";
  else if (cell & OPEN) {
    const count = countAt(game, index);
    what = count === 0 ? "open, no mines around" : `open, ${count} ${count === 1 ? "mine" : "mines"} around`;
  }
  return `Row ${row}, column ${col}: ${what}.`;
}

function levelDetail(level: Level): string {
  const { rows, cols, mines } = LEVELS[level];
  return `${cols} × ${rows}, ${mines} mines`;
}

function FlagMark() {
  return (
    <svg className="ms-mark" viewBox="0 0 16 16" aria-hidden="true">
      <path className="ms-pole" d="M5.5 2.5v10.5" />
      <path className="ms-pennant" d="M6 2.5 12.5 5.4 6 8.3Z" />
      <path className="ms-pole" d="M3.5 13.5h5" />
    </svg>
  );
}

function MineMark() {
  return (
    <svg className="ms-mark" viewBox="0 0 16 16" aria-hidden="true">
      <path className="ms-spike" d="M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" />
      <circle className="ms-body" cx="8" cy="8" r="4" />
      <circle className="ms-shine" cx="6.6" cy="6.6" r="1.1" />
    </svg>
  );
}

function WrongMark() {
  return (
    <svg className="ms-mark" viewBox="0 0 16 16" aria-hidden="true">
      <path className="ms-pole" d="M5.5 2.5v10.5" />
      <path className="ms-pennant" d="M6 2.5 12.5 5.4 6 8.3Z" />
      <path className="ms-pole" d="M3.5 13.5h5" />
      <path className="ms-cross" d="M2.5 2.5l11 11M13.5 2.5l-11 11" />
    </svg>
  );
}

type BoardProps = {
  game: Game;
  cursor: number;
  showCursor: boolean;
};

/** The cells alone, drawn again only when the game or the cursor changes, never on a clock tick. */
const Cells = memo(function Cells({ game, cursor, showCursor }: BoardProps) {
  const lost = game.status === "lost";
  return (
    <>
      {game.cells.map((cell, index) => {
        let state = "closed";
        let content = null;
        let count: number | undefined;
        if (cell & FLAG) {
          state = "flag";
          content = lost && !(cell & MINE) ? <WrongMark /> : <FlagMark />;
        } else if (cell & OPEN && cell & MINE) {
          state = "mine";
          content = <MineMark />;
        } else if (cell & OPEN) {
          state = "open";
          count = countAt(game, index);
          content = count > 0 ? count : null;
        }
        return (
          <div
            key={index}
            className="ms-cell"
            data-index={index}
            data-state={state}
            data-n={count && count > 0 ? count : undefined}
            data-boom={index === game.exploded ? "" : undefined}
            data-wrong={lost && cell & FLAG && !(cell & MINE) ? "" : undefined}
            data-cursor={showCursor && index === cursor ? "" : undefined}
          >
            {content}
          </div>
        );
      })}
    </>
  );
});

type HeadProps = {
  game: Game;
  since: number;
  best: Best;
  rail?: PanelProps["rail"];
  onNewGame: () => void;
};

/** The counters and the clock: the one part that ticks, so the board stays still. */
function Head({ game, since, best, rail, onNewGame }: HeadProps) {
  const running = game.status === "playing";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [running, since]);
  const elapsed = running ? game.elapsedMs + Math.max(0, now - since) : game.elapsedMs;
  const time = clock(elapsed);
  const left = minesLeft(game);
  const levelBest = best[game.level];
  const over = game.status === "won" || game.status === "lost";

  // Folded, the header keeps the count of mines left and the clock.
  const summary =
    game.status === "playing"
      ? `${left}|${time}`
      : game.status === "won"
        ? `won|${time}`
        : game.status === "lost"
          ? "lost"
          : levelBest
            ? `best|${clock(levelBest)}`
            : "";
  useEffect(() => {
    if (!rail) return;
    const [kind, value] = summary.split("|");
    let parts: PanelSummaryPart[] | null = null;
    if (kind === "won") parts = [{ text: `Cleared in ${value}` }];
    else if (kind === "lost") parts = [{ text: "Mine hit" }];
    else if (kind === "best") parts = [{ text: `Best ${value}` }];
    else if (kind !== "") parts = [{ text: `${kind} ${kind === "1" ? "mine" : "mines"} left` }, { text: value }];
    rail.summarize(parts);
  }, [rail, summary]);

  return (
    <div className="ms-head">
      <div className="ms-stat">
        <MicroLabel>Mines</MicroLabel>
        <span className="ms-number" data-alert={left < 0 ? "" : undefined}>
          {left}
        </span>
      </div>
      <div className="ms-stat">
        <MicroLabel>Time</MicroLabel>
        <span className="ms-number">{time}</span>
      </div>
      <div className="ms-stat">
        <MicroLabel>Best</MicroLabel>
        <span className="ms-number" data-quiet="">
          {levelBest ? clock(levelBest) : "–"}
        </span>
      </div>
      <span className="ms-new">
        <Button variant={over ? "primary" : "secondary"} size="sm" onClick={onNewGame}>
          New game
        </Button>
      </span>
    </div>
  );
}

export type MinesweeperProps = Pick<PanelProps, "store" | "cards" | "asks" | "rail" | "theme"> & { place: Place };

export default function Minesweeper({ store, cards, asks, rail, theme, place }: MinesweeperProps) {
  const [view, setView] = useState<View | null>(null);
  const [best, setBest] = useState<Best>({});
  const [cursor, setCursor] = useState(-1);
  const [showCursor, setShowCursor] = useState(false);
  const [announce, setAnnounce] = useState("");
  const viewRef = useRef<View | null>(null);
  const bestRef = useRef<Best>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; index: number; touch: boolean; timer: number; flagged: boolean } | null>(null);

  /** Time played so far, the stored part and the stretch since the last move. */
  const elapsedNow = useCallback(() => {
    const current = viewRef.current;
    if (!current) return 0;
    const { game, since } = current;
    return game.status === "playing" ? game.elapsedMs + Math.max(0, Date.now() - since) : game.elapsedMs;
  }, []);

  const keepBest = useCallback(
    (game: Game) => {
      if (game.status !== "won") return;
      const known = bestRef.current[game.level];
      if (known !== undefined && known <= game.elapsedMs) return;
      const next = { ...bestRef.current, [game.level]: game.elapsedMs };
      bestRef.current = next;
      setBest(next);
      void store.set("best", next);
    },
    [store],
  );

  const adopt = useCallback((game: Game) => {
    const next = { game, since: Date.now() };
    viewRef.current = next;
    setView(next);
  }, []);

  const apply = useCallback(
    (game: Game) => {
      const before = viewRef.current?.game.status;
      adopt(game);
      void store.set("game", game);
      keepBest(game);
      if (game.status !== before) {
        if (game.status === "won") setAnnounce(`Cleared in ${clock(game.elapsedMs)}.`);
        else if (game.status === "lost") setAnnounce("Mine hit. The game is over.");
      }
    },
    [store, adopt, keepBest],
  );

  // The saved game and best times, then whatever the rail or the card saves after them.
  useEffect(() => {
    let live = true;
    const readBest = () =>
      void store.get("best").then((value) => {
        if (!live) return;
        const stored = asBest(value);
        const merged: Best = { ...stored };
        for (const level of LEVEL_ORDER) {
          const mine = bestRef.current[level];
          const theirs = stored[level];
          if (mine !== undefined && (theirs === undefined || mine < theirs)) merged[level] = mine;
        }
        bestRef.current = merged;
        setBest(merged);
      });
    const readGame = (first: boolean) =>
      void store.get("game").then((value) => {
        if (!live) return;
        const stored = asGame(value);
        if (stored && stored.seq > (viewRef.current?.game.seq ?? -1)) {
          adopt(stored);
          keepBest(stored);
        } else if (first && !stored && !viewRef.current) {
          apply(newGame("beginner", 0));
        }
      });
    readBest();
    readGame(true);
    const stop = store.subscribe((key) => {
      if (key === "best") readBest();
      if (key === "game") readGame(false);
    });
    return () => {
      live = false;
      stop();
    };
  }, [store, adopt, apply, keepBest]);

  const startOver = useCallback(
    (level?: Level) => {
      const current = viewRef.current?.game;
      apply(newGame(level ?? current?.level ?? "beginner", current?.seq ?? 0));
      setAnnounce(`New ${LEVELS[level ?? current?.level ?? "beginner"].name.toLowerCase()} game.`);
      boardRef.current?.focus({ preventScroll: true });
    },
    [apply],
  );

  const openAt = useCallback(
    (index: number) => {
      const current = viewRef.current?.game;
      if (!current) return;
      const next = open(current, index, elapsedNow());
      if (next !== current) apply(next);
    },
    [apply, elapsedNow],
  );

  const flagAt = useCallback(
    (index: number) => {
      const current = viewRef.current?.game;
      if (!current) return;
      const next = toggleFlag(current, index, elapsedNow());
      if (next !== current) apply(next);
    },
    [apply, elapsedNow],
  );

  // F6 into the panel lands on the board, ready for the keys.
  useEffect(() => asks.onFocus(() => boardRef.current?.focus()), [asks]);

  // A card is opened by a click of the person playing: the board takes the keys at once.
  useEffect(() => {
    if (place === "card") boardRef.current?.focus({ preventScroll: true });
  }, [place]);

  const game = view?.game ?? null;
  const onBoard = game ? place === "card" || game.cols <= RAIL_COLUMNS : false;

  // The keys work while the board has focus: move with the arrows, H J K L or W A S D, open with
  // Space or Enter, flag with F; R starts over from anywhere in the game.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest('[role="menu"], input, textarea')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === "r" && !event.shiftKey) {
      event.preventDefault();
      startOver();
      return;
    }
    if (!game || target !== boardRef.current || !onBoard) return;
    const here = cursor >= 0 ? cursor : Math.floor(game.rows / 2) * game.cols + Math.floor(game.cols / 2);
    const step = MOVES[key];
    if (step && !event.shiftKey) {
      event.preventDefault();
      const row = Math.min(game.rows - 1, Math.max(0, Math.floor(here / game.cols) + step[0]));
      const col = Math.min(game.cols - 1, Math.max(0, (here % game.cols) + step[1]));
      const next = cursor >= 0 && showCursor ? row * game.cols + col : here;
      setCursor(next);
      setShowCursor(true);
      setAnnounce(describe(game, next));
      return;
    }
    if (key === " " || key === "Enter") {
      event.preventDefault();
      setCursor(here);
      setShowCursor(true);
      openAt(here);
      return;
    }
    if (key === "f") {
      event.preventDefault();
      setCursor(here);
      setShowCursor(true);
      flagAt(here);
    }
  };

  const indexOf = (target: EventTarget | null): number => {
    const cell = (target as HTMLElement | null)?.closest?.("[data-index]");
    return cell ? Number(cell.getAttribute("data-index")) : -1;
  };

  const clearPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  // A click opens a cell, or opens around a number whose flags are all placed; a right click or a
  // Control-click flags. A middle click opens around a number too. On a touch screen, a tap opens and
  // a touch that rests on a cell flags it.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    setShowCursor(false);
    const index = indexOf(event.target);
    if (index < 0) return;
    if (event.button === 1) event.preventDefault();
    if (event.button !== 0 && event.button !== 1) return;
    clearPress();
    const touch = event.pointerType === "touch";
    const timer = touch
      ? window.setTimeout(() => {
          if (press.current) press.current.flagged = true;
          flagAt(index);
        }, LONG_PRESS_MS)
      : 0;
    press.current = { id: event.pointerId, index, touch, timer, flagged: false };
    setCursor(index);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = press.current;
    clearPress();
    if (!start || start.id !== event.pointerId || start.flagged) return;
    const index = start.touch ? start.index : indexOf(event.target);
    if (index !== start.index) return;
    if (event.button === 1 || (event.button === 0 && !event.ctrlKey)) openAt(index);
  };

  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (press.current?.touch || press.current?.flagged) return;
    const index = indexOf(event.target);
    if (index >= 0) flagAt(index);
  };

  const level = game?.level ?? "beginner";
  const status = game?.status ?? "ready";
  const isNewBest = game?.status === "won" && best[game.level] === game.elapsedMs;
  const foot =
    status === "won"
      ? `Cleared in ${clock(game?.elapsedMs ?? 0)}.${isNewBest ? " A new best time." : ""}`
      : status === "lost"
        ? "Mine hit. R or New game starts over."
        : !onBoard
          ? `${LEVELS[level].name}: ${levelDetail(level)}.`
          : place === "card"
          ? "Click opens, right-click flags, a click on a number opens around it. Arrows, Space, F and R work too."
          : "Click opens, right-click flags. Arrows, Space, F and R work too.";

  return (
    <div className="ms" data-place={place} data-theme={theme} onKeyDown={onKeyDown}>
      <style>{styles}</style>
      {game && view ? <Head game={game} since={view.since} best={best} rail={rail} onNewGame={() => startOver()} /> : null}
      {game && onBoard ? (
        <div className="ms-frame" style={{ ["--cols" as string]: game.cols }}>
          <div
            ref={boardRef}
            className="ms-board"
            data-status={status}
            data-dense={game.cols > 12 ? "" : undefined}
            tabIndex={0}
            role="application"
            aria-roledescription="minefield"
            aria-label={`${LEVELS[level].name} minefield, ${levelDetail(level)}. Arrow keys move, Space opens, F flags, R starts over.`}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={clearPress}
            onPointerLeave={(event) => {
              if (press.current && !press.current.touch && press.current.id === event.pointerId) clearPress();
            }}
            onContextMenu={onContextMenu}
          >
            <Cells game={game} cursor={cursor} showCursor={showCursor} />
          </div>
        </div>
      ) : game ? (
        <div className="ms-away">
          <p className="ms-away-text">The expert board is 30 cells wide, so it plays on a card.</p>
          <Button variant="primary" size="sm" onClick={() => void cards.emit({ ...BOARD_CARD })}>
            Open the board
          </Button>
        </div>
      ) : null}
      <div className="ms-foot">
        <p className="ms-foot-text" data-state={status === "won" || status === "lost" ? "" : undefined}>
          {foot}
        </p>
        <RowMenu
          label="Choose the level"
          word={LEVELS[level].name}
          items={LEVEL_ORDER.map((choice) => ({
            id: choice,
            label: LEVELS[choice].name,
            detail: levelDetail(choice),
            chosen: choice === level,
            onSelect: () => {
              if (choice !== level) startOver(choice);
            },
          }))}
        />
      </div>
      <span className="ms-hidden" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
