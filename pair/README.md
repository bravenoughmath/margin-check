# Two releases, one hidden count

A bulletin and its appendix both suppress East Wood. In isolation the bulletin permits **0 through 8**. The appendix permits **0 through 15**. Combining the publications determines **2**.

Save the [English page](index.html) or [简体中文](zh.html) locally, then open it. Each HTML file runs by itself. Switch between the three views, select any star, then inspect the smallest and largest feasible tables. The [bulletin](bulletin.csv) and [appendix](appendix.csv) are synthetic drafts from the original exporter. The checker needs no undisclosed counts.

## Why the intersection misses the leak

Intersecting the two ranges leaves 0 through 8. The tables that make a particular number possible in one view need not work in the other. A reader can instead combine every visible cell. The appendix supplies North Wood (6) and the bulletin supplies South Paper (8).

In the combined view, North and East have 48 items and show 17, leaving 31. Paper and Glass have 54 and show 25, leaving 29. All hidden items in the second subtotal also occur in the first. East Wood is the only difference, so 31 − 29 = 2.

## Reproduce

Run from the repository root with Node 20 or newer. The tests and HTML build use only the standard library.

```sh
node --test pair/pair.test.mjs pair/exhaustive.test.mjs pair/bind.test.mjs
node pair/build.mjs --check
npm ci --ignore-scripts --no-audit --no-fund
node pair/report.mjs
```

The report runs the original MCP and CLI replay checks on all six rule cards. It then binds the computed ranges to the verified records, a different check from validating the underlying receipts. The two separate views use `varied`. The joint decision uses `bridge`. Compare the [rendered note](example.txt) and [saved references](../evidence/manifest.json).

With Pandoc 3 installed, run `node pair/report.mjs --pandoc` to render [a Markdown draft](note.md). The draft supplies empty placeholders with a view and a proposed rule. A tree transform inserts the computed ranges, in place, only after checking all three. Try changing the joint rule to `varied` in a scratch copy. Its receipt still verifies on its own, but the report stops with `wrong-rule`. Undo the change before rerunning. This checks specific data slots. Read the surrounding prose independently.

## What to check on your own files

- Use two **masked drafts of exactly the same underlying table**. Confirm identical counts, reporting period, category definitions, population, units and margins before comparing. Matching labels and totals cannot establish this. Do not combine successive months.
- Use UTF-8 CSV up to 64 KiB per draft, 2 to 12 rows and columns of data. The top left field must be `Group`. Use `Total` for the last row and column, plain nonnegative integers for all margins and visible counts, and a single `*` for each suppression. No private count markers. Labels may be reordered. Corresponding names must match exactly.
- Both inputs stay in the local page. The report command takes only the two included synthetic drafts. The page shows saved rule references and runs no MCP server. Reload or reset after a review. Keep reconstructions, differences and screenshots private.
- For each view, subtract printed counts from the margins. An integral flow on the remaining cells supplies one feasible completion. A starting witness with at most 100,000,000 per cell must exist, matching the authoring format. The range calculation assumes no external per-cell cap. The [original solver](../src/core.mjs) checks endpoint tables and cuts.
- A cell visible in either view is labelled separately. A cell still hidden in both can be fixed in one view already, fixed only by combining them, or ambiguous. Additional constraints can shrink any range. The example threshold of three only chooses an explanation. It provides no publication clearance.
- The tests compare 184,320 per-cell intervals against independent enumeration over 24,576 mask pairs. A separate sweep tries all 216 assignments of six rule cards to three slots. Exactly one matches this example.

Part of Margin Check · [Apache-2.0](../LICENSE). OpenAI Codex wrote and tested this extension using synthetic data.
