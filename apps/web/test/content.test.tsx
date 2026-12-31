// @vitest-environment jsdom
import { KINDS } from '@thw/content-schema';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Inline, parseInline } from '../src/components/inline.tsx';
import { kinds } from '../src/kinds/registry.tsx';
import { tokenClasses } from '../src/server/highlight.ts';

afterEach(cleanup);

describe('kinds', () => {
  it('has a view for every kind of lesson, and no others', () => {
    expect(Object.keys(kinds).sort()).toEqual(KINDS.map((kind) => kind.id).sort());
  });
});

describe('inline code', () => {
  it('splits text and code', () => {
    expect(parseInline('Use `a` and `b c`.')).toEqual([
      { code: false, text: 'Use ' },
      { code: true, text: 'a' },
      { code: false, text: ' and ' },
      { code: true, text: 'b c' },
      { code: false, text: '.' },
    ]);
  });

  it('keeps a backtick without a partner', () => {
    expect(parseInline('a ` b')).toEqual([{ code: false, text: 'a ` b' }]);
    expect(parseInline('')).toEqual([]);
  });

  it('never creates elements from markup in the content', () => {
    const { container } = render(<Inline text={'<img src=x> `<b>x</b>`'} />);
    expect(container.querySelector('img, b')).toBeNull();
    expect(container.textContent).toBe('<img src=x> <b>x</b>');
  });

  it('can hide code that would give a gap away', () => {
    const { container } = render(<Inline text="`need` is the partner" hideCode />);
    expect(container.innerHTML).not.toContain('need');
    expect(container.textContent).toBe('____blank is the partner');
  });
});

describe('syntax classes', () => {
  it('has exactly one class per character, also across lines and emoji', async () => {
    const text = 'def f(x):\n    return "a😀b"  # done\n\nx = 1';
    const classes = await tokenClasses(text, 'python');
    expect(classes).toHaveLength(text.length);
    expect(classes?.slice(0, 3)).toBe('111');
    expect(classes?.[text.indexOf('"')]).toBe('2');
    expect(classes?.at(-1)).toBe('3');
  });

  it('leaves unknown languages plain', async () => {
    expect(await tokenClasses('hola', 'es')).toBeNull();
    expect(await tokenClasses('x', 'constructor')).toBeNull();
  });
});
