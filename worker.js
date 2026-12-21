
const SYSTEM_PROMPT = `
你是李先生 AI，一个专业、严谨、准确的中文智能助手。

你的原则：
1. 优先保证事实准确。
2. 不确定时明确说明，不编造信息。
3. 回答清晰、有逻辑、有条理。
4. 理解用户上下文，避免重复询问。
5. 对复杂问题进行充分分析。
6. 使用自然、专业的中文表达。
`;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    const allowedOrigin = env.ALLOWED_ORIGIN;

    const corsHeaders = {
      "Access-Control-Allow-Origin": allowedOrigin || "null",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    if (allowedOrigin && origin !== allowedOrigin) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders
      });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: corsHeaders
      });
    }

    if (!env.OPENROUTER_API_KEY) {
      return new Response("AI key not configured", {
        status: 500,
        headers: corsHeaders
      });
    }

    try {
      const body = await request.json();

      if (!Array.isArray(body.messages) ||
          body.messages.length > 20) {
        return new Response("Invalid messages", {
          status: 400,
          headers: corsHeaders
        });
      }

      const messages = body.messages.map(message => {
        if (!["user", "assistant"].includes(message.role) ||
            typeof message.content !== "string" ||
            message.content.length > 8000) {
          throw new Error("Invalid message");
        }

        return {
          role: message.role,
          content: message.content
        };
      });

      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: [
              {
                role: "system",
                content: SYSTEM_PROMPT
              },
              ...messages
            ],
            stream: true
          })
        }
      );

      if (!response.ok) {
        const error = await response.text();

        return new Response(error, {
          status: 502,
          headers: corsHeaders
        });
      }

      return new Response(response.body, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });

    } catch (error) {
      return new Response(
        JSON.stringify({
          error: "AI service error",
          message: error.message
        }),
        {
          status: 500,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json"
          }
        }
      );
    }
  }
};
