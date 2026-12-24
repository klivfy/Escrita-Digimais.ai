import { useEffect, useRef, useState } from 'react';
import { suggestWriting } from '../../application/ai-writing';
import type { WritingModel, WritingSuggestion } from '../../application/ai-writing';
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
  onAnnounce: (message: string) => void;
}

/**
 * Sugestão de redação da IA, lado a lado com o texto do motor. Só consulta o modelo no clique, só troca a prévia por
 * ação do analista, e mostra cada trecho que ficou com a redação do motor e por quê. Nada é guardado.
 */
export function AiSuggestion({ model, input, current, profile, now, edited, onApply, onAnnounce }: Props) {
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<WritingSuggestion | null>(null);
  const [message, setMessage] = useState('');
  const pending = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (suggestion) headingRef.current?.focus();
  }, [suggestion]);

  const ask = async (): Promise<void> => {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage('');
    setSuggestion(null);
    onAnnounce('Pedindo uma sugestão de redação à IA.');
    const outcome = await suggestWriting({ model, input, profile, current, now: now?.(), signal: controller.signal });
    if (pending.current !== controller) return;
    pending.current = null;
    setBusy(false);
    if (controller.signal.aborted) return;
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
            <button type="button" className="primary" onClick={() => onApply(suggestion.result)} disabled={edited}>Usar a sugestão</button>
            <button type="button" onClick={discard}>Manter o texto atual</button>
          </div>
        </section>
      )}
    </div>
  );
}
