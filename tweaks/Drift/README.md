# Drift 0.1.8

Experimental Home Screen animation for jinsb. Refresh Strezzy Tweaks, select Drift and try Snow behind icons at density 24. Turn off competing overlays first. Switch off before updating. No Lock Screen support.

Collect simulates staggered arrivals in narrow strips on up to 20 page icons by default (adjustable to 40), six Dock icons and three widget frames, subject to a shared 120-particle limit. The strips move with their icons. They are independent of passing particles, with no collision detection. Embers and fireflies normally rise and fall toward icons in Collect mode. Unsupported icon views fall back to front placement. Change a setting to rebuild after rearranging icons. Dock and widget detection is experimental. Both switches apply only in Collect mode. Test widget taps and Smart Stack swipes. The root view may sit below the Dock or other system overlays.

Run node --test test/drift.test.mjs for mock lifecycle checks. On hardware check scrolling, folders, taps, rotation, app return and disabling. Verify motion, placement, fade timing and power use before increasing density. If animations stop after returning home, toggle Drift off and on.

Collection density is independent of falling particle count. Try 80% with Fade at 10 seconds for blossoms. Optional melting animates one deposit per eligible icon (up to 14) into a bead. Widget deposits only fade. Ancestors can clip drops. Water is simulated and does not interact with lower icons.

Snow in Collect mode gradually builds small irregular banks of powder with tapered corners using an estimated radius. Snow buildup sets the approximate growth time (2–20 seconds, default 6). Powder Depth adjusts thickness independently of fade time. Collection density controls its coverage and thickness. Fade controls the loose grains. Set collection to zero to clear the cap. With melting turned on, a few small beads begin near the sides after the cap grows. This is a visual simulation, independent of actual flake impacts.

0.1.7 uses circular deposits throughout the curve. Thin settings can leave small gaps between grains.

0.1.8 defaults to Snow in Collect mode, 85% collection, 75% powder depth, six-second buildup, ten-second fade and Snow Melt on. The adjustable icon limit applies across pages in discovery order. It does not track the current page. Higher limits add powder layers while sharing the same loose particle and droplet budgets.
