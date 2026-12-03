import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { classifyReplyRules } from '@outreach/shared';

const samplesPath = resolve(__dirname, '../../../task_assets/sample_classify_replies.json');
const fixture = JSON.parse(readFileSync(samplesPath, 'utf8')) as {
  samples: Array<{ text: string; expected: string }>;
};

describe('worker classifier samples', () => {
  for (const sample of fixture.samples) {
    it(sample.expected, () => {
      assert.equal(classifyReplyRules(sample.text).classification, sample.expected);
    });
  }
});
