// Ligação do portal com o Direct do Instagram pela API oficial da Meta. Aceita dois tipos de chave (INSTAGRAM_TOKEN):
// - "IG..." (login do Instagram): vale 60 dias e é renovada sozinha, guardando a nova no banco;
// - "EAA..." (usuário do sistema do Gerenciador de Negócios, login unificado): não vence; o portal acha a página
//   do Facebook ligada ao Instagram e fala por ela.
// A chave fica só no servidor. O navegador conversa com o portal, nunca direto com a Meta.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { instagramConfig, instagramVinculos } from "@/db/schema";
import type { Mensagem } from "@/lib/whatsapp/parse";
import { parseConversasIg, parseMensagensIg, type ConversaIg, type Eu } from "./parse";

const TOKEN_AMBIENTE = (process.env.INSTAGRAM_TOKEN || "").trim();
/** Chave do login do Instagram (graph.instagram.com); senão, do usuário do sistema (graph.facebook.com). */
const MODO_IG = /^IG/.test(TOKEN_AMBIENTE);
const API = MODO_IG ? "https://graph.instagram.com/v21.0" : "https://graph.facebook.com/v21.0";
/** Opcional: id da página do Facebook, se houver mais de uma com Instagram. */
const PAGINA_ENV = (process.env.INSTAGRAM_PAGINA || "").trim();
const RENOVA_DIAS = 20;

export function instagramConfigurado() {
  return TOKEN_AMBIENTE.length > 20;
}

let tokenMem: { valor: string; em: number } | null = null;

/** Token atual: o renovado guardado no banco (se houver) ou o do ambiente; renova quando passa de 20 dias. */
async function token(): Promise<string> {
  if (!MODO_IG) return TOKEN_AMBIENTE;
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

async function ig<T = unknown>(caminho: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const t = init.token || (await token());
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

type Pagina = { id: string; token: string };
let euCache: (Eu & { pagina?: Pagina }) | null = null;

/** A conta do Instagram da empresa (e, no login unificado, a página do Facebook ligada a ela). */
async function eu(): Promise<Eu & { pagina?: Pagina }> {
  if (euCache) return euCache;
  if (MODO_IG) {
    const j = await ig<{ user_id?: string | number; id?: string; username?: string }>("/me?fields=user_id,username");
    euCache = { id: String(j.user_id ?? j.id ?? ""), usuario: String(j.username ?? "") };
    return euCache;
  }
  type Conta = { id: string; access_token?: string; instagram_business_account?: { id: string; username?: string } };
  const j = await ig<{ data?: Conta[] }>("/me/accounts?limit=100&fields=id,access_token,instagram_business_account{id,username}");
  const contas = (j.data ?? []).filter((c) => c.instagram_business_account && c.access_token);
  const c = contas.find((x) => x.id === PAGINA_ENV) ?? contas[0];
  if (!c) throw new Error("A chave não dá acesso a nenhuma página do Facebook ligada a um Instagram.");
  const conta = c.instagram_business_account!;
  euCache = { id: String(conta.id), usuario: String(conta.username ?? ""), pagina: { id: c.id, token: String(c.access_token) } };
  return euCache;
}

/** Caminho base das conversas/mensagens e a chave a usar: "/me" no login do Instagram, a página no unificado. */
async function base(): Promise<{ raiz: string; token?: string; e: Eu }> {
  const e = await eu();
  return e.pagina ? { raiz: "/" + e.pagina.id, token: e.pagina.token, e } : { raiz: "/me", e };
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
const CAMPOS_LISTA = "id,message,from,created_time";

// A lista muda pouco e a Central pergunta a cada 5 s: guarda por 15 s para respeitar os limites da Meta.
let listaCache: { em: number; dados: ConversaIg[] } | null = null;

export async function conversasInstagram(): Promise<ConversaIg[]> {
  if (!instagramConfigurado()) return [];
  if (listaCache && Date.now() - listaCache.em < 15_000) return listaCache.dados;
  const b = await base();
  const e = b.e;
  // A lista pede só o básico da última mensagem (sem anexos): a Meta recusa consultas pesadas.
  // Se mesmo assim reclamar do tamanho, tenta de novo com menos conversas.
  const lista = (n: number) => ig(`${b.raiz}/conversations?platform=instagram&limit=${n}&fields=participants,updated_time,messages.limit(1){${CAMPOS_LISTA}}`, { token: b.token });
  const [j, vinc] = await Promise.all([
    lista(25).catch((e: Error) => (/reduce the amount/i.test(e.message) ? lista(10) : Promise.reject(e))),
    db.select().from(instagramVinculos).catch(() => []),
  ]);
  const ligados = new Map(vinc.map((v) => [v.igsid, v.numero]));
  const dados = parseConversasIg(j, e).map((c) => (ligados.has(c.igsid) ? { ...c, leadNumero: ligados.get(c.igsid) } : c));
  listaCache = { em: Date.now(), dados };
  return dados;
}

export async function mensagensInstagram(igsid: string): Promise<Mensagem[]> {
  const b = await base();
  const j = await ig(`${b.raiz}/conversations?platform=instagram&user_id=${encodeURIComponent(igsid)}&fields=messages.limit(30){${CAMPOS_MSG}}`, { token: b.token });
  return parseMensagensIg(j, b.e);
}

/** Responde no Direct. A Meta só deixa responder dentro de 24 h da última mensagem da pessoa. */
export async function enviarInstagram(igsid: string, texto: string) {
  const b = await base();
  await ig(`${b.raiz}/messages`, { method: "POST", token: b.token, body: { recipient: { id: igsid }, message: { text: texto }, ...(b.token ? { messaging_type: "RESPONSE" } : {}) } });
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
