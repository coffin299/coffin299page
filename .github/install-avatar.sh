#!/usr/bin/env bash
# 取得したアバターの配信ファイルを検査し、許可したものだけをサイトへ取り込む。
# 使い方: bash .github/install-avatar.sh <取得先> <サイトのルート>
set -euo pipefail

src="$1"
site="${2:-.}"

fail() {
  echo "Avatar assets rejected: $1" >&2
  exit 1
}

# 先頭バイトで形式を確かめる
magic() { head -c "$2" "$1" | od -An -tx1 | tr -d ' \n'; }

# リンクや想定外のファイルがあれば止める
[ -z "$(find "$src" -path "$src/.git" -prune -o -type l -print)" ] || fail "symlink found"
chunks=0
while IFS= read -r -d '' file; do
  rel="${file#"$src"/}"
  case "$rel" in
    README.md|LICENSE|LICENSE.md|.gitattributes|.gitignore|assets/q/boot.js|assets/figure.png) ;;
    assets/q/*.bin)
      [[ "$rel" =~ ^assets/q/[0-9a-f]{12}\.bin$ ]] || fail "unexpected file $rel"
      [ "$(magic "$file" 4)" != "676c5446" ] || fail "raw model $rel"
      chunks=$((chunks + 1))
      ;;
    *) fail "unexpected file $rel" ;;
  esac
done < <(find "$src" -path "$src/.git" -prune -o -type f -print0)

[ -s "$src/assets/q/boot.js" ] || fail "missing boot.js"
[ -s "$src/assets/figure.png" ] || fail "missing figure.png"
[ "$chunks" -gt 0 ] || fail "no data files"
[ "$(magic "$src/assets/figure.png" 8)" = "89504e470d0a1a0a" ] || fail "figure.png is not a PNG"
grep -q '<html ' "$site/index.html" || fail "html tag not found"

mkdir -p "$site/assets/q"
cp "$src/assets/q/boot.js" "$src"/assets/q/*.bin "$site/assets/q/"
cp "$src/assets/figure.png" "$site/assets/figure.png"

# 内容から決まる印を付け、読み込みを有効にする
rev="$(cat "$src/assets/q/boot.js" "$src"/assets/q/*.bin | sha256sum | cut -c1-12)"
sed -i "s/<html /<html data-avatar=\"$rev\" /" "$site/index.html"
echo "Installed avatar assets ($chunks data files)."
