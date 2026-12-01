"use client";

import { useState, useEffect, FormEvent } from "react";
import Link from "next/link";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import { descreverPrazo, PRAZOS_PADRAO, type ConfigPrazos, type Urgencia } from "@/lib/condominioRegras";

type Categoria = { id: number; nome: string };

export default function NovoChamado() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [prazos, setPrazos] = useState<ConfigPrazos>(PRAZOS_PADRAO);
  const [minhaUnidade, setMinhaUnidade] = useState<{ id: number; rotulo: string } | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [categoriaId, setCategoriaId] = useState("");
  const [urgencia, setUrgencia] = useState<Urgencia>("Normal");
  const [areaComum, setAreaComum] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [abertoId, setAbertoId] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoAnexos, setAvisoAnexos] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/condominio-config")
      .then((r) => r.json())
      .then((d) => {
        setCategorias((d.categorias || []).filter((c: { ativo?: boolean }) => c.ativo !== false));
        if (d.condominio) setPrazos(d.condominio);
        setMinhaUnidade(d.minhaUnidade ?? null);
        // Sem unidade vinculada, só dá para abrir chamado de área comum.
        if (!d.minhaUnidade) setAreaComum(true);
      })
      .catch(() => setCategorias([]))
      .finally(() => setCarregando(false));
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setAbertoId(null);
    setAvisoAnexos(null);

    if (!categoriaId) {
      setErro("Escolha a categoria.");
      return;
    }

    const form = e.currentTarget;
    const formData = new FormData(form);
    const arquivos = formData.getAll("anexos").filter((a): a is File => a instanceof File && a.size > 0);

    setEnviando(true);
    try {
      const res = await fetch("/api/chamados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: formData.get("titulo"),
          descricao: formData.get("descricao"),
          categoriaId: Number(categoriaId),
          urgencia,
          areaComum,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Não foi possível abrir o chamado.");

      if (arquivos.length > 0) {
        const falhas = (
          await Promise.all(
            arquivos.map(async (arquivo) => {
              const anexoForm = new FormData();
              anexoForm.append("arquivo", arquivo);
              const r = await fetch(`/api/chamados/${body.id}/anexos`, { method: "POST", body: anexoForm });
              return r.ok ? null : arquivo.name;
            })
          )
        ).filter((nome): nome is string => nome !== null);
        if (falhas.length > 0) {
          setAvisoAnexos(`Chamado aberto, mas não foi possível anexar: ${falhas.join(", ")}.`);
        }
      }

      setAbertoId(body.id);
      form.reset();
      setCategoriaId("");
      setUrgencia("Normal");
      setAreaComum(!minhaUnidade);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao abrir o chamado.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <h1>Abrir Chamado</h1>
          <p className="lede">Conte o que aconteceu. O síndico é avisado e acompanha até resolver.</p>

          <form className="risk-form" onSubmit={handleSubmit}>
            <fieldset className="form-section">
              <legend>O que aconteceu</legend>
              <div className="form-grid">
                <div className="form-field form-field-wide">
                  <label htmlFor="titulo">Resumo</label>
                  <input id="titulo" name="titulo" type="text" required maxLength={120}
                    placeholder="Ex.: Vazamento no teto da garagem" />
                </div>
                <div className="form-field form-field-wide">
                  <label htmlFor="descricao">Detalhes (opcional)</label>
                  <textarea id="descricao" name="descricao" rows={4}
                    placeholder="Local exato, desde quando, o que já foi tentado..." />
                </div>
                <div className="form-field form-field-wide">
                  <label htmlFor="anexos">Fotos ou PDF (opcional)</label>
                  <input id="anexos" name="anexos" type="file" multiple
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" />
                  <p className="field-helper">Até 8 MB por arquivo.</p>
                </div>
              </div>
            </fieldset>

            <fieldset className="form-section">
              <legend>Categoria</legend>
              {carregando ? (
                <p className="field-helper">Carregando...</p>
              ) : categorias.length === 0 ? (
                <p className="field-helper">Nenhuma categoria ativa. Peça ao síndico para cadastrar em Configurações.</p>
              ) : (
                <div className={cs.chips} role="radiogroup" aria-label="Categoria do chamado">
                  {categorias.map((c) => (
                    <button key={c.id} type="button" role="radio" aria-checked={categoriaId === String(c.id)}
                      className={`${cs.chip} ${categoriaId === String(c.id) ? cs.chipAtivo : ""}`}
                      onClick={() => setCategoriaId(String(c.id))}>
                      {c.nome}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>

            <fieldset className="form-section">
              <legend>Urgência</legend>
              <div className="form-grid">
                <label className="form-field" style={{ flexDirection: "row", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400 }}>
                  <input type="radio" name="urgencia" checked={urgencia === "Normal"} onChange={() => setUrgencia("Normal")} style={{ marginTop: "0.2rem" }} />
                  <span>
                    <strong>Normal</strong>
                    <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                      Atendimento em até {descreverPrazo("Normal", prazos)}.
                    </span>
                  </span>
                </label>
                <label className="form-field" style={{ flexDirection: "row", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400 }}>
                  <input type="radio" name="urgencia" checked={urgencia === "Urgente"} onChange={() => setUrgencia("Urgente")} style={{ marginTop: "0.2rem" }} />
                  <span>
                    <strong>Urgente</strong>
                    <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                      Risco à segurança, vazamento forte, falta de água, luz ou elevador. Atendimento em até {descreverPrazo("Urgente", prazos)}.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

            <fieldset className="form-section">
              <legend>Onde</legend>
              <div className="form-grid">
                <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                  <input type="radio" name="local" checked={!areaComum} disabled={!minhaUnidade} onChange={() => setAreaComum(false)} />
                  <span>Na minha unidade{minhaUnidade ? ` (${minhaUnidade.rotulo})` : ""}</span>
                </label>
                <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                  <input type="radio" name="local" checked={areaComum} onChange={() => setAreaComum(true)} />
                  <span>Em área comum (garagem, hall, elevador...)</span>
                </label>
              </div>
              {!carregando && !minhaUnidade && (
                <p className="field-helper">
                  Sua unidade ainda não está vinculada ao seu cadastro. Peça ao síndico para vincular em Condôminos.
                </p>
              )}
            </fieldset>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={enviando || categorias.length === 0}>
                {enviando ? "Enviando..." : "Abrir Chamado"}
              </button>
            </div>

            {abertoId && (
              <div className="success-banner">
                <span className="success-icon">✓</span>
                <span className="success-text">
                  <strong>Chamado #{abertoId} aberto.</strong>
                  <span>
                    Acompanhe em <Link href={`/condominio/chamados/${abertoId}`}>Chamado #{abertoId}</Link>.
                  </span>
                </span>
              </div>
            )}

            {avisoAnexos && (
              <div className="error-banner">
                <span className="success-icon error-icon">!</span>
                <span className="success-text">{avisoAnexos}</span>
              </div>
            )}

            {erro && (
              <div className="error-banner">
                <span className="success-icon error-icon">!</span>
                <span className="success-text">
                  <strong>Não foi possível abrir o chamado.</strong>
                  <span>{erro}</span>
                </span>
              </div>
            )}
          </form>
        </div>
      </section>
      <Footer />
    </>
  );
}
