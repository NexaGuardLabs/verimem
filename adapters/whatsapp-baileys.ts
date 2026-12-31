/**
 * VeriMem + WhatsApp (Baileys) Adapter
 * Scopes userId strictly by sanitized WhatsApp phone number.
 */

const VERIMEM_URL = process.env.VERIMEM_URL ?? 'http://localhost:3456';
const VERIMEM_API_KEY = process.env.VERIMEM_API_KEY;

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (VERIMEM_API_KEY) h['Authorization'] = `Bearer ${VERIMEM_API_KEY}`;
  return h;
}

/**
 * Converts a WhatsApp JID like "919876543210@s.whatsapp.net" into "wa_919876543210".
 */
export function sanitizeWhatsAppUserId(jid: string): string {
  const digits = jid.split('@')[0]?.replace(/[^0-9+]/g, '') ?? 'unknown';
  return `wa_${digits}`;
}

export async function onWhatsAppMessage(jid: string, text: string): Promise<string> {
  const userId = sanitizeWhatsAppUserId(jid);

  const recallRes = await fetch(`${VERIMEM_URL}/v1/memory/context`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ userId, agentId: 'whatsapp', query: text, maxChars: 2500 }),
  });
  const recallJson = (await recallRes.json()) as { ok: boolean; data?: { contextBlock: string } };

  // Save incoming message summary or preference when appropriate
  await fetch(`${VERIMEM_URL}/v1/memory/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      userId,
      agentId: 'whatsapp',
      content: text,
      tags: ['whatsapp'],
      importance: 3,
    }),
  });

  return recallJson.ok && recallJson.data ? recallJson.data.contextBlock : '';
}
