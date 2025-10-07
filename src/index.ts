// ============ Type Definitions ============

interface Env {
  // 不再需要环境变量，所有信息从请求头获取
}

// OpenAI Chat Completions 请求格式
interface ChatCompletionsRequest {
  model: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }>;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  stream?: boolean;
  stream_options?: {
    include_usage?: boolean;
  };
  [key: string]: any;
}

// Cloudflare Responses API 请求格式
interface ResponsesRequest {
  model: string;
  input: string;
}

// Cloudflare Responses API 响应格式
interface ResponsesAPIResponse {
  id: string;
  created_at: number;
  instructions: string | null;
  metadata: any | null;
  model: string;
  object: string;
  output: Array<{
    id: string;
    content: Array<{
      text?: string;
      type: string;
      annotations?: any[];
      logprobs?: any;
    }>;
    summary?: any[];
    type: string;
    encrypted_content?: any;
    status?: string;
    role?: string;
  }>;
  parallel_tool_calls?: boolean;
  temperature?: number;
  tool_choice?: string;
  tools?: any[];
  top_p?: number;
  background?: boolean;
  max_output_tokens?: number;
  max_tool_calls?: any;
  previous_response_id?: any;
  prompt?: any;
  reasoning?: any;
  service_tier?: string;
  status?: string;
  text?: any;
  top_logprobs?: number;
  truncation?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  user?: any;
}

// OpenAI Chat Completions 响应格式
interface ChatCompletionsResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ============ Conversion Functions ============

/**
 * 生成 OpenAI 风格的 ID
 * 格式：chatcmpl-{YYYYMMDDHHmmssSSS}{random}
 * 例如：chatcmpl-2025100801461347150972391612746
 */
function generateOpenAIStyleId(): string {
  const now = new Date();

  // 获取时间组件
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const milliseconds = String(now.getMilliseconds()).padStart(3, '0');

  // 生成随机数部分（12位）
  const random = Math.floor(Math.random() * 1000000000000).toString().padStart(12, '0');

  // 组合：chatcmpl- + YYYYMMDDHHmmssSSS + random
  return `chatcmpl-${year}${month}${day}${hours}${minutes}${seconds}${milliseconds}${random}`;
}

/**
 * 将 Chat Completions 请求转换为 Responses API 请求
 */
function convertToResponsesRequest(chatRequest: ChatCompletionsRequest): ResponsesRequest {
  // 将 messages 数组合并为单个 input 字符串
  const input = chatRequest.messages
    .map(msg => `${msg.role}: ${msg.content}`)
    .join('\n');

  return {
    model: chatRequest.model,
    input: input
  };
}

/**
 * 将 Responses API 响应转换为 Chat Completions 响应
 */
function convertToChatCompletionsResponse(
  responsesAPIResponse: ResponsesAPIResponse,
  originalModel: string
): ChatCompletionsResponse {
  // 提取输出内容
  let content = '';

  // 遍历 output 数组，提取 message 类型的内容
  for (const output of responsesAPIResponse.output) {
    if (output.type === 'message' && output.content) {
      for (const contentItem of output.content) {
        if (contentItem.type === 'output_text' && contentItem.text) {
          content = contentItem.text;
          break;
        }
      }
      if (content) break;
    }
  }

  // 如果没有找到 message 类型的内容，尝试获取第一个文本内容
  if (!content) {
    for (const output of responsesAPIResponse.output) {
      if (output.content) {
        for (const contentItem of output.content) {
          if (contentItem.text) {
            content = contentItem.text;
            break;
          }
        }
        if (content) break;
      }
    }
  }

  // 生成 OpenAI 风格的 ID
  const chatCompletionId = generateOpenAIStyleId();

  return {
    id: chatCompletionId,
    object: 'chat.completion',
    created: responsesAPIResponse.created_at,
    model: originalModel,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: content
        },
        finish_reason: 'stop'
      }
    ],
    usage: responsesAPIResponse.usage || {
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0
    }
  };
}

/**
 * 将 Chat Completions 响应转换为 SSE 流式格式
 */
function convertToSSEStream(
  chatCompletionsResponse: ChatCompletionsResponse,
  includeUsage: boolean = false
): string {
  const chunks: string[] = [];
  const content = chatCompletionsResponse.choices[0].message.content;

  // 分块发送内容（可以优化为更小的块，这里简单起见一次发送全部）
  const deltaChunk = {
    id: chatCompletionsResponse.id,
    object: 'chat.completion.chunk',
    created: chatCompletionsResponse.created,
    model: chatCompletionsResponse.model,
    choices: [
      {
        index: 0,
        delta: {
          role: 'assistant',
          content: content
        },
        finish_reason: null
      }
    ]
  };

  chunks.push(`data: ${JSON.stringify(deltaChunk)}\n\n`);

  // 发送结束块
  const endChunk = {
    id: chatCompletionsResponse.id,
    object: 'chat.completion.chunk',
    created: chatCompletionsResponse.created,
    model: chatCompletionsResponse.model,
    choices: [
      {
        index: 0,
        delta: {},
        finish_reason: 'stop'
      }
    ]
  };

  chunks.push(`data: ${JSON.stringify(endChunk)}\n\n`);

  // 如果需要包含 usage 信息
  if (includeUsage) {
    const usageChunk = {
      id: chatCompletionsResponse.id,
      object: 'chat.completion.chunk',
      created: chatCompletionsResponse.created,
      model: chatCompletionsResponse.model,
      choices: [],
      usage: chatCompletionsResponse.usage
    };
    chunks.push(`data: ${JSON.stringify(usageChunk)}\n\n`);
  }

  // 发送 [DONE] 标记
  chunks.push('data: [DONE]\n\n');

  return chunks.join('');
}

