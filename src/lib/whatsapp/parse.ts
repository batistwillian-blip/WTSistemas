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

export type Midia = { tipo: "imagem" | "audio" | "video" | "documento" | "figurinha"; mime: string; nome: string; segundos: number; legenda: string; url?: string };
export type Mensagem = { id: string; deMim: boolean; texto: string; em: string | null; nome: string; midia?: Midia };

/** Foto, áudio, vídeo, documento ou figurinha da mensagem (o arquivo em si é buscado à parte). */
export function midiaDaMensagem(message: unknown): Midia | null {
  const m = obj(message);
  const doc = obj(m.documentMessage).mimetype ? obj(m.documentMessage) : obj(obj(obj(m.documentWithCaptionMessage).message).documentMessage);
  const pares: [Midia["tipo"], Obj][] = [
    ["imagem", obj(m.imageMessage)],
    ["audio", obj(m.audioMessage)],
    ["video", obj(m.videoMessage)],
    ["documento", doc],
    ["figurinha", obj(m.stickerMessage)],
  ];
  for (const [tipo, x] of pares) {
    if (!Object.keys(x).length) continue;
    const s = Number(x.seconds);
    return { tipo, mime: str(x.mimetype), nome: str(x.fileName) || str(x.title), segundos: Number.isFinite(s) ? s : 0, legenda: str(x.caption) };
  }
  return null;
}
export type Conversa = { jid: string; numero: string; nome: string; foto: string; ultima: string; deMim: boolean; em: string | null; naoLidas: number; finalizada?: boolean; finalizadaPor?: string; finalizadaAuto?: boolean; canal?: "whatsapp" | "instagram"; igsid?: string; usuario?: string; leadNumero?: string };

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
  const midia = midiaDaMensagem(r.message);
  const base = { id, deMim: key.fromMe === true, texto: textoDaMensagem(r.message, r.messageType), em: quando(r.messageTimestamp), nome: str(r.pushName) };
  return midia ? { ...base, midia } : base;
}

/** Número de uma conversa: o próprio jid ou, quando o WhatsApp esconde o número (@lid), o alternativo. */
function numeroDaConversa(c: Obj): string {
  const last = obj(c.lastMessage);
  const key = obj(last.key);
  const candidatos = [c.remoteJid, c.remoteJidAlt, c.jidAlt, c.pnJid, key.remoteJidAlt, key.senderPn, key.participantPn, last.senderPn, last.remoteJidAlt];
  for (const v of candidatos) {
    const n = numeroDoJid(v);
    if (n) return n;
  }
  return "";
}

/**
 * Aprende o número verdadeiro de conversas com número escondido (@lid): as mensagens recentes
 * trazem o número em key.remoteJidAlt; as antigas, do histórico, não. Aceita lista de conversas,
 * lista de mensagens ou o formato paginado { messages: { records } }.
 */
export function aprendeNumeros(raw: unknown, mapa: Map<string, string>, nomes?: Map<string, string>): void {
  const r = obj(raw);
  const itens = Array.isArray(raw) ? raw : Array.isArray(obj(r.messages).records) ? (obj(r.messages).records as unknown[]) : [];
  for (const it of itens) {
    const o = obj(it);
    for (const m of [o, obj(o.lastMessage)]) {
      const key = obj(m.key);
      const jid = str(key.remoteJid);
      const n = numeroDoJid(key.remoteJidAlt) || numeroDoJid(key.senderPn);
      if (jid.endsWith("@lid") && n) mapa.set(jid, n);
      // Nome que o próprio lead usa no WhatsApp (só das mensagens dele, não das nossas).
      const nome = key.fromMe === false ? nomeValido(str(m.pushName), jid) : "";
      if (nomes && jid && nome) nomes.set(jid, nome);
    }
  }
}

/** Agenda do WhatsApp: nome (pushName) e, quando houver, o número de cada jid. */
export type Contato = { nome: string; numero: string };
export function parseContatos(raw: unknown): Map<string, Contato> {
  const mapa = new Map<string, Contato>();
  for (const x of Array.isArray(raw) ? raw : []) {
    const c = obj(x);
    const jid = str(c.remoteJid) || str(c.id);
    if (!jid) continue;
    const numero = numeroDoJid(jid) || numeroDoJid(c.remoteJidAlt) || numeroDoJid(c.jidAlt) || numeroDoJid(c.pnJid);
    mapa.set(jid, { nome: nomeValido(str(c.pushName) || str(c.name), jid), numero });
  }
  return mapa;
}

/** Descarta "nomes" que são só o número ou o identificador escondido. */
function nomeValido(nome: string, jid: string): string {
  const n = nome.trim();
  if (!n) return "";
  const dig = n.replace(/\D/g, "");
  if (dig.length >= 8 && dig.length >= n.replace(/\s/g, "").length - 2 && jid.includes(dig.slice(-8))) return "";
  return n;
}

export function parseConversa(raw: unknown, contatos?: Map<string, Contato>): Conversa | null {
  const c = obj(raw);
  const jid = str(c.remoteJid) || str(c.id);
  if (!jid || jid.endsWith("@g.us") || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) return null;
  const last = obj(c.lastMessage);
  const msg = parseMensagem(last);
  const ag = contatos?.get(jid);
  const numero = numeroDaConversa(c) || ag?.numero || "";
  return {
    jid,
    numero,
    nome: nomeValido(str(c.pushName) || str(c.name), jid) || ag?.nome || (msg && !msg.deMim ? nomeValido(msg.nome, jid) : "") || numero,
    foto: str(c.profilePicUrl),
    ultima: msg?.texto ?? "",
    deMim: msg?.deMim ?? false,
    em: msg?.em ?? quando(c.updatedAt),
    naoLidas: typeof c.unreadCount === "number" ? c.unreadCount : 0,
  };
}

