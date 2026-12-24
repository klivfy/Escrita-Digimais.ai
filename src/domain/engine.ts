import { DEFAULT_PROFILE } from '../config/language-profile';
import { ENGINE_ID, MAX_FIELD_CHARS, MAX_LIST_ITEMS, MAX_TOTAL_CHARS, TEMPLATES_VERSION } from '../config/limits';
import { LABEL_OVERRIDES, resolveTemplates } from '../config/templates';
import { classifyContext } from './classify';
import type { ClassifiedContext } from './classify';
import { normalizeContext, totalChars } from './normalize';
import { buildPlan, isNaturalStyle } from './planner';
import { checkPolicy } from './policy';
import { applyProductNames } from './product-names';
import { expectedAsRequest, pendingAsRequest, pendingFromOther } from './request-voice';
import { dedupeWarnings, scoreQuality, sortWarnings } from './quality';
import { renderPlan } from './renderer';
import { findingsToWarnings, reviewText } from './review';
import { maskContext, scanContext } from './sensitive';
import { evaluateSufficiency, recommendedWarnings } from './sufficiency';
import { actionToTeam, addArticles, dedupeChanges, toRecipientVoice, toTeamVoice } from './voice';
import type { VoiceChange } from './voice';
import type {
  BlockReason,
  ContextField,
  GenerationInput,
  GenerationResult,
  GenerationSettings,
  LanguageProfile,
  SensitiveFinding,
  TicketContext,
  Warning,
} from './types';

export interface EngineOptions {
  /** Relógio injetável para regras baseadas em data. */
  now?: Date;
}

function meta(profile: LanguageProfile): GenerationResult['meta'] {
  return { engine: ENGINE_ID, profileVersion: profile.profileVersion, templatesVersion: TEMPLATES_VERSION };
}

function blocked(
  reason: BlockReason,
  warnings: Warning[],
  profile: LanguageProfile,
  extra: Partial<Pick<GenerationResult, 'missingInformation' | 'missingFields' | 'sensitiveFindings'>> = {},
): GenerationResult {
  const sorted = sortWarnings(dedupeWarnings(warnings));
  return {
    text: '',
    warnings: sorted,
    missingInformation: extra.missingInformation ?? [],
    missingFields: extra.missingFields ?? [],
    quality: scoreQuality(sorted),
    blocked: true,
    blockReason: reason,
    sensitiveFindings: extra.sensitiveFindings ?? [],
    meta: meta(profile),
  };
}

function oversize(context: TicketContext): string | null {
  if (totalChars(context) > MAX_TOTAL_CHARS) return 'O conteúdo total é grande demais.';
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === 'string' && value.length > MAX_FIELD_CHARS) return `O campo "${key}" excede ${MAX_FIELD_CHARS} caracteres.`;
    if (Array.isArray(value)) {
      if (value.length > MAX_LIST_ITEMS) return `O campo "${key}" tem itens demais.`;
      if (value.some((v) => String(v).length > MAX_FIELD_CHARS)) return `Um item de "${key}" excede ${MAX_FIELD_CHARS} caracteres.`;
    }
  }
  return null;
}

/** Escreve pendência e ação esperada como pedido ou espera, só onde o tipo não dá outro sentido a esses campos. */
function applyRequestVoice(settings: GenerationSettings, c: ClassifiedContext, changes: VoiceChange[]): void {
  const overrides = LABEL_OVERRIDES[settings.type] ?? {};
  const toUser = settings.recipient === 'user';
  if (c.pendingItem && !overrides.pending) {
    const request = toUser ? pendingAsRequest(c.pendingItem) : undefined;
    const wait = request ? undefined : pendingFromOther(c.pendingItem);
    c.pendingRequest = request?.text;
    c.pendingWait = wait?.text;
    const change = (request ?? wait)?.change;
    if (change) changes.push(change);
  }
  if (c.expectedAction && toUser && !overrides.expected_action) {
    const request = expectedAsRequest(c.expectedAction);
    c.expectedRequest = request?.text;
    if (request) changes.push(request.change);
  }
}

/**
 * Pipeline determinístico: normalização, detecção de dados sensíveis, classificação,
 * suficiência, política, planejamento, renderização e revisão. Sem rede, sem aleatoriedade.
 */
