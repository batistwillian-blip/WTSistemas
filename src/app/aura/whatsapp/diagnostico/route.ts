import { diagnosticoWhats } from "@/lib/whatsapp";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

// Só para o administrador: mostra como a conexão entrega as conversas com número escondido (@lid),
// com os textos cortados. Serve para ajustar a leitura do número e do nome dos contatos.
export async function GET() {
  const g = await guarda("admin");
  if ("erro" in g) return g.erro;
  try {
    return json({ ok: true, ...(await diagnosticoWhats()) });
  } catch (e) {
    return falha("diagnostico", e);
  }
}
