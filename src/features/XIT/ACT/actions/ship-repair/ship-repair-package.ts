import { shipRepairExchanges } from '@src/features/XIT/ACT/material-groups/ship-repair/bill';

// Every exchange is always listed, because the package must not change while it runs. An
// exchange with no damaged ship shows no configuration and generates no steps.
export const shipRepairPackage: UserData.ActionPackageData = {
  global: { name: 'Repair Ships at Exchanges' },
  groups: shipRepairExchanges.map(x => ({
    type: 'Ship Repair',
    name: x.station,
    planet: x.station,
  })),
  actions: shipRepairExchanges.flatMap((x): UserData.ActionData[] => [
    {
      type: 'CX Buy',
      name: `Buy ${x.station}`,
      group: x.station,
      exchange: x.exchange,
      useCXInv: true,
    },
    { type: 'Ship Repair', name: `Repair ${x.station}`, group: x.station },
  ]),
};
