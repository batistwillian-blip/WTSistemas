// Ligação do portal com o WhatsApp comercial pela Evolution API (roda no nosso Easypanel).
// A chave fica só no servidor; o navegador conversa com o portal, nunca direto com a Evolution.
import { parseConversas, parseMensagens, type Conversa, type Mensagem } from "./parse";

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

export async function conversasWhats(): Promise<Conversa[]> {
  return parseConversas(await evo(`/chat/findChats/${inst}`, { method: "POST", body: {} }));
}

export async function mensagensWhats(jid: string): Promise<Mensagem[]> {
  return parseMensagens(await evo(`/chat/findMessages/${inst}`, { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 80 } }));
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
