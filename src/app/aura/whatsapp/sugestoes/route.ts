import { getCurrentUser } from "@/lib/auth";
import { auraCan, auraConfigured, sugestoesDaAurora, type PedidoSugestoes } from "@/lib/aura";
import { sameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const AUTORES = ["lead", "thalia", "aurora", "equipe"] as const;

// Sugestões de resposta da Aurora para quem está atendendo (a Aurora só lê, não envia nada ao lead).
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, erro: "origem não permitida" }, 403);
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return json({ ok: false, erro: "faça login de novo" }, 401);
  if (!auraCan(user, "whatsapp")) return json({ ok: false, erro: "seu usuário não responde no WhatsApp" }, 403);
  if (!auraConfigured()) return json({ ok: false, erro: "Central não configurada" }, 503);
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const conversa = (Array.isArray(b.conversa) ? b.conversa : [])
    .slice(-30)
    .map((m: Record<string, unknown>) => ({
      autor: (AUTORES as readonly string[]).includes(String(m?.autor)) ? (String(m.autor) as PedidoSugestoes["conversa"][number]["autor"]) : "equipe",
      nome: txt(m?.nome, 30),
      texto: txt(m?.texto, 800),
    }))
    .filter((m) => m.texto);
  if (!conversa.length) return json({ ok: false, erro: "a conversa ainda não tem mensagens" }, 400);
  try {
    const r = await sugestoesDaAurora({
      nome: txt(b.nome, 80),
      curso: txt(b.curso, 120),
      resumo: txt(b.resumo, 1200),
      perfil: txt(b.perfil, 800),
      etapa: txt(b.etapa, 40),
      atendente: txt(user.name, 60).split(/\s+/)[0] || "Thalia",
      conversa,
    });
    return json({ ok: true, ...r });
  } catch (e) {
    console.error("Central: sugestões da Aurora falharam:", e);
    return json({ ok: false, erro: "a Aurora não conseguiu sugerir agora" }, 502);
  }
}
