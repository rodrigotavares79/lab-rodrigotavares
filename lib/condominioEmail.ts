// Escapa texto vindo do usuário (títulos, justificativas, mensagens) antes de
// entrar no HTML do e-mail.
export function escaparHtml(texto: string): string {
  return String(texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const URL_LAB = "https://lab.rodrigotavares.com.br";

// Moldura padrão dos e-mails do condomínio.
export function layoutEmail(titulo: string, corpoHtml: string): string {
  return `
    <div style="background:#fafaf9;padding:24px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:560px;margin:0 auto;border:1px solid #e4e2dd;border-radius:6px;overflow:hidden;">
        <div style="background:#2b3a4a;color:#ffffff;padding:18px 24px;">
          <div style="font-weight:700;font-size:16px;">Gestão de Condomínio</div>
        </div>
        <div style="background:#ffffff;padding:24px;">
          <h2 style="font-size:17px;margin:0 0 12px;color:#1a1a18;">${escaparHtml(titulo)}</h2>
          ${corpoHtml}
        </div>
        <div style="background:#fafaf9;padding:14px 24px;font-size:11px;color:#6b6b66;border-top:1px solid #e4e2dd;">
          Este é um e-mail automático do sistema de Gestão de Condomínio — não responda a esta mensagem.
        </div>
      </div>
    </div>
  `;
}

function ehEnderecoDeTeste(email: string): boolean {
  const dominio = email.split("@")[1]?.toLowerCase() ?? "";
  return (
    /(^|\.)example\.(com|org|net)$/.test(dominio) ||
    /\.(test|invalid|example|localhost)$/.test(dominio)
  );
}

// Envia pelo Resend. Sem RESEND_API_KEY, não envia (o sistema segue
// funcionando sem e-mail). Devolve true se o Resend aceitou o envio.
export async function enviarEmail(para: string[], assunto: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  // Domínios reservados para teste (example.com, .test, .invalid...) não
  // recebem e-mail de verdade: enviar para eles só gera devolução e
  // prejudica a reputação do remetente no Resend.
  const destinatarios = para.filter((e) => !!e && !ehEnderecoDeTeste(e));
  if (!apiKey || destinatarios.length === 0) return false;
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Gestão de Condomínio <condominio@rodrigotavares.com.br>",
      to: destinatarios,
      subject: assunto,
      html,
    }),
  });
  if (!resp.ok) {
    console.error("Resend recusou o e-mail:", resp.status, await resp.text().catch(() => ""));
  }
  return resp.ok;
}

// E-mail de aviso de prazo do conselheiro-admin — reaproveita o Resend já
// usado em Gestão de Riscos (app/api/cadastro-risco/route.ts). Se a chave
// não estiver configurada, falha em silêncio: o aviso em tela continua
// funcionando mesmo sem e-mail.
export async function enviarAvisoPrazoConselheiroAdmin(
  email: string,
  nome: string,
  diasUteisRestantes: number,
  prazoAte: Date
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !email) return;

  const prazoFormatado = prazoAte.toLocaleDateString("pt-BR");
  const plural = diasUteisRestantes === 1 ? "dia útil" : "dias úteis";

  const html = `
    <div style="background:#fafaf9;padding:24px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:560px;margin:0 auto;border:1px solid #e4e2dd;border-radius:6px;overflow:hidden;">
        <div style="background:#2b3a4a;color:#ffffff;padding:18px 24px;">
          <div style="font-weight:700;font-size:16px;">Gestão de Condomínio</div>
        </div>
        <div style="background:#ffffff;padding:24px;">
          <h2 style="font-size:17px;margin:0 0 12px;color:#1a1a18;">Seu prazo de conselheiro-admin está acabando</h2>
          <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">
            Olá, ${escaparHtml(nome)}. Faltam <strong>${diasUteisRestantes} ${plural}</strong> para o seu prazo
            de conselheiro-admin vencer (${prazoFormatado}).
          </p>
          <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0;">
            Se ainda não cadastrou o novo síndico, você mesmo pode renovar o
            prazo em Manutenção de Condôminos, ou pedir para o síndico atual
            renovar por você.
          </p>
        </div>
        <div style="background:#fafaf9;padding:14px 24px;font-size:11px;color:#6b6b66;border-top:1px solid #e4e2dd;">
          Este é um e-mail automático do sistema de Gestão de Condomínio — não responda a esta mensagem.
        </div>
      </div>
    </div>
  `;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Gestão de Condomínio <condominio@rodrigotavares.com.br>",
      to: [email],
      subject: `Seu prazo de conselheiro-admin vence em ${diasUteisRestantes} ${plural}`,
      html,
    }),
  });
}

