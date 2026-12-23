import { describe, expect, it } from 'vitest';
import {
  alertCategories,
  alertCategoryByType,
  alertTypeLabels,
  getAlertCategory,
} from '@src/core/alert-types';

describe('alert categories', () => {
  it('puts every labelled type in a tab, and labels every type', () => {
    const labelled = alertTypeLabels.flatMap(x => x.types).sort();
    expect(labelled).toEqual(Object.keys(alertCategoryByType).sort());
  });

  it('uses all five tabs', () => {
    const used = new Set(Object.values(alertCategoryByType));
    expect([...used].sort()).toEqual(alertCategories.map(x => x.id).sort());
    expect(alertCategories).toHaveLength(5);
  });

  it('keeps an unknown type visible', () => {
    expect(getAlertCategory('NEW_TYPE' as PrunApi.AlertType)).toBe('WORLD');
  });
});
