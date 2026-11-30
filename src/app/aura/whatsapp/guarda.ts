// Regras comuns das rotas do WhatsApp da Central: login, permissão e Evolution configurada.
import { getCurrentUser } from "@/lib/auth";
import { auraCan, type AuraPerm } from "@/lib/aura";
import { whatsConfigurado } from "@/lib/whatsapp";

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Quem = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Devolve o usuário ou a resposta de erro pronta. "admin" exige o master (ligar/desligar o número). */
export async function guarda(perm: AuraPerm | "admin"): Promise<{ user: Quem } | { erro: Response }> {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return { erro: json({ ok: false, erro: "faça login de novo" }, 401) };
  const pode = perm === "admin" ? user.isAdmin : auraCan(user, perm);
  if (!pode) return { erro: json({ ok: false, erro: perm === "admin" ? "só o administrador pode ligar ou desligar o WhatsApp" : "seu usuário não tem essa permissão" }, 403) };
  if (!whatsConfigurado()) return { erro: json({ ok: false, erro: "WhatsApp ainda não ligado ao portal (faltam EVOLUTION_URL e EVOLUTION_CHAVE)" }, 503) };
  return { user };
}

export function falha(onde: string, e: unknown) {
  console.error(`WhatsApp (${onde}):`, e);
  return json({ ok: false, erro: "a conexão do WhatsApp não respondeu agora" }, 502);
}
