import { describe, expect, it } from "vitest";
import {
  aprendeNumeros,
  assinar,
  chaveTelefone,
  envioLiberado,
  midiaDaMensagem,
  mimeSeguro,
  numeroDoJid,
  parseContatos,
  parseConversas,
  parseEnvio,
  parseMensagens,
  parseTransferencia,
  textoDaMensagem,
  tipoDeEnvio,
  situacaoAtendimento,
  tiraAssinatura,
} from "@/lib/whatsapp/parse";

describe("mídia", () => {
  it("reconhece foto, áudio e documento", () => {
    expect(midiaDaMensagem({ imageMessage: { mimetype: "image/jpeg", caption: "rg" } })).toMatchObject({ tipo: "imagem", legenda: "rg" });
    expect(midiaDaMensagem({ audioMessage: { mimetype: "audio/ogg; codecs=opus", seconds: 12 } })).toMatchObject({ tipo: "audio", segundos: 12 });
    expect(midiaDaMensagem({ documentWithCaptionMessage: { message: { documentMessage: { mimetype: "application/pdf", fileName: "rg.pdf" } } } })).toMatchObject({ tipo: "documento", nome: "rg.pdf" });
    expect(midiaDaMensagem({ conversation: "oi" })).toBeNull();
  });
  it("escolhe como enviar e só mostra tipos seguros", () => {
    expect(tipoDeEnvio("image/png")).toBe("image");
    expect(tipoDeEnvio("audio/webm;codecs=opus")).toBe("audio");
    expect(tipoDeEnvio("application/pdf")).toBe("document");
    expect(mimeSeguro("text/html")).toBe("application/octet-stream");
    expect(mimeSeguro("image/svg+xml")).toBe("application/octet-stream");
    expect(mimeSeguro("audio/ogg; codecs=opus")).toBe("audio/ogg");
  });
  it("assinatura sem texto (foto sem legenda)", () => {
    expect(assinar("Thalia", "")).toBe("*Thalia:*");
    expect(tiraAssinatura("*Thalia:*")).toEqual({ autor: "Thalia", texto: "" });
  });
});

describe("transferência", () => {
  const E = ["novo", "aguardando_thalia", "documentos"];
  it("para a Thalia basta o número; para a Aurora precisa de orientação ou etapa", () => {
    expect(parseTransferencia({ numero: "5547999998888", para: "thalia" }, E)).toMatchObject({ para: "thalia" });
    expect(parseTransferencia({ numero: "5547999998888", para: "aurora" }, E)).toBeNull();
    expect(parseTransferencia({ numero: "5547999998888", para: "aurora", etapa: "documentos" }, E)).toMatchObject({ etapa: "documentos" });
    expect(parseTransferencia({ numero: "5547999998888", para: "outro", orientacao: "x" }, E)).toBeNull();
  });
});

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

describe("nomes e número escondido", () => {
  it("usa o nome da agenda e ignora 'nome' que é só o identificador", () => {
    const ag = parseContatos([{ remoteJid: "242296939372682@lid", pushName: "Silvana" }]);
    const [c] = parseConversas([{ remoteJid: "242296939372682@lid", pushName: "242296939372682" }], ag);
    expect(c.nome).toBe("Silvana");
    expect(c.numero).toBe("");
  });
  it("lê a assinatura da Aurora e da Netsapp sem dois-pontos", () => {
    expect(tiraAssinatura("*Aurora*\nOi, Maria")).toEqual({ autor: "Aurora", texto: "Oi, Maria" });
    expect(tiraAssinatura("Oi *tudo* bem")).toEqual({ autor: "", texto: "Oi *tudo* bem" });
  });
});

describe("número escondido (@lid) aprendido das mensagens", () => {
  it("guarda o número de key.remoteJidAlt e o nome do lead, e tira mensagens repetidas", () => {
    const numeros = new Map<string, string>(), nomes = new Map<string, string>();
    aprendeNumeros(
      [
        { remoteJid: "955@lid", lastMessage: { key: { id: "a", fromMe: true, remoteJid: "955@lid", remoteJidAlt: "554799436907@s.whatsapp.net" }, pushName: "Você" } },
        { key: { id: "b", fromMe: false, remoteJid: "777@lid" }, pushName: "Liliam" },
      ],
      numeros,
      nomes,
    );
    expect(numeros.get("955@lid")).toBe("554799436907");
    expect(nomes.get("777@lid")).toBe("Liliam");
    expect(nomes.has("955@lid")).toBe(false);
    const r = parseMensagens({ messages: { records: [{ key: { id: "x" }, message: { conversation: "1" }, messageTimestamp: 1 }, { key: { id: "x" }, message: { conversation: "1" }, messageTimestamp: 1 }] } });
    expect(r).toHaveLength(1);
  });
});

describe("atendimento finalizado (como o ticket da Netsapp)", () => {
  const agora = new Date("2026-11-30T15:00:00Z").getTime();
  const fim = { finalizadoEm: new Date("2026-11-30T12:00:00Z"), finalizadoPor: "Thalia", reabertoEm: null };
  it("finalizada continua assim até o lead mandar mensagem nova", () => {
    expect(situacaoAtendimento({ em: "2026-11-30T11:00:00Z", deMim: false }, fim, agora)).toMatchObject({ finalizada: true, por: "Thalia" });
    expect(situacaoAtendimento({ em: "2026-11-30T13:00:00Z", deMim: true }, fim, agora).finalizada).toBe(true);
    expect(situacaoAtendimento({ em: "2026-11-30T13:00:00Z", deMim: false }, fim, agora).finalizada).toBe(false);
  });
  it("parada há mais de 7 dias conta como finalizada, salvo se reaberta", () => {
    expect(situacaoAtendimento({ em: "2026-11-10T10:00:00Z", deMim: false }, undefined, agora)).toMatchObject({ finalizada: true, automatica: true });
    expect(situacaoAtendimento({ em: "2026-11-29T10:00:00Z", deMim: false }, undefined, agora).finalizada).toBe(false);
    expect(situacaoAtendimento({ em: "2026-11-10T10:00:00Z", deMim: false }, { finalizadoEm: null, finalizadoPor: null, reabertoEm: new Date("2026-11-30T10:00:00Z") }, agora).finalizada).toBe(false);
  });
});
