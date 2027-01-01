#!/bin/bash
# 全コマの描き出し。途中で止まっても、もう一度動かせば続きから（済んだコマは飛ばす）：flock -n /tmp/console.lock bash all.sh
cd "$(dirname "$0")"
for s in "$(seq -s, 0 6 62)" "$(seq -s, 3 6 62)" "$(seq -s, 1 3 62)" "$(seq -s, 2 3 62)"; do for o in p l; do python3 render.py $o out/g$o .8 11 "$s" 2>&1 | grep --line-buffered "^描画\|Error:" >> out/all.log; done; done; echo 済み >> out/all.log
