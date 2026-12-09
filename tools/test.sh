#!/usr/bin/env bash
# test.sh — the test suite as CI runs it, with quiet output: dots, each failure in full, one
# totals line and one coverage line. Exit code: node's (a failure or coverage under the gate).
#
# Usage: tools/test.sh [-v] [node --test arguments, e.g. tests/score.test.js]
#   -v first: node's full output.
#   With arguments only those files run, without the coverage gate.
# The real-screenshot tests run when XXL_FIXTURES is set (tests/fixtures.test.js; README.md,
# "Tests").
#
# The coverage gate: src/ only; src/ui/app.js runs only in a page, so no test loads it and it is
# not in the report. The thresholds sit 1-2 points under the numbers measured on Node lts/*
# (coverage shifts a little between Node versions); raise them when tests are added.

set -euo pipefail

cd "$(dirname "$0")/.."
cores="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 2)"
verbose=0
if [[ "${1:-}" == -v ]]; then verbose=1; shift; fi
gate=()
if (($# == 0)); then
	gate=(97 95 94)
	set -- --experimental-test-coverage --test-coverage-include='src/**' \
		--test-coverage-lines="${gate[0]}" --test-coverage-branches="${gate[1]}" \
		--test-coverage-functions="${gate[2]}"
fi
if ((verbose)); then exec node --test --test-concurrency="$cores" "$@"; fi

tap="$(mktemp "${TMPDIR:-/tmp}/xxl-tap.XXXXXX")"; trap 'rm -f "$tap"' EXIT
set +e
node --test --test-concurrency="$cores" --test-reporter=dot --test-reporter-destination=stdout \
	--test-reporter=tap --test-reporter-destination="$tap" "$@" \
	| grep -vE '^[.X]*$|^ +at .*(node:|async )|^ℹ '
rc=${PIPESTATUS[0]}
set -e
# a file that fails before its tests (an import) says why only in the TAP file
{ grep -E '^# \S*Error\b' "$tap" || true; } | sort -u | head -5
grep -E '^# (pass|fail|skipped|duration_ms) ' "$tap" | sed 's/^# //' | paste -sd' ' -
if ((${#gate[@]})); then
	# "# all files | 99.42 | 92.88 | 97.41 |" in node's coverage report
	got="$(grep -E '^# all files' "$tap" | awk -F'|' '{ gsub(/ /, ""); print $2 "/" $3 "/" $4 }')"
	echo "coverage src ${got:-not reported} (lines/branches/functions), gate ${gate[0]}/${gate[1]}/${gate[2]}"
	grep -E '^# Error: .*coverage' "$tap" || true
fi
exit "$rc"