/** Lista de conversas, mais recentes primeiro. */
export function parseConversas(raw: unknown, contatos?: Map<string, Contato>): Conversa[] {
  const lista = Array.isArray(raw) ? raw : [];
  return lista
    .map((c) => parseConversa(c, contatos))
    .filter((c): c is Conversa => c !== null)
    .sort((a, b) => String(b.em ?? "").localeCompare(String(a.em ?? "")));
}

/** Mensagens de uma conversa, mais antigas primeiro. Aceita o formato paginado da Evolution. */
export function parseMensagens(raw: unknown): Mensagem[] {
  const r = obj(raw);
  const recs = Array.isArray(raw) ? raw : Array.isArray(obj(r.messages).records) ? (obj(r.messages).records as unknown[]) : [];
  // A mesma mensagem às vezes vem duas vezes (histórico + tempo real): fica uma só.
  const vistos = new Set<string>();
  return recs
    .map(parseMensagem)
    .filter((m): m is Mensagem => m !== null && !vistos.has(m.id) && Boolean(vistos.add(m.id)))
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
  return texto ? `*${primeiro}:*\n${texto}` : `*${primeiro}:*`;
}

/** Separa a assinatura do atendente ("*Nome:*" na 1ª linha) do texto. */
export function tiraAssinatura(texto: string): { autor: string; texto: string } {
  // "*Thalia:*" (Central) ou "*Aurora*" / "*Thalia*" (como a Aurora e a Netsapp assinam).
  const m = String(texto || "").match(/^\*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{0,39}?):?\*(?:\n([\s\S]*))?$/);
  return m ? { autor: m[1].trim(), texto: m[2] ?? "" } : { autor: "", texto: String(texto || "") };
}

/** Como mandar um arquivo pelo WhatsApp, pelo tipo dele. Áudio vai como mensagem de voz. */
export function tipoDeEnvio(mime: string): "image" | "video" | "audio" | "document" {
  const m = String(mime || "").toLowerCase().split(";")[0].trim();
  if (/^image\/(jpeg|png|webp)$/.test(m)) return "image";
  if (m === "video/mp4") return "video";
  if (m.startsWith("audio/")) return "audio";
  return "document";
}

/** Tipo de arquivo seguro para mostrar dentro do portal (nunca HTML, SVG ou script). */
export function mimeSeguro(mime: string): string {
  const m = String(mime || "").toLowerCase().split(";")[0].trim();
  return /^(image\/(jpeg|png|webp|gif)|audio\/[\w.+-]+|video\/(mp4|3gpp|webm)|application\/pdf)$/.test(m) ? m : "application/octet-stream";
}

export type Transferencia = { numero: string; para: "thalia" | "aurora"; orientacao: string; etapa: string };

/** Valida o pedido de transferência vindo da tela. Para a Aurora, precisa de orientação ou etapa. */
export function parseTransferencia(body: unknown, etapas: readonly string[]): Transferencia | null {
  const b = obj(body);
  const numero = String(b.numero ?? "").replace(/\D/g, "").slice(0, 20);
  const para = b.para === "thalia" || b.para === "aurora" ? b.para : null;
  const orientacao = str(b.orientacao).trim().slice(0, 1000);
  const etapa = etapas.includes(str(b.etapa)) ? str(b.etapa) : "";
  if (numero.length < 10 || !para) return null;
  if (para === "aurora" && !orientacao && !etapa) return null;
  return { numero, para, orientacao, etapa };
}

export type RegistroAtendimento = { finalizadoEm: Date | null; finalizadoPor: string | null; reabertoEm: Date | null };
export const DIAS_PARADA = 7;

/**
 * A conversa está finalizada? (como o ticket da Netsapp)
 * - Finalizada por alguém: continua finalizada até o lead mandar mensagem nova depois disso
 *   (mensagem nossa ou da Aurora, como um lembrete, não reabre).
 * - Sem ninguém finalizar: conta como finalizada se está parada há mais de 7 dias,
 *   a não ser que alguém tenha reaberto nesse período.
 */
export function situacaoAtendimento(
  c: { em: string | null; deMim: boolean },
  reg: RegistroAtendimento | undefined,
  agora = Date.now(),
): { finalizada: boolean; por: string; automatica: boolean } {
  const em = c.em ? new Date(c.em).getTime() : 0;
  const fim = reg?.finalizadoEm?.getTime() ?? 0;
  if (fim) {
    const leadVoltou = em > fim && !c.deMim;
    return leadVoltou ? { finalizada: false, por: "", automatica: false } : { finalizada: true, por: reg?.finalizadoPor ?? "", automatica: false };
  }
  const reaberta = reg?.reabertoEm?.getTime() ?? 0;
  const limite = agora - DIAS_PARADA * 864e5;
  if (em && em < limite && reaberta < limite) return { finalizada: true, por: "", automatica: true };
  return { finalizada: false, por: "", automatica: false };
}
