import { textLength } from './text-length';

describe('textLength', () => {
  it('pomija spacje na początku i końcu', () => {
    expect(textLength('  abc  ')).toBe(3);
    expect(textLength('   ')).toBe(0);
    expect(textLength(null)).toBe(0);
  });

  it('liczy emoji i polskie znaki jako pojedyncze znaki', () => {
    expect(textLength('zażółć')).toBe(6);
    expect(textLength('ok 👍')).toBe(4);
  });
});
