import ActionConfirmationOverlay from '@src/components/ActionConfirmationOverlay.vue';
import { act } from '@src/features/XIT/ACT/act-registry';
import { saveRouteRtId } from '@src/features/XIT/ROUTE/routes';
import {
  applyRoute,
  retryOn,
  savedRoute,
  type ApplyCtx,
} from '@src/features/XIT/RTACT/route-apply';
import { changeLines, linkRoute } from '@src/features/XIT/RTACT/route-diff';
import {
  clickControl,
  hasControl,
  readShipAssignment,
  revealAssignments,
  snapshotRouteIds,
  tryAssignShip,
  waitForNewRouteId,
} from '@src/features/XIT/RTACT/route-dom';
import { routeSummaryLines, type RouteStop } from '@src/features/XIT/RTACT/route-spec';
import { rtRunBlock } from '@src/features/XIT/RTACT/rt-host';
import { rtStageWindowSize } from '@src/features/XIT/RTACT/rt-stage-layout';
import { phaseFailed, phaseOk } from '@src/features/XIT/RTACT/route-retry';
import { resizeSplitWindow, splitOwnerId } from '@src/infrastructure/prun-ui/companion-buffer';
import { showTileOverlay } from '@src/infrastructure/prun-ui/tile-overlay';
import { waitFor } from '@src/utils/wait-for';

interface Data {
  routeId?: string;
  shipId?: string;
  stops: RouteStop[];
  loop?: boolean;
  configRouteId?: string;
  // Change the route in routeId until it matches the stops. Absent adds the stops to its end.
  edit?: boolean;
}

// Every game action is its own phase: one click, or one wait for the game to show its result.
// A phase that fails pauses the build on that phase only. ACT retries it, and the phases
// before it stay done, so a retry never re-creates the route or re-adds a waypoint.
export const RT_BUILD = act.addActionStep<Data>({
  type: 'RT_BUILD',
  description: data =>
    data.edit === true
      ? `Edit route ${data.routeId} (${data.stops.length} stops)`
      : `Build route (${data.stops.length} stops)`,
  previewLines: data => {
    if (data.edit !== true) {
      return routeSummaryLines({ stops: data.stops, loop: data.loop }, data.shipId?.trim());
    }
    const current = savedRoute(data.routeId ?? '');
    if (current === undefined) {
      return [`Open ${data.routeId}, then list what differs before the first change`];
    }
    return changeLines(current, linkRoute(current, { stops: data.stops, loop: data.loop }));
  },
  execute: async ctx => {
    const { data, log, requestTile, waitAct, waitActionFeedback, fail, complete } = ctx;
    const blocked = rtRunBlock(location.hostname);
    if (blocked !== undefined) {
      fail(blocked);
      return;
    }

    let routeId = data.routeId?.trim() ?? '';
    let tile: PrunTile | undefined;
    if (routeId.length > 0) {
      tile = await requestTile(`RT ${routeId}`);
      if (tile !== undefined) {
        await applyRtStageLayout(tile);
        const view = tile;
        await waitFor(
          () => findRouteEditor(`RT ${routeId}`) !== undefined || routeMissing(view),
          8000,
        );
        if (routeMissing(view)) {
          fail(`${routeId} is not in the game any more. Build it as a new route instead`);
          return;
        }
      }
    } else {
      const list = await requestTile('RT');
      if (list === undefined) {
        return;
      }
      // Size the panes as soon as RT opens, not after the route exists.
      await applyRtStageLayout(list);
      await waitAct('Create route?');
      // The RT list can render its buttons after the tile opens. The snapshot is taken on
      // every attempt, so a retry after a rejected click compares against the list as it is.
      let before: string[] = [];
      await retryOn(ctx, list, async () => {
        await waitFor(() => hasControl(list.anchor, 'CREATE ROUTE'), 8000);
        before = snapshotRouteIds(list.anchor);
        try {
          await clickControl(list.anchor, 'CREATE ROUTE');
        } catch (err) {
          return phaseFailed(err instanceof Error ? err.message : 'Could not click CREATE ROUTE');
        }
        const error = await waitActionFeedback(list, { recoverable: true });
        return error === undefined ? phaseOk(undefined) : phaseFailed(error);
      });
      // Separate phase: once the click has created the route, a retry only looks for its id.
      const created = await retryOn(ctx, list, async () => {
        const id = await waitForNewRouteId(list.anchor, before);
        return id === undefined ? phaseFailed('Could not see the new route id') : phaseOk(id);
      });
      log.info(`Created ${created}`);
      routeId = created;
      tile = await requestTile(`RT ${created}`, { actGate: false });
    }
    if (tile === undefined) {
      return;
    }
    // The RT list tile turns into the new route by itself, and its tile entry can
    // still hold the list's content for a while. Use the entry that shows the editor.
    const command = `RT ${routeId}`;
    const rt = await retryOn(ctx, tile, async () => {
      await waitFor(() => findRouteEditor(command) !== undefined, 8000);
      const found = findRouteEditor(command);
      return found === undefined
        ? phaseFailed(`Could not find the ${command} editor`)
        : phaseOk(found);
    });
    await applyRtStageLayout(rt);
    // Linked as soon as it exists: if this run stops early, SET ROUTE finishes the same route.
    if (data.edit !== true) {
      saveRouteRtId(data.configRouteId, routeId);
    }
    await applyRoute(ctx, rt, routeId, current => {
      if (data.edit === true) {
        return { stops: data.stops, loop: data.loop };
      }
      return { stops: [...current.stops, ...data.stops], loop: data.loop };
    });
    saveRouteRtId(data.configRouteId, routeId);
    log.success(data.edit === true ? `${routeId} is up to date.` : 'Route stops are in.');
    const ship = data.shipId?.trim() ?? '';
    if (ship.length > 0 && data.edit === true) {
      await waitFor(() => assignmentOf(rt, ship, routeId) !== 'missing', 3000);
      const state = assignmentOf(rt, ship, routeId);
      if (state !== 'free') {
        if (state !== 'here') {
          log.info(`${ship} is not free, so it was not assigned to ${routeId}.`);
        }
        complete();
        return;
      }
    }
    if (ship.length > 0 && !(await confirmAssign(ctx.actTile, ship, routeId))) {
      log.info(
        `${routeId} is built without a ship. Assign ${ship} when you want the route to start.`,
      );
      complete();
      return;
    }
    if (ship.length > 0) {
      await assignShip(ctx, rt, ship, routeId);
    }
    complete();
  },
});

