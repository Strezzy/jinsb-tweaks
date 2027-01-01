# Drift 0.1.0

Experimental Home Screen animation for jinsb. Refresh Strezzy Tweaks, select Drift and try Snow behind icons at density 24. Turn off competing overlays first. Switch off before updating. No Lock Screen support.

Collect simulates staggered arrivals in narrow strips on up to 16 eligible icon images. The strips move with their icons. They are independent of passing particles, with no collision detection. Embers and fireflies normally rise and fall toward icons in Collect mode. Unsupported icon views fall back to front placement. Change a setting to rebuild after rearranging icons. The root view may sit below the Dock or other system overlays.

Run node --test test/drift.test.mjs for mock lifecycle checks. On hardware check scrolling, folders, taps, rotation, app return and disabling. Verify motion, placement, fade timing and power use before increasing density. If animations stop after returning home, toggle Drift off and on.
