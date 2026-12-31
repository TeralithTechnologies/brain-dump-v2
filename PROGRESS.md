# Progress

## Done
- Face ID and airplane mode confirmed on the iPhone with a test page.
- Full app built (`index.html`, `app.js`, `sw.js`). Features 1-12 checked in a desktop browser with Face ID faked.
- Reviewer trial: no failed checks on desktop.
- Published: https://teralithtechnologies.github.io/brain-dump-v2/

## Next
- Owner checks on the iPhone what a desktop cannot (keyboard, border fit, app switcher, restart, offline).

## Releasing
- Raise the code number in `sw.js` on every release, or the phone keeps the old copy. An update shows after the app has been closed and opened again.
- Never change the storage key `brain-dump-v2.notes` or remove data when changing its shape.

## Choices made (not in the spec)
- Names: repo `brain-dump-v2`, Home Screen "Dump v2"; storage, cache and passkey names are `brain-dump...v2`.
- Storage: one JSON record in localStorage, written on every keystroke. Unreadable data is left untouched.
- Face ID is a screen lock: stored notes are not separately encrypted. If the passkey is deleted from the phone, the app needs a code update to get back in (notes stay).
- Lock screen: the border and "tap to unlock".
- Return on an empty line closes the keyboard. Return while editing ends the edit. Pasted lines become separate items.
- A list with everything crossed off disappears from the note; restoring an item brings it back in its old place.
- History: open items are newest written first, below a divider. Dates from other years show the year.
- Tapping anywhere starts a list when the note is empty. The app always unlocks to the note, not History.
- Border: the mockup's SVG stretched to fit inside the safe area, with line widths kept.
- Icon: broken cyan ring on black.

## Problems
- Unproven on the iPhone: notes hidden in the app switcher; scrolling with the keyboard open.
