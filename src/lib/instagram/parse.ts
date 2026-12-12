// Leitura das respostas da API do Instagram (Direct), no mesmo formato das conversas do WhatsApp.
// Puro, sem servidor, para poder testar.
import type { Conversa, Mensagem } from "@/lib/whatsapp/parse";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const lista = (v: unknown): unknown[] => (Array.isArray(obj(v).data) ? (obj(v).data as unknown[]) : []);

export type Eu = { id: string; usuario: string };
/** Conversa do Instagram: o "jid" é "ig:" + o id da pessoa no Instagram (IGSID). */
export type ConversaIg = Conversa & { canal: "instagram"; igsid: string; usuario: string };

const ehEu = (p: Obj, eu: Eu): boolean => Boolean((eu.id && str(p.id) === eu.id) || (eu.usuario && str(p.username).toLowerCase() === eu.usuario.toLowerCase()));

/** Texto da mensagem, ou a descrição do anexo quando não há texto. */
function textoIg(m: Obj): string {
  const t = str(m.message);
  if (t) return t;
  const a = obj(lista(m.attachments)[0]);
  if (a.image_data) return "📷 Foto";
  if (a.video_data) return "🎬 Vídeo";
  if (a.file_url) return "📄 Arquivo";
  if (m.story || obj(m.reply_to).story) return "↩ Resposta ao story";
  if (m.shares || m.share) return "🔗 Publicação compartilhada";
  // A Meta devolve o texto vazio para curtida, figurinha, áudio e reações: não dá para mostrar o conteúdo aqui.
  return "💬 Mensagem sem texto (curtida, figurinha ou áudio): veja no Instagram";
}

export function parseMensagemIg(raw: unknown, eu: Eu): Mensagem | null {
  const m = obj(raw);
  const id = str(m.id);
  if (!id) return null;
  const de = obj(m.from);
  const a = obj(lista(m.attachments)[0]);
  const url = str(obj(a.image_data).url) || str(obj(a.video_data).url) || str(a.file_url);
  const base: Mensagem = { id, deMim: ehEu(de, eu), texto: textoIg(m), em: str(m.created_time) ? new Date(str(m.created_time)).toISOString() : null, nome: str(de.username) };
  if (!url) return base;
  const tipo = a.image_data ? "imagem" : a.video_data ? "video" : "documento";
  return { ...base, midia: { tipo, mime: "", nome: "", segundos: 0, legenda: str(m.message), url } };
}

export function parseConversaIg(raw: unknown, eu: Eu): ConversaIg | null {
  const c = obj(raw);
  const outro = lista(c.participants).map(obj).find((p) => !ehEu(p, eu));
  const igsid = str(outro?.id);
  if (!igsid) return null;
  const ult = parseMensagemIg(lista(c.messages)[0], eu);
  const usuario = str(outro?.username);
  return {
    jid: "ig:" + igsid,
    numero: "",
    nome: usuario ? "@" + usuario : "Instagram",
    foto: "",
    ultima: ult?.texto ?? "",
    deMim: ult?.deMim ?? false,
    em: ult?.em ?? (str(c.updated_time) ? new Date(str(c.updated_time)).toISOString() : null),
    naoLidas: 0,
    canal: "instagram",
    igsid,
    usuario,
  };
}

export function parseConversasIg(raw: unknown, eu: Eu): ConversaIg[] {
  return lista(raw)
    .map((c) => parseConversaIg(c, eu))
    .filter((c): c is ConversaIg => c !== null);
}

/** Mensagens de uma conversa, mais antigas primeiro. Aceita a conversa ({ messages }) ou a lista de conversas. */
export function parseMensagensIg(raw: unknown, eu: Eu): Mensagem[] {
  const conv = lista(raw).length && !obj(raw).messages ? obj(lista(raw)[0]) : obj(raw);
  return lista(conv.messages)
    .map((m) => parseMensagemIg(m, eu))
    .filter((m): m is Mensagem => m !== null)
    .sort((a, b) => String(a.em ?? "").localeCompare(String(b.em ?? "")));
}

/** "ig:123" → "123"; qualquer outra coisa → "". */
export function igsidDoJid(jid: unknown): string {
  const m = String(jid ?? "").match(/^ig:(\d{5,30})$/);
  return m ? m[1] : "";
}
