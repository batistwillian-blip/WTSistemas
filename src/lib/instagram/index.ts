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

async function ig<T = unknown>(caminho: string, init: { method?: string; body?: unknown; token?: string; tempo?: number } = {}): Promise<T> {
  const t = init.token || (await token());
  const r = await fetch(API + caminho, {
    method: init.method || "GET",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(init.tempo ?? 30000),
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
async function base(): Promise<{ raiz: string; token?: string; e: Eu & { pagina?: Pagina } }> {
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

// A Meta pode demorar bastante para montar a lista. Por isso ela é buscada em segundo plano:
// a Central recebe na hora a última lista guardada, e uma nova busca começa quando a guardada passa de 15 s.
let listaCache: { em: number; dados: ConversaIg[] } | null = null;
let buscando: Promise<void> | null = null;
let ultimoErro = "";

async function buscaLista(): Promise<ConversaIg[]> {
  const b = await base();
  const pede = (n: number, campos: string) =>
    ig(`${b.raiz}/conversations?platform=instagram&limit=${n}&fields=${campos}`, { token: b.token, tempo: 45_000 });
  // A Meta às vezes recusa ("reduce the amount of data"): tenta do pedido mais completo ao mais leve.
  const tentativas: [number, string][] = [
    [20, `participants,updated_time,messages.limit(1){${CAMPOS_LISTA}}`],
    [20, "participants,updated_time"],
    [10, "participants,updated_time"],
    [5, "participants,updated_time"],
  ];
  let j: unknown = null;
  let erro: Error | null = null;
  for (const [n, campos] of tentativas) {
    try {
      j = await pede(n, campos);
      erro = null;
      break;
    } catch (e) {
      erro = e as Error;
      console.error(`Instagram: lista (${n}, ${campos.slice(0, 30)}) falhou:`, erro.message);
    }
  }
  if (erro) throw erro;
  // Última mensagem sem texto: pede o conteúdo dela (fica guardado, então só custa na primeira vez).
  const ultimas = ((j as { data?: { messages?: { data?: Record<string, unknown>[] } }[] }).data ?? [])
    .map((c) => c.messages?.data?.[0])
    .filter((m): m is Record<string, unknown> => !!m && !m.message && !m.attachments && typeof m.id === "string");
  await Promise.all(
    ultimas.map(async (m) => {
      const d = msgCache.get(String(m.id)) ?? (await ig<Record<string, unknown>>(`/${encodeURIComponent(String(m.id))}?fields=${CAMPOS_MSG}`, { token: b.token }).catch(() => null));
      if (d) {
        msgCache.set(String(m.id), d);
        Object.assign(m, d);
      }
    }),
  );
  const vinc = await db.select().from(instagramVinculos).catch(() => []);
  const ligados = new Map(vinc.map((v) => [v.igsid, v.numero]));
  return parseConversasIg(j, b.e).map((c) => (ligados.has(c.igsid) ? { ...c, leadNumero: ligados.get(c.igsid) } : c));
}

function atualizaLista(): Promise<void> {
  if (!buscando) {
    buscando = buscaLista()
      .then((dados) => {
        listaCache = { em: Date.now(), dados };
        ultimoErro = "";
      })
      .catch((e: Error) => {
        ultimoErro = e.message;
        console.error("Instagram: não consegui ler as conversas:", e.message);
      })
      .finally(() => {
        buscando = null;
      });
  }
  return buscando;
}

/** Conversas do Direct. Responde rápido com a última lista guardada; a primeira vez espera no máximo 8 s. */
export async function conversasInstagram(): Promise<ConversaIg[]> {
  if (!instagramConfigurado()) return [];
  if (!listaCache || Date.now() - listaCache.em > 15_000) {
    const busca = atualizaLista();
    if (!listaCache) await Promise.race([busca, new Promise((r) => setTimeout(r, 8_000))]);
  }
  if (!listaCache && ultimoErro) throw new Error(ultimoErro);
  return listaCache?.dados ?? [];
}

export async function mensagensInstagram(igsid: string): Promise<Mensagem[]> {
  const b = await base();
  const j = await ig<{ data?: { messages?: { data?: Record<string, unknown>[] } }[] }>(
    `${b.raiz}/conversations?platform=instagram&user_id=${encodeURIComponent(igsid)}&fields=messages.limit(30){${CAMPOS_MSG}}`,
    { token: b.token },
  );
  // A lista da conversa pode vir sem o conteúdo: a Meta só entrega o texto pedindo cada mensagem (as 20 mais novas).
  const lista = j.data?.[0]?.messages?.data ?? [];
  const faltam = lista.filter((m) => !m.message && !m.attachments && typeof m.id === "string").slice(0, 20);
  await Promise.all(
    faltam.map(async (m) => {
      const cacheado = msgCache.get(String(m.id));
      if (cacheado) return Object.assign(m, cacheado);
      const d = await ig<Record<string, unknown>>(`/${encodeURIComponent(String(m.id))}?fields=${CAMPOS_MSG}`, { token: b.token }).catch((e: Error) => {
        avisaTexto("erro " + e.message);
        return null;
      });
      if (d && !d.message && !d.attachments) avisaTexto("veio sem texto, campos: " + Object.keys(d).join(","));
      if (d) {
        msgCache.set(String(m.id), d);
        Object.assign(m, d);
      }
    }),
  );
  if (msgCache.size > 3000) msgCache.clear();
  return parseMensagensIg(j, b.e);
}
// Registra no log (no máximo 1 vez a cada 10 min) por que o texto de uma mensagem do Instagram não veio.
let ultimoAvisoTexto = 0;
function avisaTexto(motivo: string) {
  if (Date.now() - ultimoAvisoTexto < 600_000) return;
  ultimoAvisoTexto = Date.now();
  console.warn("Instagram: texto da mensagem não veio:", motivo);
}
// Mensagem já lida não muda: guarda para não pedir de novo a cada 5 s.
const msgCache = new Map<string, Record<string, unknown>>();

/** Responde no Direct. A Meta só deixa responder dentro de 24 h da última mensagem da pessoa. */
export async function enviarInstagram(igsid: string, texto: string) {
  const b = await base();
  await ig(`${b.raiz}/messages`, { method: "POST", token: b.token, body: { recipient: { id: igsid }, message: { text: texto }, ...(b.token ? { messaging_type: "RESPONSE" } : {}) } });
  listaCache = listaCache && { ...listaCache, em: 0 };
}

/** Liga a conversa do Instagram a um lead (pelo número do WhatsApp do lead). */
export async function vincularInstagram(igsid: string, numero: string, por: string) {
  await db
    .insert(instagramVinculos)
    .values({ igsid, numero, por })
    .onConflictDoUpdate({ target: instagramVinculos.igsid, set: { numero, por, em: sql`now()` } });
  listaCache = listaCache && { ...listaCache, em: 0 };
}

/** Só para o administrador: testa jeitos de pedir a lista à Meta e mostra quantas conversas cada um traz (sem textos). */
export async function diagnosticoInstagram() {
  const b = await base();
  const tenta = async (nome: string, q: string) => {
    const t0 = Date.now();
    try {
      const j = await ig<{ data?: { updated_time?: string; participants?: { data?: unknown[] } }[]; paging?: { next?: string } }>(`${b.raiz}/conversations?platform=instagram&${q}`, { token: b.token, tempo: 45_000 });
      const d = j.data ?? [];
      return { nome, ok: true, ms: Date.now() - t0, qtd: d.length, temMais: !!j.paging?.next, datas: d.slice(0, 8).map((c) => c.updated_time ?? ""), semParticipantes: d.filter((c) => !c.participants?.data?.length).length };
    } catch (e) {
      return { nome, ok: false, ms: Date.now() - t0, erro: e instanceof Error ? e.message : "erro" };
    }
  };
  return {
    modo: MODO_IG ? "instagram" : "facebook",
    pagina: b.e.pagina?.id ?? "",
    conta: b.e.id,
    usuario: b.e.usuario,
    testes: [
      await tenta("só id", "limit=25&fields=id,updated_time"),
      await tenta("com participantes", "limit=25&fields=participants,updated_time"),
      await tenta("pasta inbox", "folder=inbox&limit=25&fields=id,updated_time"),
      await tenta("pasta other", "folder=other&limit=25&fields=id,updated_time"),
      await tenta("pasta pending", "folder=pending&limit=25&fields=id,updated_time"),
      await tenta("completa", `limit=20&fields=participants,updated_time,messages.limit(1){${CAMPOS_LISTA}}`),
    ],
  };
}
