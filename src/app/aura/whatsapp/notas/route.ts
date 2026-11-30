import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { auraCan } from "@/lib/aura";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Transferências e orientações já feitas para um lead (guardadas no log do portal).
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return json({ ok: false, erro: "faça login de novo" }, 401);
  if (!auraCan(user, "ver")) return json({ ok: false, erro: "sem acesso" }, 403);
  const numero = (new URL(req.url).searchParams.get("numero") || "").replace(/\D/g, "").slice(0, 20);
  if (numero.length < 10) return json({ ok: false, erro: "número inválido" }, 400);
  const rows = await db
    .select({ em: auditLog.at, por: auditLog.userName, depois: auditLog.after })
    .from(auditLog)
    .where(and(eq(auditLog.entity, "aura_lead"), eq(auditLog.entityId, numero), eq(auditLog.action, "whatsapp_transferir")))
    .orderBy(desc(auditLog.at))
    .limit(30);
  const notas = rows.map((r) => {
    const d = (r.depois ?? {}) as Record<string, unknown>;
    return { em: r.em.toISOString(), por: r.por ?? "", para: String(d.para ?? ""), etapa: String(d.etapa ?? ""), orientacao: String(d.orientacao ?? "") };
  });
  return json({ ok: true, notas });
}
