import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('sample webhook fixture', () => {
  it('has message.created shape', () => {
    const raw = readFileSync(
      resolve(__dirname, '../../../../task_assets/sample_nylas_webhook_reply.json'),
      'utf8'
    );
    const payload = JSON.parse(raw);
    assert.equal(payload.type, 'message.created');
    assert.ok(payload.data.object.thread_id);
    assert.ok(payload.data.object.from[0].email);
  });
});