// ============ Main Worker Logic ============

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // ============ 调试日志：打印请求信息 ============
    console.log('=== 收到新请求 ===');

    // 打印 URL 和参数
    const url = new URL(request.url);
    console.log('URL:', request.url);
    console.log('Path:', url.pathname);
    console.log('Query Params:', Object.fromEntries(url.searchParams));

    // 打印请求方法
    console.log('Method:', request.method);

    // 打印所有请求头
    console.log('Headers:');
    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });
    console.log(JSON.stringify(headers, null, 2));

    // CORS 处理
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        }
      });
    }

    // 只接受 POST 请求
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    try {
      // 克隆请求以便读取 body（因为 body 只能读取一次）
      const requestClone = request.clone();
      const bodyText = await requestClone.text();
      console.log('Request Body (raw):', bodyText);

      try {
        const bodyJson = JSON.parse(bodyText);
        console.log('Request Body (parsed):', JSON.stringify(bodyJson, null, 2));
      } catch (e) {
        console.log('Request Body 无法解析为 JSON');
      }
      console.log('==================\n');

      // 从请求头获取 API Token (格式: Bearer 账号ID-APIKEY)
      const authHeader = request.headers.get('Authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'Missing or invalid Authorization header. Expected format: Bearer ACCOUNT_ID-API_TOKEN',
              type: 'authentication_error',
              code: 'missing_api_key'
            }
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      const credentials = authHeader.substring(7); // 移除 "Bearer " 前缀

      // 解析账号ID和API Token (格式: 账号ID-APIKEY)
      const separatorIndex = credentials.indexOf('-');
      if (separatorIndex === -1) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'Invalid API key format. Expected format: ACCOUNT_ID-API_TOKEN',
              type: 'authentication_error',
              code: 'invalid_api_key'
            }
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      const accountId = credentials.substring(0, separatorIndex);
      const apiToken = credentials.substring(separatorIndex + 1);

      console.log('Account ID:', accountId);
      console.log('API Token Length:', apiToken.length);

      // 解析请求体
      const chatRequest: ChatCompletionsRequest = await request.json();

      // 验证必需字段
      if (!chatRequest.model || !chatRequest.messages) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'Missing required fields: model and messages',
              type: 'invalid_request_error',
              code: 'invalid_request'
            }
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      // 转换请求格式
      const responsesRequest = convertToResponsesRequest(chatRequest);

      console.log('=== 调用 Cloudflare API ===');
      console.log('Cloudflare API URL:', `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/responses`);
      console.log('Cloudflare Request Body:', JSON.stringify(responsesRequest, null, 2));

      // 调用 Cloudflare Responses API
      const cloudflareResponse = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/responses`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiToken}`
          },
          body: JSON.stringify(responsesRequest)
        }
      );

      console.log('Cloudflare Response Status:', cloudflareResponse.status);
      console.log('Cloudflare Response Headers:', JSON.stringify(Object.fromEntries(cloudflareResponse.headers), null, 2));

      if (!cloudflareResponse.ok) {
        const errorText = await cloudflareResponse.text();
        console.error('Cloudflare API 错误:', errorText);
        return new Response(
          JSON.stringify({
            error: {
              message: `Cloudflare API error: ${errorText}`,
              type: 'api_error',
              code: 'cloudflare_api_error'
            }
          }),
          {
            status: cloudflareResponse.status,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      const responsesAPIResponse: ResponsesAPIResponse = await cloudflareResponse.json();
      console.log('Cloudflare Response Body:', JSON.stringify(responsesAPIResponse, null, 2));

      // 转换响应格式
      const chatCompletionsResponse = convertToChatCompletionsResponse(
        responsesAPIResponse,
        chatRequest.model
      );

      console.log('=== 返回给客户端 ===');
      console.log('Response:', JSON.stringify(chatCompletionsResponse, null, 2));
      console.log('Stream Mode:', chatRequest.stream ? 'true' : 'false');
      console.log('==================\n');

      // 根据 stream 参数决定返回格式
      if (chatRequest.stream) {
        // 检查是否需要包含 usage 信息
        const includeUsage = chatRequest.stream_options?.include_usage || false;

        // 转换为 SSE 流式格式
        const sseContent = convertToSSEStream(chatCompletionsResponse, includeUsage);

        console.log('SSE Stream Content Length:', sseContent.length);

        return new Response(sseContent, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*'
          }
        });
      }

      // 非流式响应
      return new Response(JSON.stringify(chatCompletionsResponse), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });

    } catch (error) {
      console.error('=== 发生错误 ===');
      console.error('Error:', error);
      console.error('Error Message:', error instanceof Error ? error.message : 'Unknown error');
      console.error('Error Stack:', error instanceof Error ? error.stack : 'No stack trace');
      console.error('==================\n');

      return new Response(
        JSON.stringify({
          error: {
            message: error instanceof Error ? error.message : 'Unknown error',
            type: 'server_error',
            code: 'internal_error'
          }
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  }
};
