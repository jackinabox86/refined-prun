import { describe, expect, it } from 'vitest';
import {
  buildingDays,
  planetDays,
  planetGovBurnBill,
  rankSlots,
  toGovBurnUpkeep,
} from '@src/features/XIT/GOVBURN/utils';

const MS_IN_DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2027, 0, 1);

function upkeep(
  ticker: string,
  duration: number,
  tickInDays: number,
  stored: number,
  storeCapacity: number,
  amount = 0,
) {
  return toGovBurnUpkeep({
    material: { ticker } as PrunApi.Material,
    duration,
    nextTick: { timestamp: now + tickInDays * MS_IN_DAY },
    stored,
    storeCapacity,
    amount,
    currentAmount: 0,
  });
}

function building(ticker: string, upkeeps: UserData.GovBurnUpkeep[]): UserData.GovBurnBuilding {
  return { ticker, type: ticker, projectId: ticker, level: 1, upkeeps };
}

// JAC-216, ZV-194e: the game showed Next Consumption 0 / 0 for every material.
const par = building('PAR', [
  upkeep('DW', 5, 4, 300, 300),
  upkeep('PFE', 5, 4, 0, 60),
  upkeep('FOD', 5, 4, 0, 180),
  upkeep('DEC', 15, 5, 0, 10),
  upkeep('SOI', 15, 5, 0, 100),
]);
const pbh = building('PBH', [
  upkeep('MHP', 5, 4, 0, 30),
  upkeep('OFF', 5, 4, 300, 300),
  upkeep('SP', 15, 5, 0, 40),
]);
const planet: UserData.GovBurnPlanet = {
  naturalId: 'ZV-194e',
  name: 'Antares III e',
  capturedAt: now,
  buildings: [par, pbh],
};

describe('toGovBurnUpkeep', () => {
  it('derives a missing per-tick amount from the 30-day capacity', () => {
    expect(par.upkeeps!.map(x => x.amount)).toEqual([50, 10, 30, 5, 50]);
  });

  it('keeps the amount the game reports', () => {
    expect(upkeep('OFF', 5, 4, 200, 300, 40).amount).toBe(40);
  });
});

describe('newly provisioned building with zero reported amounts', () => {
  it('counts the full reserve instead of only the time to the next tick', () => {
    expect(buildingDays(par, 1, now)).toBe(34);
    expect(buildingDays(pbh, 1, now)).toBe(34);
    expect(planetDays(planet, { PAR: 1, PBH: 1 }, now)).toEqual({ days: 34, hasData: true });
  });

  it('counts down to the next tick when the reserve is empty', () => {
    const empty = building('PAR', [upkeep('DW', 5, 4, 0, 300)]);
    expect(buildingDays(empty, 1, now)).toBe(4);
  });

  it('bills only what the reserve does not cover', () => {
    const stocked = { PAR: rankSlots(par, 1), PBH: rankSlots(pbh, 1) };
    expect(planetGovBurnBill(planet, stocked, 30, now)).toEqual({});

    const unstocked = { PAR: [{ ticker: 'FOD', source: 'manual' as const }] };
    expect(planetGovBurnBill(planet, unstocked, 30, now)).toEqual({ FOD: 180 });
  });
});
