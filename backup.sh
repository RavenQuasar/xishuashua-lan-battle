#!/bin/bash

# 喜刷刷局域网对战版 - 自动备份脚本
# 作者：休塔尔克

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# 备份配置
BACKUP_DIR="${SCRIPT_DIR}/backups"
DATA_DIR="${SCRIPT_DIR}/data"
LOG_FILE="${SCRIPT_DIR}/logs/backup.log"
MAX_BACKUPS=10  # 保留最近 10 个备份

# 创建备份目录
mkdir -p "$BACKUP_DIR"

# 记录日志
log() {
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    echo -e "${BLUE}[$timestamp]${NC} $1" | tee -a "$LOG_FILE"
}

log "=========================================="
log "开始备份游戏数据"

# 生成备份文件名
BACKUP_NAME="backup_$(date '+%Y%m%d_%H%M%S')"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_NAME}"

# 创建备份目录
mkdir -p "$BACKUP_PATH"

# 备份数据文件
log "正在备份数据文件..."

for file in users.json leaderboard.json matches.json; do
    if [ -f "${DATA_DIR}/${file}" ]; then
        cp "${DATA_DIR}/${file}" "${BACKUP_PATH}/"
        log -e "${GREEN}✓${NC} 已备份：$file"
    else
        log -e "${YELLOW}⚠${NC} 文件不存在：$file"
    fi
done

# 备份配置文件
if [ -f "package.json" ]; then
    cp "package.json" "${BACKUP_PATH}/"
    log -e "${GREEN}✓${NC} 已备份：package.json"
fi

# 生成备份信息文件
cat > "${BACKUP_PATH}/backup_info.json" << EOF
{
    "backupName": "${BACKUP_NAME}",
    "backupTime": "$(date -Iseconds)",
    "serverInfo": {
        "hostname": "$(hostname)",
        "nodeVersion": "$(node -v 2>/dev/null || echo 'N/A')",
        "npmVersion": "$(npm -v 2>/dev/null || echo 'N/A')"
    },
    "dataSummary": {
        "usersCount": $(jq length "${DATA_DIR}/users.json" 2>/dev/null || echo 0),
        "leaderboardCount": $(jq length "${DATA_DIR}/leaderboard.json" 2>/dev/null || echo 0)
    }
}
EOF

log -e "${GREEN}✓${NC} 已生成备份信息文件"

# 创建压缩归档
log "正在创建压缩归档..."
cd "$BACKUP_DIR"
tar -czf "${BACKUP_NAME}.tar.gz" "$BACKUP_NAME"
rm -rf "$BACKUP_NAME"

ARCHIVE_SIZE=$(du -h "${BACKUP_NAME}.tar.gz" | cut -f1)
log -e "${GREEN}✓${NC} 归档创建完成：${BACKUP_NAME}.tar.gz (大小：${ARCHIVE_SIZE})"

# 清理旧备份
log "正在清理旧备份..."
BACKUP_COUNT=$(ls -1 ${BACKUP_DIR}/backup_*.tar.gz 2>/dev/null | wc -l | tr -d ' ')

if [ "$BACKUP_COUNT" -gt "$MAX_BACKUPS" ]; then
    BACKUPS_TO_REMOVE=$((BACKUP_COUNT - MAX_BACKUPS))
    log "发现 $BACKUP_COUNT 个备份，将移除 $BACKUPS_TO_REMOVE 个旧备份"
    
    ls -1t ${BACKUP_DIR}/backup_*.tar.gz | tail -n "$BACKUPS_TO_REMOVE" | while read old_backup; do
        rm "$old_backup"
        log -e "${GREEN}✓${NC} 已移除：$(basename "$old_backup")"
    done
fi

# 生成备份报告
log "=========================================="
log -e "${GREEN}备份完成！${NC}"
log "备份路径：${BACKUP_PATH}"
log "归档文件：${BACKUP_DIR}/${BACKUP_NAME}.tar.gz"
log "归档大小：${ARCHIVE_SIZE}"
log "当前备份总数：$(ls -1 ${BACKUP_DIR}/backup_*.tar.gz 2>/dev/null | wc -l | tr -d ' ')"
log "=========================================="

# 退出
exit 0
