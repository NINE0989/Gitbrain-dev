#!/bin/zsh
set -eu
base="${0:A:h}"
vault="$base/GitBrain 体验库"
profile="$base/.gitbrain-obsidian"
config="$profile/obsidian.json"
if [[ ! -f "$vault/.obsidian/plugins/gitbrain/main.js" ]];then
  echo "请将启动文件与 GitBrain 体验库放在一起。"
  exit 1
fi
mkdir -p "$profile"
if [[ ! -e "$config" ]]; then
  printf '%s\n' '{"vaults":{"7711bffd1299aa32":{"path":"","ts":0,"open":true}},"locale":"zh"}' > "$config"
fi
/usr/bin/plutil -replace vaults.7711bffd1299aa32.path -string "$vault" "$config"
/usr/bin/plutil -replace vaults.7711bffd1299aa32.open -bool YES "$config"
/usr/bin/plutil -replace vaults.7711bffd1299aa32.ts -integer "$(/bin/date +%s)000" "$config"
/usr/bin/plutil -convert json "$config"
/usr/bin/open -n -a Obsidian --args "--user-data-dir=$profile" --lang=zh-CN
