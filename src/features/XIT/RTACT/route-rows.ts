import { controlLabelOf } from '@src/features/XIT/RTACT/route-controls';

type Props = Record<string, unknown>;

// The props of the nearest game component above an element that has the named prop.
function componentProps(el: Element, prop: string): Props | undefined {
  const record = el as unknown as Record<string, unknown>;
  const key = Object.getOwnPropertyNames(record).find(name => name.startsWith('__reactFiber$'));
  let fiber = key === undefined ? undefined : record[key];
  for (let depth = 0; depth < 12 && fiber !== null && typeof fiber === 'object'; depth++) {
    const node = fiber as { memoizedProps?: unknown; return?: unknown };
    const props = node.memoizedProps;
    if (props !== null && typeof props === 'object' && prop in props) {
      return props as Props;
    }
    fiber = node.return;
  }
  return undefined;
}

function idIn(props: Props | undefined, prop: string) {
  return (props?.[prop] as { id?: string } | undefined)?.id;
}

// Rows are found by the game's own id, never by their text or position. Two steps can read the
// same, and the row text leaves out the store choice.
export function findWaypointRow(anchor: Element, stopId: string): HTMLElement | undefined {
  return _$$(anchor, C.Waypoint.container).find(
    row => idIn(componentProps(row, 'waypoint'), 'waypoint') === stopId,
  );
}

export function findStepRow(
  anchor: Element,
  stopId: string,
  stepId: string,
): HTMLElement | undefined {
  const waypoint = findWaypointRow(anchor, stopId);
  if (waypoint === undefined) {
    return undefined;
  }
  return _$$(waypoint, C.Step.container).find(
    row => idIn(componentProps(row, 'step'), 'step') === stepId,
  );
}

// A button in one row by its exact label. `within` keeps a waypoint's own buttons apart from
// the buttons of the steps under it.
export function rowButton(
  row: Element,
  label: string,
  within: string = C.Step.commands,
): HTMLElement | undefined {
  const box = _$(row, within);
  if (box === undefined) {
    return undefined;
  }
  return Array.from(box.querySelectorAll('button')).find(
    button => controlLabelOf(button).toLowerCase() === label.toLowerCase(),
  );
}

type Reorder = (movedId: string, ids: string[]) => void;

// Dropping a dragged row ends in this call with the full new order. The server moves only the
// named item to its place in that order and ignores every other difference.
export function stepReorder(anchor: Element, stopId: string): Reorder | undefined {
  const row = findWaypointRow(anchor, stopId);
  const list = row === undefined ? undefined : _$(row, C.Steps.container);
  const props = list === undefined ? undefined : componentProps(list, 'reorderSteps');
  return props?.reorderSteps as Reorder | undefined;
}

export function waypointReorder(anchor: Element): Reorder | undefined {
  const list = _$(anchor, C.Waypoints.container);
  const props = list === undefined ? undefined : componentProps(list, 'reorderWaypoints');
  return props?.reorderWaypoints as Reorder | undefined;
}
