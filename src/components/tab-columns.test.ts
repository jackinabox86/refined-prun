import { describe, expect, it } from 'vitest';
import { getTabColumns } from '@src/components/tab-columns';

describe('getTabColumns', () => {
  const widths = [80, 70, 50, 60, 60, 60];

  it('keeps one row while every tab fits', () => {
    expect(getTabColumns(widths, 380)).toBe(6);
  });

  it('wraps into even rows, never 5 + 1 or 4 + 2', () => {
    expect(getTabColumns(widths, 379)).toBe(3);
    // Columns are 80, 70 and 60 wide.
    expect(getTabColumns(widths, 210)).toBe(3);
    expect(getTabColumns(widths, 209)).toBe(2);
    expect(getTabColumns(widths, 100)).toBe(1);
  });
});