export function generate(
  input: GenerationInput,
  profile: LanguageProfile = DEFAULT_PROFILE,
  options: EngineOptions = {},
): GenerationResult {
  const now = options.now ?? new Date();
  const { settings } = input;

  // 1. Normalização
  const normalized = normalizeContext(input.context);

  const tooLong = oversize(normalized);
  if (tooLong) {
    return blocked(
      'input_too_long',
      [
        {
          code: 'input_too_long',
          severity: 'block',
          message: tooLong,
          suggestion: 'Resuma o conteúdo. A extensão processa somente o necessário para gerar o texto.',
          dimension: 'objectivity',
          penalty: 25,
        },
      ],
      profile,
    );
  }

  // 2. Dados sensíveis (antes de qualquer outra etapa)
  const findings: SensitiveFinding[] = scanContext(normalized, profile.internalDomains);
  const sensitiveWarnings = findingsToWarnings(findings, settings.type).map((w, i) => {
    const f = findings[i];
    return f?.replaceable && !f.blocking
      ? { ...w, suggestion: `${w.suggestion} O trecho foi omitido na prévia com um marcador; o campo original continua intacto.` }
      : w;
  });
  if (findings.some((f) => f.blocking)) {
    return blocked('sensitive_data', sensitiveWarnings, profile, { sensitiveFindings: findings });
  }
  const masked = maskContext(normalized, findings);

  // 3. Suficiência
  const sufficiency = evaluateSufficiency(settings.type, masked);
  if (sufficiency.missingRequired.length) {
    const missingFields = sufficiency.missingRequired.map((m) => m.fields[0]).filter((f): f is ContextField => Boolean(f));
    return blocked(
      'missing_information',
      [
        ...sensitiveWarnings,
        ...sufficiency.missingRequired.map((m) => ({
          code: 'missing_required',
          severity: 'block' as const,
          message: m.question,
          field: m.fields[0],
          dimension: 'completeness' as const,
          penalty: 15,
        })),
      ],
      profile,
      {
        missingInformation: sufficiency.missingRequired.map((m) => m.question),
        missingFields,
        sensitiveFindings: findings,
      },
    );
  }

  // 4. Classificação e política
  const classified = classifyContext(masked);
  const policy = checkPolicy(settings.type, classified, profile, now);
  if (policy.blockReason) {
    return blocked(policy.blockReason, [...sensitiveWarnings, ...policy.warnings], profile, { sensitiveFindings: findings });
  }

  // 5. Planejamento e renderização
  const voiceChanges: VoiceChange[] = [];
  if (isNaturalStyle(settings, profile)) {
    voiceChanges.push(...applyProductNames(classified));
    const convert = (text: string): string => {
      const out = toTeamVoice(text);
      voiceChanges.push(...out.changes);
      return out.text;
    };
    classified.actionsDone = classified.actionsDone.map(convert);
    classified.actionsPlanned = classified.actionsPlanned.map(convert);
    classified.actionsDone = classified.actionsDone.map((text) => {
      const action = actionToTeam(text);
      const out = addArticles(action.text);
      voiceChanges.push(...action.changes, ...out.changes);
      return out.text;
    });
    if (classified.observedResult) classified.observedResult = convert(classified.observedResult);
    if (settings.recipient === 'user') {
      // Texto escrito ao próprio usuário: referências a ele deixam de ser em terceira pessoa.
      const toUser = (text: string): string => {
        const out = toRecipientVoice(text);
        voiceChanges.push(...out.changes);
        return out.text;
      };
      classified.actionsDone = classified.actionsDone.map(toUser);
      classified.actionsPlanned = classified.actionsPlanned.map(toUser);
      for (const key of ['observedResult', 'pendingItem', 'expectedAction'] as const) {
        const value = classified[key];
        if (value) classified[key] = toUser(value);
      }
    }
    applyRequestVoice(settings, classified, voiceChanges);
  }
  const plan = buildPlan(settings, classified, profile, resolveTemplates(profile.templates));
  const text = renderPlan(plan);

  // 6. Revisão do texto gerado
  const review = reviewText(
    text,
    {
      type: settings.type,
      recipient: settings.recipient,
      techLevel: settings.techLevel,
      explicitDeadline: classified.deadline,
      hasEvidence: classified.evidence.length > 0,
      userConfirmation: classified.userConfirmation,
      pendingItem: classified.pendingItem,
    },
    profile,
    { skipSensitive: true },
  );

  const changes = dedupeChanges(voiceChanges);
  const voiceWarnings: Warning[] = changes.length
    ? [
        {
          code: 'voice_adjusted',
          severity: 'info',
          message: `A redação foi ajustada para a voz da equipe e para quem lê: ${changes.map((c) => `"${c.from}" para "${c.to}"`).join('; ')}.`,
          suggestion: 'Confira se continua fiel ao que foi feito. Para manter exatamente as suas palavras, use o estilo Estruturado.',
          dimension: 'clarity',
          penalty: 0,
        },
      ]
    : [];
  const warnings = sortWarnings(
    dedupeWarnings([...sensitiveWarnings, ...policy.warnings, ...recommendedWarnings(sufficiency), ...voiceWarnings, ...review.warnings]),
  );
  if (warnings.some((w) => w.severity === 'block')) {
    return blocked('unsafe_content', warnings, profile, { sensitiveFindings: findings });
  }

  return {
    text,
    warnings,
    missingInformation: [],
    missingFields: [],
    quality: scoreQuality(warnings),
    blocked: false,
    sensitiveFindings: findings,
    choices: plan.choices,
    meta: meta(profile),
  };
}
