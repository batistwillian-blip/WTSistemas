import { logChange } from "@/lib/audit";
import { AURA_MODO_TESTE } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";
import { enviarArquivoWhats, enviarAudioWhats, WHATS_LIBERADOS } from "@/lib/whatsapp";
import { assinar, envioLiberado, tipoDeEnvio } from "@/lib/whatsapp/parse";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMITE = 16 * 1024 * 1024; // limite do WhatsApp para fotos, áudios e vídeos

// Envia foto, vídeo, documento ou áudio gravado na Central.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("whatsapp");
  if ("erro" in g) return g.erro;
  const form = await req.formData().catch(() => null);
  const arquivo = form?.get("arquivo");
  const numero = String(form?.get("numero") ?? "").replace(/\D/g, "");
  const legenda = String(form?.get("legenda") ?? "").trim().slice(0, 1000);
  if (!(arquivo instanceof File) || !arquivo.size || numero.length < 10) return json({ ok: false, erro: "arquivo ou número inválido" }, 400);
  if (arquivo.size > LIMITE) return json({ ok: false, erro: "arquivo maior que 16 MB" }, 413);
  if (!envioLiberado(numero, AURA_MODO_TESTE, WHATS_LIBERADOS))
    return json({ ok: false, erro: "Por enquanto a Central só responde aos números liberados para teste (WHATSAPP_LIBERADOS)." }, 403);
  const base64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
  const tipo = tipoDeEnvio(arquivo.type);
  try {
    if (tipo === "audio") await enviarAudioWhats(numero, base64);
    else
      await enviarArquivoWhats(numero, {
        tipo,
        mime: arquivo.type || "application/octet-stream",
        base64,
        nome: arquivo.name || "arquivo",
        legenda: assinar(g.user.name, legenda),
      });
  } catch (e) {
    return falha("enviar-arquivo", e);
  }
  await logChange({ user: g.user, action: "whatsapp_enviar_arquivo", entity: "aura_lead", entityId: numero, after: { tipo, bytes: arquivo.size } });
  return json({ ok: true });
}
