# infinitary-minesweeper

A Minesweeper game as a side panel for Infinitary: open the safe cells, flag the mines, and clear the board.

![The Minesweeper panel docked in Infinitary's light theme, partway through a beginner game](docs/screenshot.png)

## Play

- **Click** a cell to open it. The first click is always safe and opens an area.
- **Right-click** (or Control-click on a Mac) to put a flag on a cell or take it off.
- **Click a number** whose flags are all placed to open the cells around it. A middle click does the same.
- **Keys:** click the board (or move focus into the panel), then move with the arrow keys, `H` `J` `K` `L` or `W` `A` `S` `D`. `Space` or `Enter` opens, `F` flags, and `R` starts a new game.
- **Touch:** tap to open, and rest a finger on a cell to flag it.
- **New game** starts over. The level menu beside the hint picks Beginner (9 × 9, 10 mines), Intermediate (16 × 16, 40 mines) or Expert (30 × 16, 99 mines).

The Expert board is too wide for a side rail, so it plays on a card: press **Open the board**, the panel's open button, or the "Play Minesweeper on a larger board" command. The card shows the same game as the panel, with larger cells, at any level.

The counters show the mines left (the mines less your flags), the time played and your best time for the level. The current game and the best times are kept, so they survive a restart. When the panel is folded, its header shows the mines left and the time.

## Add it to Infinitary

Infinitary can add a panel from a git address. Give it this repository's address:

```
https://github.com/jeffrydegrande/infinitary-minesweeper.git
```

The panel reads none of the app's data and reaches no outside service. It keeps only the current game and the best times, in its own storage.

## Files

| File | What it holds |
|---|---|
| `manifest.json` | The panel's title, where it docks, its card and its version |
| `panel.tsx` | The panel on its rail |
| `cards/board.tsx` | The larger board on a card |
| `Minesweeper.tsx` | The game view both share: counters, board, mouse, keys and touch |
| `game.ts` | The rules of Minesweeper, free of React |
| `board.css` | The board's layout and the number colors for the dark and light themes |

## License

MIT, see [LICENSE](LICENSE).
