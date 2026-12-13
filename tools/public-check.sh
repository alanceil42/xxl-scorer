#!/usr/bin/env bash
# public-check.sh — nothing private goes public: run it before each commit, before every push,
# pull request or edit of one, and in CI.
#
# Usage:
#   tools/public-check.sh             the working tree (tracked and untracked, not ignored files)
#                                     and every commit not yet on origin/main: its message, its
#                                     author and committer, the files it changed
#   tools/public-check.sh FILE ...    only these texts (a pull request's body, release notes)
#   tools/public-check.sh --github    the texts already on GitHub, through gh: every pull request's
#                                     and issue's title and text, their comments and review
#                                     comments, every release's name and notes, and every earlier
#                                     revision still in a text's edit history. Run it after a pull
#                                     request or release went up: tools may add to a text after it
#                                     was checked as a file (a footer naming who asked). A hit in a
#                                     revision: delete that revision on the website (the text's
#                                     "edited" menu); a hit in a text: edit it, then delete the
#                                     revision it leaves behind.
#
# Looks for: private addresses (IPv4 10, 172.16-31, 192.168; IPv6 unique local), home folders, local host
# names, session links, decision-record numbers, and mail addresses or commit identities other
# than GitHub's noreply ones and Claude's. The maintainer's own terms come from a file outside
# this repository (one extended regex a line, # comments; "file: PATH" takes each line of PATH
# as a literal term and each word of its first line): PUBLIC_TERMS=path, or the terms file in
# the folder beside this repository named after it with "-private". Without one (CI) only the
# patterns here are checked, and the script says so.
#
# vendor/ is third-party code, checked against vendor/SHA256SUMS by tools/vendor.sh: skipped.
# Not mail addresses: example.org/.com/.net and .invalid ones, and stack frames (load@days.js).
#
# Prints every hit; exit 1 on any, 2 on a usage error.

set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
name="$(basename "$here")"

# Each pattern is written so that it doesn't meet its own text in this file.
pats=(
	'(^|[^0-9.])10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}'
	'(^|[^0-9.])192\.168\.[0-9]'
	'(^|[^0-9.])172\.(1[6-9]|2[0-9]|3[01])\.[0-9]'
	'(^|[^0-9a-f:])fd[0-9a-f]{2}:[0-9a-f]{0,4}:'
	'/[U]sers/' '/[h]ome/[a-z]' '[A-Za-z0-9-]\.(local|lan|fritz\.box|home\.arpa)($|[^A-Za-z0-9.-])'
	'claude\.ai/[A-Za-z]+/[A-Za-z0-9_]' 'Claude-[S]ession: *https?:' 'Requested [b]y \*\*[^*]+\*\*'
)
recs='(^|[^A-Za-z0-9_])[ABCDEFGHIKMNPRSTUWXY][0-9]{2}($|[^A-Za-z0-9_])'
mailok='(@users\.noreply\.github\.com|^noreply@anthropic\.com|^noreply@github\.com|@example\.(org|com|net)|\.invalid|@[A-Za-z0-9_.-]+\.m?js)$'
idok='(<[^>]*@users\.noreply\.github\.com>|^Claude <noreply@anthropic\.com>|^GitHub <noreply@github\.com>)$'
# blanked out before a record number is looked for: SVG path data (d="M3 A12 ...", and
# path('M10 32 ...') in src/ui/help.js) and the time of a timestamp (2026-11-19T08:00, and
# T07:12:08 alone). Only these parts; the rest of the line is still checked.
blank='s/(^|[^[:alnum:]_])d="[^"]*"/\1d=""/g; s/(^|[^[:alnum:]_])points="[^"]*"/\1points=""/g; s/(^|[^[:alnum:]_])path\('"'"'[^'"'"']*'"'"'/\1path('"'"''"'"'/g; s/([0-9}])T[0-9]{2}:/\1 /g; s/T[0-9]{2}:[0-9]{2}:[0-9]{2}/ /g'

