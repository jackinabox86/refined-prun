import type { ActionStepExecuteContext } from '@src/features/XIT/ACT/shared-types';
import { readGameRoute, type GameRoute } from '@src/features/XIT/RTACT/game-route';
import { shouldClickAddWaypoint } from '@src/features/XIT/RTACT/route-controls';
import {
  changeLines,
  findStep,
  flightChanges,
  linkRoute,
  opText,
  routeClicks,
  routeOps,
  type RouteOp,
} from '@src/features/XIT/RTACT/route-diff';
import {
  addWaypointArmed,
  clickControl,
  clickEditorSave,
  fillStepEditor,
  fillWaypointFlight,
  findEditor,
  hasControl,
  locationValue,
  pickLocation,
  pressLoopSwitch,
  routeLoopToggle,
  stationName,
  WAYPOINT_EDITOR_TITLE,
} from '@src/features/XIT/RTACT/route-dom';
import {
  phaseFailed,
  phaseOk,
  retryPhase,
  type PhaseResult,
} from '@src/features/XIT/RTACT/route-retry';
import {
  findStepRow,
  findWaypointRow,
  rowButton,
  stepReorder,
  waypointReorder,
} from '@src/features/XIT/RTACT/route-rows';
import {
  editorTitle,
  isShipmentStep,
  stepCommandLabel,
  stepSummary,
  type RouteSpec,
  type RouteStop,
} from '@src/features/XIT/RTACT/route-spec';
import { shipRoutesStore } from '@src/infrastructure/prun-api/data/ship-routes';
import { clickElement } from '@src/util';
import { waitFor } from '@src/utils/wait-for';

export type ApplyCtx = Pick<
  ActionStepExecuteContext<unknown>,
  'log' | 'waitAct' | 'waitActionFeedback'
>;

const GAME_WAIT_MS = 8000;
// The game answers an edit in about 150 ms, so look often.
const POLL_MS = 30;
// A longer plan is left to PREVIEW, so the log stays readable. Each change is logged when done.
const MAX_PLAN_LINES = 30;

interface Run {
  ctx: ApplyCtx;
  tile: PrunTile;
  routeId: string;
  wanted: RouteSpec;
  // "12 left: " ahead of each ACT status.
  progress: string;
  // Steps this run added. They still hold the game's default values until they are saved.
  added: Set<string>;
}

export function savedRoute(routeId: string): GameRoute | undefined {
  const route = shipRoutesStore.getRoute(routeId);
  return route === undefined ? undefined : readGameRoute(route);
}

// Runs one phase, pausing on each failure. ACT retries the phase. A rejected game action
// leaves its error overlay on the tile, so the overlay is cleared before the retry.
export function retryOn<T>(
  ctx: Pick<ApplyCtx, 'log' | 'waitAct'>,
  tile: PrunTile,
  run: () => Promise<PhaseResult<T>>,
): Promise<T> {
  return retryPhase(
    async () => {
      try {
        return await run();
      } catch (err) {
        return phaseFailed(err instanceof Error ? err.message : 'The game did not respond');
      }
    },
    async error => {
      ctx.log.error(error);
      await ctx.waitAct(`${error}. Press ACT to retry this step`);
      await clearFeedbackError(tile);
    },
  );
}

async function clearFeedbackError(tile: PrunTile) {
  const error = _$(tile.frame, C.ActionFeedback.error);
  if (error !== undefined) {
    await clickElement(error);
  }
}

// Edits the game route one ACT press at a time until it matches. The game sends the whole route
// back after each action, and the next thing to do is worked out from that. So a retry never
// repeats an edit that landed, and a run that was cancelled picks up where it stopped.
export async function applyRoute(
  ctx: ApplyCtx,
  tile: PrunTile,
  routeId: string,
  plan: (current: GameRoute) => RouteSpec,
) {
  const first = await retryOn(ctx, tile, async () => {
    await waitFor(() => shipRoutesStore.getRoute(routeId) !== undefined, GAME_WAIT_MS, POLL_MS);
    if (shipRoutesStore.getRoute(routeId) === undefined) {
      return phaseFailed(
        `Could not read ${routeId}. Close it, open RT, then open ${routeId} again`,
      );
    }
    const route = savedRoute(routeId);
    return route === undefined
      ? phaseFailed(`${routeId} has a step this version cannot read. Nothing was changed`)
      : phaseOk(route);
  });
  const run: Run = {
    ctx,
    tile,
    routeId,
    wanted: linkRoute(first, plan(first)),
    progress: '',
    added: new Set(),
  };
  const lines = changeLines(first, run.wanted);
  for (const line of lines.length > MAX_PLAN_LINES ? lines.slice(0, 1) : lines) {
    ctx.log.info(line);
  }
  for (;;) {
    const current = savedRoute(routeId) ?? first;
    const ops = routeOps(current, run.wanted);
    const op = ops[0];
    if (op === undefined) {
      return;
    }
    const text =
      op.kind === 'edit-step' && run.added.has(op.stepId)
        ? `Save ${stepSummary(run.wanted.stops[op.stop].steps[op.step])}`
        : opText(op, current, run.wanted);
    const left = routeClicks(ops, run.wanted);
    run.progress = `${left} left: `;
    await applyOp(run, op, text);
    ctx.log.info(text);
  }
}

