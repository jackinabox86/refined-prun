import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { getEntityNaturalIdFromAddress } from '@src/infrastructure/prun-api/data/addresses';
import { atSameLocation } from '@src/features/XIT/ACT/actions/utils';

export const shipRepairStation = 'ANT';
export const shipRepairExchange = 'AI1';

// The stores the game looks in for repair materials.
const repairStoreTypes = ['STORE', 'SHIP_STORE', 'WAREHOUSE_STORE'];

// An undamaged ship still lists repair materials (a fixed MFK and FLP charge),
// so the condition decides whether there is anything to repair.
export function getRepairableShips() {
  return (shipsStore.all.value ?? [])
    .filter(
      x =>
        x.flightId === null &&
        x.condition < 1 &&
        getEntityNaturalIdFromAddress(x.address) === shipRepairStation,
    )
    .sort((a, b) => a.condition - b.condition);
}

export function getSelectedShips(ids: string[] | undefined) {
  return getRepairableShips().filter(x => ids?.includes(x.id));
}

export function computeShipRepairBill(ships: PrunApi.Ship[]) {
  const bill: Record<string, number> = {};
  for (const { material, amount } of ships.flatMap(x => x.repairMaterials)) {
    bill[material.ticker] = (bill[material.ticker] ?? 0) + amount;
  }
  return bill;
}

// The game takes the whole repair from one store at the ship's location. It does not
// combine the cargo hold with the warehouse.
export function hasRepairMaterials(ship: PrunApi.Ship) {
  const cargo = storagesStore.getById(ship.idShipStore);
  if (cargo === undefined) {
    return false;
  }
  return (storagesStore.all.value ?? [])
    .filter(
      x => repairStoreTypes.includes(x.type) && (x.id === cargo.id || atSameLocation(x, cargo)),
    )
    .some(store =>
      ship.repairMaterials.every(({ material, amount }) =>
        store.items.some(
          x => x.quantity?.material.ticker === material.ticker && x.quantity.amount >= amount,
        ),
      ),
    );
}
