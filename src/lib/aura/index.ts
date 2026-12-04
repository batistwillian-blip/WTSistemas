import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { corrigeDatasDosLeads } from "./datas";
import type { Movimento } from "./move";
import type { Categoria, Instrucao, Nivel, NovoLead } from "./extras";

export { ETAPAS, parseMove, type Etapa, type Movimento } from "./move";

// Central de vendas da Aura: os dados ficam no n8n da Aura. O portal busca pelo servidor,
// com uma chave que o navegador nunca vê, e só para quem tem permissão.
const BASE = (process.env.AURA_N8N_URL || "https://n8n.aurasc.com.br/webhook").replace(/\/+$/, "");
const CHAVE = process.env.AURA_N8N_CHAVE || "";
/** Versão de teste: lê os dados de verdade, mas não grava movimentos no n8n. */
export const AURA_MODO_TESTE = process.env.AURA_MODO_TESTE === "1";

export { AURA_PERMS, auraCan, auraPermLabels, auraPermsOf, parseAuraPerms, type AuraPerm } from "./perms";

export function auraConfigured() {
  return CHAVE.length >= 16;
}

export { CATEGORIAS, NIVEIS, parseChat, parseInstrucao, parseLead, parseNivel, type Categoria, type Instrucao, type Nivel, type NovoLead } from "./extras";

type Dados = { leads: unknown[]; conversas: unknown[]; movimentos: unknown[]; instrucoes: unknown[]; teste?: string[] };

async function call(rota: string, init: RequestInit, timeoutMs = 20_000) {
  const res = await fetch(`${BASE}/${rota}`, {
    ...init,
    headers: { ...(init.headers || {}), "x-portal-chave": CHAVE, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.ok === false) throw new Error(body?.erro || `n8n respondeu ${res.status}`);
  return body;
}

export async function fetchAuraData(): Promise<Dados> {
  const body = await call("portal-aura-dados", { method: "GET" });
  return {
    leads: Array.isArray(body.leads) ? corrigeDatasDosLeads(body.leads) : [],
    conversas: Array.isArray(body.conversas) ? body.conversas : [],
    movimentos: Array.isArray(body.movimentos) ? body.movimentos : [],
    instrucoes: Array.isArray(body.instrucoes) ? body.instrucoes : [],
    teste: Array.isArray(body.teste) ? body.teste : [],
  };
}

export async function moveAuraCard(m: Movimento, por: string) {
  await call("portal-aura-mover", { method: "POST", body: JSON.stringify({ ...m, por: por.slice(0, 60) }) });
}

/** Grava ou desativa uma orientação da Aurora. Devolve a chave da orientação nova. */
export async function saveAuraInstrucao(i: Instrucao, autor: string): Promise<string> {
  const body = await call("portal-aura-instrucao", { method: "POST", body: JSON.stringify({ ...i, autor: autor.slice(0, 30) }) });
  return String(body.chave || "");
}

/** Corrige a categoria do lead. Manda também "nivel" (o nome antigo) quando não é "aluno", para o n8n aceitar antes e depois da mudança. */
export async function setAuraNivel(numero: string, categoria: Categoria) {
  const nivel: Nivel | undefined = categoria === "aluno" ? undefined : categoria;
  await call("portal-aura-nivel", { method: "POST", body: JSON.stringify({ numero, categoria, nivel }) });
}

export async function addAuraLead(l: NovoLead, por: string) {
  await call("portal-aura-lead", { method: "POST", body: JSON.stringify({ ...l, categoria: l.nivel || "graduacao", por: por.slice(0, 30) }) });
}

/** Pede para a Aurora chamar no WhatsApp, agora, um lead que acabou de ser cadastrado na Central. */
export async function chamarAuraLead(l: NovoLead, por: string) {
  await call("aurora-chamar-lead", {
    method: "POST",
    body: JSON.stringify({ numero: l.numero, nome: l.nome, curso: l.curso, cidade: l.cidade, contexto: l.contexto, obs: l.obs, por: por.slice(0, 30) }),
  });
}

export type RespostaAurora = { resposta: string; acao: string; chave: string; texto: string; removida: string };

/** Conversa com a Aurora (a mesma do WhatsApp da equipe). Na versão de teste ela responde, mas não grava nada. */
export async function conversarComAurora(texto: string, autor: string, teste: boolean): Promise<RespostaAurora> {
  const body = await call(
    "aurora-equipe-chat",
    { method: "POST", body: JSON.stringify({ texto, autor: autor.slice(0, 30), teste }) },
    90_000,
  );
  return {
    resposta: String(body.resposta || "Feito!"),
    acao: String(body.acao || "nenhuma"),
    chave: String(body.chave || ""),
    texto: String(body.texto || ""),
    removida: String(body.removida || ""),
  };
}

let template: Promise<string> | null = null;

/** Monta a página da Central com os dados embutidos (o mesmo visual do painel do n8n). */
export async function renderPanel(data: Record<string, unknown>) {
  template ??= readFile(path.join(process.cwd(), "src/lib/aura/painel.html"), "utf8");
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return (await template).replace("__DATA__", () => json);
}

export type Sugestoes = { dica: string; sugestoes: { titulo: string; texto: string }[] };
export type PedidoSugestoes = {
  nome: string;
  curso: string;
  resumo: string;
  perfil: string;
  etapa: string;
  atendente: string;
  conversa: { autor: "lead" | "thalia" | "aurora" | "equipe"; nome: string; texto: string }[];
};

/** A Aurora lê a conversa (que está com a Thalia) e sugere respostas. Não envia nada ao lead. */
export async function sugestoesDaAurora(p: PedidoSugestoes): Promise<Sugestoes> {
  const body = await call("portal-aura-sugestoes", { method: "POST", body: JSON.stringify(p) }, 90_000);
  const lista = Array.isArray(body.sugestoes) ? body.sugestoes : [];
  return {
    dica: String(body.dica || ""),
    sugestoes: lista
      .map((s: Record<string, unknown>) => ({ titulo: String(s?.titulo || "Sugestão").slice(0, 60), texto: String(s?.texto || "").slice(0, 1500) }))
      .filter((s: { texto: string }) => s.texto)
      .slice(0, 3),
  };
}
