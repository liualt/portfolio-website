---
name: pr-review-merge
description: Open a pull request from dev to prod, run an automated review pass, fix any bugs on the same PR branch, verify checks and build, and merge to prod once clean. Use when asked to ship dev to prod with a review-and-fix gate.
---

# PR, Review, Fix, and Merge (`dev` → `prod`)

Standard release flow for shipping finished `dev` work to `prod`.

## Steps

1. **Check branch state**
   - Confirm `git status` is clean on `dev` and `origin/dev` is up to date.
   - Inspect `git log --oneline origin/prod..HEAD` to verify every intended commit is included.
   - Run `npm run check` and `npm run build` before opening the PR.

2. **Open the pull request (`dev` → `prod`)**
   - Create a PR from `dev` into `prod` with a clear, human-written title and summary of user-facing changes (no AI credits or Co-Authored-By lines).
   - Link the PR in the active thread if PR-linking tools are available.

3. **Review and fix on the same PR**
   - Launch a fresh review subagent (default: Astra 6.3 medium, or whichever reviewer the user specifies) against `origin/prod..HEAD` and the PR diff.
   - Instruct the reviewer to:
     - Audit for functional bugs, broken links or asset paths, layout/responsive regressions, token rule violations, accessibility issues, and doc mismatches.
     - Fix real bugs directly on `dev`, run `npm run check` and `npm run build`, stage files by explicit path, and commit + push the fixes to `dev` (updating the same PR).
     - Report every finding, every fix committed, and whether the PR is ready to merge.

4. **Final verification and merge**
   - Pull/verify `origin/dev` is clean, `npm run check` and `npm run build` pass, and all required PR checks are green.
   - Merge the PR into `prod` (`gh pr merge <number> --merge` — keep `dev` alive, never delete the `dev` branch).
   - Report the merged PR URL, final commit hash, and summary of bugs fixed during review.
