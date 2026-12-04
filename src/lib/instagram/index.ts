// Ligação do portal com o Direct do Instagram pela API oficial da Meta ("Instagram API com login do Instagram").
// O token fica só no servidor: começa pelo INSTAGRAM_TOKEN do ambiente e é renovado sozinho (vale 60 dias),
// guardando o novo no banco. O navegador conversa com o portal, nunca direto com a Meta.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { instagramConfig, instagramVinculos } from "@/db/schema";
import type { Mensagem } from "@/lib/whatsapp/parse";
import { parseConversasIg, parseMensagensIg, type ConversaIg, type Eu } from "./parse";

const API = "https://graph.instagram.com/v21.0";
const TOKEN_AMBIENTE = process.env.INSTAGRAM_TOKEN || "";
const RENOVA_DIAS = 20;

export function instagramConfigurado() {
  return TOKEN_AMBIENTE.length > 20;
}

let tokenMem: { valor: string; em: number } | null = null;

/** Token atual: o renovado guardado no banco (se houver) ou o do ambiente; renova quando passa de 20 dias. */
async function token(): Promise<string> {
  if (!tokenMem) {
    const [row] = await db.select().from(instagramConfig).where(eq(instagramConfig.chave, "token")).catch(() => []);
    tokenMem = row ? { valor: row.valor, em: row.atualizadoEm.getTime() } : { valor: TOKEN_AMBIENTE, em: Date.now() };
    if (!row) await guardaToken(TOKEN_AMBIENTE).catch(() => {});
  }
  if (Date.now() - tokenMem.em > RENOVA_DIAS * 864e5) {
    try {
      const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(tokenMem.valor)}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const j = (await r.json()) as { access_token?: string };
      if (r.ok && j.access_token) await guardaToken(j.access_token);
    } catch (e) {
      console.error("Instagram: não consegui renovar o token:", e);
    }
  }
  return tokenMem.valor;
}

async function guardaToken(valor: string) {
  tokenMem = { valor, em: Date.now() };
  await db
    .insert(instagramConfig)
    .values({ chave: "token", valor, atualizadoEm: new Date() })
    .onConflictDoUpdate({ target: instagramConfig.chave, set: { valor, atualizadoEm: sql`now()` } });
}

async function ig<T = unknown>(caminho: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const t = await token();
  const r = await fetch(API + caminho, {
    method: init.method || "GET",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const texto = await r.text();
  const j = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    const msg = String(j?.error?.message || `Instagram respondeu ${r.status}`);
    throw new Error(msg);
  }
  return j as T;
}

let euCache: Eu | null = null;
async function eu(): Promise<Eu> {
  if (euCache) return euCache;
  const j = await ig<{ user_id?: string | number; id?: string; username?: string }>("/me?fields=user_id,username");
  euCache = { id: String(j.user_id ?? j.id ?? ""), usuario: String(j.username ?? "") };
  return euCache;
}

export async function estadoInstagram(): Promise<{ ligado: boolean; usuario: string; erro: string }> {
  if (!instagramConfigurado()) return { ligado: false, usuario: "", erro: "" };
  try {
    const e = await eu();
    return { ligado: true, usuario: e.usuario, erro: "" };
  } catch (e) {
    return { ligado: false, usuario: "", erro: e instanceof Error ? e.message : "erro" };
  }
}

const CAMPOS_MSG = "id,message,from,created_time,attachments{image_data,video_data,file_url}";

// A lista muda pouco e a Central pergunta a cada 5 s: guarda por 15 s para respeitar os limites da Meta.
let listaCache: { em: number; dados: ConversaIg[] } | null = null;

export async function conversasInstagram(): Promise<ConversaIg[]> {
  if (!instagramConfigurado()) return [];
  if (listaCache && Date.now() - listaCache.em < 15_000) return listaCache.dados;
  const [e, j, vinc] = await Promise.all([
    eu(),
    ig(`/me/conversations?platform=instagram&limit=50&fields=participants,updated_time,messages.limit(1){${CAMPOS_MSG}}`),
    db.select().from(instagramVinculos).catch(() => []),
  ]);
  const ligados = new Map(vinc.map((v) => [v.igsid, v.numero]));
  const dados = parseConversasIg(j, e).map((c) => (ligados.has(c.igsid) ? { ...c, leadNumero: ligados.get(c.igsid) } : c));
  listaCache = { em: Date.now(), dados };
  return dados;
}

export async function mensagensInstagram(igsid: string): Promise<Mensagem[]> {
  const [e, j] = await Promise.all([eu(), ig(`/me/conversations?platform=instagram&user_id=${encodeURIComponent(igsid)}&fields=messages.limit(50){${CAMPOS_MSG}}`)]);
  return parseMensagensIg(j, e);
}

/** Responde no Direct. A Meta só deixa responder dentro de 24 h da última mensagem da pessoa. */
export async function enviarInstagram(igsid: string, texto: string) {
  await ig("/me/messages", { method: "POST", body: { recipient: { id: igsid }, message: { text: texto } } });
  listaCache = null;
}

/** Liga a conversa do Instagram a um lead (pelo número do WhatsApp do lead). */
export async function vincularInstagram(igsid: string, numero: string, por: string) {
  await db
    .insert(instagramVinculos)
    .values({ igsid, numero, por })
    .onConflictDoUpdate({ target: instagramVinculos.igsid, set: { numero, por, em: sql`now()` } });
  listaCache = null;
}