async function applyOp(run: Run, op: RouteOp, text: string) {
  switch (op.kind) {
    case 'add-stop':
      return await addStop(run, op.stop);
    case 'add-step':
      return await addStep(run, op, text);
    case 'edit-step':
      return await editStep(run, op, text);
    case 'edit-flight':
      return await editFlight(run, op, text);
    case 'loop':
      return await setLoop(run, op.on, text);
    default:
      return await pressOnce(run, op, text);
  }
}

// The route as the game last sent it. Compared by identity to see that an answer arrived.
function rawRoute(run: Run) {
  return shipRoutesStore.getRoute(run.routeId);
}

function current(run: Run) {
  const route = savedRoute(run.routeId);
  if (route === undefined) {
    throw new Error(`Could not read ${run.routeId}`);
  }
  return route;
}

function stillDue(run: Run, op: RouteOp) {
  const route = savedRoute(run.routeId);
  if (route === undefined) {
    return true;
  }
  if (op.kind === 'move-stop' || op.kind === 'move-step') {
    const list =
      op.kind === 'move-stop' ? route.stops : route.stops.find(x => x.id === op.stopId)?.steps;
    return list?.map(x => x.id).join() !== op.ids.join();
  }
  const key = opKey(op);
  return routeOps(route, run.wanted).some(x => opKey(x) === key);
}

function opKey(op: RouteOp) {
  return [
    op.kind,
    'stopId' in op ? op.stopId : '',
    'stepId' in op ? op.stepId : '',
    'step' in op ? op.step : '',
  ].join(':');
}

// An editor replaces the whole route view. One left open by hand or by a failed save is closed
// with CANCEL, which only drops its unsaved form.
async function showRoute(run: Run) {
  const { anchor } = run.tile;
  if (hasControl(anchor, 'ADD WAYPOINT')) {
    return;
  }
  const cancel = Array.from(anchor.querySelectorAll('button')).find(
    button => (button.textContent ?? '').trim().toLowerCase() === 'cancel',
  );
  if (cancel !== undefined) {
    await clickElement(cancel);
  }
  if (!(await waitFor(() => hasControl(anchor, 'ADD WAYPOINT'), GAME_WAIT_MS, POLL_MS))) {
    throw new Error(`Could not find the ${run.routeId} editor`);
  }
}

// Deletes and reorders: one press, no editor.
async function pressOnce(
  run: Run,
  op: Extract<RouteOp, { kind: 'delete-stop' | 'delete-step' | 'move-stop' | 'move-step' }>,
  text: string,
) {
  const { ctx, tile } = run;
  await retryOn(ctx, tile, async () => {
    await showRoute(run);
    if (op.kind === 'delete-step') {
      reveal(findStepRow(tile.anchor, op.stopId, op.stepId));
    } else if ('stopId' in op) {
      reveal(findWaypointRow(tile.anchor, op.stopId));
    }
    return phaseOk(undefined);
  });
  await ctx.waitAct(`${run.progress}${text}?`);
  await retryOn(ctx, tile, async () => {
    // An answer can arrive after the wait for it gave up.
    if (!stillDue(run, op)) {
      return phaseOk(undefined);
    }
    await showRoute(run);
    if (op.kind === 'delete-step' || op.kind === 'delete-stop') {
      const button = await waitForButton(() =>
        op.kind === 'delete-step'
          ? findButton(findStepRow(tile.anchor, op.stopId, op.stepId), 'Delete step')
          : findButton(
              findWaypointRow(tile.anchor, op.stopId),
              'Delete waypoint',
              C.Waypoint.commandsWaypoint,
            ),
      );
      if (button === undefined) {
        return phaseFailed(`Could not find the row to delete: ${text}`);
      }
      await clickElement(button);
    } else {
      const reorder =
        op.kind === 'move-step'
          ? stepReorder(tile.anchor, op.stopId)
          : waypointReorder(tile.anchor);
      if (reorder === undefined) {
        return phaseFailed(`Could not reorder: ${text}`);
      }
      reorder(op.movedId, op.ids);
    }
    const done = await waitFor(() => !stillDue(run, op), GAME_WAIT_MS, POLL_MS);
    return done ? phaseOk(undefined) : phaseFailed(`The game did not confirm: ${text}`);
  });
}

