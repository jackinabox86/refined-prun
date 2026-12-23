import { expect, it } from 'vitest';
import { governmentContextFeatures } from '@src/features/government-context-features';

it('lists only features that exist', () => {
  const files = Object.keys(
    import.meta.glob(['./basic/**/*.{ts,tsx}', './advanced/**/*.{ts,tsx}']),
  );
  const ids = new Set(files.map(x => x.split('/').pop()!.split('.')[0]));
  expect([...governmentContextFeatures].filter(x => !ids.has(x))).toEqual([]);
});
