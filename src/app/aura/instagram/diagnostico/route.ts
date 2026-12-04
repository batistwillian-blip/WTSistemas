import { diagnosticoInstagram } from "@/lib/instagram";
import { falha, guarda, json } from "../../whatsapp/guarda";

export const dynamic = "force-dynamic";

// Só para o administrador: mostra como a Meta entrega a lista do Direct (quantidades e datas, sem textos).
export async function GET() {
  const g = await guarda("admin");
  if ("erro" in g) return g.erro;
  try {
    return json({ ok: true, ...(await diagnosticoInstagram()) });
  } catch (e) {
    return falha("diagnostico-instagram", e);
  }
}
