import type { RouteSpec } from '@src/features/XIT/RTACT/route-spec';
import { rtRunBlock } from '@src/features/XIT/RTACT/rt-host';
import type { StagingPackageResult } from '@src/features/XIT/RTACT/staging-package';

// Hands a built RouteSpec to the RT runner. Off the APEX game hosts this returns no package.
export function buildRouteconfigPackage(
  hostname: string,
  spec: RouteSpec,
  shipId: string,
  routeName: string,
  configRouteId?: string,
  // An existing game route to edit in place. Absent builds a new one.
  editRtId?: string,
): StagingPackageResult {
  const blocked = rtRunBlock(hostname);
  if (blocked !== undefined) {
    return { ok: false, error: blocked };
  }
  if (spec.stops.length < 2) {
    return { ok: false, error: 'Need at least 2 stops' };
  }
  const name = routeName.trim().length > 0 ? routeName.trim() : 'Route';
  const ship = shipId.trim();
  return {
    ok: true,
    pkg: {
      global: { name: `RT ${name}` },
      groups: [],
      actions: [
        {
          type: 'Staging RT',
          name: editRtId === undefined ? 'Build route' : 'Edit route',
          routeId: editRtId,
          routeEdit: editRtId === undefined ? undefined : true,
          routePayload: JSON.stringify(spec),
          shipId: ship.length > 0 ? ship : undefined,
          configRouteId,
        },
      ],
    },
  };
}

// Hands an edited game route from XIT ROUTEEDIT to the RT runner.
export function buildRouteEditPackage(
  hostname: string,
  rtId: string,
  spec: RouteSpec,
): StagingPackageResult {
  const blocked = rtRunBlock(hostname);
  if (blocked !== undefined) {
    return { ok: false, error: blocked };
  }
  return {
    ok: true,
    pkg: {
      global: { name: `RT ${rtId}` },
      groups: [],
      actions: [
        {
          type: 'Staging RT',
          name: 'Edit route',
          routeId: rtId,
          routeEdit: true,
          routePayload: JSON.stringify(spec),
        },
      ],
    },
  };
}
