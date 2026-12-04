import { mensagensInstagram } from "@/lib/instagram";
import { igsidDoJid } from "@/lib/instagram/parse";
import { mensagensWhats } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  const jid = new URL(req.url).searchParams.get("jid") || "";
  const igsid = igsidDoJid(jid);
  if (!igsid && !/^[\w.:-]+@(s\.whatsapp\.net|lid)$/.test(jid)) return json({ ok: false, erro: "conversa inválida" }, 400);
  try {
    return json({ ok: true, mensagens: igsid ? await mensagensInstagram(igsid) : await mensagensWhats(jid) });
  } catch (e) {
    return falha("mensagens", e);
  }
}
