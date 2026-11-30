import { midiaWhats } from "@/lib/whatsapp";
import { mimeSeguro } from "@/lib/whatsapp/parse";
import { falha, guarda, json } from "../guarda";

export const dynamic = "force-dynamic";

// Foto, áudio, vídeo ou documento de uma mensagem, para mostrar dentro da conversa.
export async function GET(req: Request) {
  const g = await guarda("ver");
  if ("erro" in g) return g.erro;
  const q = new URL(req.url).searchParams;
  const id = q.get("id") || "";
  if (!/^[\w-]{6,80}$/.test(id)) return json({ ok: false, erro: "mensagem inválida" }, 400);
  try {
    const m = await midiaWhats(id, q.get("mp4") === "1");
    if (!m.dados.length) return json({ ok: false, erro: "arquivo não encontrado" }, 404);
    const tipo = mimeSeguro(m.mime);
    const nome = (m.nome || "arquivo").replace(/[^\w.\- ]/g, "_").slice(0, 80);
    return new Response(new Uint8Array(m.dados), {
      headers: {
        "Content-Type": tipo,
        "Content-Disposition": `${tipo === "application/octet-stream" ? "attachment" : "inline"}; filename="${nome}"`,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    return falha("midia", e);
  }
}
