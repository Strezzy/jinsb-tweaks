# Strezzy Tweaks

A source for [jinsb](https://github.com/34306/jinsb/tree/2.4.0). **Drag Coefficient 0.1.0** is an experimental animation timing control. The package format and slider logic have been tested locally. Device testing is still pending.

## Add the source

For the public `Strezzy/jinsb-tweaks` repository on the `main` branch, paste this address into **Sources → +** in jinsb.

```text
https://raw.githubusercontent.com/Strezzy/jinsb-tweaks/main/repo.json
```

Open **Strezzy Tweaks → Drag Coefficient → Get**. In **Tweaks**, open its settings. Leave other animation timing tweaks off during testing. The package defaults to 100%, so the first launch leaves the current timing alone.

## Try Drag Coefficient

Set **Duration** to **75%**. Open an app from the Home Screen and return to the same icon. Compare the result with 100%. Lower percentages target quicker transitions.

| Duration | Target relative speed |
| --- | --- |
| 50% | 2× |
| 75% | 1.33× |
| 100% | Original |
| 200% | 0.5× |

The slider covers 5–200% in steps of five. Start near 100%. Extreme settings can look abrupt. **Match Home Screen and wallpaper** includes supported background, icon fade and Dock effects.

This version changes the spring timing for supported app launches and returns to the Home Screen. The slider scales spring response, so gesture-driven motion and actual elapsed time may differ. It does not set a global multiplier for all of iOS or change the animations inside other apps. Some iOS versions may expose only a subset of settings or none at all.

**Reset** by choosing 100% or switching the tweak off while jinsb is active. The tweak tries to restore the values it observed in this session and leaves externally changed values alone. Turn it off before updating or removing it. If the session is interrupted or the interface becomes unstable, restart the phone and leave the tweak disabled. The script writes no system files.

## Development

Edit `tweaks/DragCoefficient/tweak.js` and `package.json` inside that folder. To add a new GPL-3.0 package, give it a separate folder, unique ID and version. Keep published package IDs stable and bump the version before distributing changes.

From the repository root, use Node.js 18 or later. No npm dependencies are required.

```sh
node build.mjs
node build.mjs --check
node --test test/drag.test.mjs
```

Commit the generated `repo.json` alongside the source files. It contains the readable script, license and icons, so a static HTTPS server only needs this single file. The tests run the packaged script against simulated timing settings. They cannot confirm availability of the settings on any particular iPhone or iOS build.

## Credits and license

- [Kolbicz](https://github.com/kolbicz/DarkSword-Tweaks#license--permission-to-use) permits ports of the original tweak. [Cyanide v1.2.1](https://github.com/0xjohnnydev/cyanide/blob/main/RELEASE_NOTES.md) documented the percentage control that inspired this version. This implementation includes no Cyanide source or binaries.
- Animation setting names are adapted from [stephendaddario's jinsb port of Fluidity 1.4](https://github.com/stephendaddario/jinsb-tweaks/blob/eff082819664c2f3769885af9c67b7deb78c2586/packages/com.port.fluidity-1.4.json), based on [Fluidity by RomashkaTea](https://github.com/RomashkaTea/Fluidity), GPL-3.0.
- [jinsb by 34306](https://github.com/34306/jinsb/tree/2.4.0/source_template) provides the host and package format.

Changes by Strezzy on 2026-12-31 include a unified duration slider, optional background timing, checks for unsupported controls and restoration of tracked values. Distributed under the [GNU General Public License version 3](LICENSE), without warranty.
