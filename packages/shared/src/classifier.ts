import { CLASSIFICATIONS, type Classification } from './constants';

export type ClassificationResult = {
  classification: Classification;
  confidence: number;
  method: 'rules' | 'ai';
  error?: string;
};

const INTERESTED_PATTERNS = [
  /\b(sounds good|interested|let'?s (talk|chat|connect|meet)|schedule|book a|call|meeting|more info|pricing|demo|open to)\b/i,
  /\b(can we (do|talk|meet)|happy to (chat|talk|connect))\b/i,
];

const NOT_INTERESTED_PATTERNS = [
  /\b(not interested|no thanks|remove me|unsubscribe|stop (emailing|contacting)|don'?t contact)\b/i,
  /\b(please remove|opt[- ]?out)\b/i,
];

const OOO_PATTERNS = [
  /\b(out of (the )?office|ooo|automatic reply|auto[- ]?reply|away from (the )?office|limited access)\b/i,
  /\b(on (vacation|leave|holiday)|maternity leave|paternity leave)\b/i,
];

export function classifyReplyRules(text: string): ClassificationResult {
  const body = (text || '').trim();
  if (!body) {
    return { classification: 'OTHER', confidence: 0.4, method: 'rules' };
  }

  if (OOO_PATTERNS.some((p) => p.test(body))) {
    return { classification: 'OOO_AUTOMATED', confidence: 0.9, method: 'rules' };
  }
  if (NOT_INTERESTED_PATTERNS.some((p) => p.test(body))) {
    return { classification: 'NOT_INTERESTED', confidence: 0.9, method: 'rules' };
  }
  if (INTERESTED_PATTERNS.some((p) => p.test(body))) {
    return { classification: 'INTERESTED', confidence: 0.85, method: 'rules' };
  }
  return { classification: 'OTHER', confidence: 0.55, method: 'rules' };
}

export function isValidClassification(value: string): value is Classification {
  return (CLASSIFICATIONS as readonly string[]).includes(value);
}
