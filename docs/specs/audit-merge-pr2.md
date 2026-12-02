Goal: PR #2 non-doc changes reviewed, high/medium findings fixed, CI green, no conflicts with open PRs, squash-merged.
Touch: docs/specs/audit-merge-pr2.md (create), only files a fix needs from PR #2 non-doc set: .github/workflows/ci.yml, .gitignore, CLAUDE.md, supabase/migrations/20261128000001_core.sql
Don't touch: docs/** (diagrams, prd, design, research), docs/business, other migrations, lockfiles, branch claude/m0-build (PR #1)
Contract/schema used: supabase/migrations/20261128000001_core.sql (ER source: docs/diagrams/erd/erd.html; schema fix => update ER together)
Acceptance:
- One fresh sonnet reviewer ran on non-doc diff only (`gh pr diff 2`, excluding docs/); findings listed with severity; every high/medium fixed (red-proof if a guard/CI gate) or stop and ask.
- `gh pr checks 2` all pass on the final head SHA.
- `git merge-tree --write-tree origin/main <head>` vs PR #1 (claude/m0-build) vs PR #2: no conflict output; else stop and ask before merge.
- Merge: stop and ask before merging if any conflict or high finding remains; else `gh pr view 2 --json state,mergedAt` is OPEN, then squash-merge with `--match-head-commit <sha>`, and state=MERGED shown.
Verify:
rtk gh pr view 2 --json state,mergedAt,headRefOid
rtk gh pr diff 2 --name-only
rtk pnpm lint && rtk pnpm typecheck && rtk pnpm test && rtk pnpm build
rtk gh pr checks 2 --watch
rtk git merge-tree --write-tree origin/claude/m0-build origin/chore/docs-reorg-claude-md-graphify
rtk gh pr merge 2 --squash --match-head-commit <headRefOid>

Evidence (2026-12-02):
- Review: sonnet reviewer, 0 high / 2 medium / 3 low. ci.yml pin medium resolved by taking main's ci.yml (no pin, shared built first). .claude/ medium: kept ignored by user decision.
- CI: PR #2 final head 723d007 green (2 passed, 0 failed).
- Conflicts: PR #1 vs PR #2 conflicted (4 files); PR #1 merged first, main merged into PR #2, merge-tree vs main exit 0, no other open PRs.
- Merge: PR #1 merged, PR #2 squash-merged 2026-12-02T11:39:37Z with --match-head-commit 723d007. PR #3 (eslint ignore .claude/) merged 11:56:20Z; plain pnpm lint, typecheck, build exit 0 on main 1e66c2f.
