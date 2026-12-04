import { describe, expect, it } from 'vitest';
import { fitSize } from '../shared/photo-size.ts';

describe('fitSize', () => {
  it('reduces the long side to 2,000 pixels, keeping the proportions', () => {
    expect(fitSize(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitSize(3024, 4032)).toEqual({ width: 1500, height: 2000 });
  });

  it('keeps small photos as they are', () => {
    expect(fitSize(1200, 800)).toEqual({ width: 1200, height: 800 });
  });
});
