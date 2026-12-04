import { logChange } from "@/lib/audit";
import { auraCan } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";
import { marcaAtendimento } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

// Finaliza ou reabre o atendimento de uma conversa. Finalizada sai da lista de abertas e volta
// sozinha quando o lead manda mensagem nova. Quem pode responder ou mover cards pode finalizar.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  if (!auraCan(g.user, "whatsapp") && !auraCan(g.user, "mover")) return json({ ok: false, erro: "seu usuário não pode finalizar atendimentos" }, 403);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const jid = String(b?.jid ?? "");
  const acao = b?.acao === "finalizar" || b?.acao === "reabrir" ? b.acao : null;
  if ((!/^[\w.:-]+@(s\.whatsapp\.net|lid)$/.test(jid) && !/^ig:\d{5,30}$/.test(jid)) || !acao) return json({ ok: false, erro: "pedido inválido" }, 400);
  try {
    await marcaAtendimento(jid, acao, g.user.name);
  } catch (e) {
    return falha("atendimento", e);
  }
  await logChange({ user: g.user, action: `whatsapp_${acao}`, entity: "whatsapp", entityId: jid, after: { acao } });
  return json({ ok: true });
}
