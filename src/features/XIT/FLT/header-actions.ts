import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { FLT_REFUEL_BUFFER_COMMAND, FLT_SHIP_REPAIR_BUFFER_COMMAND } from './defaults';

export function openRefuelAllExchanges() {
  return showBuffer(FLT_REFUEL_BUFFER_COMMAND);
}

export function openShipRepairs() {
  return showBuffer(FLT_SHIP_REPAIR_BUFFER_COMMAND);
}
