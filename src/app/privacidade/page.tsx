import { WtLogo } from "@/components/WtLogo";

// Página pública (sem login): política de privacidade da Central de vendas, exigida pela Meta para o app
// que lê e responde o Direct do Instagram e as mensagens do WhatsApp.
export const metadata = { title: "Política de privacidade · Central de vendas Aura", robots: { index: true, follow: false } };

const ATUALIZADA = "4 de dezembro de 2026";

export default function Privacidade() {
  return (
    <div className="wt">
      <div className="wt-login" style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px" }}>
        <WtLogo />
        <article className="wt-card" style={{ display: "grid", gap: 14, lineHeight: 1.6, fontSize: 14.5 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Política de privacidade</h1>
          <p className="wt-sub" style={{ margin: 0 }}>Central de vendas da Aura · atualizada em {ATUALIZADA}</p>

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
        <p className="wt-foot">Sistema por WT Sistemas</p>
      </div>
    </div>
  );
}
