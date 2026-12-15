# Changelog

One line per change people would notice, newest first.

- Dec 15, 2026: The model is read in parts under 800 KB each (model-index.json and model-1.json on) instead of one 2.5 MB file, so it stays inside the storage line and the relay's answer limit as it grows. Nothing changes on screen.
- 2026-12-13: How It Reads: the sample and its explanation now end on the same line; the caption sits inside the dark box and the color key sits at the bottom of the explanation.

- 2026-12-12: Fixed the white flash when hovering a branch on Explore: System Health's rows and the map's highlight shared a style name, so the map took on a white row background. The rows have their own name now, and a check hovers a branch on every upload.

- 2026-12-12: What <release> Adds rebuilt as a visual: Where It Grows ranks every place in the model that gains something, with bars; pick one and its new branch appears as cards across the page (containers open in Explorer, data points open in Find). New allowed values pack together with no gaps. The map's drifting dots no longer react to the pointer, which made the map flash.

- 2026-12-12: Explore: at the top of the map the center isn't a button any more (it says it's the top and makes the branches pulse when clicked); inside a container it says where it steps back to. The footnote under The Big Picture and Explore is dark, so there's no pale band.

- 2026-12-12: The three links at the foot of The Big Picture (Open the Explorer, Search Data Points, Learn the Grammar) now open their pages, the browser's back and forward buttons move between pages, and the public release page link opens in a new tab. A new check clicks them on every upload.

- 2026-12-12: Accuracy and bug audit. Early releases now show ESCROW_PAID_TO, FEE_PAID_TO and PLEDGED_ASSET with the children they really had, and the allowed values that 3.0 to 3.2 kept in shared lists; Object URL is no longer shown as new in 3.6.4 (3.6.0 to 3.6.3 had it); MESSAGE no longer says it was retired; release notes for 3.6.1 and 3.6.2 match MISMO's announcements; the Proposals tips' counts are computed; the Send Once card, the release cards and the relationship labels fit at laptop and phone widths.

- 2026-12-12: Nothing in the page names a release any more: the menu (What <release> Adds), the version row, dates, the comment-period warning and every count follow sources/releases.json and the newest files, so a new release or a draft going final needs no page change. System Health flags a comment period that has ended while the release still shows as a draft.

- 2026-12-12: Send Once, Read Everywhere: the value now crosses at an easy pace and each receiver lights up as it arrives, then pauses (was a quick short loop). What's in the Package shows all 12 releases, 3.6.4 included.

- 2026-12-12: Every earlier release (3.0 to 3.6.3) now shows its own definitions, from its own dictionary or schema. Items retired before 3.6.4 show the wording from the last release that had them. What's in the Package lists where each release's wording came from and how it compares with that release's schema.

- 2026-12-12: The model now loads on resources.mismo.org (read through the relay's file route); the "Still being checked" band is gone.

- 2026-12-12: First version on resources.mismo.org: The Big Picture, Explore the Model (every release from 3.0 to the 3.6.4 draft), Find a Data Point, How It Reads, Releases, What 3.6.4 Adds, What's in the Package, Built on It, Proposals, System Health and Help. Staff only. Moved from the claude.ai preview ("Artifact - Reference Model Explorer").
