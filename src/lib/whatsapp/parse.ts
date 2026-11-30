// Leitura das respostas da Evolution API (puro, sem servidor, para poder testar).

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** "5547999998888@s.whatsapp.net" → "5547999998888". Grupos, status e identificadores ocultos (@lid) → "". */
export function numeroDoJid(jid: unknown): string {
  const m = str(jid).match(/^(\d{8,15})@s\.whatsapp\.net$/);
  return m ? m[1] : "";
}

/**
 * Chave para casar o número do WhatsApp com o número do lead, apesar do 9º dígito:
 * no Brasil o WhatsApp às vezes guarda o celular sem o 9 (12 dígitos) e o cadastro com ele (13).
 * Usa DDI+DDD+últimos 8 dígitos. Fora do Brasil, o número inteiro.
 */
export function chaveTelefone(numero: unknown): string {
  const d = String(numero ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) return d.slice(0, 4) + d.slice(-8);
  return d;
}

/** Texto legível de uma mensagem do WhatsApp, ou a descrição do tipo quando não é texto. */
export function textoDaMensagem(message: unknown, tipo?: unknown): string {
  const m = obj(message);
  const t =
    str(m.conversation) ||
    str(obj(m.extendedTextMessage).text) ||
    str(obj(m.imageMessage).caption) ||
    str(obj(m.videoMessage).caption) ||
    str(obj(m.documentMessage).caption);
  if (t) return t;
  if (m.imageMessage) return "📷 Foto";
  if (m.videoMessage) return "🎬 Vídeo";
  if (m.audioMessage) return "🎤 Áudio";
  if (m.documentMessage || m.documentWithCaptionMessage) return "📄 " + (str(obj(m.documentMessage).fileName) || "Documento");
  if (m.stickerMessage) return "Figurinha";
  if (m.locationMessage) return "📍 Localização";
  if (m.contactMessage || m.contactsArrayMessage) return "👤 Contato";
  if (m.reactionMessage) return "Reação " + str(obj(m.reactionMessage).text);
  return tipo ? `(${String(tipo)})` : "(mensagem)";
}

export type Mensagem = { id: string; deMim: boolean; texto: string; em: string | null; nome: string };
export type Conversa = { jid: string; numero: string; nome: string; foto: string; ultima: string; deMim: boolean; em: string | null; naoLidas: number };

/** Horário da mensagem: o WhatsApp manda segundos desde 1970 (número ou texto). */
export function quando(ts: unknown): string | null {
  const n = typeof ts === "number" ? ts : typeof ts === "string" && /^\d+$/.test(ts) ? Number(ts) : NaN;
  if (Number.isFinite(n) && n > 0) return new Date(n * 1000).toISOString();
  const d = typeof ts === "string" ? new Date(ts) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

export function parseMensagem(raw: unknown): Mensagem | null {
  const r = obj(raw);
  const key = obj(r.key);
  const id = str(key.id) || str(r.id);
  if (!id) return null;
  return { id, deMim: key.fromMe === true, texto: textoDaMensagem(r.message, r.messageType), em: quando(r.messageTimestamp), nome: str(r.pushName) };
}

/** Número de uma conversa: o próprio jid ou, quando o WhatsApp esconde o número (@lid), o alternativo. */
function numeroDaConversa(c: Obj): string {
  const last = obj(c.lastMessage);
  const key = obj(last.key);
  return numeroDoJid(c.remoteJid) || numeroDoJid(c.remoteJidAlt) || numeroDoJid(key.remoteJidAlt) || numeroDoJid(key.senderPn) || "";
}

export function parseConversa(raw: unknown): Conversa | null {
  const c = obj(raw);
  const jid = str(c.remoteJid) || str(c.id);
  if (!jid || jid.endsWith("@g.us") || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) return null;
  const last = obj(c.lastMessage);
  const msg = parseMensagem(last);
  const numero = numeroDaConversa(c);
  return {
    jid,
    numero,
    nome: str(c.pushName) || str(c.name) || (msg && !msg.deMim ? msg.nome : "") || numero,
    foto: str(c.profilePicUrl),
    ultima: msg?.texto ?? "",
    deMim: msg?.deMim ?? false,
    em: msg?.em ?? quando(c.updatedAt),
    naoLidas: typeof c.unreadCount === "number" ? c.unreadCount : 0,
  };
}

/** Lista de conversas, mais recentes primeiro. */
export function parseConversas(raw: unknown): Conversa[] {
  const lista = Array.isArray(raw) ? raw : [];
  return lista
    .map(parseConversa)
    .filter((c): c is Conversa => c !== null)
    .sort((a, b) => String(b.em ?? "").localeCompare(String(a.em ?? "")));
}

/** Mensagens de uma conversa, mais antigas primeiro. Aceita o formato paginado da Evolution. */
export function parseMensagens(raw: unknown): Mensagem[] {
  const r = obj(raw);
  const recs = Array.isArray(raw) ? raw : Array.isArray(obj(r.messages).records) ? (obj(r.messages).records as unknown[]) : [];
  return recs
    .map(parseMensagem)
    .filter((m): m is Mensagem => m !== null)
    .sort((a, b) => String(a.em ?? "").localeCompare(String(b.em ?? "")));
}

/** Valida o pedido de envio vindo da tela. */
export function parseEnvio(body: unknown): { numero: string; texto: string } | null {
  const b = obj(body);
  const numero = String(b.numero ?? "").replace(/\D/g, "");
  const texto = str(b.texto).trim();
  if (numero.length < 10 || numero.length > 15 || !texto || texto.length > 4000) return null;
  return { numero, texto };
}

/**
 * Quem pode receber mensagem pela Central. Com uma lista em WHATSAPP_LIBERADOS, só esses números
 * (fase de teste, inclusive no oficial). Sem lista: o oficial envia para todos e o teste para ninguém.
 */
export function envioLiberado(numero: string, modoTeste: boolean, liberados: string): boolean {
  const ok = new Set(liberados.split(/[,;\s]+/).map(chaveTelefone).filter(Boolean));
  if (ok.size) return ok.has(chaveTelefone(numero));
  return !modoTeste;
}

/** "*Thalia:*\n" + texto. Usa o primeiro nome de quem respondeu pela Central. */
export function assinar(nome: string, texto: string): string {
  const primeiro = String(nome || "").trim().split(/\s+/)[0]?.replace(/[*\n]/g, "") || "Equipe";
  return `*${primeiro}:*\n${texto}`;
}

/** Separa a assinatura do atendente ("*Nome:*" na 1ª linha) do texto. */
export function tiraAssinatura(texto: string): { autor: string; texto: string } {
  const m = String(texto || "").match(/^\*([^*\n]{1,40}):\*\n([\s\S]*)$/);
  return m ? { autor: m[1], texto: m[2] } : { autor: "", texto: String(texto || "") };
}
