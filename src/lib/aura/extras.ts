// Validação das orientações da Aurora e dos leads manuais da Central (puro, sem servidor, para poder testar).
// O n8n confere tudo de novo antes de gravar; aqui é a primeira barreira.

export const ORIGENS = ["indicacao", "presencial", "telefone", "instagram", "ex_aluno", "outro"] as const;
export const ETAPAS_LEAD = [
  "novo",
  "qualificando",
  "valor_apresentado",
  "documentos",
  "aguardando_thalia",
  "pix_enviado",
  "comprovante",
  "matriculado",
] as const;

export const NIVEIS = ["eja", "tecnico", "graduacao", "pos", "mestrado"] as const;
export type Nivel = (typeof NIVEIS)[number];

export const CATEGORIAS = [...NIVEIS, "aluno"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/** Categoria do lead. Aceita "categoria" (novo) ou "nivel" (antigo, mesmo valor). */
export function parseNivel(b: unknown): { numero: string; categoria: Categoria } | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const numero = String(o.numero ?? "").replace(/\D/g, "").slice(0, 20);
  const categoria = String(o.categoria ?? o.nivel ?? "") as Categoria;
  if (!numero || !(CATEGORIAS as readonly string[]).includes(categoria)) return null;
  return { numero, categoria };
}

export type Instrucao =
  | { acao: "adicionar"; texto: string }
  | { acao: "remover"; chave: string };

export type NovoLead = {
  nome: string;
  numero: string;
  cidade: string;
  curso: string;
  origem: (typeof ORIGENS)[number];
  etapa: (typeof ETAPAS_LEAD)[number];
  nivel: Nivel | "";
  obs: string;
  /** Quem começa o atendimento: a Thalia (como sempre foi) ou a Aurora, que chama o lead na hora no WhatsApp. */
  inicia: "thalia" | "aurora";
  /** Para a Aurora: como esse lead chegou (ex.: "chamou no número do acadêmico"). Obrigatório quando ela inicia. */
  contexto: string;
};

const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export function parseInstrucao(b: unknown): Instrucao | { erro: string } {
  if (!b || typeof b !== "object") return { erro: "dados inválidos" };
  const o = b as Record<string, unknown>;
  if (o.acao === "remover") {
    const chave = txt(o.chave, 40);
    if (!/^[a-z0-9]+$/i.test(chave)) return { erro: "orientação não encontrada" };
    return { acao: "remover", chave };
  }
  const texto = txt(o.texto, 1500);
  if (texto.length < 5) return { erro: "escreva a orientação" };
  return { acao: "adicionar", texto };
}

export function parseLead(b: unknown): NovoLead | { erro: string } {
  if (!b || typeof b !== "object") return { erro: "dados inválidos" };
  const o = b as Record<string, unknown>;
  const nome = txt(o.nome, 80);
  const numero = String(o.numero ?? "").replace(/\D/g, "").slice(0, 15);
  if (nome.length < 3) return { erro: "informe o nome" };
  if (numero.length < 10) return { erro: "informe o WhatsApp com DDD" };
  const origem = (ORIGENS as readonly string[]).includes(String(o.origem)) ? (o.origem as NovoLead["origem"]) : "outro";
  const etapa = (ETAPAS_LEAD as readonly string[]).includes(String(o.etapa)) ? (o.etapa as NovoLead["etapa"]) : "novo";
  const nivel = (NIVEIS as readonly string[]).includes(String(o.nivel)) ? (o.nivel as Nivel) : "";
  const inicia = o.inicia === "aurora" && etapa !== "matriculado" ? "aurora" : "thalia";
  const contexto = inicia === "aurora" ? txt(o.contexto, 600) : "";
  if (inicia === "aurora" && contexto.length < 5) return { erro: "explique para a Aurora como esse lead chegou" };
  return { nome, numero, cidade: txt(o.cidade, 60), curso: txt(o.curso, 120), origem, etapa, nivel, obs: txt(o.obs, 600), inicia, contexto };
}

/** Mensagem para a Aurora no chat da Central ("Ensinar a Aurora"). */
export function parseChat(b: unknown): { texto: string } | { erro: string } {
  if (!b || typeof b !== "object") return { erro: "dados inválidos" };
  const texto = txt((b as Record<string, unknown>).texto, 2000);
  if (texto.length < 2) return { erro: "escreva a mensagem" };
  return { texto };
}
