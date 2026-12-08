import type { PanelProps } from "@infinitary/contracts";
import Minesweeper from "./Minesweeper";

export default function Panel({ store, cards, asks, rail, theme }: PanelProps) {
  return <Minesweeper store={store} cards={cards} asks={asks} rail={rail} theme={theme} place="rail" />;
}
