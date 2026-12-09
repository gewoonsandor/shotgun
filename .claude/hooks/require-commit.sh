#!/bin/sh
# stop_hook_active=true => already blocked once this turn; let it stop (no loop)
cat | grep -q '"stop_hook_active": *true' && exit 0
[ -z "$(git status --porcelain)" ] && exit 0
echo "Uncommitted changes. Run bun run check, then commit them as Conventional Commits (see AGENTS.md)." >&2
exit 2
