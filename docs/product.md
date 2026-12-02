# Product rules

This tree is **Version 2 · Release 1**, a web scorekeeper. The release is planned and not yet accepted. See the [release record](releases/v2.0.0.md) for rooms, roles, and scope.

The complete scoring rules are in [guide.md](guide.md). This entry point does not define or override scoring rules.

MJLum is an in-person Hong Kong Mahjong scorekeeper with a Traditional Chinese (Hong Kong) interface. People still play with physical tiles. A game room in a cloud database holds the game, the history of games, the points, and that room's rules. A GM and a player both log in. The user enters their name on the first login, and a room does not ask for one. The creator is a GM and remains a GM after setting another player's role to GM on the game room's setting page. A code or a share link joins a logged-in account as a player, and that player can only read. That setting page is also where an account leaves the room. Settlement shows net balances and the pool, without generating transfer pairings. Interface changes preserve the scoring engine and its validation.

The recorded formulas stay the ones in the guide. Cases the guide does not give a formula for stay blocked. Other regional Mahjong variants stay deferred. After login, an account sees the rooms it has joined and its role in each one, and can create a new game room from that screen. A television browser opening a player link is not part of this release.
