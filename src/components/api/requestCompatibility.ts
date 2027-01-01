import type { SanitizeRule } from '../../types';

export type CheckPool = 'buddy' | 'buddy-ai' | 'trae' | 'qoder';

// A local input check, not a network probe or a simulation of the upstream.
export function checkRequest(raw: string, pool: CheckPool, rules: SanitizeRule[]) {
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return { error: '请输入有效的 JSON 对象' };
  }
  if (typeof body?.model !== 'string' || !body.model.trim()) return { error: '缺少模型名称 model' };
  if (!Array.isArray(body.messages) || !body.messages.length) return { error: 'messages 应为非空数组' };
  if ('stream' in body && typeof body.stream !== 'boolean') return { error: 'stream 应为布尔值' };
  if ('tools' in body && !Array.isArray(body.tools)) return { error: 'tools 应为数组' };
  let fields = 0;
  const matched = new Set<number>();
  for (const [i, msg] of body.messages.entries()) {
    const role = typeof msg?.role === 'string' ? msg.role.toLowerCase() : '';
    const field = 'messages[' + i + ']';
    if (!['system', 'developer', 'user', 'assistant', 'tool', 'function'].includes(role))
      return { error: field + ' 的 role 缺失或不受支持' };
    const value = msg.content;
    if (role === 'assistant' && value == null && (msg.tool_calls?.length || msg.function_call)) continue;
    if (typeof value !== 'string' && !Array.isArray(value)) return { error: field + ' 的 content 格式有误' };
    if (role !== 'system' && role !== 'developer') continue;
    const parts = typeof value === 'string' ? [{ type: 'text', text: value }] : value;
    for (const part of parts) {
      if (part?.type !== 'text' || typeof part.text !== 'string') return { error: field + ' 的系统指令应为文本' };
      fields++;
      rules.forEach(({ from, to, scope = 'all', platform = 'all' }, index) => {
        if (!from || to === null || (platform !== 'all' && platform !== pool)) return;
        if (scope !== 'all' && scope !== 'instructions' && scope !== role) return;
        if (part.text.includes(from)) matched.add(index + 1);
      });
    }
  }
  return { fields, matched: Array.from(matched) };
}
