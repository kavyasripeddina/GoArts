// GoArts AI - Azure OpenAI, an optional second choice for AI writing
// It is off until AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_KEY are set. Gemini is always asked first.

import 'dotenv/config';

// ── Environment Helpers ─────────────────────────────────────
const getAzureOpenAIConfig = () => {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT || process.env.AZURE_OPENAI_BASE_PATH || '';
  const key = process.env.AZURE_OPENAI_KEY || process.env.AZURE_OPENAI_API_KEY || '';
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || process.env.AZURE_OPENAI_MODEL || 'gpt-4o-mini';
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION || '2024-02-15-preview';
  const isConfigured = Boolean(endpoint && key);
  return { endpoint: endpoint.replace(/\/+$/, ''), key, deployment, apiVersion, isConfigured };
};

export const isAzureOpenAIConfigured = () => getAzureOpenAIConfig().isConfigured;

/**
 * Call Azure OpenAI Chat Completion REST API with graceful fallback
 */
export async function callAzureOpenAI(messages, options = {}) {
  const cfg = getAzureOpenAIConfig();
  if (!cfg.isConfigured) return null;

  const url = `${cfg.endpoint}/openai/deployments/${cfg.deployment}/chat/completions?api-version=${cfg.apiVersion}`;
  
  const payload = {
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.max_tokens ?? 1200,
    top_p: 0.95,
  };

  if (options.response_format) {
    payload.response_format = options.response_format;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 8000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': cfg.key,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn(`[Azure OpenAI] Request returned status ${res.status}: ${errText.slice(0, 150)}`);
      return null;
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || '';
    return {
      content: content.trim(),
      model: cfg.deployment,
      provider: 'azure-openai',
      usage: data.usage,
    };
  } catch (err) {
    clearTimeout(timer);
    console.warn(`[Azure OpenAI] Failed: ${err.message}. Gracefully falling back.`);
    return null;
  }
}
