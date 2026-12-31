import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULTS,
  DEFAULT_SORT_DIRECTION_BY_KEY,
  FLT_FUEL_HEADER_LABEL,
  FLT_REFUEL_BUFFER_COMMAND,
  FLT_REPAIR_HEADER_LABEL,
  FLT_SHIP_REPAIR_BUFFER_COMMAND,
  showFuelColumn,
} from './defaults';

vi.mock('@src/infrastructure/prun-ui/buffers', () => ({
  showBuffer: vi.fn(),
}));

import { showBuffer } from '@src/infrastructure/prun-ui/buffers';
import { openRefuelAllExchanges, openShipRepairs } from './header-actions';

const here = dirname(fileURLToPath(import.meta.url));

function productSource(name: string) {
  return readFileSync(join(here, name), 'utf8');
}

describe('XIT FLT unconfigured defaults', () => {
  it('enables name, cargo, eta, and fuel', () => {
    expect(DEFAULTS.showColName).toBe(true);
    expect(DEFAULTS.showColCargo).toBe(true);
    expect(DEFAULTS.showColTime).toBe(true);
    expect(DEFAULTS.showColFuel).toBe(true);
    expect(DEFAULTS.showColShipClass).toBe(false);
    expect(DEFAULTS.showColSize).toBe(false);
    expect(DEFAULTS.showColCargoSize).toBe(false);
    expect(DEFAULTS.showColRepair).toBe(false);
    expect(DEFAULTS.showColProblems).toBe(false);
  });

  it('uses cargo layout and status ascending (soonest ETA first)', () => {
    expect(DEFAULTS.layoutMode).toBe('cargo');
    expect(DEFAULTS.primarySortKey).toBe('status');
    expect(DEFAULT_SORT_DIRECTION_BY_KEY.status).toBe('asc');
    expect(DEFAULT_SORT_DIRECTION_BY_KEY.eta).toBe('asc');
  });
});

describe('XIT FLT fuel header', () => {
  it('opens XIT REFUELACT through the action FLT wires', () => {
    expect(FLT_REFUEL_BUFFER_COMMAND).toBe('XIT REFUELACT');
    vi.mocked(showBuffer).mockClear();
    openRefuelAllExchanges();
    expect(showBuffer).toHaveBeenCalledWith('XIT REFUELACT');
  });

  it('keeps the fuel column gated in visibility, header, and body', () => {
    expect(showFuelColumn(true)).toBe(true);
    expect(showFuelColumn(false)).toBe(false);

    const flt = productSource('FLT.vue');
    const header = productSource('HeaderActionButton.vue');

    expect(flt).toContain('return showFuelColumn(showColFuel.value)');
    expect(flt).toContain('v-else-if="col === \'fuel\'"');
    expect(flt.match(/v-else-if="col === 'fuel'"/g)?.length).toBe(2);
    expect(flt).toContain(':label="FLT_FUEL_HEADER_LABEL" @action="openRefuelAllExchanges"');
    expect(flt).not.toMatch(/>\s*REFUEL\s*</);
    expect(flt).toMatch(/colProblems[\s\S]*?>\s*Problems\s*</);

    expect(FLT_FUEL_HEADER_LABEL).toBe('Fuel');
    expect(header).toContain('{{ label }}');
    expect(header).toMatch(/<PrunButton[^>]*dark[^>]*inline/);
    expect(header).toContain('font-size: inherit');
    expect(header).toContain('text-transform: none');
    expect(header).not.toContain('font-weight: inherit');
    expect(header).not.toContain('color: inherit');
    expect(header).not.toContain('background: none');
    expect(header).not.toContain('C.type.typeRegular');
    expect(header).not.toContain('font-size: 12px');
    expect(header).toMatch(/<PrunButton[^>]*@click\.stop="emit\('action'\)"/);
    expect(header).not.toMatch(/>\s*REFUEL\s*</);
  });
});

describe('XIT FLT repair header', () => {
  it('opens XIT SHIPREPAIRACT through the action FLT wires', () => {
    expect(FLT_SHIP_REPAIR_BUFFER_COMMAND).toBe('XIT SHIPREPAIRACT');
    vi.mocked(showBuffer).mockClear();
    openShipRepairs();
    expect(showBuffer).toHaveBeenCalledWith('XIT SHIPREPAIRACT');

    expect(FLT_REPAIR_HEADER_LABEL).toBe('Repair');
    expect(productSource('FLT.vue')).toContain(
      ':label="FLT_REPAIR_HEADER_LABEL" @action="openShipRepairs"',
    );
  });
});

describe('XIT FLT route indicator placement', () => {
  it('puts the route dot in TimeCell and drops the Route column', () => {
    const flt = productSource('FLT.vue');
    const timeCell = productSource('TimeCell.vue');

    expect(flt).not.toContain('showColRoute');
    expect(flt).not.toMatch(/>\s*ROUTE\s*</);
    expect(flt).not.toContain('colRoute');
    expect(flt).not.toContain('routeDot');
    expect(flt).toContain('request.shipRoutes()');

    expect(timeCell).toContain('getFltRouteIndicatorColor');
    expect(timeCell).toContain('getFltRouteLabel');
    expect(timeCell).toContain('routeDot');
    expect(timeCell).toContain('countdownRow');
    expect(timeCell).toContain('width: 0.7em');
    expect(timeCell).toContain('height: 0.7em');
  });

  it('shows red or orange route problems in the PROBLEMS column, not green active routes', () => {
    const flt = productSource('FLT.vue');
    const indicator = productSource('route-indicator.ts');

    expect(flt).toContain('getFltRouteProblemColor');
    expect(flt).toContain('isFltRouteProblem');
    expect(flt).toContain('routeProblemDot');
    expect(flt).toContain('hasRouteProblem');
    expect(flt).toMatch(
      /hasAnyProblems[\s\S]*hasFuelProblem\(x\) \|\|[\s\S]*hasRouteProblem\(x\.ship\.id\)/,
    );
    // PROBLEMS must not reuse the ETA green path — only problem colors.
    expect(flt).not.toContain('getFltRouteIndicatorColor');
    expect(indicator).toContain("state === 'BLOCKED' || state === 'STEP_BLOCKED'");
    expect(indicator).toContain('getFltRouteProblemColor');
  });
});

describe('XIT FLT undocked buffer size', () => {
  it('defaults undocked width to 500 and keeps height at the generic 300', () => {
    expect(productSource('FLEET.ts')).toContain('bufferSize: [500, 300]');
  });
});

describe('XIT FLT name modifiers', () => {
  it('registers an optional system or planet identifier and a dynamic title', () => {
    const fleet = productSource('FLEET.ts');
    expect(fleet).toContain("optionalParameters: 'System or Planet Identifier'");
    expect(fleet).toContain('resolveFltLocationFilter(parameters)');
    expect(fleet).toContain('formatFltLocationFilter(filter)');
  });

  it('filters FLT.vue rows through the location helper and XIT parameters', () => {
    const flt = productSource('FLT.vue');
    expect(flt).toContain('useXitParameters');
    expect(flt).toContain('resolveFltLocationFilter(parameters)');
    expect(flt).toContain(
      'shipMatchesLocationFilter(getShipLocationAddress(x.ship, flight), filter)',
    );
    expect(flt).toContain('locationFilterUnresolved');
  });
});