// The route data arrives a moment before the page shows it, so a new row can still be missing.
async function waitForButton(find: () => HTMLElement | undefined) {
  await waitFor(() => find() !== undefined, 2000, POLL_MS);
  return find();
}

function findButton(row: Element | undefined, label: string, within?: string) {
  return row === undefined ? undefined : rowButton(row, label, within);
}

function reveal(row: Element | undefined) {
  row?.scrollIntoView({ block: 'nearest' });
}

async function addStop(run: Run, index: number) {
  const { ctx, tile, wanted } = run;
  const stop = wanted.stops[index];
  const before = new Set(current(run).stops.map(x => x.id));
  const added = () => savedRoute(run.routeId)?.stops.find(x => !before.has(x.id));
  await ctx.waitAct(`${run.progress}Add waypoint ${stop.query}?`);
  const id = await retryOn(ctx, tile, async () => {
    if (added() === undefined) {
      await showRoute(run);
      const error = await pressAddWaypoint(run, stop);
      if (error !== undefined) {
        return phaseFailed(error);
      }
      await waitFor(() => added() !== undefined, GAME_WAIT_MS, POLL_MS);
    }
    const found = added();
    return found === undefined
      ? phaseFailed(`Could not find the new waypoint for ${stop.query}`)
      : phaseOk(found.id);
  });
  stop.id = id;
}

async function pressAddWaypoint(run: Run, stop: RouteStop): Promise<string | undefined> {
  const { ctx, tile } = run;
  const picked = await pickLocation(tile.anchor, stop.query);
  const armed = addWaypointArmed(tile.anchor);
  if (!shouldClickAddWaypoint({ suggestionPicked: picked, armed })) {
    // The field can keep stale text such as an earlier ZV-307. Let the player
    // pick the suggestion, then require that pick to name this stop.
    await ctx.waitAct(`Pick ${stop.query} in Enter location, then press ACT`);
    // A picked station reads as its system id, e.g. ZV-307 for Antares Station.
    const raw = locationValue(tile.anchor);
    const query = stop.query.toLowerCase();
    const named = [raw, stationName(raw, raw) ?? ''].some(x => x.toLowerCase().includes(query));
    if (!addWaypointArmed(tile.anchor)) {
      return `ADD WAYPOINT is not armed for ${stop.query}. Raw text does not count until a suggestion is picked.`;
    }
    if (!named) {
      return `Enter location reads "${raw}", not ${stop.query}.`;
    }
  }
  await clickControl(tile.anchor, 'ADD WAYPOINT', { requireArmed: true });
  return await ctx.waitActionFeedback(tile, { recoverable: true });
}

// The click adds the step with the game's default values. When those differ from the wanted
// ones, the next op is an edit-step on the id recorded here.
async function addStep(run: Run, op: Extract<RouteOp, { kind: 'add-step' }>, text: string) {
  const { ctx, tile, wanted } = run;
  const step = wanted.stops[op.stop].steps[op.step];
  const command = stepCommandLabel(step);
  const steps = () => savedRoute(run.routeId)?.stops.find(x => x.id === op.stopId)?.steps ?? [];
  const before = new Set(steps().map(x => x.id));
  const added = () => steps().find(x => !before.has(x.id));
  await retryOn(ctx, tile, async () => {
    await showRoute(run);
    reveal(findWaypointRow(tile.anchor, op.stopId));
    return phaseOk(undefined);
  });
  await ctx.waitAct(`${run.progress}${text}?`);
  step.id = await retryOn(ctx, tile, async () => {
    if (added() === undefined) {
      await showRoute(run);
      const button = await waitForButton(() =>
        findButton(findWaypointRow(tile.anchor, op.stopId), command, C.Waypoint.commandsSteps),
      );
      if (button === undefined) {
        return phaseFailed(`Could not find ${command} at ${wanted.stops[op.stop].query}`);
      }
      await clickElement(button);
      await waitFor(() => added() !== undefined, GAME_WAIT_MS, POLL_MS);
    }
    const found = added();
    return found === undefined
      ? phaseFailed(`The game did not confirm: ${text}`)
      : phaseOk(found.id);
  });
  run.added.add(step.id);
}

async function editStep(run: Run, op: Extract<RouteOp, { kind: 'edit-step' }>, text: string) {
  const { tile, wanted } = run;
  const step = wanted.stops[op.stop].steps[op.step];
  if (isShipmentStep(step)) {
    return;
  }
  await editAndSave(run, op, text, {
    title: editorTitle(step),
    open: () => findButton(findStepRow(tile.anchor, op.stopId, op.stepId), 'Edit step'),
    fill: async editor => {
      const have = findStep(current(run), op.stopId, op.stepId);
      if (have === undefined) {
        throw new Error(`The step is gone: ${text}`);
      }
      await fillStepEditor(editor, step, have);
    },
    accept: () => {
      const have = findStep(current(run), op.stopId, op.stepId);
      if (have !== undefined) {
        wanted.stops[op.stop].steps[op.step] = have;
      }
    },
  });
}

