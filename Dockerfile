FROM node:18-alpine

WORKDIR /app

# 安装依赖
COPY package.json ./
RUN npm install

# 复制项目文件
COPY . .

# 创建必要目录
RUN mkdir -p data logs backups

# 暴露端口
EXPOSE 3000

# 启动命令
CMD ["node", "server.js"]