terms=()
tf="${PUBLIC_TERMS:-$here/../$name-private/public-terms.txt}"
if [[ -f "$tf" ]]; then
	while IFS= read -r l || [[ -n "$l" ]]; do
		[[ -z "$l" || "$l" == \#* ]] && continue
		if [[ "$l" == file:* ]]; then
			p="${l#file:}"; p="${p# }"; [[ "$p" == /* ]] || p="$(dirname "$tf")/$p"
			if [[ ! -f "$p" ]]; then echo "public-check: a terms file names $p, which is missing" >&2; exit 2; fi
			while IFS= read -r t || [[ -n "$t" ]]; do
				[[ -n "$t" ]] && terms+=("$(printf '%s' "$t" | sed 's/[][\.*^$+?(){}|/]/\\&/g')")
			done < "$p"
			for w in $(head -1 "$p"); do ((${#w} >= 3)) && terms+=("(^|[^[:alnum:]])$w(\$|[^[:alnum:]])"); done
		else
			terms+=("$l")
		fi
	done < "$tf"
else
	echo "public-check: no terms file; the generic patterns only"
fi
gen="$(IFS='|'; echo "${pats[*]}")"
priv="$recs"; ((${#terms[@]})) && priv="$recs|$(IFS='|'; echo "${terms[*]}")"

hits=0
hit() { echo "$1"; hits=$((hits + 1)); }
scan() {	# scan LABEL [generic] < text: every hit line, cut to 160 characters
	local text n l m
	text="$(cat)"
	while IFS=: read -r n l; do
		hit "$1:$n: $(cut -c1-160 <<<"$l")"
	done < <(grep -nIE -- "$gen" <<<"$text" || true)
	if [[ "${2:-}" != generic ]]; then
		while IFS=: read -r n l; do
			sed -E "$blank" <<<"$l" | grep -qE -- "$priv" && hit "$1:$n: $(cut -c1-160 <<<"$l")"
		done < <(grep -nIE -- "$priv" <<<"$text" || true)
	fi
	while IFS=: read -r n m; do
		grep -qE -- "$mailok" <<<"$m" || hit "$1:$n: mail address $m"
	done < <(grep -noE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' <<<"$text" || true)
}
file() {	# file PATH LABEL
	grep -Iq . "$1" 2>/dev/null || return 0	# binary or empty
	scan "$2" < "$1"
}

if [[ "${1:-}" == --github ]]; then
	# any gh call that fails stops the check: a text not read is no clean text
	ghf() { gh "$@" || { echo "public-check: gh failed: gh $1 ${2%%\?*}" >&2; exit 2; }; }
	# each line of a text carries its item ("PR #12: ..."), so a hit says where it stands, and
	# whose it is: H, or B for a bot's (Dependabot's pull requests quote other projects' release
	# notes, where a contributor's name can meet one of the maintainer's terms by chance). A bot's
	# texts get the generic patterns only, as no one of this project writes them.
	repo="${GH_REPO:-$(ghf repo view --json nameWithOwner --jq .nameWithOwner)}"
	tmp="${TMPDIR:-/tmp}/public-check-github.$$"
	trap 'rm -f "$tmp" "$tmp.ids"' EXIT
	lines='split("\n")[] | $w + "\t" + $p + .'
	rest='(if .user.type == "Bot" then "B" else "H" end) as $w'
	{
		ghf api "repos/$repo/issues?state=all&per_page=100" --paginate \
			--jq ".[] | $rest | (if .pull_request then \"PR #\" else \"issue #\" end + (.number|tostring) + \": \") as \$p | ((.title // \"\") + \"\n\" + (.body // \"\")) | $lines"
		ghf api "repos/$repo/issues/comments?per_page=100" --paginate \
			--jq ".[] | $rest | (\"comment on #\" + (.issue_url|split(\"/\")|last) + \" by \" + .user.login + \": \") as \$p | (.body // \"\") | $lines"
		ghf api "repos/$repo/pulls/comments?per_page=100" --paginate \
			--jq ".[] | $rest | (\"review comment on #\" + (.pull_request_url|split(\"/\")|last) + \" by \" + .user.login + \": \") as \$p | (.body // \"\") | $lines"
		ghf api "repos/$repo/releases?per_page=100" --paginate \
			--jq ".[] | (if .author.type == \"Bot\" then \"B\" else \"H\" end) as \$w | (\"release \" + .tag_name + \": \") as \$p | ((.name // \"\") + \"\n\" + (.body // \"\")) | $lines"
		# An edited text keeps every earlier version in its edit history, which anyone can open:
		# each revision not deleted is read too ("PR #12, revision of 2026-11-21 08:37 UTC: ...").
		# The newest is the text itself, read above. Up to 100 revisions a text, the newest first.
		ghf api "repos/$repo/issues?state=all&per_page=100" --paginate --jq '.[].node_id // empty' > "$tmp.ids"
		ghf api "repos/$repo/issues/comments?per_page=100" --paginate --jq '.[].node_id // empty' >> "$tmp.ids"
		ghf api "repos/$repo/pulls/comments?per_page=100" --paginate --jq '.[].node_id // empty' >> "$tmp.ids"
		ids=(); while IFS= read -r id; do ids+=("$id"); done < "$tmp.ids"	# no mapfile: bash 3.2
		q='query($ids: [ID!]!) { nodes(ids: $ids) { __typename
			... on Issue { n: number } ... on PullRequest { n: number }
			... on IssueComment { u: url } ... on PullRequestReviewComment { u: url }
			... on Comment { author { __typename } userContentEdits(first: 100) { nodes { editedAt deletedAt diff } } } } }'
		revs='.data.nodes[] | select(. != null)
			| (if .__typename == "PullRequest" then "PR #\(.n)" elif .__typename == "Issue" then "issue #\(.n)"
			   else .u | split("/") | last | split("#") | "comment on #\(.[0]) (\(.[1]))" end) as $i
			| (if .author.__typename == "Bot" then "B" else "H" end) as $w
			| (.userContentEdits.nodes // [])[1:][] | select(.deletedAt == null and .diff != null)
			| ($i + ", revision of " + (.editedAt[0:16] | sub("T"; " ")) + " UTC: ") as $p | .diff | '"$lines"
		for ((i = 0; i < ${#ids[@]}; i += 100)); do
			args=()
			for id in "${ids[@]:i:100}"; do args+=(-f "ids[]=$id"); done
			ghf api graphql -f query="$q" "${args[@]}" --jq "$revs"
		done
	} > "$tmp"
	scan "$repo" < <(awk 'substr($0, 1, 2) == "H\t" { print substr($0, 3) }' "$tmp")
	scan "$repo" generic < <(awk 'substr($0, 1, 2) == "B\t" { print substr($0, 3) }' "$tmp")
	what="the texts of $repo on GitHub"
elif (($#)); then
	for f in "$@"; do
		[[ -f "$f" ]] || { echo "public-check: $f: no such file" >&2; exit 2; }
		file "$f" "$f"
	done
	what="$*"
else
	cd "$here"
	while IFS= read -r f; do
		[[ -f "$f" ]] && file "$f" "$f"
	done < <(git ls-files -co --exclude-standard | grep -v '^vendor/')
	what="the working tree"
	if git rev-parse -q --verify origin/main >/dev/null; then
		for c in $(git rev-list origin/main..HEAD); do
			while IFS= read -r id; do
				grep -qE -- "$idok" <<<"$id" || hit "$c: identity $id"
			done < <(git log -1 --format='%an <%ae>%n%cn <%ce>' "$c")
			scan "$c message" < <(git log -1 --format=%B "$c")
			while IFS= read -r f; do
				git cat-file -e "$c:$f" 2>/dev/null || continue	# deleted there
				grep -Iq . < <(git show "$c:$f") || continue	# binary or empty (no pipe: pipefail)
				scan "$c:$f" < <(git show "$c:$f")
			done < <(git diff-tree --no-commit-id --name-only -r --root "$c" | grep -v '^vendor/' || true)
		done
		what="$what and $(git rev-list --count origin/main..HEAD) commit(s) not on origin/main"
	else
		echo "public-check: no origin/main here; commits not checked"
	fi
fi

if ((hits)); then echo "public-check: $hits hit(s)"; exit 1; fi
echo "public-check: nothing found in $what"
