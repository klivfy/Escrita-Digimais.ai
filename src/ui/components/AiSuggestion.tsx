import { useEffect, useRef, useState } from 'react';
import { suggestWriting } from '../../application/ai-writing';
import type { ModelStatus, WritingModel, WritingSuggestion } from '../../application/ai-writing';
import type { GenerationInput, GenerationResult, LanguageProfile } from '../../domain/types';
import { DiffView } from './DiffView';

interface Props {
  model: WritingModel;
  /** Entrada e resultado da geração que está na prévia. */
  input: GenerationInput;
  current: GenerationResult;
  profile: LanguageProfile;
  now?: () => Date;
  /** O analista já mexeu na prévia: aplicar a sugestão apagaria a edição dele. */
  edited: boolean;
  onApply: (result: GenerationResult) => void;
  /** Contadores de uso (sem conteúdo). */
  onEvent: (event: 'asked' | 'suggested' | 'failed' | 'applied') => void;
  onAnnounce: (message: string) => void;
}

/**
 * Sugestão de redação da IA, lado a lado com o texto do motor. Só consulta o modelo no clique, só troca a prévia por
 * ação do analista, e mostra cada trecho que ficou com a redação do motor e por quê. Nada é guardado.
 */
export function AiSuggestion({ model, input, current, profile, now, edited, onApply, onEvent, onAnnounce }: Props) {
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<WritingSuggestion | null>(null);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const pending = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    let alive = true;
    void model.status().then((s) => { if (alive) setStatus(s); });
    return () => { alive = false; };
  }, [model]);
  useEffect(() => {
    if (suggestion) headingRef.current?.focus();
  }, [suggestion]);

  const prepare = async (): Promise<void> => {
    const controller = new AbortController();
    pending.current = controller;
    setProgress(0);
    setMessage('');
    onAnnounce('Preparando a IA. O Edge está baixando o modelo.');
    let done = '';
    try {
      await model.prepare((percent) => { if (pending.current === controller) setProgress(percent); }, controller.signal);
      done = 'IA pronta para uso.';
    } catch {
      done = controller.signal.aborted ? '' : 'Não foi possível preparar a IA. Confira os requisitos com a TI.';
    }
    const next = await model.status();
    if (pending.current !== controller) return;
    pending.current = null;
    setProgress(null);
    setStatus(next);
    setMessage(done);
    if (done) onAnnounce(done);
  };

  const ask = async (): Promise<void> => {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage('');
    setSuggestion(null);
    onEvent('asked');
    onAnnounce('Pedindo uma sugestão de redação à IA.');
    const outcome = await suggestWriting({ model, input, profile, current, now: now?.(), signal: controller.signal });
    if (pending.current !== controller) return;
    pending.current = null;
    setBusy(false);
    if (controller.signal.aborted) return;
    onEvent(outcome.ok ? 'suggested' : 'failed');
    if (outcome.ok) setSuggestion(outcome.suggestion);
    else {
      setMessage(outcome.message);
      onAnnounce(outcome.message);
    }
  };

  const cancel = (): void => {
    pending.current?.abort();
    onAnnounce('Pedido à IA cancelado.');
  };

  const discard = (): void => {
    setSuggestion(null);
    onAnnounce('Sugestão descartada. O texto da prévia continua o mesmo.');
  };

  const kept = suggestion?.fragments.filter((f) => !f.accepted) ?? [];
  if (status === null) return null;
  if (status === 'unavailable') {
    return <p className="subtle">A sugestão de redação com IA não está disponível neste computador. A geração continua normal.</p>;
  }
  if (status === 'needs-download') {
    return (
      <div className="stack">
        <p className="subtle">
          Para sugerir redações, o Edge precisa baixar o modelo de IA uma vez. São alguns GB, em rede sem limite de dados.
          Depois ele roda neste computador, e o seu texto não sai daqui.
        </p>
        <div className="row">
          <button type="button" onClick={() => void prepare()} disabled={progress !== null}>Preparar a IA</button>
          {progress !== null && <button type="button" onClick={cancel}>Parar de esperar</button>}
        </div>
        {progress !== null && <p className="subtle">Baixando o modelo: {progress}%.</p>}
        {message && <p className="subtle">{message}</p>}
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="row">
        <button type="button" onClick={() => void ask()} disabled={busy || edited}>Sugerir redação com IA</button>
        {busy && <button type="button" onClick={cancel}>Cancelar</button>}
      </div>
      {edited && <p className="subtle">Você já editou a prévia. Restaure o modelo para pedir uma sugestão sem perder a sua edição.</p>}
      {busy && <p className="subtle">Aguardando a IA ({model.label}).</p>}
      {message && <p className="subtle">{message}</p>}
      {suggestion && (
        <section className="panel info" aria-labelledby="ai-suggestion-title">
          <h3 id="ai-suggestion-title" ref={headingRef} tabIndex={-1}>Sugestão da IA</h3>
          <p className="subtle">Confira se o sentido é o mesmo. A IA pode errar, e a prévia só muda se você escolher usar a sugestão.</p>
          <DiffView before={current.text} after={suggestion.result.text} />
          {kept.length > 0 && (
            <>
              <p>Trechos que ficaram com a redação da extensão:</p>
              <ul className="list">
                {kept.map((f) => <li key={f.key}>{f.key}: {f.reason}.</li>)}
              </ul>
            </>
          )}
          <div className="row">
            <button type="button" className="primary" onClick={() => { onEvent('applied'); onApply(suggestion.result); }} disabled={edited}>Usar a sugestão</button>
            <button type="button" onClick={discard}>Manter o texto atual</button>
          </div>
        </section>
      )}
    </div>
  );
}
