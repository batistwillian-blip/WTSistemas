import { describe, expect, it } from "vitest";
import { igsidDoJid, parseConversasIg, parseMensagensIg } from "@/lib/instagram/parse";

const eu = { id: "17841400000000001", usuario: "aura.educa" };

describe("Instagram (Direct)", () => {
  it("monta a conversa com a outra pessoa e a última mensagem", () => {
    const [c] = parseConversasIg(
      {
        data: [
          {
            id: "conv1",
            updated_time: "2026-12-04T12:00:00+0000",
            participants: { data: [{ username: "aura.educa", id: "17841400000000001" }, { username: "maria.silva", id: "6543210987" }] },
            messages: { data: [{ id: "m1", message: "Oi, quero saber da pós", from: { username: "maria.silva", id: "6543210987" }, created_time: "2026-12-04T12:00:00+0000" }] },
          },
        ],
      },
      eu,
    );
    expect(c).toMatchObject({ jid: "ig:6543210987", nome: "@maria.silva", canal: "instagram", ultima: "Oi, quero saber da pós", deMim: false });
  });
  it("lê mensagens nossas, da pessoa e fotos, da mais antiga para a mais nova", () => {
    const ms = parseMensagensIg(
      {
        data: [
          {
            messages: {
              data: [
                { id: "b", message: "Oi Maria!", from: { username: "aura.educa", id: "17841400000000001" }, created_time: "2026-12-04T12:01:00+0000" },
                { id: "a", from: { username: "maria.silva", id: "6543210987" }, created_time: "2026-12-04T12:00:00+0000", attachments: { data: [{ image_data: { url: "https://cdn/x.jpg" } }] } },
              ],
            },
          },
        ],
      },
      eu,
    );
    expect(ms.map((m) => m.id)).toEqual(["a", "b"]);
    expect(ms[0]).toMatchObject({ deMim: false, texto: "📷 Foto", midia: { tipo: "imagem", url: "https://cdn/x.jpg" } });
    expect(ms[1].deMim).toBe(true);
  });
  it("só aceita jid de Instagram válido", () => {
    expect(igsidDoJid("ig:6543210987")).toBe("6543210987");
    expect(igsidDoJid("5547999@s.whatsapp.net")).toBe("");
  });
});
