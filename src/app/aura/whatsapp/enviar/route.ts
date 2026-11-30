import { logChange } from "@/lib/audit";
import { AURA_MODO_TESTE } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";
import { enviarWhats, WHATS_TESTE_NUMEROS } from "@/lib/whatsapp";
import { envioLiberado, parseEnvio } from "@/lib/whatsapp/parse";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("whatsapp");
  if ("erro" in g) return g.erro;
  const m = parseEnvio(await req.json().catch(() => null));
  if (!m) return json({ ok: false, erro: "mensagem vazia ou número inválido" }, 400);
  // Na versão de teste o número comercial é o de verdade: só responde a quem foi liberado.
  if (!envioLiberado(m.numero, AURA_MODO_TESTE, WHATS_TESTE_NUMEROS))
    return json({ ok: false, erro: "Na versão de teste só dá para responder aos números liberados (WHATSAPP_TESTE_NUMEROS)." }, 403);
  try {
    await enviarWhats(m.numero, m.texto);
  } catch (e) {
    return falha("enviar", e);
  }
  await logChange({ user: g.user, action: "whatsapp_enviar", entity: "aura_lead", entityId: m.numero, after: { caracteres: m.texto.length } });
  return json({ ok: true });
}
