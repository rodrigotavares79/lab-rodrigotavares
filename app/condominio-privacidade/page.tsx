import Footer from "@/components/Footer";

export const metadata = { title: "Política de Privacidade — Gestão de Condomínio" };

// Texto público. Ao mudar o que o sistema coleta ou quem vê o quê, atualize
// esta página e a data de "Última atualização".

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="dash-panel">
      <div className="dash-panel-header">{titulo}</div>
      <div className="dash-panel-body">{children}</div>
    </div>
  );
}

const lista = { margin: 0, paddingLeft: "1.25rem" } as const;
const par = { margin: 0, marginBottom: "0.75rem" } as const;

export default function PoliticaDePrivacidade() {
  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <h1>Política de Privacidade</h1>
          <p className="lede">
            Como os dados dos moradores são tratados no sistema de gestão do condomínio
            (chamados, reservas, avisos e documentos), conforme a Lei Geral de Proteção de
            Dados (Lei 13.709/2018 — LGPD).
          </p>
          <p className="field-helper" style={{ marginTop: "-0.5rem" }}>Última atualização: 01/12/2026.</p>

          <div className="dashboard" style={{ marginTop: "1.5rem" }}>
            <Secao titulo="Quem é responsável pelos dados">
              <p style={par}>
                <strong>Controlador:</strong> o condomínio em que você mora, representado pelo
                síndico. É ele quem decide quais dados são usados e para quê, e quem atende os
                seus pedidos sobre os seus dados.
              </p>
              <p style={par}>
                <strong>Operador:</strong> Rodrigo Tavares, que fornece e mantém esta plataforma
                para os condomínios. Trata os dados só para fazer o sistema funcionar, conforme as
                instruções de cada condomínio.
              </p>
              <p style={{ margin: 0 }}>
                Dúvidas ou pedidos: fale com o síndico do seu condomínio ou escreva para{" "}
                <a href="mailto:condominio@rodrigotavares.com.br">condominio@rodrigotavares.com.br</a>,
                que encaminhamos ao condomínio.
              </p>
            </Secao>

            <Secao titulo="Para que usamos os dados">
              <ul style={lista}>
                <li>Abrir, acompanhar e resolver chamados de manutenção e assistência.</li>
                <li>Reservar áreas comuns, evitar conflito de datas e lançar a taxa de uso no boleto da unidade.</li>
                <li>Publicar avisos da administração e, quando o síndico escolher, enviá-los por e-mail.</li>
                <li>Disponibilizar documentos do condomínio (regimento, normas, contratos, atas, prestação de contas).</li>
                <li>Avisar por e-mail sobre andamento de chamados, confirmação de reservas e prazos vencidos.</li>
                <li>Controlar quem pode entrar no sistema e o que cada perfil pode ver.</li>
              </ul>
              <p className="field-helper" style={{ marginBottom: 0 }}>
                Os dados não são vendidos, não são usados para publicidade e não são compartilhados
                com outros condomínios.
              </p>
            </Secao>

            <Secao titulo="Quais dados tratamos">
              <ul style={lista}>
                <li><strong>Cadastro:</strong> nome, e-mail, unidade (torre e apartamento) e perfil no condomínio.</li>
                <li><strong>Chamados:</strong> título, descrição, local, mensagens, fotos ou PDFs anexados e o histórico de andamento.</li>
                <li><strong>Reservas:</strong> área, data, período, observação, valor e situação da taxa, aceite do regulamento e eventual cancelamento com motivo.</li>
                <li><strong>Avisos:</strong> registro de que você leu cada aviso.</li>
                <li><strong>Documentos:</strong> quem enviou e quando (só a administração envia).</li>
                <li><strong>Acesso:</strong> dados técnicos de login (data, horário, navegador e endereço IP), registrados pelo serviço de autenticação para segurança.</li>
              </ul>
              <p className="field-helper" style={{ marginBottom: 0 }}>
                O sistema não pede CPF, telefone, dados bancários nem dados sensíveis (saúde,
                religião, origem racial etc.). Evite incluí-los em textos e fotos dos chamados.
              </p>
            </Secao>

            <Secao titulo="Base legal">
              <p style={{ margin: 0 }}>
                Os dados são tratados para a administração do condomínio cumprir suas atribuições
                previstas em lei, na convenção e no regimento interno (LGPD, art. 7º, II e V), e
                no legítimo interesse do condomínio em organizar a manutenção, o uso das áreas
                comuns e a comunicação com os moradores (art. 7º, IX).
              </p>
            </Secao>

            <Secao titulo="Quem vê o quê">
              <ul style={lista}>
                <li><strong>Síndico:</strong> vê e gerencia chamados, reservas, avisos, documentos e o cadastro de moradores do condomínio.</li>
                <li><strong>Conselheiros:</strong> veem as mesmas informações da administração, sem alterar; podem escrever mensagens e notas internas.</li>
                <li><strong>Moradores:</strong> veem os próprios chamados e os marcados como “visíveis a todos” (sem as fotos enviadas por outros moradores), as datas ocupadas das áreas comuns (sem dizer qual unidade reservou), as próprias reservas, os avisos e os documentos liberados a todos.</li>
                <li><strong>Documentos “só administração”</strong> (ex.: contratos) ficam visíveis apenas ao síndico e aos conselheiros.</li>
                <li>Cada condomínio só enxerga os próprios dados. O operador da plataforma tem acesso técnico para manutenção e suporte e só o usa quando necessário.</li>
              </ul>
            </Secao>

            <Secao titulo="Prestadores de serviço e onde os dados ficam">
              <p style={par}>
                Usamos fornecedores de infraestrutura, que tratam os dados apenas para o sistema
                funcionar:
              </p>
              <ul style={lista}>
                <li><strong>Neon</strong> — banco de dados, hospedado em São Paulo (Brasil).</li>
                <li><strong>Vercel</strong> — hospedagem do site e armazenamento privado de anexos e documentos.</li>
                <li><strong>Clerk</strong> — login e identificação dos usuários.</li>
                <li><strong>Resend</strong> — envio dos e-mails automáticos.</li>
              </ul>
              <p className="field-helper" style={{ marginBottom: 0 }}>
                Vercel, Clerk e Resend podem processar dados fora do Brasil (por exemplo, nos
                Estados Unidos), com cláusulas contratuais de proteção de dados desses
                fornecedores (LGPD, art. 33).
              </p>
            </Secao>

            <Secao titulo="Por quanto tempo guardamos">
              <ul style={lista}>
                <li>O cadastro fica ativo enquanto você estiver vinculado ao condomínio. Ao sair, o síndico remove o vínculo e você perde o acesso na hora.</li>
                <li>Chamados, reservas, avisos e documentos formam o histórico administrativo do condomínio (por exemplo, para comprovar um reparo ou uma cobrança) e são mantidos enquanto o condomínio usar o sistema, com o nome de quem registrou. Não existe exclusão automática.</li>
                <li>Se o condomínio deixar de usar a plataforma, os dados são exportados para ele e excluídos conforme o pedido dele.</li>
              </ul>
            </Secao>

            <Secao titulo="Como protegemos">
              <ul style={lista}>
                <li>Não existe cadastro público: só entra quem o síndico cadastrou.</li>
                <li>Cada tela e cada arquivo conferem, a cada acesso, o condomínio e o perfil de quem pede.</li>
                <li>Fotos, PDFs e documentos ficam em armazenamento privado — não abrem por link direto.</li>
                <li>Toda a comunicação usa HTTPS; e-mails em massa são enviados individualmente, sem expor o endereço dos outros moradores.</li>
                <li>Não usamos ferramentas de publicidade nem de rastreamento. Os cookies servem só para manter o login e lembrar o condomínio escolhido.</li>
              </ul>
            </Secao>

            <Secao titulo="Seus direitos">
              <p style={{ margin: 0, marginBottom: "0.5rem" }}>Você pode pedir ao síndico, a qualquer momento:</p>
              <ul style={lista}>
                <li>Confirmação de que tratamos seus dados e acesso a eles.</li>
                <li>Correção de dados incompletos ou desatualizados.</li>
                <li>Anonimização ou exclusão de dados desnecessários, salvo os que o condomínio precise guardar por obrigação legal ou para defender seus direitos.</li>
                <li>Cópia dos seus dados em formato legível.</li>
                <li>Informação sobre com quem os dados são compartilhados.</li>
              </ul>
              <p className="field-helper" style={{ marginBottom: 0 }}>
                Você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).
              </p>
            </Secao>

            <Secao titulo="Incidentes">
              <p style={{ margin: 0 }}>
                Se houver um incidente de segurança que possa trazer risco ou dano relevante aos
                moradores, o condomínio e os afetados serão avisados, e a ANPD comunicada quando
                a lei exigir.
              </p>
            </Secao>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
