import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { storagesStore } from '@src/infrastructure/prun-api/data/storage';
import { warehousesStore } from '@src/infrastructure/prun-api/data/warehouses';
import { getEntityNaturalIdFromAddress } from '@src/infrastructure/prun-api/data/addresses';
import { atSameLocation } from '@src/features/XIT/ACT/actions/utils';

export const shipRepairExchanges = [
  { station: 'ANT', exchange: 'AI1' },
  { station: 'BEN', exchange: 'CI1' },
  { station: 'MOR', exchange: 'NC1' },
  { station: 'HRT', exchange: 'IC1' },
  { station: 'HUB', exchange: 'NC2' },
  { station: 'ARC', exchange: 'CI2' },
];

// The stores the game looks in for repair materials.
const repairStoreTypes = ['STORE', 'SHIP_STORE', 'WAREHOUSE_STORE'];

// Damaged ships docked at an exchange, worst first across all exchanges.
export function getRepairableShips() {
  return shipRepairExchanges
    .flatMap(({ station }) => getShipsAt(station).map(ship => ({ ship, station })))
    .sort((a, b) => a.ship.condition - b.ship.condition);
}

// An undamaged ship still lists repair materials (a fixed MFK and FLP charge),
// so the condition decides whether there is anything to repair.
function getShipsAt(station: string) {
  // A repair cannot use what is bought at an exchange where the player has no warehouse.
  if (warehousesStore.getByEntityNaturalId(station) === undefined) {
    return [];
  }
  return (shipsStore.all.value ?? []).filter(
    x =>
      x.flightId === null &&
      x.condition < 1 &&
      getEntityNaturalIdFromAddress(x.address) === station,
  );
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