async function editFlight(run: Run, op: Extract<RouteOp, { kind: 'edit-flight' }>, text: string) {
  const { ctx, tile, wanted } = run;
  const have = () => current(run).stops.find(stop => stop.id === op.stopId) ?? {};
  await editAndSave(run, op, text, {
    title: WAYPOINT_EDITOR_TITLE,
    open: () =>
      findButton(
        findWaypointRow(tile.anchor, op.stopId),
        WAYPOINT_EDITOR_TITLE,
        C.Waypoint.commandsWaypoint,
      ),
    fill: async editor => {
      await fillWaypointFlight(editor, flightChanges(have(), wanted.stops[op.stop]), ctx.waitAct);
    },
    accept: () => {
      const { fuelUsage, reactorUsage, gateway, ftlPreference } = have() as RouteStop;
      Object.assign(wanted.stops[op.stop], { fuelUsage, reactorUsage, gateway, ftlPreference });
    },
  });
}

interface Editing {
  title: string;
  open: () => HTMLElement | undefined;
  fill: (editor: Element) => Promise<void>;
  // Takes the game's saved values as the wanted ones.
  accept: () => void;
}

// Opening and filling an editor is local to the page. ACT then authorizes the SAVE. A failed
// save opens and fills the editor again on retry, so it can only repeat the same edit.
async function editAndSave(run: Run, op: RouteOp, text: string, edit: Editing) {
  const { ctx, tile } = run;
  const prepare = async () => {
    await showRoute(run);
    const button = await waitForButton(edit.open);
    if (button === undefined) {
      throw new Error(`Could not find the Edit control: ${text}`);
    }
    await clickElement(button);
    const editor = () => findEditor(tile.anchor, edit.title);
    await waitFor(() => editor() !== undefined, GAME_WAIT_MS, POLL_MS);
    const found = editor();
    if (found === undefined) {
      throw new Error(`Could not find ${edit.title}`);
    }
    await edit.fill(found);
  };
  await retryOn(ctx, tile, async () => {
    await prepare();
    return phaseOk(undefined);
  });
  await ctx.waitAct(`${run.progress}${text}?`);
  let retry = false;
  await retryOn(ctx, tile, async () => {
    if (!stillDue(run, op)) {
      return phaseOk(undefined);
    }
    if (retry) {
      await prepare();
    }
    retry = true;
    const editor = findEditor(tile.anchor, edit.title);
    if (editor === undefined) {
      return phaseFailed(`${edit.title} closed before SAVE`);
    }
    const before = rawRoute(run);
    await clickEditorSave(editor);
    await waitFor(
      () =>
        _$(tile.frame, C.ActionFeedback.error) !== undefined ||
        (rawRoute(run) !== before && findEditor(tile.anchor, edit.title) === undefined),
      GAME_WAIT_MS,
      POLL_MS,
    );
    const error = _$(tile.frame, C.ActionFeedback.error);
    if (error !== undefined) {
      return phaseFailed(`The game refused it: ${(error.textContent ?? '').trim()}`);
    }
    if (rawRoute(run) === before) {
      return phaseFailed(`The game did not confirm: ${text}`);
    }
    if (stillDue(run, op)) {
      // The game can adjust a value, such as a slider limit. Asking again would never end.
      ctx.log.warning(`The game saved other values than asked: ${text}`);
      edit.accept();
    }
    return phaseOk(undefined);
  });
  await dismissSaved(tile);
}

async function setLoop(run: Run, on: boolean, text: string) {
  const { ctx, tile } = run;
  await ctx.waitAct(`${run.progress}${text}?`);
  await retryOn(ctx, tile, async () => {
    const matches = () => savedRoute(run.routeId)?.loop === on;
    if (matches()) {
      return phaseOk(undefined);
    }
    await showRoute(run);
    const toggle = routeLoopToggle(tile.frame);
    if (toggle === undefined) {
      return phaseFailed('Could not find the Loop toggle');
    }
    await pressLoopSwitch(toggle);
    return (await waitFor(matches, 3000, POLL_MS))
      ? phaseOk(undefined)
      : phaseFailed(
          on ? 'Loop stayed off. Turn it on by hand' : 'Loop stayed on. Turn it off by hand',
        );
  });
}

// SAVE leaves a success overlay on the route tile. It covers the rows, so clear it before the
// next click. It shows with the answer, so the wait is short.
async function dismissSaved(tile: PrunTile) {
  const find = () => _$(tile.frame, C.ActionFeedback.success);
  await waitFor(() => find() !== undefined, 500, POLL_MS);
  const success = find();
  if (success !== undefined) {
    await clickElement(success);
  }
}
