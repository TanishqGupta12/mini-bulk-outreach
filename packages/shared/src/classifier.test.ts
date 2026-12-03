import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { classifyReplyRules } from './classifier';

const samplesPath = resolve(__dirname, '../../../task_assets/sample_classify_replies.json');
const fixture = JSON.parse(readFileSync(samplesPath, 'utf8')) as {
  samples: Array<{ text: string; expected: string }>;
};

describe('classifyReplyRules', () => {
  for (const sample of fixture.samples) {
    it(`classifies: ${sample.expected}`, () => {
      const result = classifyReplyRules(sample.text);
      assert.equal(result.classification, sample.expected);
      assert.equal(result.method, 'rules');
    });
  }
});
