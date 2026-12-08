import { describe, expect, it } from 'vitest';
import { normalizePhone } from '../src/lib/phone.js';

describe('normalizePhone', () => {
  it.each([
    ['024 810 3340', '+233248103340'],
    ['0248103340', '+233248103340'],
    ['233248103340', '+233248103340'],
    ['+233 24 810 3340', '+233248103340'],
    ['055-201-4471', '+233552014471'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', 'abc', '12345', '024810334', '+2332481033401'])('rejects %s', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});
