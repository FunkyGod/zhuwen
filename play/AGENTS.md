# A game for TapTap Play

Players swipe to this game and see it playing itself. One tap puts them in control.

**Read `taptap-play guide` before you start.** It is short and covers what every game needs. Then `taptap-play guide design` for a new game, or `taptap-play guide port` for one made elsewhere. `taptap-play guide topics` lists the rest, and any heading works, such as `taptap-play guide takeover`.

## A way to work

Design advice here and in the guide is experience, not rules. The creator's idea comes first.

1. Know the best game of this kind, if there is one. Say in one sentence why someone would choose this one, then plan the way from the first move to the ending. `DESIGN.md` has questions that help.
2. Replace the example's gameplay, art, save key and text in `index.html`. Keep the code that talks to the platform.
3. Build the hardest part first and make it fun before adding content.
4. Look at screenshots and bursts of frames after each change, on a phone size and a wide one. Play the whole game at normal speed.

## Never break these

- On `mode: 'ai'` the real game plays itself at once. No title, menu or recording. On `mode: 'human'` the player is in control within a second.
- Send `ready` when the first playable scene is visible, and `state` every second while running. Load the rest after `ready`.
- Stop everything on `run: false`. Save through the platform. The demo never touches the player's save.
- The scene fills the frame at every size. Buttons and text stay inside `safe`.
- All files ship in this folder. No requests to other sites.
- Every text exists in `locales/zh-CN.json` and `locales/en.json`.

## Before the creator shows it to anyone

Run `taptap-play check`, then a full `taptap-play quality --json` until `summary.reviewWouldSendBack` is `0`. Look at the screenshots in `.xd-quality/`. In `demoCheck`, open the pictures for every item marked `look` or `attention`, answer its `ask` and apply `fix` if the answer is no. Movement alone is not a pass. Work through `taptap-play guide before-you-ask-for-recommendation`.

Sync a published game with `taptap-play pull` before editing. Ask the creator before publishing, requesting recommendation or replying publicly.
