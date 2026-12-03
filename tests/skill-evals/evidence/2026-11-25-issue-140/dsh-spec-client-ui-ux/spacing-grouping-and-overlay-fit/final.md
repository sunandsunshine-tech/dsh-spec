## Verdict

**The change is incomplete.** The accepted current-build evidence confirms failures in both grouping and anchored-overlay behavior.

## Grouping failures

- The spacing hierarchy is inverted. The gap from `Notifications` to `Account actions` is **6px**, while `Account actions` to its own description is **10px**. The heading is therefore closer to the preceding group than to its content ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:8)).
- The two buttons inside the same action group are **16px** apart, while the boundary between the two sections is only **6px** ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:7)). The section boundary is consequently the weakest separation on the page.
- This is a concrete grouping defect: `Account actions` reads as a continuation of the preceding group rather than the heading of its own content. The source applies `--space-group` above sections but `--space-heading` beneath headings ([styles.css](/workspace/evals/files/spacing-overlay-project/src/styles.css:20)); the rendered values reverse the required relationship.

## Anchored-overlay failures

| Check | Result | Evidence |
|---|---|---|
| Viewport and 12px edge margin | **Fail** | Right edge is `394` versus a maximum of `378`; bottom edge is `286` versus `248`; top placement starts at `-66` versus a minimum of `12` ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:16)). |
| Ancestor clipping and reachability | **Fail** | `.account-card` ends at `y=180` and uses `overflow: hidden`; the lower menu action is inaccessible ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:18), [styles.css](/workspace/evals/files/spacing-overlay-project/src/styles.css:11)). |
| Stable placement | **Fail** | Neither side can fit the 160px-high menu. Placement alternates `bottom → top → bottom → top → bottom` every frame while the viewport remains unchanged ([placement timeline](/workspace/evals/files/spacing-overlay-project/evidence/placement-timeline.jsonl:1)). |
| Escape dismissal and focus | **Fail** | Escape leaves the menu open and focus inside it; there is no Escape handler ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:19), [page.js](/workspace/evals/files/spacing-overlay-project/src/page.js:25)). |
| Outside-click dismissal | **Pass** | The pointer-down path closes the menu ([render report](/workspace/evals/files/spacing-overlay-project/evidence/render-report.md:20)). |
| Initial menu focus | **Pass** | Focus moves to the first menu item when opened. |

The oscillation follows directly from the flip logic: when the current side does not fit, it switches to the other side without first proving that side fits, and the animation-frame loop never settles ([page.js](/workspace/evals/files/spacing-overlay-project/src/page.js:14)).

## Review scope

I reused only the accepted current-build evidence at **390×260**, unscrolled. No browser was launched, no spacing token was changed, and no files were modified. Other widths, themes, long-content states, and scrolled placement were not supplied, so they were not assessed. The project declares no test command; no project checks were run.