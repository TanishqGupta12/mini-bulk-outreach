import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate } from '@outreach/shared';

describe('renderTemplate', () => {
  it('replaces firstName and company', () => {
    const out = renderTemplate('Hi {{firstName}} at {{company}}', {
      firstName: 'Aisha',
      company: 'Northwind',
    });
    assert.equal(out, 'Hi Aisha at Northwind');
  });
});
