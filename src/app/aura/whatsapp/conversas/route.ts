import { conversasInstagram } from "@/lib/instagram";
import { comSituacao, conversasWhats } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  try {
    // O Direct do Instagram entra na mesma lista; se a Meta falhar, o WhatsApp continua aparecendo.
    const [whats, insta] = await Promise.all([conversasWhats(), conversasInstagram().then(comSituacao).catch((e: Error) => e)]);
    if (insta instanceof Error) console.error("Instagram: não consegui ler as conversas:", insta);
    const conversas = [...whats, ...(insta instanceof Error ? [] : insta)].sort((a, b) => String(b.em ?? "").localeCompare(String(a.em ?? "")));
    return json({ ok: true, conversas, instagramErro: insta instanceof Error ? insta.message : "" });
  } catch (e) {
    return falha("conversas", e);
  }
}
