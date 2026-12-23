import { getPlanetBurn } from '@src/core/burn';
import {
  lapTankRefill,
  planLap,
  visitTankRefill,
  type RestockDraw,
  type RestockReason,
  type RestockRun,
} from '@src/features/XIT/ROUTE/route-origins';
import { FUEL_BUFFER, withFuelBuffer } from '@src/features/XIT/ROUTE/route-supply';
import { getEntityNameFromAddress } from '@src/infrastructure/prun-api/data/addresses';
import { sitesStore } from '@src/infrastructure/prun-api/data/sites';
import { fixed0, fixed02, percent0 } from '@src/utils/format';

// Splits every amount on the route restock bill into the reasons it was reached
// for. It reads the same lap plans the bill was made from and never changes them.
// Whatever a departure's parts do not explain is shown as its own part, so the
// lines under a material always add up to the billed amount.

// Same floor as routeBaseBills: workforce eats a whole day's need at once.
const MIN_WORKFORCE_DAYS = 1;

export interface RestockPart {
  label: string;
  // How the amount was reached.
  detail: string;
  amount: number;
}

// One departure, or several in a row that load the same for the same reasons.
export interface RestockDepartures {
  reason: RestockReason;
  // Days of base use a top-up or stretch replaces. Undefined for a full load.
  supplyDays: number | undefined;
  times: number[];
  each: number;
  parts: RestockPart[];
}

export interface RestockRunLog {
  key: string;
  route: string;
  ship: string | undefined;
  total: number;
  // Added when the run's sum was rounded up to whole units.
  rounding: number;
  departures: RestockDepartures[];
}

export interface RestockMaterialLog {
  ticker: string;
  // On the bill, before stock.
  need: number;
  stock: number;
  buy: number;
  runs: RestockRunLog[];
}

type Parts = Map<string, RestockPart[]>;

function addPart(parts: Parts, ticker: string, part: RestockPart) {
  if (part.amount === 0) {
    return;
  }
  const list = parts.get(ticker) ?? [];
  list.push(part);
  parts.set(ticker, list);
}

function baseName(naturalId: string) {
  const site = sitesStore.getByPlanetNaturalId(naturalId);
  return getEntityNameFromAddress(site?.address) ?? naturalId;
}

function useDetail(site: PrunApi.Site, ticker: string, days: number) {
  const burn = getPlanetBurn(site.siteId)?.burn[ticker];
  if (burn === undefined) {
    return `${fixed02(days)} days of use`;
  }
  let text = `${fixed02(days)} days × ${fixed02(-burn.dailyAmount)} a day`;
  const floorDays = Math.max(0, MIN_WORKFORCE_DAYS - days);
  if (floorDays > 0 && burn.workforce > 0) {
    text +=
      ` + ${fixed02(floorDays)} days × ${fixed02(burn.workforce)} workforce use, ` +
      'as workforce always gets a full day';
  }
  return `${text} + 1 spare, rounded up`;
}

// Why one departure loads what it does, per ticker.
function explainDraw(route: UserData.ShippingRoute, draw: RestockDraw) {
  const parts: Parts = new Map();
  // The bill falls back to the full load the same way when a top-up has no plan.
  const lap = planLap(route, draw.supplyDays) ?? planLap(route);
  if (lap !== undefined) {
    const segments =
      draw.visit === undefined ? lap.segments : lap.segments.slice(draw.visit, draw.visit + 1);
    for (const segment of segments) {
      for (const base of segment.bases) {
        const name = baseName(base.naturalId);
        const index = route.stops.findIndex(
          (x, i) => i >= segment.originIndex && x.kind === 'base' && x.id === base.naturalId,
        );
        const stop = route.stops[index];
        const cargo: Record<string, number> = {
          SF: Math.max(0, Math.ceil(lap.fuel[index]?.stl ?? 0)),
          FF: Math.max(0, Math.ceil(lap.fuel[index]?.ftl ?? 0)),
        };
        for (const [ticker, amount] of Object.entries(base.bill)) {
          const fuel = cargo[ticker] ?? 0;
          addPart(parts, ticker, {
            label: `Delivery to ${name}`,
            detail:
              stop?.supply !== undefined
                ? 'Set delivery in the route config'
                : useDetail(base.site, ticker, base.days),
            amount: amount - fuel,
          });
          addPart(parts, ticker, {
            label: `Refuel at ${name}`,
            detail: 'Carried as cargo, as the tank cannot last until the next origin stop',
            amount: fuel,
          });
        }
      }
      for (const transfer of segment.plan.transfers) {
        addPart(parts, transfer.ticker, {
          label: `Picked up at ${baseName(transfer.fromId)}`,
          detail: `Its output covers ${baseName(transfer.toId)}, so it is not bought`,
          amount: -transfer.amount,
        });
      }
      for (const [ticker, amount] of Object.entries(segment.plan.departureExtra)) {
        addPart(parts, ticker, {
          label: 'Pick-up safety',
          detail: "One day's use, in case the pick-up is not ready",
          amount,
        });
      }
    }
    const refill =
      draw.visit === undefined ? lapTankRefill(route, lap) : visitTankRefill(lap, draw.visit);
    for (const [ticker, amount] of [
      ['SF', refill.stl],
      ['FF', refill.ftl],
    ] as const) {
      addPart(parts, ticker, {
        label: 'Tank refill',
        detail: 'Refills what the ship burns between origin stops',
        amount,
      });
    }
  }
  for (const [ticker, list] of parts) {
    const sum = sumBy(list, x => x.amount);
    addPart(parts, ticker, {
      label: 'Fuel buffer',
      detail: `${percent0(FUEL_BUFFER - 1)} extra, rounded up, as fuel use varies`,
      amount: (withFuelBuffer({ [ticker]: sum })[ticker] ?? sum) - sum,
    });
  }
  for (const [ticker, amount] of Object.entries(draw.need)) {
    const rest = amount - sumBy(parts.get(ticker) ?? [], x => x.amount);
    if (Math.abs(rest) > 1e-6) {
      addPart(parts, ticker, {
        label: 'Not explained',
        detail: 'The log could not trace this part of the bill',
        amount: rest,
      });
    }
  }
  return parts;
}

