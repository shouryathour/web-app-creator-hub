# Leads: 6,000 per page

## Goal
Show up to 6,000 leads on one page by default, while keeping smaller page sizes available. Use 6,000 rather than unlimited to avoid an ever-growing page slowing down the tracker.

## Confirmed current state
- Your screenshots show 500 selected, with preset options ending at 500.
- The current project already defines 6,000 as the default and includes 1,000, 3,000 and 6,000 options.
- Its loading helper collects multiple batches so a single-response limit cannot truncate a 6,000-lead page.
- Existing tests cover the default, loading 6,000 records across capped responses, and failures during later batches.
- The reason your website still shows the older options has not yet been verified.

## Steps
1. Compare the running preview and published website to confirm where the older selector is appearing. Check whether a new publication is needed before changing existing logic.
2. Keep 6,000 as the default and ensure the visible option reads “6,000 per page.” Keep smaller options and the custom limit of 6,000.
3. Verify the default, switching between smaller sizes and 6,000, refresh behavior, and complete loading using sample records without modifying real leads. Run the existing page-loading tests.
4. If the published site is behind the checked version, make the verified version available for publishing and confirm the public selector afterward when publication is authorized.

## Technical details
Reuse `src/lib/list-pages.ts` and the existing Leads page selector. Do not add a second pagination implementation. Keep stable ordering and batch loading.

## Data safety
No leads will be added, deleted, archived or edited. Existing filters, sorting and team access remain unchanged.
