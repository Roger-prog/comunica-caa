import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('defines every Digo design token used by the interface', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const tokens = [...css.matchAll(/var\((--digo-[\w-]+)/g)].map(match => match[1]);
  for (const token of tokens) expect(css, token).toContain(`${token}:`);
  expect(css).toContain('--digo-navy: #152F43');
  expect(css).toContain('--digo-coral: #FF6547');
  expect(css).toContain('--digo-blue: #2858BF');
  expect(css).toContain('--digo-lilac: #C8B4DF');
  expect(css).toContain('--digo-yellow: #FFC63E');
  expect(css).toContain('--digo-cream: #F7EFE3');
});

it('keeps composer layout independent of sentence length', () => {
  const css = readFileSync('src/components/communication.css', 'utf8');
  expect(css).toMatch(/\.kid-slots\s*\{[^}]*display:\s*flex/s);
  expect(css).toMatch(/\.kid-slot\s*\{[^}]*position:\s*relative/s);
  expect(css).toMatch(/\.kid-strip-row\s*\{[^}]*min-width:\s*0/s);
});
