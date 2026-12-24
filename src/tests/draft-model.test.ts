import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLabeledNotes, trainDraftModel } from '../domain/draft-train';
import corpus from '../../scripts/data/draft-corpus.json';

const notes = parseLabeledNotes(readFileSync('scripts/data/draft-notes.txt', 'utf8'));
const FILE = 'src/config/draft-model.json';

describe('modelo do rascunho livre', () => {
  it('o arquivo versionado é exatamente o resultado do treino sobre o corpus', () => {
    const fresh = JSON.stringify(trainDraftModel(corpus, notes)) + '\n';
    if (process.env.UPDATE_MODEL === '1') writeFileSync(FILE, fresh);
    expect(readFileSync(FILE, 'utf8')).toBe(fresh);
  });
});
