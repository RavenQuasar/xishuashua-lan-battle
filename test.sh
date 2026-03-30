#!/bin/bash

# 喜刷刷局域网对战版 - 测试脚本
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

echo -e "${BLUE}================================================${NC}"
echo -e "${BLUE}    喜刷刷局域网对战版 - 测试脚本${NC}"
echo -e "${BLUE}================================================${NC}"

# 测试计数器
TESTS_PASSED=0
TESTS_FAILED=0

# 测试函数
test_pass() {
    echo -e "${GREEN}✓ PASS:${NC} $1"
    ((TESTS_PASSED++))
}

test_fail() {
    echo -e "${RED}✗ FAIL:${NC} $1"
    ((TESTS_FAILED++))
}

test_info() {
    echo -e "${YELLOW}ℹ INFO:${NC} $1"
}

# 测试 1: 文件结构检查
echo -e "\n${BLUE}[测试 1] 文件结构检查${NC}"

FILES=(
    "server.js"
    "package.json"
    "client/index.html"
    "client/game.js"
    "client/socket.js"
    "client/style.css"
    "start.sh"
    "backup.sh"
    "nginx.conf"
)

for file in "${FILES[@]}"; do
    if [ -f "$file" ]; then
        test_pass "文件存在：$file"
    else
        test_fail "文件缺失：$file"
    fi
done

# 测试 2: 目录结构检查
echo -e "\n${BLUE}[测试 2] 目录结构检查${NC}"

DIRS=("client" "data" "logs" "DM")

for dir in "${DIRS[@]}"; do
    if [ -d "$dir" ]; then
        test_pass "目录存在：$dir"
    else
        test_fail "目录缺失：$dir"
    fi
done

# 测试 3: Node.js 环境检查
echo -e "\n${BLUE}[测试 3] Node.js 环境检查${NC}"

if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v | cut -d'v' -f2)
    test_pass "Node.js 已安装：v$NODE_VERSION"
    
    NODE_MAJOR=$(echo $NODE_VERSION | cut -d'.' -f1)
    if [ "$NODE_MAJOR" -ge 18 ]; then
        test_pass "Node.js 版本符合要求 (>= 18)"
    else
        test_info "Node.js 版本建议升级到 18+"
    fi
else
    test_fail "Node.js 未安装"
fi

if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm -v)
    test_pass "npm 已安装：v$NPM_VERSION"
else
    test_fail "npm 未安装"
fi

# 测试 4: 依赖检查
echo -e "\n${BLUE}[测试 4] 依赖检查${NC}"

if [ -d "node_modules" ]; then
    test_pass "node_modules 目录存在"
    
    # 检查核心依赖
    if [ -d "node_modules/express" ]; then
        test_pass "Express 依赖已安装"
    else
        test_fail "Express 依赖缺失"
    fi
    
    if [ -d "node_modules/socket.io" ]; then
        test_pass "Socket.io 依赖已安装"
    else
        test_fail "Socket.io 依赖缺失"
    fi
else
    test_info "node_modules 不存在，将执行 npm install"
fi

# 测试 5: 配置文件检查
echo -e "\n${BLUE}[测试 5] 配置文件检查${NC}"

if [ -f "package.json" ]; then
    # 检查 package.json 关键字段
    if grep -q '"name"' package.json && \
       grep -q '"version"' package.json && \
       grep -q '"scripts"' package.json; then
        test_pass "package.json 配置完整"
    else
        test_fail "package.json 配置不完整"
    fi
else
    test_fail "package.json 缺失"
fi

# 测试 6: 代码语法检查
echo -e "\n${BLUE}[测试 6] 代码语法检查${NC}"

# 检查 JavaScript 文件
JS_FILES=("server.js" "client/game.js" "client/socket.js")

for file in "${JS_FILES[@]}"; do
    if [ -f "$file" ]; then
        if node --check "$file" 2>/dev/null; then
            test_pass "语法正确：$file"
        else
            test_fail "语法错误：$file"
        fi
    fi
done

# 测试 7: 数据目录初始化
echo -e "\n${BLUE}[测试 7] 数据目录初始化${NC}"

mkdir -p data logs backups

if [ -d "data" ]; then
    test_pass "数据目录已创建"
    
    # 初始化数据文件
    for file in users.json leaderboard.json matches.json; do
        if [ ! -f "data/$file" ]; then
            echo "[]" > "data/$file"
            test_pass "初始化数据文件：$file"
        fi
    done
fi

# 测试 8: 脚本权限检查
echo -e "\n${BLUE}[测试 8] 脚本权限检查${NC}"

SCRIPTS=("start.sh" "backup.sh")

for script in "${SCRIPTS[@]}"; do
    if [ -f "$script" ]; then
        if [ -x "$script" ]; then
            test_pass "脚本有执行权限：$script"
        else
            test_info "脚本缺少执行权限：$script"
            chmod +x "$script"
            test_pass "已添加执行权限：$script"
        fi
    fi
done

# 测试 9: 端口可用性检查
echo -e "\n${BLUE}[测试 9] 端口可用性检查${NC}"

PORT=3000
if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1; then
    test_info "端口 $PORT 已被占用"
    PID=$(lsof -ti :$PORT)
    test_info "占用进程 ID: $PID"
else
    test_pass "端口 $PORT 可用"
fi

# 测试 10: 题库数据检查
echo -e "\n${BLUE}[测试 10] 题库数据检查${NC}"

if [ -d "DM" ]; then
    test_pass "题库目录存在"
    
    if [ -f "DM/words.js" ]; then
        test_pass "题库文件存在：words.js"
    else
        test_fail "题库文件缺失：words.js"
    fi
    
    if [ -f "DM/config.js" ]; then
        test_pass "配置文件存在：config.js"
    else
        test_fail "配置文件缺失：config.js"
    fi
else
    test_info "题库目录不存在"
fi

# 生成测试报告
echo -e "\n${BLUE}================================================${NC}"
echo -e "${BLUE}                测试报告${NC}"
echo -e "${BLUE}================================================${NC}"
echo -e "测试总数：$((TESTS_PASSED + TESTS_FAILED))"
echo -e "${GREEN}通过测试：$TESTS_PASSED${NC}"
echo -e "${RED}失败测试：$TESTS_FAILED${NC}"

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "\n${GREEN}✓ 所有测试通过！系统准备就绪。${NC}"
    echo -e "\n${BLUE}下一步操作:${NC}"
    echo -e "  1. 安装依赖：npm install"
    echo -e "  2. 启动服务：bash start.sh start"
    echo -e "  3. 访问地址：http://localhost:3000"
    exit 0
else
    echo -e "\n${YELLOW}⚠ 部分测试失败，请根据上述结果进行调整。${NC}"
    exit 1
fi
