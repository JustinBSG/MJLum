# MJLum V2 deployment and acceptance TODO

Updated 4 December 2026 (Asia/Hong_Kong). The repository owner will provision staging. Hosted acceptance is pending.

The [release record](releases/v2.0.0.md), [feature guide](features.md), and [scoring guide](guide.md) define the requirements.

## Staging setup

- [ ] Create a dedicated Supabase staging project and Cloudflare Worker. Keep this project's data separate from Travel Bill Splitting. Record public identifiers in deployment notes and keep credentials out of Git.
- [ ] Install backend dependencies with `npm ci` and apply every migration in order using the Supabase CLI before deploying the Edge Functions. Verify both a clean install and an upgrade/backfill.
- [ ] Configure server-side `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, `CRON_SECRET`, `GM_MAIL_FROM`, and `GM_MAIL_APP_PASSWORD`. Set up Google OAuth and the authorized Google SMTP sender separately in Supabase Auth.
- [ ] Configure Auth's site URL and allowed HTTPS callbacks, including `/join/<token>`. Enable Google and email-code login. Keep the email code at 6 digits, with a 600-second lifetime, 60-second resend cooldown, and 30-email-per-hour cap.
- [ ] Deploy all Supabase Edge Functions. Align the gateway JWT settings with the functions' GoTrue validation and the separate expiry-job authorization. From `backend/`, check the source with `npm exec --yes --package=deno@2 -- deno check supabase/functions/_shared/serve.ts`.
- [ ] Configure Cloudflare with `frontend/` as the root and `v2/uat` as the release branch. Set the public `PROD_EXPO_PUBLIC_SUPABASE_URL` and `PROD_EXPO_PUBLIC_SUPABASE_ANON_KEY`. Previews use the corresponding `STAGING_` variables. Export with `npm run build:cloudflare` and deploy with the [Cloudflare workflow](../frontend/DEPLOY.md).
- [ ] Schedule `expire-rooms` with the configured `x-cron-secret` and any gateway authorization it needs. The job removes due rooms and retries up to 25 pending notices per run.
- [ ] Review legacy V2 data with free-text players. Preserve archives and either map or reseat the legacy open game using verified account identities, or start a new account-bound game.

## Hosted acceptance

- [ ] **V01 · Database and Edge runtime.** On real staging services, verify room creation, listing, loading and saving, invitations, role changes, departure, and history operations. Check transaction rollback, privileges, and upgrade/backfill results.
- [ ] **V02 · Login and identity.** Test new and returning logins with Google and email, verified-email identity matching, session refresh and expiry, first-profile persistence in a second browser, and invite continuation after sign-in.
- [ ] **V03 · Verification email.** Test inbox delivery, valid and wrong codes, expiry at 600 seconds, resends before and after 60 seconds, and the 30-per-hour cap. Verify the displayed errors and confirm room codes stay out of email.
- [ ] **V04 · Live room updates.** Use two GMs and two players in separate browser contexts. Verify wins, draws, rules, and dice updates. Test simultaneous saves, a rule editor left open during another GM's save, reconnect, and invitation rotation. Confirm every viewer converges on the accepted snapshot.
- [ ] **V05 · Role enforcement.** Verify allowed reads, writes, and private subscriptions for signed-out visitors, unrelated accounts, players, GMs, demoted GMs, and departed accounts. Verify that connected clients lose access after removal, controls update after role changes, and succession keeps a GM while members remain.
- [ ] **V06 · Save feedback and network recovery.** Delay saves, disconnect before sending, and simulate losing the response after the server accepts a save. Verify the progress lock, success and error feedback, discarded offline edits, and recovery to current server data without duplicate writes.
- [ ] **V07 · Invitations.** Test active, unknown, closed, and replaced codes and links, direct link refresh, logged-out and first-profile entry, reopening joined rooms, and rejoining as a player after leaving.
- [ ] **V08 · History and game lifecycle.** Test title save and clear, pause, resume, finish, void, new game, history order and detail modes, resume and delete refusals, and both history-clearing actions. Confirm history stays room-scoped, browsing leaves the live game in place, and Jackpot only carries over through explicit 轉入新局.
- [ ] **V09 · Notices and expiry.** Verify Chinese subject, body, room name, and active GM/player recipients for past-game deletion, room deletion, history clearing, and one-year expiry. Test an SMTP outage and queue retry. SMTP can deliver duplicates if the process stops after server acceptance and before recording `sent_at`. Verify calendar-year and leap-day expiry, repeat job runs, authorization, and that closing invitations preserves room data.
- [ ] **V10 · Cloudflare serving and build.** Verify HTTPS, assets, SPA fallback, and direct refresh on login, invite, table, session, history, and settings routes. Check the GitHub Actions run, reproduce the documented build on Windows and Linux, and confirm only public configuration reaches the exported assets.
- [ ] **V11 · Scorekeeper journeys.** Exercise presets, custom rules, fan bounds and keypad, seats and substitution, dealer and draw, scoring and unsupported cases, adjustments, undo/redo, ledger, settlement, statistics, and fan help. Compare results against the [scoring guide](guide.md) and verify read-only player access.
- [ ] **V12 · Accessibility and responsive layout.** Check keyboard focus, screen-reader labels and disabled states, touch targets, score signs and colors, charts, startup and save covers, dice animation, repeated-click protection, cleanup, and reduced motion on representative devices.
- [ ] Record staging evidence with the commit, environment, steps, expected and actual results, timestamps, and pass/fail. Create the `v2.0.0` tag after acceptance has been reviewed.

## Completed local UAT fixes

The re-audit reproduced seven gaps on `37c9b3a` and identified two code-review follow-ups. On `e8fb81c`, all 250 local automated checks passed, including the five original automated regressions from this re-audit. Frontend and backend lint and type checks, the Deno Edge type check, and the web export passed. Browser verification used the exported app with disposable local Auth and room data.

| Item | Issue and implemented fix | Commit |
| --- | --- | --- |
| R01 · High | A vacated seat rejected substitutes. Active reserves can fill it using split scoring while the departed player keeps their balance and history. | `d6e5807` |
| R02 · High | An overlapping save error could release the progress cover. The active request owns the lock until it settles. | `108e789` |
| R03 · High | A delayed save response could replace a newer live document. The repository checks versions for successful saves, conflicts, and live updates. | `9366e97` |
| R04 · High | An outdated room response could restore an earlier role or invitation. Room data and role now come from the same database read, and the client checks the version before updating its binding. | `92470c2` |
| R05 · Medium | A stale snapshot could show an older dice roll. Dice now come from the accepted room document. | `7d88ba5` |
| R06 · Medium | History details lacked order and display controls. The history and live ledger share controls for 順序 / 倒序 and 事件 / 分數 / 綜合. | `3d26e5a` |
| R07 · Low | Named history rows appended the start time. Named rows now show only the title, and unnamed rows use the start time. | `b54fc1a` |
| S01 | Saved-rule drafts could survive a newer version of the same rule. The editor reloads the changed rule and clears its stale local inputs. | `51e86c6` |
| S02 | The table could render the submitted session after a save. It now renders the latest accepted repository state. | `e8fb81c` |

Local browser checks covered filling a vacated seat and recording the next hand, retaining the departed player's balance, history modes and both orders, named and unnamed history headings, rule updates from another GM, and opening a new game with reused players and rules. V04, V06, V08, and V11 carry the corresponding hosted retests.

The original audit and first remediation log remain available in Git history at `37c9b3a`.
