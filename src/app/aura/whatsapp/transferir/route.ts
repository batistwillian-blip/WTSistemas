import { logChange } from "@/lib/audit";
import { AURA_MODO_TESTE, auraCan, conversarComAurora, ETAPAS, moveAuraCard, type Etapa } from "@/lib/aura";
import { getCurrentUser } from "@/lib/auth";
import { sameOrigin } from "@/lib/same-origin";
import { parseTransferencia } from "@/lib/whatsapp/parse";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Transfere o lead para a Thalia ou de volta para a Aurora, com uma orientação.
// Para a Thalia: vai para a etapa "Com a Thalia". Para a Aurora: muda a etapa (se escolhida) e a
// orientação chega a ela como recado sobre o lead, pelo mesmo caminho do "Ensinar a Aurora".
// A orientação fica guardada no log do portal e aparece na conversa.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return json({ ok: false, erro: "faça login de novo" }, 401);
  if (!auraCan(user, "mover")) return json({ ok: false, erro: "seu usuário não pode transferir leads" }, 403);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const t = parseTransferencia(body, ETAPAS);
  if (!t) return json({ ok: false, erro: "escolha para quem transferir e escreva a orientação" }, 400);
  const de = typeof body?.de === "string" && (ETAPAS as readonly string[]).includes(body.de) ? (body.de as Etapa) : "";
  const nome = String(body?.nome ?? "").slice(0, 80);
  const para = (t.para === "thalia" ? "aguardando_thalia" : t.etapa) as Etapa | "";
  if (para && para !== de && !AURA_MODO_TESTE) {
    try {
      await moveAuraCard({ numero: t.numero, de, para, motivo: "", curso: "" }, user.name);
    } catch (e) {
      console.error("Transferir: falha ao mover card:", e);
      return json({ ok: false, erro: "o n8n não confirmou a mudança de etapa" }, 502);
    }
  }
  let resposta = "";
  let aviso = "";
  if (t.para === "aurora" && t.orientacao) {
    try {
      const r = await conversarComAurora(`Recado sobre o lead ${nome || t.numero} (${t.numero}), que voltou para você: ${t.orientacao}`, user.name, AURA_MODO_TESTE);
      resposta = r.resposta;
    } catch (e) {
      console.error("Transferir: recado para a Aurora falhou:", e);
      aviso = "A transferência foi registrada, mas a Aurora não confirmou o recado. Tente de novo pelo botão Ensinar a Aurora.";
    }
  }
  await logChange({ user, action: "whatsapp_transferir", entity: "aura_lead", entityId: t.numero, after: { para: t.para, etapa: para || de, orientacao: t.orientacao } });
  return json({ ok: true, teste: AURA_MODO_TESTE, resposta, aviso });
}