function sameParts(a: readonly RestockPart[], b: readonly RestockPart[]) {
  return (
    a.length === b.length &&
    a.every((x, i) => {
      const y = b[i]!;
      return x.label === y.label && x.detail === y.detail && x.amount === y.amount;
    })
  );
}

function appendDeparture(list: RestockDepartures[], next: RestockDepartures) {
  const last = list.at(-1);
  if (
    last !== undefined &&
    last.reason === next.reason &&
    last.each === next.each &&
    fixed02(last.supplyDays ?? 0) === fixed02(next.supplyDays ?? 0) &&
    sameParts(last.parts, next.parts)
  ) {
    last.times.push(...next.times);
    return;
  }
  list.push(next);
}

function explainRun(run: RestockRun, key: string) {
  const logs = new Map<string, RestockRunLog>();
  // A route's laps are often the same length, so their plans are too.
  const cache = new Map<string, Parts>();
  for (const draw of [...run.draws].sort((a, b) => a.time - b.time)) {
    const cacheKey = `${draw.visit}:${draw.supplyDays}`;
    const parts = cache.get(cacheKey) ?? explainDraw(run.route, draw);
    cache.set(cacheKey, parts);
    for (const [ticker, amount] of Object.entries(draw.need)) {
      if (!(amount > 0)) {
        continue;
      }
      let log = logs.get(ticker);
      if (log === undefined) {
        log = {
          key,
          route: run.route.name,
          ship: run.ship,
          total: 0,
          rounding: 0,
          departures: [],
        };
        logs.set(ticker, log);
      }
      log.total += amount;
      appendDeparture(log.departures, {
        reason: draw.reason,
        supplyDays: draw.supplyDays,
        times: [draw.time],
        each: amount,
        parts: parts.get(ticker) ?? [],
      });
    }
  }
  for (const log of logs.values()) {
    const rounded = Math.ceil(log.total);
    log.rounding = rounded - log.total;
    log.total = rounded;
  }
  return logs;
}

// Every material on one exchange's restock bill with the runs that need it,
// largest buy first. The CX Buy takes the warehouse stock out the same way.
export function explainRestock(
  bill: Readonly<Record<string, number>>,
  runs: readonly RestockRun[],
  stock: Readonly<Record<string, number>>,
): RestockMaterialLog[] {
  const explained = runs.map((run, i) => explainRun(run, `${run.route.id}:${i}`));
  return Object.entries(bill)
    .map(([ticker, need]) => ({
      ticker,
      need,
      stock: stock[ticker] ?? 0,
      buy: Math.max(0, need - (stock[ticker] ?? 0)),
      runs: explained.map(x => x.get(ticker)).filter(x => x !== undefined),
    }))
    .sort((a, b) => (a.buy === b.buy ? a.ticker.localeCompare(b.ticker) : b.buy - a.buy));
}

// Why a group of departures loads what it does, in the player's terms.
export function describeDepartures(group: RestockDepartures) {
  const days = group.supplyDays === undefined ? undefined : fixed02(group.supplyDays);
  switch (group.reason) {
    case 'planned':
      return 'Full load. No ship runs this route, so its first departure is planned for now.';
    case 'loading':
      return 'Full load. The ship is loading it now.';
    case 'unknownLap':
      return 'Full load, as the lap time is unknown.';
    case 'stretch':
      return days === undefined
        ? 'Load at a later origin stop of the lap under way.'
        : `Load at a later origin stop of the lap under way, for one lap (${days} days).`;
    default:
      return `Top-up. Replaces ${days} days of use since the departure before.`;
  }
}

export function formatAmount(amount: number) {
  return Number.isInteger(amount) ? fixed0(amount) : fixed02(amount);
}
