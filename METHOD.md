# A release review with Margin Check

## Make a private input

Use UTF-8, a comma delimiter, 2–12 rows and 2–12 columns of nonnegative integer counts. Supply complete original counts without totals. The app calculates all totals and treats them as public. Each category in an axis must be distinct. Use short, descriptive labels without control characters or formula prefixes.

- `!2` marks a count of 2 for review.
- `*8` hides a count of 8 as secondary suppression.
- `6` remains visible.

The [first example](samples/bridge.csv) is synthetic. Cells may contain 0 through 100,000,000 at input. This is an import limit. A reader can infer a larger candidate count if the margins allow it. A minimum of three possible values is just an example. A cell with three possibilities could still be sensitive.

Keep inputs outside this repository. The offline HTML uses no network calls or persistent application storage. Closing the tab discards the app's working copy. Sharing a screen, pasting into another app, browser session recovery or exporting a file has separate privacy implications. Only the reviewed CSV draft replaces both kinds of masks with the same `*`. Row and column labels and totals remain visible in that file.

## Choose a rule before searching

A host can import `diagnose` and `ruleBook` from [rules.mjs](src/rules.mjs) and send the appropriate fixed phrase to the pinned image. Use the following order for each target. The threshold counts distinct possible integers.

| Condition | Search phrase | Action |
|---|---|---|
| No protected position | [unmarked review scope](cards/unmarked.md) | Ask which counts need review. |
| Width reaches the threshold | [alternative integer witnesses](cards/varied.md) | Compare the endpoint tables. Review external constraints. |
| Totals alone preclude the threshold | [fixed margins ceiling](cards/ceiling.md) | Consider regrouping or revisiting published margins. |
| More than one value, still too few | [narrow interval threshold](cards/narrow.md) | Try additional masks and recheck all targets. |
| One value, removing that edge disconnects its endpoints | [bridge subtotal cancellation](cards/bridge.md) | Verify the subtraction using only visible values and totals. |
| One value despite an alternate path | [cycle blocked zeros](cards/zero.md) | Inspect the zero counts blocking feasible movement. |

For a working client see [scripts/knolo.mjs](scripts/knolo.mjs) and [scripts/client.mjs](scripts/client.mjs). They implement the upstream [mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) workflows with locked local dependencies. The published image contains only six English cards. Nothing in this project needs access to private agent memory.

1. Compare the image bytes with the expected pin in the [README](README.md). Check that the read-only MCP mount is ready at the expected state root.
2. With `npm run review -- samples/zero.csv 3` the only search phrase is `cycle blocked zeros`. Inspect the single search hit with `knolo_get` and compare the returned source and text to the local card.
3. The CLI exports a caller-redacted bundle for the live search. It verifies and cites that bundle and the stored reference. Live records stay in a disposable directory. The terminal prints the diagnosis, counts of decisions and card text. Keep that output private for real reviews.
4. Test the application separately with `npm run verify`. It replays all six stored bundles, then tries every verified record against each of eight decisions. Forty have valid integrity but explain a different case. The local rule check refuses those matches. The HTML presents the saved reference for each rule without running MCP.

To inspect one portable bundle after installation, run these commands from the root.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/bridge.receipt.json --pack evidence/margin-check.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/bridge.receipt.json --pack evidence/margin-check.v5
```

`npm run rebuild` starts with only the six card files, runs Knolo Box build and export, requires no findings or overrides and compares the new pin to the distributed one. Receipt IDs can change between runs. The released evidence is preserved.

## Why these are exact bounds

Let the grand total be **N**. For target row total **R** and column total **C**, the target must lie between **max(0, R + C − N)** and **min(R, C)**. Fixing printed entries can shrink that interval.

Start at the original feasible table. Each masked cell other than the target can gain units along its row-to-column arc up to **N − current**, or lose them along the reverse arc up to **current**. An increase at the target requires a compensating flow from its column to its row. A decrease reverses that path. A separate source arc caps the change at the target itself.

Any other feasible table yields such a flow by differencing the two tables. Conversely, a feasible flow changes only masked entries and balances both margins. Integer augmenting paths yield integer tables. Stop partway through the last augmentation to realize any intermediate integer. This argument concerns one target at a time.

[The solver](src/core.mjs) returns each endpoint with a complete feasible table and a cut. A second routine sums crossing capacities directly from the input and checks that the cut bounds the achieved shift exactly. It also checks each visible count, each total and nonnegativity. [The tests](test/model.test.mjs) compare all attainable values with exhaustive enumeration on 2,592 small configurations and 1,000 seeded rectangular and square cases.

The [synthetic comparison](samples/bridge-proof.json) records the subtraction, masks, witnesses and cuts. Indices are zero-based. In each `side` array the first four vertex IDs are rows, the next four are columns and vertex 8 is the source. For example, after adding the mask, the upper cut includes rows South and West, columns Wood and Clay, and the source. Its only positive crossing capacity is North Wood, 6. The upper endpoint is therefore at most 2 + 6. The accompanying witness attains 8. Run `npm run demo` to check this file. Keep witnesses for real cases private.

The suggested change tries every single extra mask before pairs, in row-major order. The search stops after 4,000 individual target evaluations. Exhaustion is inconclusive. A proposed solution is rechecked for every target. Distinct targets need not achieve their endpoints simultaneously.

This model excludes overlapping tables, structural zeros known to the reader, restrictions implied by the masking policy, rounding and prior releases. It cannot certify a release. For background, see the UK Government Analysis Function [introduction to statistical disclosure control](https://analysisfunction.civilservice.gov.uk/policy-store/an-introduction-to-sdc/).
