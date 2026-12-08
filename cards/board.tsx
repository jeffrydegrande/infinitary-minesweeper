import type { PanelProps } from "@infinitary/contracts";
import Minesweeper from "../Minesweeper";

/** The same game as the rail's, on a card: room for the 30-wide expert board, and larger cells for the others. */
export default function BoardCard({ store, cards, asks, theme }: PanelProps) {
  return <Minesweeper store={store} cards={cards} asks={asks} theme={theme} place="card" />;
}
