// Ligação do portal com o WhatsApp comercial pela Evolution API (roda no nosso Easypanel).
// A chave fica só no servidor; o navegador conversa com o portal, nunca direto com a Evolution.
import { aprendeNumeros, parseContatos, parseConversas, parseMensagens, type Contato, type Conversa, type Mensagem } from "./parse";

// Número verdadeiro das conversas com número escondido (@lid), aprendido das mensagens que passam.
const numeroDoLid = new Map<string, string>();
const nomeDoJid = new Map<string, string>();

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
  aprendeNumeros(chats, numeroDoLid, nomeDoJid);
  const contatos = new Map(agenda);
  for (const jid of new Set([...numeroDoLid.keys(), ...nomeDoJid.keys()])) {
    const a = agenda.get(jid);
    contatos.set(jid, { nome: a?.nome || nomeDoJid.get(jid) || "", numero: numeroDoLid.get(jid) || a?.numero || "" });
  }
  return parseConversas(chats, contatos);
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
  return { total: chats.length, comLid: chats.filter((c) => String((c as Record<string, unknown>)?.remoteJid || "").endsWith("@lid")).length, exemplosLid: corta(lid), exemplosNumero: corta(pn), contatoDoPrimeiroLid: corta(contatos), mensagensDoPrimeiroLid: corta(msgs) };
}

export async function mensagensWhats(jid: string): Promise<Mensagem[]> {
  const r = await evo(`/chat/findMessages/${inst}`, { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 80 } });
  aprendeNumeros(r, numeroDoLid, nomeDoJid);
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
