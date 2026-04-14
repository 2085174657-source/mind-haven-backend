# 心灵港湾 AI 心理健康平台 - 后端项目

基于 Node.js + Express + SQLite 构建的轻量级后端，为「心灵港湾」前端提供完整的数据支持。

## 核心特性
- **轻量架构**：无需安装数据库，一个文件即用（SQLite）。
- **JWT 认证**：无状态安全登录。
- **密码加密**：采用 bcryptjs 对用户密码进行哈希存储。
- **自动初始化**：启动即自动创建数据库表并插入测试数据。

## 快速开始

### 1. 安装依赖
在项目根目录下运行：
```bash
npm install
```

### 2. 启动项目
```bash
npm start
```
或者使用开发模式（如有 nodemon）：
```bash
npm run dev
```
服务器将运行在：`http://localhost:5000`

## 接口文档 (API Reference)

### 用户系统 (Auth)
- `POST /api/auth/register` - 注册用户
- `POST /api/auth/login` - 登录并获取 Token
- `GET /api/auth/profile` - 获取个人资料 (需要 Token)

### 情绪日记 (Moods)
- `GET /api/moods` - 获取个人情绪历史 (支持 `mood_type`, `date` 筛选)
- `POST /api/moods` - 提交新的情绪记录
- `DELETE /api/moods/:id` - 删除一条情绪记录

### AI 咨询 (Chat)
- `POST /api/chat/send` - 发送消息并获取 AI 回复
- `GET /api/chat/history` - 获取对话历史 (支持 `category` 筛选)
- `DELETE /api/chat/history/:id` - 删除对话记录

### 心理评估 (Assessment)
- `GET /api/assessment/questions` - 获取 PHQ-9 测评题目
- `POST /api/assessment/submit` - 提交答案并获取结果
- `GET /api/assessment/history` - 获取测评历史记录

### 个人中心 (Stats)
- `GET /api/stats` - 获取用户数据统计概览

## 前后端对接说明
1. **跨域配置**：后端已自动允许 `http://localhost:3000` 的访问。
2. **测试账号**：
   - 用户名：`test`
   - 密码：`123456`
3. **Token 使用**：所有受保护的接口均需在 Header 中添加：`Authorization: Bearer <your_token>`

## 数据库说明
数据库文件位于 `database.sqlite`。如需重置，直接删除该文件并重启后端即可。
