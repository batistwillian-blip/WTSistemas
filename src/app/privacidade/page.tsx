import { Plus_Jakarta_Sans } from "next/font/google";

// Página pública (sem login): política de privacidade da Central de vendas, exigida pela Meta para o app
// que lê e responde o Direct do Instagram e as mensagens do WhatsApp. Visual da marca Aura (mesmas cores da Central).
const fonte = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "600", "700", "800"], display: "swap" });

export const metadata = { title: "Política de privacidade · Aura Educação", robots: { index: true, follow: false } };

const ATUALIZADA = "4 de dezembro de 2026";
const COR = { fundo: "#0D0820", cartao: "#16102E", linha: "rgba(163,123,255,.16)", texto: "#F3EEFF", suave: "#B3A9D6", violeta: "#6411E8", lilas: "#A37BFF" };

export default function Privacidade() {
  return (
    <div className={fonte.className} style={{ minHeight: "100vh", background: COR.fundo, color: COR.texto, padding: "32px 16px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 18 }}>
        <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <svg aria-hidden="true" width="44" height="44" viewBox="0 0 64 64" style={{ flex: "none" }}>
            <defs>
              <linearGradient id="auraG" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#8B3BFF" />
                <stop offset="1" stopColor="#5410D8" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="19" fill="url(#auraG)" />
            <circle cx="48.5" cy="15.5" r="7" fill="#D9C4FF" opacity=".75" />
            <path fill="#fff" d="M29.6 47.6c-6.6 0-11.3-5.3-11.3-12.4 0-7.2 4.8-12.6 11.6-12.6 3.2 0 5.6 1.3 7.1 3.3v-2.8h6.3V47h-6.3v-2.8c-1.5 2.1-4 3.4-7.4 3.4Zm1.3-5.8c3.6 0 6.1-2.8 6.1-6.6s-2.5-6.6-6.1-6.6c-3.6 0-6.1 2.8-6.1 6.6s2.5 6.6 6.1 6.6Z" />
          </svg>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-.02em", lineHeight: 1.1 }}>aura</div>
            <small style={{ color: COR.suave, fontSize: 12.5 }}>hub educacional · Balneário Camboriú/SC</small>
          </div>
        </header>
        <article style={{ display: "grid", gap: 14, lineHeight: 1.6, fontSize: 14.5, background: COR.cartao, border: `1px solid ${COR.linha}`, borderRadius: 18, padding: "26px 24px" }}>
          <h1 style={{ margin: 0, fontSize: 23 }}>Política de privacidade</h1>
          <p style={{ margin: 0, color: COR.suave }}>Atendimento da Aura · atualizada em {ATUALIZADA}</p>
          <p>
            Esta política explica como a <b>Aura Educação e Consultoria LTDA</b> (&quot;Aura&quot;), polo de ensino em
            Balneário Camboriú/SC, trata os dados de quem conversa com a gente pelo WhatsApp comercial e pelo Direct do
            Instagram <b>@polo.unifaelbalneariocamboriu</b>. Seguimos a Lei Geral de Proteção de Dados (Lei 13.709/2018).
          </p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>1. Quais dados usamos</h2>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>Nome, nome de usuário do Instagram e número de WhatsApp de quem fala com a gente.</li>
            <li>O conteúdo das mensagens, fotos, áudios e documentos enviados na conversa.</li>
            <li>O que a pessoa nos conta sobre o curso de interesse, a cidade e a etapa do atendimento.</li>
          </ul>
          <p style={{ margin: 0 }}>Não compramos listas de contatos e só lemos as conversas que a própria pessoa iniciou ou respondeu.</p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>2. Para que usamos</h2>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>Responder dúvidas sobre cursos, valores e matrícula.</li>
            <li>Acompanhar o atendimento até a matrícula, sem que a pessoa precise repetir informações.</li>
            <li>Organizar o trabalho da nossa equipe comercial.</li>
          </ul>
          <p style={{ margin: 0 }}>Não usamos as mensagens para publicidade de terceiros e não vendemos dados.</p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>3. Atendimento com inteligência artificial</h2>
          <p style={{ margin: 0 }}>
            Parte do primeiro atendimento é feita pela Aurora, nossa assistente virtual. Para responder, o texto da
            conversa é processado por um serviço de inteligência artificial contratado, só para gerar a resposta. A
            qualquer momento a pessoa pode pedir para falar com alguém da equipe.
          </p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>4. Com quem os dados são compartilhados</h2>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>Meta (WhatsApp e Instagram), por onde as mensagens chegam e são respondidas.</li>
            <li>Fornecedores que hospedam nosso sistema e o serviço de inteligência artificial, apenas para operar o atendimento.</li>
            <li>A instituição de ensino escolhida pela pessoa, somente quando ela decide se matricular.</li>
          </ul>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>5. Por quanto tempo guardamos</h2>
          <p style={{ margin: 0 }}>
            Guardamos as conversas enquanto houver atendimento ou matrícula em andamento e pelo tempo exigido por lei.
            Depois disso, os dados são apagados ou tornados anônimos.
          </p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>6. Segurança</h2>
          <p style={{ margin: 0 }}>
            O acesso ao sistema é feito só pela nossa equipe, com usuário e senha individuais, conexão segura (HTTPS) e
            registro de quem fez cada alteração.
          </p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>7. Seus direitos e como pedir a exclusão dos dados</h2>
          <p style={{ margin: 0 }}>
            Você pode pedir a qualquer momento para ver, corrigir ou apagar seus dados, ou para deixar de receber
            mensagens. Basta enviar o pedido pelo WhatsApp comercial <b>(47) 3514-8552</b> ou pelo Direct do Instagram{" "}
            <b>@polo.unifaelbalneariocamboriu</b>, escrevendo &quot;quero excluir meus dados&quot;. Atendemos o pedido em até
            15 dias e confirmamos pela mesma conversa.
          </p>

          <h2 style={{ margin: "8px 0 0", fontSize: 17 }}>8. Contato</h2>
          <p style={{ margin: 0 }}>
            Aura Educação e Consultoria LTDA · Balneário Camboriú/SC · WhatsApp (47) 3514-8552 · Instagram
            @polo.unifaelbalneariocamboriu.
          </p>
        </article>
        <p style={{ margin: 0, textAlign: "center", color: COR.suave, fontSize: 12.5 }}>© Aura Educação e Consultoria LTDA</p>
      </div>
    </div>
  );
}
