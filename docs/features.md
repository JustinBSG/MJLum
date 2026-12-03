# Implemented interface features

These are the scorekeeper screens in the Version 2 web client. Rooms, login, and who may write are in the [release record](releases/v2.0.0.md). The 3 December entry flow is recorded there. The entry screens on `v2/ui` are the earlier flow until they are changed.

Product behavior follows [guide.md](guide.md); visual design follows [MASTER.md](../design-system/mjlum/MASTER.md).

- **Session setup:** choose rules, edit the fan table and switches, seat players, and select the starting dealer.
- **Table:** large scores, dealer indicators, win entry, and drawn-hand entry. Progress display defaults to 圈風. With 紀錄莊家及圈風 on, that mode shows a large 東圈東風-style label, four wind tabs, and the 莊家 line. Otherwise the large line is `已完成 <handCount> 手`, with the same 莊家 line. Other utilities are in the More menu.
- **Unseated players:** separate cards below the main table actions show each person's name, reserve status, and accumulated balance (累積分數), preserving signs and score colors. This area is the idle zone, the same meaning as 未入座玩家, with the existing 未入座 presentation. In Version 2 each of those cards also shows a leave-or-stay room-membership status. The leave label is 已離開. The stay-in-room label is 未離開. The pair is 已離開 / 未離開, shown next to the existing 未入座 / 未入座玩家 presentation. An account that leaves the room is removed from the seat, moved here, and keeps all of their data.
- **Substitution:** separate seated and unseated zones identify the outgoing and incoming players. Add new players in the unseated zone. Tap a selected option again to deselect it.
- **Dice:** roll one to nine dice with a short animation, then show individual faces, the total, and the direction. Repeated rolls and count changes are disabled during animation; leaving the panel cleans it up. Reduced-motion mode shows the result immediately. The existing random-number and direction algorithms are preserved.
- **Win entry:** choose winners, select from the full configured minimum-to-cap fan range, choose self-draw or the discarder, set special cases, and confirm the preview.
- **History:** event, score, and combined tables support forward/reverse ordering and the existing editing actions. The in-session defaults are 順序 and 事件. Both are screen state only, not a saved preference. Event and combined views identify the winning player. A session may have a 牌局名稱, saved with 儲存名稱. An empty saved title clears the name. The history-list heading uses that title when it is non-empty, and otherwise the start time. 暫停 pauses the session and 繼續牌局 resumes it. Pause is a session status. It is not 作廢, 完成, 新牌局, or 清除現局並開新局. The screen layout for browsing a previous session after a new one starts is still unspecified. Finishing a game follows Version 1: 作廢, 完成, and 新牌局 archive the game. 刪除 removes a past game. An in-progress game cannot be deleted.
- **Rule limits:** minimum and capped fan values share one dual-handle slider.
- **Draw confirmation:** a modal appears over the current table. Cancelling leaves the session unchanged.
- **Home:** continue the current session, or confirm 清除現局並開新局. That action deletes the open game without archiving it. Other saved sessions stay. It is not 清除牌局紀錄. 清除牌局紀錄 is the GM-only control on the game-room settings page that starts clearing the game history in the database.
- **Settlement:** player net balances and unallocated pool status.
- **Statistics:** existing counts, rates, titles, and radar charts; interface changes do not introduce new formulas.
- **Numeric input:** Done, Cancel, Delete, decimals, and exact fractions, with existing validation retained.
- **Startup:** the Mahjong mascot and a table-preparation message (正在準備牌桌) stay visible while the website starts. The in-app loading screen is that cover.
