import { conversasWhats } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  try {
    return json({ ok: true, conversas: await conversasWhats() });
  } catch (e) {
    return falha("conversas", e);
  }
}
