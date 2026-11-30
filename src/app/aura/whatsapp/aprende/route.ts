import { sameOrigin } from "@/lib/same-origin";
import { guardaNumerosDescobertos } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

// A Central descobre o número de conversas escondidas pelo histórico da Aurora e avisa o servidor.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  const b = (await req.json().catch(() => null)) as { pares?: unknown } | null;
  const pares = (Array.isArray(b?.pares) ? b.pares : [])
    .map((p: Record<string, unknown>) => ({ jid: String(p?.jid ?? ""), numero: String(p?.numero ?? "").replace(/\D/g, "") }))
    .slice(0, 200);
  try {
    return json({ ok: true, gravados: await guardaNumerosDescobertos(pares) });
  } catch (e) {
    return falha("aprende", e);
  }
}
