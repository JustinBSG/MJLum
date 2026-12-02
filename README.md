# MJLum — 麻雀諗

A scorekeeper for in-person Hong Kong Mahjong. Record winning hands, track player balances, and review settlement totals while everyone plays with physical tiles. The interface is Traditional Chinese (Hong Kong).

This branch is the Version 2 web client and server. The open game is an in-memory stand-in until the cloud room is connected. Version 1 runs on one phone, stores records in SQLite, and requires no account. That phone app is on `main` and `uat`.

## Current release

**Version 1 · Release 1** has completed UAT and is available on `main`.

| Item | Value |
|---|---|
| App version | `1.0.0` |
| Release / native build | `1` |
| Git tag | [`v1.0.0`](https://github.com/JustinBSG/MJLum/tree/v1.0.0) |
| Target platforms | iOS and Android |

See the [release notes](docs/releases/v1.0.0.md) for the release scope and validation record. This is a source-code release; signed installers and app-store distribution are separate steps.

## Features

- **Rules and score tables:** Hong Kong Mahjong presets, custom tables, configurable fan limits, payout settings, and a numeric keypad for amounts.
- **Player management:** seats, dealer selection, substitutions, seat swaps, and separate displays for seated and unseated players.
- **Hand scoring:** select winners, fan values, and self-draw or discard outcomes; preview balance changes before recording. Supported special cases include multiple winners, half-discard payments, false-win penalties, and liability payments.
- **Live scores and progress:** large balance displays, dealer indicators, prevailing-wind or hand-count views, and confirmation dialogs for draws and undo.
- **History and settlement:** locally saved sessions, event and score tables, undo/redo, supported record edits, net balances, and unallocated Jackpot funds. Settlement does not generate transfer pairings.
- **Statistics and utilities:** player counts and rates, titles, radar charts, and animated rolls of one to nine dice with reduced-motion support.
- **Table-friendly interface:** large touch targets, clear selection states, a light theme, and an original Mahjong-tile mascot and loading screen.

Scoring follows the documented product rules. Unsupported combinations remain blocked rather than receiving an assumed formula. See the [scoring and session guide](docs/guide.md) for details.

## Quick start

This branch is Version 2. The web client is in [`frontend/`](frontend/). The server is in [`backend/`](backend/). Version 1 on iOS and Android, including the phone SQLite store, is on `main` and `uat`.

You need Node.js **22.13+ within the 22.x series**, or **24.3+ within the 24.x series**, and npm.

From the repository root:

```powershell
cd frontend
npm ci
npm run web
```

The open game is an in-memory stand-in until the cloud room save is connected. A refresh clears it. Phone installers for Version 1 are described in the [standalone installation guide](docs/deployment.md); those native projects are on the Version 1 branches.

## Development

This branch is Version 2. The web client uses **Expo SDK 58**, **React Native 0.88**, **React 19.3**, and **Expo Router**. Dependency versions are pinned in [`frontend/package-lock.json`](frontend/package-lock.json). The server is in [`backend/`](backend/). Version 1 on iOS and Android, including its SQLite store, is not in this tree.

Run checks from the `frontend` directory:

```powershell
npm run lint
npx tsc --noEmit
npm test
```

Checks for this branch are lint, TypeScript, and `npm test` in `frontend/` and `backend/`.

| Location | Purpose |
|---|---|
| [`frontend/src/app/`](frontend/src/app/) | Screens and navigation |
| [`frontend/src/components/`](frontend/src/components/) | Shared controls, tables, score displays, and animations |
| [`frontend/src/session/`](frontend/src/session/) | Session state, hand processing, history, and statistics |
| [`frontend/src/rules/`](frontend/src/rules/) | Presets and custom rule configuration |
| [`frontend/src/score/`](frontend/src/score/) | Exact-score arithmetic |
| [`frontend/`](frontend/) | Version 2 web client |
| [`backend/`](backend/) | Version 2 Supabase server |
| [`design-system/mjlum/`](design-system/mjlum/) | Visual guidelines and implementation notes |

The open game on this branch is an in-memory stand-in until the cloud room save is connected. A refresh clears it.

## Documentation

| Document | Contents |
|---|---|
| [Documentation index](docs/README.md) | Product scope and document map |
| [Release notes](docs/releases/v1.0.0.md) | Version 1 · Release 1 |
| [Version 2 plan](docs/releases/v2.0.0.md) | Planned web game rooms, with the `frontend/` client and the `backend/` server |
| [Standalone installation](docs/deployment.md) | Android APK, free iPhone signing, EAS distribution, offline checks, and troubleshooting |
| [Product and scoring guide](docs/guide.md) | Scoring rules, session behavior, and evidence behind decisions |
| [Feature guide](docs/features.md) | Implemented features and interactions |
| [Web client](frontend/README.md) | Version 2 client, checks, and brand-asset generation |
| [Design system](design-system/mjlum/MASTER.md) | Colors, typography, accessibility, and interaction guidelines |

Version 1 covers Hong Kong Mahjong scorekeeping. Wireless TV score display is planned for Version 1 · Release 2. Version 2 · Release 1, a web game-room release, is planned in [docs/releases/v2.0.0.md](docs/releases/v2.0.0.md). The web client is in [frontend/](frontend/) and the server is in [backend/](backend/). The nine feature branches are filled in. Entry screens stay on `v2/ui`. Version 1 on iOS and Android stays offline and local, without those rooms. Other regional Mahjong variants are outside the current release.
