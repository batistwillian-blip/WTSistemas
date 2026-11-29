// Defeito do n8n: as colunas "etapa_em" e "nota_equipe_em" da tabela de leads gravam a hora
// 3 horas adiantada (as outras datas chegam certas). Além disso, enquanto o lead conversa na
// mesma etapa, a Aurora regrava o valor lido, então etapa_em anda mais 3 horas a cada mensagem.
// A correção fica TODA aqui, no servidor, antes de os dados chegarem à tela: a Central não
// desconta nada de novo. Os fluxos do n8n (Pix pendente e eventos da Meta) usam a mesma regra.
const ADIANTO_MS = 3 * 60 * 60 * 1000;

function ms(v: unknown): number | null {
  if (typeof v !== "string" && !(v instanceof Date)) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) && t > 0 ? t : null;
}

type LeadDatas = { primeiro_contato_em?: unknown; updatedAt?: unknown };

/**
 * Corrige uma data das colunas com defeito (etapa_em, nota_equipe_em) e devolve em ISO.
 * - vazio ou inválido: devolve o valor como veio;
 * - desconta 3 horas, mas só se o resultado não ficar antes do 1º contato do lead;
 * - nunca passa da última gravação do registro (updatedAt), que o n8n guarda certo.
 */
export function corrigeHoraN8n(valor: unknown, lead: LeadDatas = {}): unknown {
  const v = ms(valor);
  if (v === null) return valor;
  const primeiro = ms(lead.primeiro_contato_em);
  const ultima = ms(lead.updatedAt);
  let t = v - ADIANTO_MS;
  if (primeiro !== null && t < primeiro) t = v;
  if (ultima !== null) t = Math.min(t, ultima);
  return new Date(t).toISOString();
}

/** Data real em que o lead entrou na etapa atual. */
export function etapaEmReal(lead: LeadDatas & { etapa_em?: unknown }): unknown {
  return corrigeHoraN8n(lead.etapa_em, lead);
}

/** Aplica a correção em cada lead da lista (etapa_em e nota_equipe_em), sem mexer nos outros campos. */
export function corrigeDatasDosLeads(leads: unknown[]): unknown[] {
  return leads.map((l) => {
    if (!l || typeof l !== "object") return l;
    const lead = l as Record<string, unknown>;
    const out: Record<string, unknown> = { ...lead };
    if ("etapa_em" in lead) out.etapa_em = corrigeHoraN8n(lead.etapa_em, lead);
    if ("nota_equipe_em" in lead) out.nota_equipe_em = corrigeHoraN8n(lead.nota_equipe_em, lead);
    return out;
  });
}
