# Store art and text

What Argentiera's store pages use, on Wavedash and on itch.io. None of it is part of the game's
builds (`tools/assemble.sh` copies only the game's own folders). Made by `tools/store/art.mjs`
(Playwright against a local server of the game; a venture played by the bot, then shot).

| File | Size | What it shows |
|---|---|---|
| `cover.png` | 1920 × 1080 | The title over the workings of a mine of Massa, cut open. |
| `itch-cover.png` | 630 × 500 | The same, closer. |
| `itch-header.png` | 1920 × 600 | The title over the same. `itch-header-960.png` is 960 × 300. |
| `screenshot-1-title.png` | 1920 × 1080 | The title, over Agricola's woodcut of shafts and a tunnel. |
| `screenshot-2-hill.png` | 1920 × 1080 | The whole hill cut open after some years: the beds, the vein, the water table, the guide and gauges. |
| `screenshot-3-workings.png` | 1920 × 1080 | The workings close up: the shaft and its windlass, stopes, timber, water. |
| `screenshot-4-market.png` | 1920 × 1080 | Works and market: the furnace and the cupel, prices drifting. |
| `screenshot-5-shares.png` | 1920 × 1080 | The partnership: the trente, the partners, the calls, the Ordinamenta. |
| `screenshot-6-codex.png` | 1920 × 1080 | The codex: Agricola's rag-and-chain pump driven by horses, with Hoover's words. |
| `screenshot-7-deep-halls.png` | 1920 × 1080 | The fantasy mode, the Hollow Mountain: OpenDelve's lavender rock and violet sky, the fire layer, living rock. |
| `screenshot-8-phone.png` | 1920 × 1080 | Three phone screens (390 × 844 at 2×, touch, in Italian). |
| `listing.md` | | The store text in Italian and English, credits, classification. |

## Where each goes

**Wavedash** (Developer Portal): cover `cover.png`; screenshots 1 to 8 in order; description and
tags from `listing.md`. The game id goes in `wavedash.toml` (empty now) or the repository variable
`WAVEDASH_GAME_ID_ARGENTIERA`.

**itch.io** (a new HTML project named `argentiera`): cover `itch-cover.png`, header image
`itch-header.png`, the screenshots, the text from `listing.md`; embed at 1280 × 720 with a
fullscreen button, "mobile friendly" on.
