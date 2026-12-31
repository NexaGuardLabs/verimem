/**
 * VeriMem + Anthropic Claude Adapter
 * Works alongside Claude REST SDK or Claude Desktop MCP.
 */

const VERIMEM_URL = process.env.VERIMEM_URL ?? 'http://localhost:3456';
const VERIMEM_API_KEY = process.env.VERIMEM_API_KEY;

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (VERIMEM_API_KEY) h['Authorization'] = `Bearer ${VERIMEM_API_KEY}`;
  return h;
}

export async function getClaudeMemoryPrompt(userId: string, query: string): Promise<string> {
  const res = await fetch(`${VERIMEM_URL}/v1/memory/context`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'claude', query, maxChars: 4000 }),
  });
  const json = (await res.json()) as { ok: boolean; data?: { contextBlock: string } };
  return json.ok && json.data?.contextBlock
    ? `<user_memory>\n${json.data.contextBlock}\n</user_memory>`
    : '';
}

export async function saveClaudeMemory(userId: string, content: string, tags: string[] = []): Promise<void> {
  await fetch(`${VERIMEM_URL}/v1/memory/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'claude', content, tags, importance: 4 }),
  });
}
