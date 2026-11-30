import { logChange } from "@/lib/audit";
import { AURA_MODO_TESTE } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";
import { enviarWhats, WHATS_LIBERADOS } from "@/lib/whatsapp";
import { assinar, envioLiberado, parseEnvio } from "@/lib/whatsapp/parse";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("whatsapp");
  if ("erro" in g) return g.erro;
  const m = parseEnvio(await req.json().catch(() => null));
  if (!m) return json({ ok: false, erro: "mensagem vazia ou número inválido" }, 400);
  // O número comercial é o de verdade: enquanto houver lista de liberados, só responde a eles.
  if (!envioLiberado(m.numero, AURA_MODO_TESTE, WHATS_LIBERADOS))
    return json({ ok: false, erro: "Por enquanto a Central só responde aos números liberados para teste (WHATSAPP_LIBERADOS)." }, 403);
  try {
    // Assinatura do atendente, como na Netsapp: o lead vê quem respondeu e a Central identifica o autor.
    await enviarWhats(m.numero, assinar(g.user.name, m.texto));
  } catch (e) {
    return falha("enviar", e);
  }
  await logChange({ user: g.user, action: "whatsapp_enviar", entity: "aura_lead", entityId: m.numero, after: { caracteres: m.texto.length } });
  return json({ ok: true });
}
