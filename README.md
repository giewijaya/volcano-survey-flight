# volcano-survey-flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/giewijaya/volcano-survey-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/giewijaya/volcano-survey-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Emberline Survey** — fly a twin-float survey plane over a waking volcanic island in three sectors (Caldera Rim, Ash Coast, Obsidian Dusk). Thread glowing scan rings for combo points (centred and boosted scans pay more), drop sensor pods onto lava vents using the live landing reticle, ride thermals and charge cells to keep your energy up, skirt ash plumes and obsidian spires for near-miss bonuses without wrecking your hull, fight crosswind gusts, then centre up on the runway for a landing bonus and a survey grade from D to S. Chase view over recognisable terrain with a smoking caldera, lit ALT/SPD gauges, compass tape with heading, attitude indicator, objective banner and route strip; fully synthesized engine, wind, chime and marimba audio; keyboard, mouse and touch controls; seeded island layouts (`?seed=42`); pause, mute and restart — all in plain static files with no build step and no network requests. The simulation core (`game/js/sim.js`) is DOM-free, so a headless autopilot bot can import it in Node and prove every sector winnable.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Bank with A/D or ←/→ · climb and dive with W/S or ↑/↓ · hold Shift to boost · Space drops a sensor pod · Ctrl brakes · mouse steers and click drops · P pause · M mute · R restart sector.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
