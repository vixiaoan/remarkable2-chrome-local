#!/bin/zsh
set -e

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

cd "/Users/yinyanan/文件/DevProject/remarkable2-chrome-local/server"
exec /opt/homebrew/bin/npm start