// E-mail ao condômino que abriu o chamado, avisando que o status mudou —
// mesma regra de falha silenciosa se RESEND_API_KEY não estiver configurada.
export async function enviarAvisoMudancaStatusChamado(
  email: string,
  nome: string,
  chamadoId: number,
  titulo: string,
  statusNovo: string,
  justificativa: string | null
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !email) return;

  const primeiroNome = escaparHtml(nome.split(" ")[0] || nome);
  const urlChamado = `https://lab.rodrigotavares.com.br/condominio/chamados/${chamadoId}`;

  const html = `
    <div style="background:#fafaf9;padding:24px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:560px;margin:0 auto;border:1px solid #e4e2dd;border-radius:6px;overflow:hidden;">
        <div style="background:#2b3a4a;color:#ffffff;padding:18px 24px;">
          <div style="font-weight:700;font-size:16px;">Gestão de Condomínio</div>
        </div>
        <div style="background:#ffffff;padding:24px;">
          <h2 style="font-size:17px;margin:0 0 12px;color:#1a1a18;">Seu chamado foi atualizado</h2>
          <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">
            Olá, ${primeiroNome}. O chamado <strong>#${chamadoId} — ${escaparHtml(titulo)}</strong> agora está
            com o status <strong>${escaparHtml(statusNovo)}</strong>.
          </p>
          ${justificativa ? `
          <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">
            <em>"${escaparHtml(justificativa)}"</em>
          </p>` : ""}
          <p style="font-size:14px;line-height:1.6;margin:0;">
            <a href="${urlChamado}" style="color:#2b3a4a;">Ver o chamado completo</a>
          </p>
        </div>
        <div style="background:#fafaf9;padding:14px 24px;font-size:11px;color:#6b6b66;border-top:1px solid #e4e2dd;">
          Este é um e-mail automático do sistema de Gestão de Condomínio — não responda a esta mensagem.
        </div>
      </div>
    </div>
  `;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Gestão de Condomínio <condominio@rodrigotavares.com.br>",
      to: [email],
      subject: `Chamado #${chamadoId} atualizado: ${statusNovo}`,
      html,
    }),
  });
}

// Confirmação de reserva de área comum para quem reservou.
export async function enviarConfirmacaoReserva(
  email: string,
  nome: string,
  r: { area: string; data: string; periodo: string; preparo: string | null; unidade: string; valorTaxa: number; cancelamentoAte: string }
): Promise<boolean> {
  const taxa = r.valorTaxa > 0
    ? `<p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">Taxa de uso: <strong>${r.valorTaxa.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>, cobrada no boleto do condomínio.</p>`
    : "";
  const html = layoutEmail(
    `Reserva confirmada: ${r.area} em ${r.data}`,
    `
      <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">Olá, ${escaparHtml(nome)}. Sua reserva está confirmada:</p>
      <ul style="padding-left:18px;font-size:14px;line-height:1.6;margin:0 0 12px;color:#1a1a18;">
        <li><strong>${escaparHtml(r.area)}</strong> — ${escaparHtml(r.data)}, ${escaparHtml(r.periodo.toLowerCase())}</li>
        ${r.preparo ? `<li>Preparação no dia anterior: ${escaparHtml(r.preparo)}</li>` : ""}
        <li>Unidade: ${escaparHtml(r.unidade)}</li>
      </ul>
      ${taxa}
      <p style="font-size:14px;line-height:1.6;color:#1a1a18;margin:0 0 12px;">
        Cancelamento sem cobrança até <strong>${escaparHtml(r.cancelamentoAte)}</strong>.
      </p>
      <p style="font-size:14px;line-height:1.6;margin:0;"><a href="${URL_LAB}/condominio/reservas" style="color:#2b3a4a;">Ver minhas reservas</a></p>
    `
  );
  return enviarEmail([email], `Reserva confirmada: ${r.area} em ${r.data}`, html);
}

// Envia o mesmo e-mail para várias pessoas, uma mensagem para cada (ninguém
// vê o endereço dos outros), pela API de lote do Resend (até 100 por
// chamada). Devolve quantas mensagens o Resend aceitou.
export async function enviarEmailsIndividuais(para: string[], assunto: string, html: string): Promise<number> {
  const apiKey = process.env.RESEND_API_KEY;
  const destinatarios = Array.from(new Set(para.filter((e) => !!e && !ehEnderecoDeTeste(e))));
  if (!apiKey || destinatarios.length === 0) return 0;
  let aceitos = 0;
  for (let i = 0; i < destinatarios.length; i += 100) {
    const lote = destinatarios.slice(i, i + 100).map((to) => ({
      from: "Gestão de Condomínio <condominio@rodrigotavares.com.br>",
      to: [to],
      subject: assunto,
      html,
    }));
    const resp = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(lote),
    });
    if (resp.ok) aceitos += lote.length;
    else console.error("Resend recusou o lote de e-mails:", resp.status, await resp.text().catch(() => ""));
  }
  return aceitos;
}

// Aviso do quadro enviado por e-mail aos moradores.
export function htmlDoAviso(a: { titulo: string; corpo: string; categoria: string; assinatura: string }): string {
  return layoutEmail(
    a.titulo,
    `
      <p style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b6b66;margin:0 0 10px;">${escaparHtml(a.categoria)} · ${escaparHtml(a.assinatura)}</p>
      <div style="font-size:14px;line-height:1.6;color:#1a1a18;white-space:pre-line;margin:0 0 16px;">${escaparHtml(a.corpo)}</div>
      <p style="font-size:14px;line-height:1.6;margin:0;"><a href="${URL_LAB}/condominio/avisos" style="color:#2b3a4a;">Ver no quadro de avisos</a></p>
    `
  );
}
