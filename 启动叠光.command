#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
  echo '请安装 Node.js 22 或更新版本。'
  read -r '?回车退出'
  exit 1
fi
url="http://127.0.0.1:${LUMA_PORT:-4387}"
if curl -fsS -H 'X-Luma: 1' "$url/api/status" 2>/dev/null | grep -q '"rev"'; then
  open "$url"
  exit 0
fi
(
  for i in {1..40}; do
    sleep 0.15
    if curl -fsS -H 'X-Luma: 1' "$url/api/status" 2>/dev/null | grep -q '"rev"'; then
      open "$url"
      break
    fi
  done
) &
echo '请保持此窗口打开。退出前请在编辑器中保存工程，按 Control+C 停止服务。'
exec node server.js
