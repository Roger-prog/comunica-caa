import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getArasaacImageUrl } from './arasaacPaths';
import ids from '../data/bundled-pictograms.json';

it('serves every bundled reviewed image locally with a valid PNG signature', () => {
  for (const id of ids) {
    expect(getArasaacImageUrl(id)).toBe(`/pictograms/${id}.png`);
    const bytes = readFileSync(`public/pictograms/${id}.png`);
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  }
});
it('retains the proxy for custom ARASAAC choices and rejects invalid IDs', () => {
  expect(getArasaacImageUrl(123)).toBe('/api/arasaac-image?id=123');
  expect(getArasaacImageUrl(-1)).toBe('');
});
