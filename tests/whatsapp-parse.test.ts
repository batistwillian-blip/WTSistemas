import { describe, expect, it } from "vitest";
import { assinar, chaveTelefone, envioLiberado, tiraAssinatura, numeroDoJid, parseConversas, parseEnvio, parseMensagens, textoDaMensagem } from "@/lib/whatsapp/parse";

describe("números", () => {
  it("tira o número do jid e ignora grupos e @lid", () => {
    expect(numeroDoJid("554799998888@s.whatsapp.net")).toBe("554799998888");
    expect(numeroDoJid("1203630@g.us")).toBe("");
    expect(numeroDoJid("12345@lid")).toBe("");
  });
  it("casa o celular com e sem o 9º dígito", () => {
    expect(chaveTelefone("5547999998888")).toBe(chaveTelefone("554799998888"));
    expect(chaveTelefone("+55 (47) 99999-8888")).toBe("554799998888".slice(0, 4) + "99998888");
  });
});

describe("mensagens", () => {
  it("lê texto, legenda e tipos sem texto", () => {
    expect(textoDaMensagem({ conversation: "oi" })).toBe("oi");
    expect(textoDaMensagem({ extendedTextMessage: { text: "olá" } })).toBe("olá");
    expect(textoDaMensagem({ imageMessage: { caption: "rg" } })).toBe("rg");
    expect(textoDaMensagem({ audioMessage: {} })).toBe("🎤 Áudio");
  });
  it("ordena da mais antiga para a mais nova, no formato paginado", () => {
    const r = parseMensagens({ messages: { records: [
      { key: { id: "b", fromMe: true }, message: { conversation: "2" }, messageTimestamp: 1764500000 },
      { key: { id: "a", fromMe: false }, message: { conversation: "1" }, messageTimestamp: 1764400000, pushName: "Ana" },
    ] } });
    expect(r.map((m) => m.id)).toEqual(["a", "b"]);
    expect(r[0]).toMatchObject({ deMim: false, texto: "1", nome: "Ana" });
  });
});

describe("conversas", () => {
  it("tira grupos, pega o número escondido (@lid) e ordena pela mais recente", () => {
    const r = parseConversas([
      { remoteJid: "1@g.us", pushName: "Grupo" },
      { remoteJid: "554711112222@s.whatsapp.net", pushName: "Beto", updatedAt: "2026-11-29T10:00:00Z" },
      { remoteJid: "999@lid", pushName: "Carla", lastMessage: { key: { id: "x", remoteJidAlt: "554733334444@s.whatsapp.net" }, message: { conversation: "oi" }, messageTimestamp: 1796050000 } },
    ]);
    expect(r.map((c) => c.nome)).toEqual(["Carla", "Beto"]);
    expect(r[0]).toMatchObject({ numero: "554733334444", ultima: "oi" });
  });
});

describe("envio", () => {
  it("valida número e texto", () => {
    expect(parseEnvio({ numero: "55 47 99999-8888", texto: " oi " })).toEqual({ numero: "5547999998888", texto: "oi" });
    expect(parseEnvio({ numero: "123", texto: "oi" })).toBeNull();
    expect(parseEnvio({ numero: "5547999998888", texto: "  " })).toBeNull();
  });
  it("com lista, só libera os números dela (com ou sem o 9), também no oficial", () => {
    expect(envioLiberado("554799998888", true, "5547999998888")).toBe(true);
    expect(envioLiberado("554711112222", true, "5547999998888")).toBe(false);
    expect(envioLiberado("554711112222", true, "")).toBe(false);
    expect(envioLiberado("554711112222", false, "")).toBe(true);
    expect(envioLiberado("554711112222", false, "5547999998888")).toBe(false);
    expect(envioLiberado("5547999998888", false, "5547999998888")).toBe(true);
  });
});

describe("assinatura do atendente", () => {
  it("assina com o primeiro nome e separa de volta", () => {
    const t = assinar("Thalia Souza", "Oi, tudo bem?");
    expect(t).toBe("*Thalia:*\nOi, tudo bem?");
    expect(tiraAssinatura(t)).toEqual({ autor: "Thalia", texto: "Oi, tudo bem?" });
    expect(tiraAssinatura("sem assinatura")).toEqual({ autor: "", texto: "sem assinatura" });
  });
});
