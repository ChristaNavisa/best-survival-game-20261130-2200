# Ember Isle — Best Survival Game

[![Best Survival Game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/ChristaNavisa/best-survival-game-20261130-2200/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/ChristaNavisa/best-survival-game-20261130-2200/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

A stranded island farmer survives day and night on **Ember Isle**: gather wood, stone,
berries and fish by day, build a campfire, shelter, fence and rain barrel, cook meals,
and hold off hungry wolves when darkness falls. Survive 3 nights to win.

## Play

Serve `game/` with any static server (for example `node serve.ts`) and open
http://localhost:8080 in desktop Chrome. No network requests, no build step.

- **WASD / Arrow keys** — move
- **Mouse click** — gather, chop, mine, fish, attack
- **E** — eat a berry · **Q** — drink water · **C** — cook at a campfire
- **1–4** — pick a building (campfire, shelter, fence, rain barrel), click to place
- **R** — sleep in your shelter at night · **P** — pause

## The loop

Daylight is for gathering: trees give wood, rocks give stone, bushes give berries,
the pond gives fish, and rain fills a rain barrel with water. Spend it before dark:
a campfire keeps you warm and keeps wolves at bay, a fence blocks them, a shelter
lets you sleep the night away, and cooking turns raw fish and meat into real meals.
At night the wolves come. Your axe answers — and so does a good fire.

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
