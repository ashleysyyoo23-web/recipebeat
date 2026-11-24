#!/bin/sh
# rebuild the publish / deploy copies from the sources (they are not in git)
cd "$(dirname "$0")/.." || exit 1
for d in _publish _deploy; do
  mkdir -p "$d"
  rsync -a --delete index.html "$d"/ && for x in js css assets sfx; do rsync -a --delete "$x" "$d"/; done
done
echo "synced _publish and _deploy"
