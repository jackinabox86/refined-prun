import { notificationClickCommand } from '@src/infrastructure/prun-ui/notification-click-commands';
import {
  isPlanetLine,
  isStationLine,
  isSystemLine,
} from '@src/infrastructure/prun-api/data/addresses';
import { getAlertAddress, getAlertData } from '@src/core/alert-data';

type CommandResolver = (alert: PrunApi.Alert) => string | undefined;

// The buffer a notification opens: the replacement of an enabled NOTS feature,
// or the game's own target.
export function getAlertCommand(alert: PrunApi.Alert) {
  return notificationClickCommand(alert) ?? gameCommands[alert.type]?.(alert);
}

// Mirrors the click targets in the game's notification panel. The game opens
// nothing for the types marked below, so those get the closest buffer.
const gameCommands: Partial<Record<PrunApi.AlertType, CommandResolver>> = {
  ADMIN_CENTER_ELECTION_REMINDER: atPlanet('ADM'),
  ADMIN_CENTER_ELECTION_STARTED: atPlanet('ADM'),
  ADMIN_CENTER_GOVERNOR_ELECTED: atPlanet('ADM'),
  ADMIN_CENTER_NO_GOVERNOR_ELECTED: atPlanet('ADM'),
  ADMIN_CENTER_RUN_SUCCEEDED: atPlanet('ADM'),
  ADMIN_CENTER_MOTION_ENDED: byNaturalId('MOTS'),
  ADMIN_CENTER_MOTION_VOTING_STARTED: byNaturalId('MOTS'),
  ADMIN_CENTER_MOTION_PASSED: x => {
    const location = lastNaturalId(getAlertAddress(x, 'address'));
    return location && x.naturalId ? `MOT l-${location} m-${x.naturalId}` : undefined;
  },
  COGC_PROGRAM_CHANGED: byShortId('COGC'),
  COGC_STATUS_CHANGED: byShortId('COGC'),
  COGC_UPKEEP_STARTED: byShortId('COGC'),
  COMEX_ORDER_FILLED: byShortId('CXO'),
  COMEX_TRADE: byShortId('CXO'),
  COMEX_PICKUP_CONTRACT_CREATED: byShortId('CONT'),
  CONTRACT_CONDITION_FULFILLED: byShortId('CONT'),
  CONTRACT_CONDITION_PICKUP_CONDITION_PENDING: byShortId('CONT'),
  CONTRACT_CONTRACT_BREACHED: byShortId('CONT'),
  CONTRACT_CONTRACT_CANCELLED: byShortId('CONT'),
  CONTRACT_CONTRACT_CLOSED: byShortId('CONT'),
  CONTRACT_CONTRACT_EXTENDED: byShortId('CONT'),
  CONTRACT_CONTRACT_RECEIVED: byShortId('CONT'),
  CONTRACT_CONTRACT_REJECTED: byShortId('CONT'),
  CONTRACT_CONTRACT_TERMINATED: byShortId('CONT'),
  CONTRACT_CONTRACT_TERMINATION_REQUESTED: byShortId('CONT'),
  CONTRACT_DEADLINE_EXCEEDED_WITH_CONTROL: byShortId('CONT'),
  CONTRACT_DEADLINE_EXCEEDED_WITHOUT_CONTROL: byShortId('CONT'),
  CORPORATION_MANAGER_INVITE_ACCEPTED: () => 'CORPIVS',
  CORPORATION_MANAGER_INVITE_REJECTED: () => 'CORPIVS',
  // No game target.
  CORPORATION_MANAGER_SHAREHOLDER_LEFT: () => 'CORP',
  // No game target.
  CORPORATION_PROJECT_FINISHED: () => 'CORP',
  CORPORATION_SHAREHOLDER_DIVIDEND_RECEIVED: () => 'FIN',
  CORPORATION_SHAREHOLDER_INVITE_RECEIVED: () => 'CORP',
  FOREX_ORDER_FILLED: byShortId('FXO'),
  FOREX_TRADE: byShortId('FXO'),
  GATEWAY_JUMP_ABORTED_LINK_CHANGED: byNaturalId('SFC'),
  GATEWAY_JUMP_ABORTED_LINK_NOT_ESTABLISHED: byNaturalId('SFC'),
  GATEWAY_JUMP_ABORTED_MISSING_FUNDS: byNaturalId('SFC'),
  GATEWAY_JUMP_ABORTED_NO_CAPACITY: byNaturalId('SFC'),
  GATEWAY_JUMP_ABORTED_NO_FUEL: byNaturalId('SFC'),
  GATEWAY_JUMP_ABORTED_NOT_OPERATIONAL: byNaturalId('SFC'),
  GATEWAY_LINK_ESTABLISHED: byEntity('GTW', 'gateway'),
  GATEWAY_LINK_REQUEST_RECEIVED: byEntity('GTW', 'destinationGateway'),
  GATEWAY_LINK_UNLINKED: byEntity('GTW', 'gateway'),
  // No game target.
  INFRASTRUCTURE_OPERATIONAL_STATE_CHANGED: byEntity('INFU', 'infrastructure'),
  INFRASTRUCTURE_PROJECT_COMPLETED: byShortId('PLI'),
  // No game target.
  INFRASTRUCTURE_UPGRADE_COMPLETED: byEntity('INFU', 'infrastructure'),
  INFRASTRUCTURE_UPKEEP_PHASE_STARTED: byEntity('INFU', 'infrastructure'),
  LOCAL_MARKET_AD_ACCEPTED: byShortId('CONT'),
  LOCAL_MARKET_AD_EXPIRED: x => {
    const location = lastNaturalId(getAlertAddress(x, 'address'));
    return location && x.naturalId ? `LMA ${location}/${x.naturalId}` : undefined;
  },
  PLANETARY_PROJECT_FINISHED: byShortId('PLI'),
  POPULATION_PROJECT_UPGRADED: x => {
    const planet = planetNaturalId(getAlertAddress(x, 'address'));
    const ticker = getAlertData<string>(x, 'ticker');
    return planet && ticker ? `POPID p-${planet} t-${ticker}` : undefined;
  },
  POPULATION_REPORT_AVAILABLE: byShortId('POPR'),
  PRODUCTION_ORDER_FINISHED: byShortId('PRODQ'),
  RELEASE_NOTES: x => {
    const link = getAlertData<string>(x, 'link');
    return link ? `EXTLNK ${link}` : undefined;
  },
  SHIP_FLIGHT_ENDED: x => destinationCommand(getAlertAddress(x, 'destination')),
  SHIP_ROUTE_EXECUTION_COMPLETED: byNaturalId('SHP'),
  SHIP_ROUTE_EXECUTION_ABORTED_NOT_FLYABLE: byNaturalId('SHP'),
  SHIP_ROUTE_EXECUTION_ABORTED_NO_LICENSE: byNaturalId('SHP'),
  SHIP_ROUTE_SHIPMENT_TOO_LARGE: byNaturalId('SHP'),
  SHIP_ROUTE_SHIPMENT_NOT_UNLOADED: byNaturalId('SHP'),
  SHIPYARD_PROJECT_FINISHED: byShortId('SHYP'),
  SITE_EXPERT_DROPPED: byShortId('EXP'),
  TUTORIAL_TASK_FINISHED: () => 'HELP',
  // The game opens an overlay instead of a buffer.
  USER_CONVERSION_REMINDER_LICENSE: () => 'LIC',
  USER_LICENSE_ABOUT_TO_EXPIRE: () => 'LIC',
  USER_LICENSE_EXPIRED: () => 'LIC',
  USER_LICENSE_GIFT_RECEIVED: () => 'GIFT',
  USER_STEAM_REVIEW: () => 'STEAM',
  WAREHOUSE_STORE_LOCKED_INSUFFICIENT_FUNDS: atAddress('WAR'),
  WAREHOUSE_STORE_UNLOCKED: atAddress('WAR'),
  WELCOME: () => 'HELP',
  WORKFORCE_LOW_SUPPLIES: atAddress('BS'),
  // No game target.
  WORKFORCE_OUT_OF_SUPPLIES: atAddress('BS'),
  // No game target.
  WORKFORCE_UNSATISFIED: atAddress('BS'),
};

