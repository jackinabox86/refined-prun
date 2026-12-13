import { act } from '@src/features/XIT/ACT/act-registry';
import Edit from '@src/features/XIT/ACT/actions/refuel/Edit.vue';
import Configure from '@src/features/XIT/ACT/actions/refuel/Configure.vue';
import { Config } from '@src/features/XIT/ACT/actions/refuel/config';
import { allExchangesValue, getRefuelOrigins } from '@src/features/XIT/ACT/actions/refuel/utils';
import { CXPO_BUY } from '@src/features/XIT/ACT/action-steps/CXPO_BUY';
import { fillAmount } from '@src/features/XIT/ACT/actions/cx-buy/utils';
import { MTRA_TRANSFER } from '@src/features/XIT/ACT/action-steps/MTRA_TRANSFER';
import {
  ActionStep,
  ActionStepGenerateContext,
  AssertFn,
  configurableValue,
} from '@src/features/XIT/ACT/shared-types';
import {
  atSameLocation,
  deserializeStorage,
  isCXWarehouse,
  serializeStorage,
} from '@src/features/XIT/ACT/actions/utils';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { materialsStore } from '@src/infrastructure/prun-api/data/materials';
import { getEntityNaturalIdFromAddress } from '@src/infrastructure/prun-api/data/addresses';
import { warehousesStore } from '@src/infrastructure/prun-api/data/warehouses';
import { exchangesStore } from '@src/infrastructure/prun-api/data/exchanges';
import { clamp } from '@src/utils/clamp';
import { Logger } from '@src/features/XIT/ACT/runner/logger';

act.addAction<Config>({
  type: 'Refuel',
  shortDescription: 'Refuel all ships docked near a storage',
  description: action => {
    if (action.origin === allExchangesValue) {
      return 'Refuel all ships docked at exchanges';
    }
    return action.origin ? 'Refuel all ships near ' + action.origin : '--';
  },
  editComponent: Edit,
  configureComponent: Configure,
  needsConfigure: data => {
    return data.origin === configurableValue;
  },
  isValidConfig: (data, config) => {
    return data.origin !== configurableValue || config.origin !== undefined;
  },
  generateSteps: async ctx => {
    const { data, config, log, emitStep, state } = ctx;
    const assert: AssertFn = ctx.assert;

    const stlMaterial = materialsStore.getByTicker('SF');
    assert(stlMaterial, 'SF material not found');

    const ftlMaterial = materialsStore.getByTicker('FF');
    assert(ftlMaterial, 'FF material not found');

    if (data.origin === allExchangesValue) {
      const origins = getRefuelOrigins().filter(isCXWarehouse);
      if (origins.length === 0) {
        log.warning('No exchange warehouses found');
        return;
      }
      for (const origin of origins) {
        refuelFromOrigin(origin, data, stlMaterial, ftlMaterial, log, emitStep, state);
      }
      return;
    }

    const serializedOrigin = data.origin === configurableValue ? config?.origin : data.origin;
    const origin = deserializeStorage(serializedOrigin);
    assert(origin, 'Invalid origin');

    refuelFromOrigin(origin, data, stlMaterial, ftlMaterial, log, emitStep, state);
  },
});

