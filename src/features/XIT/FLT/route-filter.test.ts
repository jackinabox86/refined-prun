import { describe, expect, it } from 'vitest';
import { shipMatchesRouteFilter } from './route-filter';

describe('XIT FLT route filter', () => {
  function shown(showOnRoute: boolean, showOffRoute: boolean, routesLoaded = true) {
    const filter = { showOnRoute, showOffRoute, routesLoaded };
    return {
      onRoute: shipMatchesRouteFilter(true, filter),
      offRoute: shipMatchesRouteFilter(false, filter),
    };
  }

  it('shows every ship with both toggles on', () => {
    expect(shown(true, true)).toEqual({ onRoute: true, offRoute: true });
  });

  it('shows only the ships on a route, or only the others', () => {
    expect(shown(true, false)).toEqual({ onRoute: true, offRoute: false });
    expect(shown(false, true)).toEqual({ onRoute: false, offRoute: true });
  });

  it('shows no ship with both toggles off, like the other paired toggles', () => {
    expect(shown(false, false)).toEqual({ onRoute: false, offRoute: false });
  });

  it('hides nothing until the route list has loaded', () => {
    expect(shown(true, false, false)).toEqual({ onRoute: true, offRoute: true });
    expect(shown(false, true, false)).toEqual({ onRoute: true, offRoute: true });
  });
});
