// Ligação do portal com o WhatsApp comercial pela Evolution API (roda no nosso Easypanel).
// A chave fica só no servidor; o navegador conversa com o portal, nunca direto com a Evolution.
import { inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { whatsappAtendimentos, whatsappLids } from "@/db/schema";
import { aprendeNumeros, parseContatos, parseConversas, parseMensagens, situacaoAtendimento, type Contato, type Conversa, type Mensagem } from "./parse";

// Número verdadeiro das conversas com número escondido (@lid), aprendido das mensagens que passam.
// Fica em memória para ser rápido e no banco (whatsapp_lids) para não se perder a cada publicação.
const numeroDoLid = new Map<string, string>();
const nomeDoJid = new Map<string, string>();
const procurado = new Map<string, number>(); // quando cada conversa escondida foi vasculhada
let carregado: Promise<void> | null = null;

function carregaDoBanco() {
  carregado ??= db
    .select()
    .from(whatsappLids)
    .then((rows) => {
      for (const r of rows) {
        if (r.numero && !numeroDoLid.has(r.lid)) numeroDoLid.set(r.lid, r.numero);
        if (r.nome && !nomeDoJid.has(r.lid)) nomeDoJid.set(r.lid, r.nome);
        if (r.procuradoEm) procurado.set(r.lid, r.procuradoEm.getTime());
      }
    })
    .catch((e) => {
      console.error("WhatsApp: não consegui ler os números guardados:", e);
      carregado = null;
    });
  return carregado;
}

/** Aprende números/nomes do que veio da Evolution e grava no banco só o que mudou. */
async function aprende(raw: unknown) {
  await carregaDoBanco();
  const antesN = new Map(numeroDoLid);
  const antesNome = new Map(nomeDoJid);
  aprendeNumeros(raw, numeroDoLid, nomeDoJid);
  const mudou = new Set<string>();
  for (const [k, v] of numeroDoLid) if (antesN.get(k) !== v) mudou.add(k);
  for (const [k, v] of nomeDoJid) if (k.endsWith("@lid") && antesNome.get(k) !== v) mudou.add(k);
  if (!mudou.size) return;
  const linhas = [...mudou].map((lid) => ({ lid, numero: numeroDoLid.get(lid) ?? null, nome: nomeDoJid.get(lid) ?? null, atualizadoEm: new Date() }));
  await db
    .insert(whatsappLids)
    .values(linhas)
    .onConflictDoUpdate({
      target: whatsappLids.lid,
      set: { numero: sql`coalesce(excluded.numero, ${whatsappLids.numero})`, nome: sql`coalesce(excluded.nome, ${whatsappLids.nome})`, atualizadoEm: sql`now()` },
    })
    .catch((e) => console.error("WhatsApp: não consegui guardar os números:", e));
}

// Busca em segundo plano: a cada 30 s vasculha até 8 conversas antigas com número escondido,
// procurando nas últimas mensagens alguma que traga o número. Cada uma é revista no máximo 1 vez por dia.
let ultimaBusca = 0;
function buscaEmSegundoPlano(chats: unknown) {
  if (Date.now() - ultimaBusca < 30_000) return;
  ultimaBusca = Date.now();
  const lista = (Array.isArray(chats) ? chats : []) as Record<string, unknown>[];
  const dia = 24 * 60 * 60 * 1000;
  const fila = lista
    .map((c) => String(c?.remoteJid || ""))
    .filter((j) => j.endsWith("@lid") && !numeroDoLid.has(j) && Date.now() - (procurado.get(j) ?? 0) > dia)
    .slice(0, 8);
  if (!fila.length) return;
  void (async () => {
    for (const jid of fila) {
      try {
        const r = await evo(`/chat/findMessages/${inst}`, { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 200 } });
        await aprende(r);
      } catch (e) {
        console.error("WhatsApp: busca do número falhou em", jid, e);
      }
      procurado.set(jid, Date.now());
    }
    await db
      .insert(whatsappLids)
      .values(fila.map((lid) => ({ lid, procuradoEm: new Date() })))
      .onConflictDoUpdate({ target: whatsappLids.lid, set: { procuradoEm: sql`now()` } })
      .catch((e) => console.error("WhatsApp: não consegui marcar a busca:", e));
  })();
}

/** Quantas conversas escondidas já têm número (para o administrador acompanhar a busca). */
export async function progressoNumeros(jids: string[]) {
  await carregaDoBanco();
  const lids = jids.filter((j) => j.endsWith("@lid"));
  const conhecidos = lids.length ? await db.select({ lid: whatsappLids.lid }).from(whatsappLids).where(inArray(whatsappLids.lid, lids)) : [];
  return { escondidas: lids.length, comNumero: lids.filter((j) => numeroDoLid.has(j)).length, vasculhadas: lids.filter((j) => procurado.has(j)).length, noBanco: conhecidos.length };
}

