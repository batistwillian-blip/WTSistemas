import { logChange } from "@/lib/audit";
import { AURA_MODO_TESTE } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";
import { enviarInstagram } from "@/lib/instagram";
import { igsidDoJid } from "@/lib/instagram/parse";
import { enviarWhats, WHATS_LIBERADOS } from "@/lib/whatsapp";
import { assinar, envioLiberado, parseEnvio } from "@/lib/whatsapp/parse";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("whatsapp");
  if ("erro" in g) return g.erro;
  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  // Direct do Instagram: responde pelo id da pessoa (o Instagram não tem número). Sem assinatura com *, que lá não vira negrito.
  const igsid = igsidDoJid(corpo?.jid);
  if (igsid) {
    const texto = String(corpo?.texto ?? "").trim().slice(0, 1000);
    if (!texto) return json({ ok: false, erro: "mensagem vazia" }, 400);
    try {
      await enviarInstagram(igsid, texto);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      // A Meta só deixa responder até 24 h depois da última mensagem da pessoa.
      // A Meta responde em português ("fora do período permitido") ou inglês, com o código #10.
      if (/24|window|janela|outside|per[ií]odo permitido|\(#10\)/i.test(msg)) return json({ ok: false, erro: "Passou de 24 h da última mensagem dessa pessoa: o Instagram só deixa responder até 24 h depois que ela escreve. Peça para ela mandar uma mensagem nova." }, 400);
      console.error("Instagram (enviar):", e);
      // 400 com o motivo: o proxy da hospedagem troca respostas 502 por uma página própria ("resposta inválida" na tela).
      return json({ ok: false, erro: "O Instagram recusou o envio: " + (msg || "sem detalhe") }, 400);
    }
    await logChange({ user: g.user, action: "instagram_enviar", entity: "instagram", entityId: igsid, after: { caracteres: texto.length } });
    return json({ ok: true });
  }
  const m = parseEnvio(corpo);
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
