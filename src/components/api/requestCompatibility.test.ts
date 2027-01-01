import { describe, expect, it } from 'vitest';
import { checkRequest } from './requestCompatibility';

describe('request compatibility', () => {
  const rules = [{ from: 'path', to: 'file', scope: 'instructions', platform: 'buddy' }] as const;
  const input = (messages: unknown[]) => JSON.stringify({ model: 'm', messages });
  it('checks role, text, and pool together', () => {
    const raw = input([{ role: 'developer', content: [{ type: 'text', text: 'path' }] }]);
    expect(checkRequest(raw, 'buddy', [...rules])).toEqual({ fields: 1, matched: [1] });
    expect(checkRequest(raw, 'trae', [...rules]).matched).toEqual([]);
    expect(checkRequest(raw, 'buddy', [{ ...rules[0], to: null }]).matched).toEqual([]);
  });
  it('ignores user and tool content', () => {
    const raw = input([{ role: 'user', content: 'path' }, { role: 'assistant', content: null, tool_calls: [{}] },
      { role: 'tool', content: 'path' }]);
    expect(checkRequest(raw, 'buddy', [...rules])).toEqual({ fields: 0, matched: [] });
  });
  it('reports malformed input without echoing any text', () => {
    for (const raw of ['{', 'null', input([]), input([null]), input([{ role: 'system', content: [null] }])]) {
      expect(checkRequest(raw, 'buddy', []).error).toBeTruthy();
    }
  });
});
