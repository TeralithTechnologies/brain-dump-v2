# Progress

## Done
- Face ID test page built (`index.html`, `facetest.js`), with offline support.
- Published: https://teralithtechnologies.github.io/brain-dump-v2/ (all files load).

## Next
- Owner tests Face ID on the iPhone. If the passkey fails, try iOS "Require Face ID" on the icon; if that fails too, stop and ask.
- Build the app, then the reviewer trial.

## Problems
- Offline copy failed to register in the desktop preview browser; still to be confirmed on the iPhone.

## Choices made (not in the spec)
- Web address: GitHub Pages repo `brain-dump-v2`. Home Screen name: "Dump v2".
- All storage, cache and passkey names start `brain-dump-` and end `-v2`.
- Icon: broken cyan ring on black.
- Face ID is a screen lock: there is no server, and stored notes are not separately encrypted.
