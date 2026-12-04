import { logChange } from "@/lib/audit";
import { auraCan } from "@/lib/aura";
import { getCurrentUser } from "@/lib/auth";
import { vincularInstagram } from "@/lib/instagram";
import { sameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Liga uma conversa do Instagram a um lead do funil (o Instagram não informa o telefone da pessoa).
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return json({ ok: false, erro: "faça login de novo" }, 401);
  if (!auraCan(user, "mover")) return json({ ok: false, erro: "seu usuário não pode alterar leads" }, 403);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const igsid = String(b?.igsid ?? "").replace(/\D/g, "");
  const numero = String(b?.numero ?? "").replace(/\D/g, "");
  if (igsid.length < 5 || numero.length < 10) return json({ ok: false, erro: "escolha o lead" }, 400);
  try {
    await vincularInstagram(igsid, numero, user.name);
  } catch (e) {
    console.error("Instagram: falha ao ligar ao lead:", e);
    return json({ ok: false, erro: "não consegui ligar agora" }, 502);
  }
  await logChange({ user, action: "instagram_vincular", entity: "aura_lead", entityId: numero, after: { igsid } });
  return json({ ok: true });
}
