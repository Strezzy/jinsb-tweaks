// SPDX-License-Identifier: GPL-3.0-only
// Drag Coefficient for jinsb, Strezzy, 2026-12-31. No warranty.
// Percentage control inspired by Kolbicz and Cyanide. No Cyanide code included.
// Animation setting names adapted from stephendaddario's Fluidity 1.4 for jinsb,
// derived from Fluidity by RomashkaTea (GPL-3.0).
// Changed 2026-12-31: unified duration slider, guarded accessors, two-pass
// application, verified writes, and selective restoration. See README.md.
(function () {
  "use strict";

  const transitions = [
    "homeGestureCenterRowZoomUpSettings", "homeGestureEdgeRowZoomUpSettings",
    "zoomUpSettings", "genieFullScreenCenterRowZoomUpSettings",
    "genieFullScreenEdgeRowZoomUpSettings", "genieWindowedZoomUpSettings",
    "centerZoomSettings", "launchAppFromSwitcherSettings", "iconFadeInSettings",
    "iconZoomDownSettings", "switcherToHomeSettings", "switcherZoomDownIconFadeOutSettings"
  ];
  for (const origin of ["BottomRow", "TopRow", "SmallWidget", "MediumWidget", "LargeWidget"]) {
    for (const part of ["Layout", "Position", "Scale"]) {
      transitions.push("homeGesture" + origin + "ZoomDown" + part + "Settings");
    }
  }
  const background = [
    "homeScreenScaleSettings", "homeScreenOpacitySettings",
    "wallpaperScaleSettings", "floatingDockIconFadeSettings"
  ];
  const names = transitions.concat(background);
  const owned = new Map();  // Store numbers only. Reacquire views of settings on each change.
  const conflicts = new Set();
  let enabled = true;
  const valid = x => typeof x === "number" && Number.isFinite(x) && x > 0;
  const same = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b));
  const supports = (obj, name) => !!obj && !!obj.respondsToSelector_(name);
  const read = (obj, name) => supports(obj, name) ? obj.call(name) : null;
  const report = message => log("Drag Coefficient: " + message);

  function apply() {
    const input = enabled ? Number(pref("durationPercent")) : 100;
    const percent = Number.isFinite(input) && input >= 5 && input <= 200 ? input : 100;
    const sync = enabled && !!pref("syncHome");
    if (percent === 100) {
      conflicts.clear();
      if (!owned.size) return;
    }
    let animations;
    try {
      const settings = read(cls("SBAppSwitcherDomain"), "rootSettings");
      animations = read(settings, "animationSettings");
    } catch (_) { /* An absent settings group is unsupported. */ }
    if (!animations) {
      report("Animation settings unavailable. No changes made.");
      return;
    }

    const pending = [];
    const compareGroups = percent !== 100 &&
      background.some(name => sync ? !owned.has(name) : owned.has(name));
    const activeTransitions = [];
    let skipped = 0;
    // Take every snapshot first. Two names may point to the same spring.
    for (const name of names) {
      const factor = (!sync && background.includes(name)) ? 1 : percent / 100;
      const saved = owned.get(name);
      if ((!saved && factor === 1) || conflicts.has(name)) continue;
      try {
        const spring = read(animations, name);
        if (!supports(spring, "setResponse:")) { skipped++; continue; }
        const current = read(spring, "response");
        if (!valid(current)) { skipped++; continue; }
        if (saved && !same(current, saved.applied)) {
          // Someone else took over. Don't revert or compound their setting.
          owned.delete(name);
          if (percent !== 100) conflicts.add(name);
          skipped++;
          continue;
        }
        // A background alias must not undo or rescale an active transition.
        // Proxies can differ for one native object.
        if (compareGroups) {
          if (!background.includes(name)) activeTransitions.push({ spring, current });
          else if (activeTransitions.some(other => same(other.current, current) &&
            (other.spring === spring || spring.isEqual_(other.spring)))) {
            owned.delete(name);
            continue;
          }
        }
        const original = saved ? saved.original : current;
        const target = original * factor;
        if (!valid(target)) { skipped++; continue; }
        if (same(current, target)) {
          if (factor === 1) owned.delete(name);
          continue;
        }
        pending.push({ name, spring, current, original, target, factor });
      } catch (_) { skipped++; }
    }
    let changed = 0;
    for (const item of pending) {
      const { name, spring, current, original, target, factor } = item;
      try {
        const before = spring.response();
        if (!valid(before)) { skipped++; continue; }
        if (!same(before, target)) {
          if (!same(before, current)) { skipped++; continue; }
          // Preserve a way back even if the setter raises after making the change.
          const prior = owned.get(name);
          owned.set(name, { original, applied: target });
          try {
            spring.setResponse_(target);
          } catch (_) {
            if (same(spring.response(), current)) {
              if (prior) owned.set(name, prior);
              else owned.delete(name);
            }
            skipped++;
            continue;
          }
        }
        // A failed readback must not lose the information needed for a later reset.
        owned.set(name, { original, applied: target });
        const actual = spring.response();
        if (!valid(actual) || !same(actual, target)) {
          if (valid(actual) && same(actual, current)) {
            if (same(current, original)) owned.delete(name);
            else owned.set(name, { original, applied: current });
          } else if (valid(actual)) {
            owned.set(name, { original, applied: actual });
          }
          skipped++;
          continue;
        }
        if (factor === 1) owned.delete(name);
        else owned.set(name, { original, applied: actual });
        changed++;
      } catch (_) { skipped++; }
    }
    report(percent + "% duration. " + changed + " updated, " + owned.size +
           " tracked, " + skipped + " skipped, " + conflicts.size + " conflicts.");
  }

  onPrefs(() => { if (enabled) apply(); });
  onSwitch(on => { enabled = !!on; apply(); });
  apply();
})();
