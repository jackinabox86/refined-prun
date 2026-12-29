import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fltRepairCommand, fltRouteCommand, fltShipNameCommand } from './ship-commands';

const here = dirname(fileURLToPath(import.meta.url));
const flt = readFileSync(join(here, 'FLT.vue'), 'utf8');
const timeCell = readFileSync(join(here, 'TimeCell.vue'), 'utf8');

describe('XIT FLT ship commands', () => {
  it('opens SHP from the ship name and the Repair cell', () => {
    expect(fltShipNameCommand('AVI-05Y2T')).toBe('SHP AVI-05Y2T');
    expect(fltRepairCommand('AVI-05Y2T')).toBe('SHP AVI-05Y2T');
    expect(flt).toContain('showBuffer(fltShipNameCommand(x.ship.registration))');
    expect(flt).toContain('showBuffer(fltRepairCommand(x.ship.registration))');
  });

  it('opens RTE from every route dot without reaching the SFC click around it', () => {
    expect(fltRouteCommand('AVI-06H7X')).toBe('RTE AVI-06H7X');
    const etaDots = timeCell.match(/<span\s+v-if="routeIndicatorColor"[^>]*>/g);
    expect(etaDots).toHaveLength(2);
    for (const dot of etaDots!) {
      expect(dot).toContain('@click.stop="showBuffer(fltRouteCommand(ship!.registration))"');
    }
    const problemDot = flt.match(/<span\s+v-if="routeProblemColor\(x\.ship\.id\)"[^>]*>/);
    expect(problemDot?.[0]).toContain(
      '@click.stop="showBuffer(fltRouteCommand(x.ship.registration))"',
    );
  });

  it('keeps SFC on the rest of the ETA cell', () => {
    expect(timeCell).toMatch(
      /\$style\.timeColumn" @click\.stop="showBuffer\(`SFC \$\{ship\?\.registration\}`\)"/,
    );
    expect(timeCell.match(/showBuffer\(`SFC /g)).toHaveLength(2);
  });

  it('leaves the other row commands on SFC, SHPI, and SHPF', () => {
    const nameCell = flt.slice(flt.indexOf("col === 'name'"), flt.indexOf("col === 'shipClass'"));
    expect(nameCell).not.toContain('SFC');
    expect(flt.match(/showBuffer\(`SFC \$\{x\.ship\.registration\}`\)/g)).toHaveLength(1);
    expect(flt).toContain('showBuffer(`SHPI ${x.ship.registration}`)');
    expect(flt).toContain('showBuffer(`SHPF ${registration}`)');
  });
});
