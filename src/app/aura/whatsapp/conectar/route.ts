import { logChange } from "@/lib/audit";
import { sameOrigin } from "@/lib/same-origin";
import { conectarWhats } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("admin");
  if ("erro" in g) return g.erro;
  try {
    const r = await conectarWhats();
    await logChange({ user: g.user, action: "whatsapp_qrcode", entity: "whatsapp", entityId: "comercial", after: {} });
    return json({ ok: true, ...r });
  } catch (e) {
    return falha("conectar", e);
  }
}
