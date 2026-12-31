/**
 * VeriMem + Ollama Local LLM Adapter
 * 100% offline, zero-cost AI memory for local models (Llama 3, Qwen, Mistral).
 */

const VERIMEM_URL = process.env.VERIMEM_URL ?? 'http://localhost:3456';
const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';

export async function chatWithOllamaMemory(
  userId: string,
  model: string,
  userPrompt: string,
): Promise<string> {
  const memRes = await fetch(`${VERIMEM_URL}/v1/memory/context`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, agentId: 'ollama', query: userPrompt, maxChars: 2500 }),
  });
  const memJson = (await memRes.json()) as { ok: boolean; data?: { contextBlock: string } };
  const contextBlock = memJson.ok && memJson.data?.contextBlock ? memJson.data.contextBlock : '';

  const ollamaRes = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        {
          role: 'system',
          content: contextBlock
            ? `Known user context:\n${contextBlock}`
            : 'You are a helpful local assistant.',
        },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = (await ollamaRes.json()) as { message?: { content?: string } };
  return data.message?.content ?? '';
}
