#!/bin/bash

# 喜刷刷局域网对战版 - 启动脚本
# 作者：休塔尔克

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}================================================${NC}"
echo -e "${BLUE}    喜刷刷局域网对战版 - 启动脚本${NC}"
echo -e "${BLUE}================================================${NC}"

# 检查 Node.js
check_node() {
    if ! command -v node &> /dev/null; then
        echo -e "${RED}错误：未找到 Node.js，请先安装 Node.js 18+${NC}"
        exit 1
    fi
    
    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 18 ]; then
        echo -e "${YELLOW}警告：当前 Node.js 版本为 $(node -v)，建议升级到 18+${NC}"
    else
        echo -e "${GREEN}✓ Node.js 版本：$(node -v)${NC}"
    fi
}

# 安装依赖
install_dependencies() {
    echo -e "${BLUE}正在检查依赖...${NC}"
    
    if [ ! -d "node_modules" ]; then
        echo -e "${YELLOW}首次运行，正在安装依赖...${NC}"
        npm install
    else
        echo -e "${GREEN}✓ 依赖已安装${NC}"
    fi
}

# 创建必要目录
create_directories() {
    echo -e "${BLUE}正在创建必要目录...${NC}"
    
    mkdir -p data logs
    
    # 初始化数据文件
    if [ ! -f "data/users.json" ]; then
        echo "[]" > data/users.json
        echo -e "${GREEN}✓ 创建 users.json${NC}"
    fi
    
    if [ ! -f "data/leaderboard.json" ]; then
        echo "[]" > data/leaderboard.json
        echo -e "${GREEN}✓ 创建 leaderboard.json${NC}"
    fi
    
    if [ ! -f "data/matches.json" ]; then
        echo "[]" > data/matches.json
        echo -e "${GREEN}✓ 创建 matches.json${NC}"
    fi
}

# 检查端口占用
check_port() {
    PORT=${PORT:-3000}
    
    if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1 ; then
        echo -e "${YELLOW}警告：端口 $PORT 已被占用${NC}"
        read -p "是否终止占用进程并继续？(y/n) " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            lsof -ti :$PORT | xargs kill -9
            echo -e "${GREEN}✓ 已终止占用进程${NC}"
        else
            echo -e "${YELLOW}启动取消${NC}"
            exit 0
        fi
    else
        echo -e "${GREEN}✓ 端口 $PORT 可用${NC}"
    fi
}

# 启动服务
start_server() {
    PORT=${PORT:-3000}
    HOST=${HOST:-0.0.0.0}
    
    echo -e "${BLUE}正在启动服务器...${NC}"
    echo -e "${GREEN}服务地址：http://$HOST:$PORT${NC}"
    echo -e "${GREEN}数据目录：$SCRIPT_DIR/data${NC}"
    echo -e "${GREEN}日志目录：$SCRIPT_DIR/logs${NC}"
    
    # 使用 nohup 启动
    nohup node server.js > logs/server.log 2>&1 &
    SERVER_PID=$!
    
    echo $SERVER_PID > logs/server.pid
    
    sleep 2
    
    if ps -p $SERVER_PID > /dev/null; then
        echo -e "${GREEN}================================================${NC}"
        echo -e "${GREEN}✓ 服务器启动成功！${NC}"
        echo -e "${GREEN}  PID: $SERVER_PID${NC}"
        echo -e "${GREEN}  访问地址：http://$HOST:$PORT${NC}"
        echo -e "${GREEN}  日志文件：logs/server.log${NC}"
        echo -e "${GREEN}================================================${NC}"
        echo -e "${YELLOW}提示：使用 'bash start.sh stop' 停止服务${NC}"
    else
        echo -e "${RED}错误：服务器启动失败，请查看 logs/server.log${NC}"
        exit 1
    fi
}

# 停止服务
stop_server() {
    if [ -f "logs/server.pid" ]; then
        PID=$(cat logs/server.pid)
        if ps -p $PID > /dev/null; then
            echo -e "${BLUE}正在停止服务器 (PID: $PID)...${NC}"
            kill $PID
            sleep 2
            
            if ps -p $PID > /dev/null; then
                echo -e "${YELLOW}强制停止服务器...${NC}"
                kill -9 $PID
            fi
            
            echo -e "${GREEN}✓ 服务器已停止${NC}"
        else
            echo -e "${YELLOW}服务器未运行${NC}"
        fi
    else
        echo -e "${YELLOW}未找到服务器进程 ID${NC}"
    fi
}

# 查看状态
show_status() {
    echo -e "${BLUE}================================================${NC}"
    echo -e "${BLUE}    服务器状态${NC}"
    echo -e "${BLUE}================================================${NC}"
    
    if [ -f "logs/server.pid" ]; then
        PID=$(cat logs/server.pid)
        if ps -p $PID > /dev/null; then
            echo -e "${GREEN}运行状态：运行中${NC}"
            echo -e "${GREEN}进程 ID: $PID${NC}"
            
            # 显示最近日志
            echo -e "${BLUE}最近日志:${NC}"
            tail -n 10 logs/server.log 2>/dev/null || echo "暂无日志"
        else
            echo -e "${YELLOW}运行状态：已停止${NC}"
        fi
    else
        echo -e "${YELLOW}服务器未启动${NC}"
    fi
    
    echo -e "${BLUE}================================================${NC}"
}

# 重置数据
reset_data() {
    read -p "确定要重置所有游戏数据吗？此操作不可恢复。(y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        curl -X POST http://localhost:3000/api/reset 2>/dev/null || {
            echo -e "${YELLOW}服务器未运行，手动重置数据文件...${NC}"
            echo "[]" > data/users.json
            echo "[]" > data/leaderboard.json
            echo "[]" > data/matches.json
            echo -e "${GREEN}✓ 数据已重置${NC}"
        }
    fi
}

# 主菜单
main() {
    case "${1:-start}" in
        start)
            check_node
            install_dependencies
            create_directories
            check_port
            start_server
            ;;
        stop)
            stop_server
            ;;
        status)
            show_status
            ;;
        reset)
            reset_data
            ;;
        *)
            echo -e "${YELLOW}用法：$0 {start|stop|status|reset}${NC}"
            exit 1
            ;;
    esac
}

main "$@"