const BASE = (process.env.EVOLUTION_URL || "").replace(/\/+$/, "");
const CHAVE = process.env.EVOLUTION_CHAVE || "";
const INSTANCIA = process.env.EVOLUTION_INSTANCIA || "comercial";
/** Números (separados por vírgula) liberados para receber mensagem pela Central; vazio = regra padrão (ver envioLiberado). */
export const WHATS_LIBERADOS = process.env.WHATSAPP_LIBERADOS || "";

export function whatsConfigurado() {
  return Boolean(BASE && CHAVE);
}

async function evo<T = unknown>(caminho: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(BASE + caminho, {
    method: init.method || "GET",
    headers: { apikey: CHAVE, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Evolution ${r.status} em ${caminho}: ${texto.slice(0, 200)}`);
  return (texto ? JSON.parse(texto) : null) as T;
}

const inst = encodeURIComponent(INSTANCIA);

export type EstadoWhats = { estado: "sem_instancia" | "open" | "connecting" | "close"; numero: string; nome: string };

export async function estadoWhats(): Promise<EstadoWhats> {
  const lista = await evo<unknown[]>(`/instance/fetchInstances?instanceName=${inst}`).catch((e: Error) => {
    if (/ 404 /.test(e.message)) return [];
    throw e;
  });
  const i = (Array.isArray(lista) ? lista[0] : null) as Record<string, unknown> | null;
  if (!i) return { estado: "sem_instancia", numero: "", nome: "" };
  const st = String(i.connectionStatus || "close");
  return {
    estado: st === "open" || st === "connecting" ? st : "close",
    numero: String(i.ownerJid || "").replace(/@.*/, ""),
    nome: String(i.profileName || ""),
  };
}

/** Cria a conexão (se ainda não existe) e devolve o QR Code para ler com o celular comercial. */
export async function conectarWhats(): Promise<{ qr: string; codigo: string }> {
  const { estado } = await estadoWhats();
  if (estado === "sem_instancia") {
    await evo(`/instance/create`, {
      method: "POST",
      body: {
        instanceName: INSTANCIA,
        integration: "WHATSAPP-BAILEYS",
        qrcode: true,
        // Só acompanha: não marca como lida (o celular e a Netsapp continuam vendo "não lida"),
        // não fica "online" o tempo todo, ignora grupos e não puxa o histórico inteiro.
        readMessages: false,
        readStatus: false,
        alwaysOnline: false,
        groupsIgnore: true,
        rejectCall: false,
        syncFullHistory: false,
      },
    });
  }
  const r = await evo<Record<string, unknown>>(`/instance/connect/${inst}`);
  return { qr: String(r?.base64 || ""), codigo: String(r?.pairingCode || "") };
}

export async function desconectarWhats() {
  await evo(`/instance/logout/${inst}`, { method: "DELETE" });
}

// A agenda muda pouco: guarda por 2 minutos para não buscar a cada 5 s.
let agenda: { em: number; mapa: Map<string, Contato> } | null = null;
async function agendaWhats(): Promise<Map<string, Contato>> {
  if (agenda && Date.now() - agenda.em < 120_000) return agenda.mapa;
  try {
    const mapa = parseContatos(await evo(`/chat/findContacts/${inst}`, { method: "POST", body: {} }));
    agenda = { em: Date.now(), mapa };
    return mapa;
  } catch (e) {
    console.error("WhatsApp: não consegui ler a agenda:", e);
    return agenda?.mapa ?? new Map();
  }
}

export async function conversasWhats(): Promise<Conversa[]> {
  const [chats, agenda] = await Promise.all([evo(`/chat/findChats/${inst}`, { method: "POST", body: {} }), agendaWhats()]);
  await aprende(chats);
  buscaEmSegundoPlano(chats);
  const contatos = new Map(agenda);
  for (const jid of new Set([...numeroDoLid.keys(), ...nomeDoJid.keys()])) {
    const a = agenda.get(jid);
    contatos.set(jid, { nome: a?.nome || nomeDoJid.get(jid) || "", numero: numeroDoLid.get(jid) || a?.numero || "" });
  }
  return comSituacao(parseConversas(chats, contatos));
}

/** Marca cada conversa (WhatsApp ou Instagram) como aberta ou finalizada. */
export async function comSituacao<T extends Conversa>(lista: T[]): Promise<T[]> {
  const regs = new Map((await db.select().from(whatsappAtendimentos).catch(() => [])).map((r) => [r.jid, r]));
  return lista.map((c) => {
    const s = situacaoAtendimento(c, regs.get(c.jid));
    return { ...c, finalizada: s.finalizada, finalizadaPor: s.por, finalizadaAuto: s.automatica };
  });
}

/** Para o administrador entender como o WhatsApp manda as conversas com número escondido (@lid). */
export async function diagnosticoWhats() {
  const corta = (v: unknown): unknown => {
    if (typeof v === "string") return v.length > 60 ? v.slice(0, 60) + "…" : v;
    if (Array.isArray(v)) return v.slice(0, 3).map(corta);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => !/base64|thumbnail|jpeg|mediaKey|fileSha|fileEnc/i.test(k)).map(([k, x]) => [k, corta(x)]));
    return v;
  };
  const chats = (await evo<unknown[]>(`/chat/findChats/${inst}`, { method: "POST", body: {} })) || [];
  const lid = chats.filter((c) => String((c as Record<string, unknown>)?.remoteJid || "").endsWith("@lid")).slice(0, 3);
  const pn = chats.filter((c) => String((c as Record<string, unknown>)?.remoteJid || "").endsWith("@s.whatsapp.net")).slice(0, 2);
  const jid = String((lid[0] as Record<string, unknown>)?.remoteJid || "");
  const [contatos, msgs] = await Promise.all([
    jid ? evo(`/chat/findContacts/${inst}`, { method: "POST", body: { where: { remoteJid: jid } } }).catch((e: Error) => e.message) : null,
    jid ? evo(`/chat/findMessages/${inst}`, { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 4 } }).catch((e: Error) => e.message) : null,
  ]);
  const progresso = await progressoNumeros(chats.map((c) => String((c as Record<string, unknown>)?.remoteJid || "")));
  return { total: chats.length, progresso, comLid: chats.filter((c) => String((c as Record<string, unknown>)?.remoteJid || "").endsWith("@lid")).length, exemplosLid: corta(lid), exemplosNumero: corta(pn), contatoDoPrimeiroLid: corta(contatos), mensagensDoPrimeiroLid: corta(msgs) };
}

export async function mensagensWhats(jid: string): Promise<Mensagem[]> {
  const r = await evo(`/chat/findMessages/${inst}`, { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 80 } });
  await aprende(r);
  return parseMensagens(r);
}

export async function enviarWhats(numero: string, texto: string) {
  await evo(`/message/sendText/${inst}`, { method: "POST", body: { number: numero, text: texto } });
}

/** Arquivo de uma mensagem (foto, áudio, vídeo, documento), pelo id da mensagem. */
export async function midiaWhats(id: string, mp4 = false): Promise<{ dados: Buffer; mime: string; nome: string }> {
  // mp4: converte o áudio do WhatsApp (ogg) para um formato que o iPhone também toca.
  const r = await evo<Record<string, unknown>>(`/chat/getBase64FromMediaMessage/${inst}`, {
    method: "POST",
    body: { message: { key: { id } }, convertToMp4: mp4 },
  });
  return { dados: Buffer.from(String(r?.base64 || ""), "base64"), mime: String(r?.mimetype || ""), nome: String(r?.fileName || "") };
}

/** Envia foto, vídeo ou documento (com legenda). */
export async function enviarArquivoWhats(numero: string, a: { tipo: "image" | "video" | "document"; mime: string; base64: string; nome: string; legenda: string }) {
  await evo(`/message/sendMedia/${inst}`, {
    method: "POST",
    body: { number: numero, mediatype: a.tipo, mimetype: a.mime, caption: a.legenda, media: a.base64, fileName: a.nome },
  });
}

/** Envia áudio como mensagem de voz (a Evolution converte para o formato do WhatsApp). */
export async function enviarAudioWhats(numero: string, base64: string) {
  await evo(`/message/sendWhatsAppAudio/${inst}`, { method: "POST", body: { number: numero, audio: base64 } });
}

/** Finaliza ou reabre o atendimento de uma conversa (como fechar/reabrir o ticket na Netsapp). */
export async function marcaAtendimento(jid: string, acao: "finalizar" | "reabrir", por: string) {
  const agora = new Date();
  const valores = acao === "finalizar" ? { finalizadoEm: agora, finalizadoPor: por, reabertoEm: null } : { finalizadoEm: null, finalizadoPor: null, reabertoEm: agora };
  await db.insert(whatsappAtendimentos).values({ jid, ...valores }).onConflictDoUpdate({ target: whatsappAtendimentos.jid, set: valores });
}

/**
 * Números de conversas escondidas (@lid) que a Central descobriu comparando as mensagens com o
 * histórico da Aurora (que guarda o número de cada lead). Grava para não precisar descobrir de novo.
 */
export async function guardaNumerosDescobertos(pares: { jid: string; numero: string }[]) {
  await carregaDoBanco();
  const novos = pares.filter((p) => /^\d{5,25}@lid$/.test(p.jid) && /^55\d{10,11}$/.test(p.numero) && numeroDoLid.get(p.jid) !== p.numero).slice(0, 200);
  if (!novos.length) return 0;
  for (const p of novos) numeroDoLid.set(p.jid, p.numero);
  await db
    .insert(whatsappLids)
    .values(novos.map((p) => ({ lid: p.jid, numero: p.numero, atualizadoEm: new Date() })))
    .onConflictDoUpdate({ target: whatsappLids.lid, set: { numero: sql`excluded.numero`, atualizadoEm: sql`now()` } });
  return novos.length;
}
