/**
 * VeriMem + Google Gemini Adapter
 * Fetches user memory context to pass into Gemini's systemInstruction.
 */

const VERIMEM_URL = process.env.VERIMEM_URL ?? 'http://localhost:3456';
const VERIMEM_API_KEY = process.env.VERIMEM_API_KEY;

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (VERIMEM_API_KEY) h['Authorization'] = `Bearer ${VERIMEM_API_KEY}`;
  return h;
}

export async function buildGeminiSystemInstruction(userId: string, query: string): Promise<string> {
  const res = await fetch(`${VERIMEM_URL}/v1/memory/context`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'gemini', query, maxChars: 4000 }),
  });
  const json = (await res.json()) as { ok: boolean; data?: { contextBlock: string } };
  const context = json.ok && json.data?.contextBlock ? json.data.contextBlock : 'No prior memories.';
  return `Use the following verified user memory when answering:\n${context}`;
}

export async function saveGeminiMemory(userId: string, content: string, importance = 3): Promise<void> {
  await fetch(`${VERIMEM_URL}/v1/memory/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'gemini', content, importance }),
  });
}
