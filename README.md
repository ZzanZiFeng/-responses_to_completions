# Responses to Completions

Cloudflare Workers 服务，将 OpenAI Responses API 转换为标准的 Chat Completions 格式，让第三方平台能使用标准 OpenAI 格式调用 Cloudflare AI。

## 功能特性

- ✅ 接收标准 OpenAI Chat Completions 格式请求
- ✅ 自动转换为 Cloudflare Responses API 调用
- ✅ 返回符合 OpenAI Chat Completions 标准的响应
- ✅ 支持流式响应（SSE）和非流式响应
- ✅ 支持自定义模型 ID（由调用方传递）
- ✅ 完整的错误处理和验证
- ✅ CORS 支持

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 本地开发

```bash
npm run dev
```

**注意**: 不需要配置任何环境变量！所有信息（账号ID和API Token）都从请求头获取。

### 3. 部署到 Cloudflare

```bash
npm run deploy
```

## 使用示例

部署后，你的 Worker 会获得一个 URL（如 `https://your-worker.your-subdomain.workers.dev`）

### 使用标准 OpenAI 格式调用

```bash
curl https://your-worker.your-subdomain.workers.dev \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCOUNT_ID-YOUR_API_TOKEN" \
  -d '{
    "model": "@cf/openai/gpt-oss-120b",
    "messages": [
      {
        "role": "system",
        "content": "You are a helpful assistant"
      },
      {
        "role": "user",
        "content": "What are the benefits of open-source models?"
      }
    ]
  }'
```

**重要**:
- Authorization 格式必须是：`Bearer 账号ID-API_TOKEN`
- 例如：`Bearer 117c56aa36a1c21ab5ba4dcd0ad91104-fj_8rKeUaMEn8SqhMCpCxfU`
- 账号ID和API Token之间用单个 `-` 分隔
- Worker 不存储任何信息，完全无状态

**如何获取凭证**:
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. 获取 **Account ID**: 在任意页面右侧栏可以看到
3. 获取 **API Token**: 前往 [API Tokens](https://dash.cloudflare.com/profile/api-tokens) 创建或使用已有 Token
4. 组合格式：`账号ID-API_TOKEN`

### 响应格式

```json
{
  "id": "id-1759837784524",
  "object": "chat.completion",
  "created": 1759837784,
  "model": "@cf/openai/gpt-oss-120b",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Open-source models offer several benefits..."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 11,
    "completion_tokens": 1892,
    "total_tokens": 1903
  }
}
```

## 在第三方平台使用

大多数支持自定义 OpenAI API 的平台（如 ChatBox, OpenCat, Next Chat, Cherry Studio 等）可以这样配置：

1. **API Base URL**: `https://your-worker.your-subdomain.workers.dev`
2. **API Key**: 填入 **账号ID-API_TOKEN** 格式
   - 例如：`117c56aa36a1c21ab5ba4dcd0ad91104-fj_8rKeUaMEn8SqhMCpCxfU`
3. **Model**: 输入 Cloudflare 模型 ID，如 `@cf/openai/gpt-oss-120b`

**优势**：
- 完全无状态，Worker 不存储任何个人信息
- 支持多租户使用场景
- 每个用户使用自己的凭证
- 零配置部署

## 支持的 Cloudflare 模型

可以使用任何 Cloudflare AI 支持的模型 ID，例如：

- `@cf/openai/gpt-oss-120b`
- `@cf/meta/llama-4-scout-17b-16e-instruct`
- 其他 Cloudflare AI 模型

## 请求参数

### 必需参数
- `model`: Cloudflare 模型 ID
- `messages`: 消息数组

### 支持的可选参数
- `stream`: 是否使用流式响应（SSE）
  - `true`: 返回 SSE 格式流式响应
  - `false` 或不设置: 返回完整 JSON 响应
- `stream_options`: 流式响应选项
  - `include_usage`: 是否在流式响应中包含 usage 信息

### 暂不支持的参数
- `temperature`: 温度参数（Responses API 限制）
- `max_tokens`: 最大 token 数（Responses API 限制）
- `top_p`: 采样参数（Responses API 限制）

## 项目结构

```
.
├── src/
│   └── index.ts          # Worker 主代码
├── wrangler.toml         # Cloudflare Workers 配置
├── package.json          # 项目依赖
├── tsconfig.json         # TypeScript 配置
└── README.md            # 项目文档
```

## 开发说明

### 类型定义

- `ChatCompletionsRequest`: OpenAI Chat Completions 请求格式
- `ResponsesRequest`: Cloudflare Responses API 请求格式
- `ResponsesAPIResponse`: Cloudflare Responses API 响应格式
- `ChatCompletionsResponse`: OpenAI Chat Completions 响应格式

### 转换逻辑

1. **请求转换**: 将 `messages` 数组合并为单个 `input` 字符串
2. **响应转换**: 从 Cloudflare 的 `output` 数组中提取文本内容，转换为标准的 `choices` 格式
3. **流式响应**: 将完整响应转换为 SSE（Server-Sent Events）格式分块发送

## 限制

- 不支持 function calling / tool use
- 部分 Chat Completions 参数不传递到 Responses API（temperature, max_tokens, top_p）
- 流式响应是模拟的（先获取完整响应，再转换为流式格式）

## 许可证

MIT