function findRouteEditor(command: string): PrunTile | undefined {
  return tiles
    .find(command, true)
    .find(x => x.anchor.isConnected && hasControl(x.anchor, 'ADD WAYPOINT'));
}

async function applyRtStageLayout(tile: PrunTile) {
  const windowEl = tile.frame.closest(`.${C.Window.window}`) as HTMLElement | null;
  const ownerId = splitOwnerId(windowEl);
  if (ownerId === undefined) {
    return;
  }
  const bodyEl = _$(windowEl!, C.Window.body) as HTMLElement | null;
  const layout = rtStageWindowSize(parseInt(bodyEl?.style.height ?? '', 10));
  await resizeSplitWindow(ownerId, layout.actWidth, layout.rtWidth, layout.height);
}

function routeMissing(tile: PrunTile) {
  return /no route found/i.test(tile.frame.textContent ?? '');
}

function assignmentOf(tile: PrunTile, ship: string, routeId: string) {
  return readShipAssignment(tile.anchor, ship, routeId).state.kind;
}

// Assigning the ship starts the route, so the player chooses now or later.
// Only the overlay's own buttons answer: it covers ACT, which may be mid-spam.
function confirmAssign(actTile: PrunTile, ship: string, routeId: string) {
  return new Promise<boolean>(resolve => {
    let assign = false;
    const close = showTileOverlay(
      actTile.anchor,
      ActionConfirmationOverlay,
      {
        message: `Assign ${ship} to ${routeId} now? Assigning starts the route. Cancel leaves the route built, so you can assign the ship later when you want it to start.`,
        confirmLabel: 'ASSIGN NOW',
        onConfirm: () => {
          assign = true;
          close?.();
        },
      },
      { onClosed: () => resolve(assign), dismissOnBackdrop: false },
    );
  });
}

async function assignShip(ctx: ApplyCtx, tile: PrunTile, ship: string, routeId: string) {
  // The route itself is built by now. A failed assign stops on the RT view's Assignments
  // list so the player can assign another ship there, then ACT retries the assign.
  const result = await retryOn(ctx, tile, async () => {
    const attempt = await tryAssignShip({
      anchor: tile.anchor,
      frame: tile.frame,
      ship,
      routeId,
      waitAct: ctx.waitAct,
    });
    if (attempt.ok) {
      return phaseOk(attempt);
    }
    revealAssignments(tile.anchor);
    return {
      error: `${attempt.reason}. ${routeId} is built without ${ship}. Assign a ship in the Assignments list on the right`,
    };
  });
  ctx.log.success(
    result.already ? `${ship} is already assigned to ${routeId}` : `Assigned ${ship} to ${routeId}`,
  );
}