function refuelFromOrigin(
  origin: PrunApi.Store,
  data: UserData.ActionData,
  stlMaterial: PrunApi.Material,
  ftlMaterial: PrunApi.Material,
  log: Logger,
  emitStep: (step: ActionStep) => void,
  state: ActionStepGenerateContext<Config>['state'],
) {
  const originName = serializeStorage(origin);
  const exchangeCode = getExchangeCode(origin);
  const isCX = exchangeCode !== undefined;
  // Fuel the running routes will load at this exchange is not ours to hand out.
  const held = isCX ? (state.routeHeld[exchangeCode] ?? {}) : {};

  const dockedStl =
    storagesStore.getByType('STL_FUEL_STORE')?.filter(x => atSameLocation(x, origin)) ?? [];

  const dockedFtl =
    storagesStore.getByType('FTL_FUEL_STORE')?.filter(x => atSameLocation(x, origin)) ?? [];

  if (dockedStl.length === 0 && dockedFtl.length === 0) {
    log.info(`No ships are docked near ${originName}`);
    return;
  }

  const totalStlRefuel = sumBy(dockedStl, x => calculateRefuelAmount(x, stlMaterial));
  const totalFtlRefuel = sumBy(dockedFtl, x => calculateRefuelAmount(x, ftlMaterial));

  if (totalFtlRefuel === 0 && totalStlRefuel === 0) {
    log.info(`No ships need refueling near ${originName}`);
    return;
  }

  // A later CX Buy in the package must not count the fuel these transfers take.
  function claimCXStock(ticker: string, amount: number) {
    const stock = exchangeCode === undefined ? undefined : state.WAR[exchangeCode];
    if (stock?.[ticker] !== undefined) {
      stock[ticker] = Math.max(0, stock[ticker] - amount);
    }
  }

  let presentStlFuel = Math.max(
    0,
    (origin.items.find(x => x.quantity?.material.ticker === stlMaterial.ticker)?.quantity?.amount ??
      0) - (held[stlMaterial.ticker] ?? 0),
  );

  claimCXStock(stlMaterial.ticker, Math.min(presentStlFuel, totalStlRefuel));
  if (presentStlFuel < totalStlRefuel) {
    if (isCX && data.buyMissingFuel) {
      presentStlFuel += emitFuelPurchase(
        exchangeCode,
        stlMaterial.ticker,
        totalStlRefuel - presentStlFuel,
        emitStep,
      );
    }
    if (presentStlFuel < totalStlRefuel) {
      log.warning(`Not enough SF at ${originName}. Some ships will not be refueled.`);
    }
  }

  let presentFtlFuel = Math.max(
    0,
    (origin.items.find(x => x.quantity?.material.ticker === ftlMaterial.ticker)?.quantity?.amount ??
      0) - (held[ftlMaterial.ticker] ?? 0),
  );

  claimCXStock(ftlMaterial.ticker, Math.min(presentFtlFuel, totalFtlRefuel));
  if (presentFtlFuel < totalFtlRefuel) {
    if (isCX && data.buyMissingFuel) {
      presentFtlFuel += emitFuelPurchase(
        exchangeCode,
        ftlMaterial.ticker,
        totalFtlRefuel - presentFtlFuel,
        emitStep,
      );
    }
    if (presentFtlFuel < totalFtlRefuel) {
      log.warning(`Not enough FF at ${originName}. Some ships will not be refueled.`);
    }
  }

  for (const store of dockedStl) {
    const amount = clamp(calculateRefuelAmount(store, stlMaterial), 0, presentStlFuel);
    if (amount === 0) {
      continue;
    }
    emitStep(
      MTRA_TRANSFER({
        from: origin.id,
        to: store.id,
        ticker: stlMaterial.ticker,
        amount,
        routeHeld: isCX ? (held[stlMaterial.ticker] ?? 0) : undefined,
      }),
    );
    presentStlFuel -= amount;
  }

  for (const store of dockedFtl) {
    const amount = clamp(calculateRefuelAmount(store, ftlMaterial), 0, presentFtlFuel);
    if (amount === 0) {
      continue;
    }
    emitStep(
      MTRA_TRANSFER({
        from: origin.id,
        to: store.id,
        ticker: ftlMaterial.ticker,
        amount,
        routeHeld: isCX ? (held[ftlMaterial.ticker] ?? 0) : undefined,
      }),
    );
    presentFtlFuel -= amount;
  }
}

// Emits a purchase for the missing fuel and returns how much of it the exchange
// can actually supply. A short order book only warns, so the transfers planned
// after this must count on the fillable amount instead of the requested one.
function emitFuelPurchase(
  exchange: string,
  ticker: string,
  amount: number,
  emitStep: (step: ActionStep) => void,
) {
  const filled = fillAmount(`${ticker}.${exchange}`, amount, Number.POSITIVE_INFINITY);
  // Without order book data there is nothing better to assume than a full fill.
  const buyAmount = filled === undefined ? amount : filled.amount;
  if (buyAmount === 0) {
    return 0;
  }
  emitStep(
    CXPO_BUY({
      exchange,
      ticker,
      amount: buyAmount,
      priceLimit: Number.POSITIVE_INFINITY,
      allowUnfilled: false,
    }),
  );
  return buyAmount;
}

function getExchangeCode(store: PrunApi.Store) {
  const warehouse = warehousesStore.getById(store.addressableId);
  const originNaturalId = getEntityNaturalIdFromAddress(warehouse?.address);
  const exchange = exchangesStore.getByNaturalId(originNaturalId);
  return exchange?.code;
}

function calculateRefuelAmount(store: PrunApi.Store, material: PrunApi.Material) {
  // Fuel stores have the same volume/weight capacity ratio as the material,
  // so we can use either one.
  const freeVolume = store.volumeCapacity - store.volumeLoad;
  return Math.round(freeVolume / material.volume);
}
