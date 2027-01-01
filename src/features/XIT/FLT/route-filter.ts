export interface FltRouteFilter {
  showOnRoute: boolean;
  showOffRoute: boolean;
  // Until the full execution list arrives, a ship on a route can look like one without.
  routesLoaded: boolean;
}

// A ship is on a route while the game runs a route on it, the same test as the route dot.
export function shipMatchesRouteFilter(onRoute: boolean, filter: FltRouteFilter) {
  if (!filter.routesLoaded) {
    return true;
  }
  return onRoute ? filter.showOnRoute : filter.showOffRoute;
}
