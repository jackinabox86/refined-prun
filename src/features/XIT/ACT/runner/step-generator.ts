import {
  ActionPackageConfig,
  ActionStep,
  configurableValue,
} from '@src/features/XIT/ACT/shared-types';
import { Logger } from '@src/features/XIT/ACT/runner/logger';
import { warehousesStore } from '@src/infrastructure/prun-api/data/warehouses';
import { exchangesStore } from '@src/infrastructure/prun-api/data/exchanges';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { act } from '@src/features/XIT/ACT/act-registry';
import { cxRouteReserve } from '@src/features/XIT/ROUTE/cx-route-reserve';
import { heldStock, reserveShortfall, withoutReserve } from '@src/features/XIT/ROUTE/route-reserve';
import { exchangeOfStore } from '@src/features/XIT/ROUTE/route-stock-guard';
import { ROUTE_RESTOCK_PACKAGE } from '@src/features/XIT/ROUTE/restock-package';

interface StepGeneratorOptions {
  log: Logger;
  onStatusChanged: (status: string) => void;
}

const AssertionError = new Error('Assertion failed');

export class StepGenerator {
  constructor(private options: StepGeneratorOptions) {}

  get log() {
    return this.options.log;
  }

  private groupPrices = new Map<string, Record<string, number>>();

  async generateSteps(
    pkg: UserData.ActionPackageData,
    config: ActionPackageConfig,
    preview: boolean,
  ) {
    this.groupPrices.clear();
    const state = generateState(pkg.global.name !== ROUTE_RESTOCK_PACKAGE);
    const steps = [] as ActionStep[];
    let fail = false;
    for (const action of pkg.actions) {
      const info = act.getActionInfo(action.type);
      if (!info) {
        continue;
      }
      const actionConfig = config.actions[action.name!] ?? {};
      const log = new Logger((tag, message) =>
        this.log.logMessage(
          tag,
          typeof message === 'string' ? `[${action.name}] ${message}` : message,
        ),
      );
      try {
        await info.generateSteps({
          data: action,
          config: actionConfig,
          packageName: pkg.global.name,
          preview,
          log,
          fail: message => {
            if (message) {
              log.error(message);
            }
            fail = true;
          },
          assert: (condition, message) => {
            if (!condition) {
              log.error(message);
              throw AssertionError;
            }
          },
          emitStep: step => steps.push(step),
          getMaterialGroup: async name => await this.getMaterialGroup(pkg, config, name),
          getMaterialGroupPrices: name => (name ? this.groupPrices.get(name) : undefined),
          getMaterialGroupPlanet: name => this.getMaterialGroupPlanet(pkg, config, name),
          getMaterialGroupConfig: name => (name ? config.materialGroups[name] : undefined),
          state,
        });
      } catch (e) {
        if (e !== AssertionError) {
          this.log.runtimeError(e);
        }
        fail = true;
      }

      if (fail) {
        break;
      }
    }
    if (steps.length === 0) {
      this.log.error('No actions were generated');
      fail = true;
    }
    const lowStock = describeLowRouteStock(steps, state.routeShort);
    if (lowStock !== undefined) {
      this.log.warning(lowStock);
    }
    return { steps, fail };
  }

  private getMaterialGroupPlanet(
    pkg: UserData.ActionPackageData,
    config: ActionPackageConfig,
    name: string | undefined,
  ): string | undefined {
    if (!name) {
      this.log.error('Missing material group');
      return undefined;
    }
    const group = pkg.groups.find(x => x.name === name);
    if (!group) {
      this.log.error('Unrecognized material group');
      return undefined;
    }
    const planet = group.planet;
    if (!planet) {
      this.log.warning(`Material group [${name}] has no planet configured; auto SFC will not run`);
      return undefined;
    }
    if (planet === configurableValue) {
      const groupConfig = config.materialGroups[name] ?? {};
      const configuredPlanet = (groupConfig as { planet?: string }).planet;
      if (!configuredPlanet) {
        this.log.error(`Material group [${name}] planet not configured`);
        return undefined;
      }
      return configuredPlanet;
    }
    return planet;
  }

  private async getMaterialGroup(
    pkg: UserData.ActionPackageData,
    config: ActionPackageConfig,
    name: string | undefined,
  ) {
    if (!name) {
      this.log.error('Missing material group');
      return undefined;
    }
    const group = pkg.groups.find(x => x.name === name);
    if (!group) {
      this.log.error('Unrecognized material group');
      return undefined;
    }

    const info = act.getMaterialGroupInfo(group.type);
    if (!info) {
      this.log.error('Unrecognized material group type');
      return undefined;
    }

    this.options.onStatusChanged(`Generating material bill for ${group.name}...`);
    const groupConfig = config.materialGroups[name!] ?? {};
    return await info.generateMaterialBill({
      data: group,
      config: groupConfig,
      log: new Logger((tag, message) =>
        this.log.logMessage(
          tag,
          typeof message === 'string' ? `[${group.name}] ${message}` : message,
        ),
      ),
      setStatus: status => this.options.onStatusChanged(status),
      setPrices: prices => this.groupPrices.set(name!, prices),
    });
  }
}

// One warning for the whole package when a CX warehouse it loads from was already
// short of what the routes need. Its buys only replace what it loads.
function describeLowRouteStock(
  steps: readonly ActionStep[],
  routeShort: Readonly<Record<string, Record<string, number>>>,
) {
  const exchanges = new Set<string>();
  for (const step of steps) {
    if (step.type !== 'MTRA_TRANSFER') {
      continue;
    }
    const origin = storagesStore.getById((step as ActionStep & { from: string }).from);
    const exchange = origin && exchangeOfStore(origin);
    if (exchange !== undefined) {
      exchanges.add(exchange);
    }
  }
  const low: string[] = [];
  for (const exchange of exchanges) {
    const count = Object.keys(routeShort[exchange] ?? {}).length;
    if (count > 0) {
      low.push(`${exchange} (${count} material${count === 1 ? '' : 's'})`);
    }
  }
  if (low.length === 0) {
    return undefined;
  }
  return (
    `Route stock is low on ${low.join(', ')}. This package will not refill it. ` +
    'Use RESTOCK in XIT ROUTEBURN.'
  );
}

// With holdRouteStock, CX stock the running routes will load within the
// resupply days is left out of WAR and listed in routeHeld instead.
function generateState(holdRouteStock: boolean) {
  const reserve = holdRouteStock ? cxRouteReserve(Date.now()) : {};
  const war = {} as Record<string, Record<string, number>>;
  const routeHeld = {} as Record<string, Record<string, number>>;
  const routeShort = {} as Record<string, Record<string, number>>;
  for (const ticker of ['AI1', 'CI1', 'CI2', 'IC1', 'NC1', 'NC2']) {
    const stock: Record<string, number> = {};
    const naturalId = exchangesStore.getNaturalIdFromCode(ticker);
    const warehouse = warehousesStore.getByEntityNaturalId(naturalId);
    const inv = storagesStore.getById(warehouse?.storeId);

    if (inv) {
      for (const mat of inv.items) {
        const quantity = mat.quantity;
        if (quantity) {
          stock[quantity.material.ticker] = quantity.amount;
        }
      }
    }
    war[ticker] = withoutReserve(stock, reserve[ticker]);
    routeHeld[ticker] = heldStock(stock, reserve[ticker]);
    routeShort[ticker] = reserveShortfall(stock, reserve[ticker]);
  }
  return {
    WAR: war,
    routeHeld,
    routeShort,
    reservedAgentIds: new Set<string>(),
  };
}