function byNaturalId(command: string): CommandResolver {
  return x => (x.naturalId ? `${command} ${x.naturalId}` : undefined);
}

function byShortId(command: string): CommandResolver {
  return x => (x.naturalId ? `${command} ${x.naturalId.substring(0, 8)}` : undefined);
}

function byEntity(command: string, key: string): CommandResolver {
  return x => {
    const naturalId = getAlertData<{ naturalId?: string }>(x, key)?.naturalId;
    return naturalId ? `${command} ${naturalId}` : undefined;
  };
}

function atPlanet(command: string): CommandResolver {
  return x => {
    const planet = planetNaturalId(getAlertAddress(x, 'planet'));
    return planet ? `${command} ${planet}` : undefined;
  };
}

function atAddress(command: string): CommandResolver {
  return x => {
    const location = lastNaturalId(getAlertAddress(x, 'address'));
    return location ? `${command} ${location}` : undefined;
  };
}

function destinationCommand(destination?: PrunApi.Address) {
  const last = destination?.lines.at(-1);
  const naturalId = last?.entity?.naturalId;
  if (naturalId?.startsWith('GTW-')) {
    return `GTW ${naturalId}`;
  }
  if (isStationLine(last)) {
    return `STNS ${naturalId}`;
  }
  if (isPlanetLine(last)) {
    return `PLI ${naturalId}`;
  }
  const system = destination?.lines.find(isSystemLine)?.entity.naturalId;
  return system ? `MS ${system}` : undefined;
}

function planetNaturalId(address?: PrunApi.Address) {
  return address?.lines.find(isPlanetLine)?.entity.naturalId;
}

function lastNaturalId(address?: PrunApi.Address) {
  return address?.lines.at(-1)?.entity?.naturalId;
}
