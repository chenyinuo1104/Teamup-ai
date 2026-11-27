# TeamUp AI

大学生竞赛双向智能组队平台的基础开发环境。当前版本包含 Next.js App Router、TypeScript、Tailwind CSS、ESLint 和健康检查 API。

## 环境要求

- Node.js 20.9 或更高版本
- npm

## 安装依赖

```bash
npm install
```

## 本地启动

```bash
npm run dev
```

在浏览器打开 <http://localhost:3000>。

## API 健康检查

启动开发服务后访问 <http://localhost:3000/api/health>，正常时返回：

```json
{"status":"ok","service":"TeamUp AI"}
```

## 构建生产版本

```bash
npm run build
npm start
```

## 项目结构

```text
src/
  app/
    api/health/route.ts  # API 健康检查
    globals.css          # 全局样式与 Tailwind
    layout.tsx           # 根布局与页面元数据
    page.tsx             # 首页
public/                  # 静态资源
```
