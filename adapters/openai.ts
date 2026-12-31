/**
 * VeriMem + OpenAI Adapter
 * Injects recalled VeriMem context into the system prompt and saves new facts.
 */

const VERIMEM_URL = process.env.VERIMEM_URL ?? 'http://localhost:3456';
const VERIMEM_API_KEY = process.env.VERIMEM_API_KEY;

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (VERIMEM_API_KEY) h['Authorization'] = `Bearer ${VERIMEM_API_KEY}`;
  return h;
}

export async function recallForOpenAI(userId: string, query: string): Promise<string> {
  const res = await fetch(`${VERIMEM_URL}/v1/memory/context`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, query, maxChars: 3000 }),
  });
  const json = (await res.json()) as { ok: boolean; data?: { contextBlock: string } };
  return json.ok && json.data ? json.data.contextBlock : '';
}

export async function saveForOpenAI(userId: string, content: string, tags: string[] = []): Promise<void> {
  await fetch(`${VERIMEM_URL}/v1/memory/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'openai', content, tags, importance: 4 }),
  });
}

// Example usage with OpenAI SDK:
// const memoryContext = await recallForOpenAI('user_123', userMessage);
// const messages = [
//   { role: 'system', content: `You are a helpful assistant.\n\nUser Memory:\n${memoryContext}` },
//   { role: 'user', content: userMessage },
// ];
