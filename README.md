# Margin Check

**Can readers recover a hidden count from the totals?** Test one two-way count table before release. A Knolo pack explains what to check next. A local solver shows two possible tables or explains why the value is forced.

Download [English](index.html) or [简体中文](zh.html) and open the saved file in a browser. Both work offline with no installation. Use synthetic examples first.

### Try to recover East Wood

| Station | Paper | Glass | Wood | Clay | Total |
|:--|--:|--:|--:|--:|--:|
| North | ✱ | ✱ | **6** | 4 | 25 |
| East | ✱ | ✱ | **?** | 7 | 23 |
| South | 8 | 4 | ✱ | ✱ | 25 |
| West | 5 | 8 | ✱ | ✱ | 25 |
| Total | 26 | 28 | 23 | 21 | 98 |

Every row and column has at least two masks. North and East hide 48 − 17 = 31 items. Paper and Glass hide 54 − 25 = 29. The difference gives away **East Wood = 2**.

In **The bridge**, choose **Try 1 extra mask**. Hiding North Wood makes **0 through 8** feasible. Compare Minimum and Maximum or inspect the [two witness tables and cuts](samples/bridge-proof.json). Then try **The zero trap**. The same value, 2, is fixed for a different reason.

### Verify the pack

Use Node.js 20+ and npm in the repository root. Only the last three commands need installed packages. The install may need network access.

```sh
npm test
npm run demo
npm run build -- --check
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
npm run review -- samples/bridge.csv 3
npm run rebuild
```

[Image](evidence/margin-check.v5) · [Pin](evidence/pin.json) · [Policy](evidence/policy.json) · [Receipt](evidence/bridge.receipt.json) · [Verify](evidence/bridge.verify.json) · [Cite](evidence/bridge.cite.json)

```text
sha256     e7361d0953a64f66dc8a9d3a346e320f386bbd332350a88f17b47e046e0868ec
stateRoot  sha256-6bd1fdce593507fe8b69059becd4a84302ccd6b20d125525f9f8961553f84f66
```

Knolo searches six original [rule cards](cards) using fixed phrases. No table enters the pack or the search. A valid receipt for the wrong rule can mislead a reviewer. The demo checks all six receipts against eight local decisions. Eight match and forty are rejected by the application. Receipts attest retrieval integrity. Independent tests check the arithmetic.

[How it works](METHOD.md) covers the CSV format, reuse in another agent, tests and limitations. A range is conditional on one table, its visible counts and exact margins. Never treat the threshold as permission to publish.

[Apache-2.0](LICENSE) · Knolo Challenge, Lane 3. OpenAI Codex designed, implemented and tested this entry with synthetic data. The human entrant authorized its release.
