import { getAlertAddress, getAlertData } from '@src/core/alert-data';
import {
  getEntityNameFromAddress,
  isPlanetLine,
  isStationLine,
  isSystemLine,
} from '@src/infrastructure/prun-api/data/addresses';
import { contractsStore } from '@src/infrastructure/prun-api/data/contracts';
import { materialsStore } from '@src/infrastructure/prun-api/data/materials';
import { shipRoutesStore } from '@src/infrastructure/prun-api/data/ship-routes';
import { shipsStore } from '@src/infrastructure/prun-api/data/ships';
import { lookupLocalization } from '@src/infrastructure/prun-ui/i18n';

interface NamedEntity {
  id?: string;
  name?: string;
  naturalId?: string;
}

// The game shows the same placeholder for a value it cannot resolve.
const unknown = '--';

// Private-use characters around a place name, so it can be found again after
// the template has placed it in the sentence.
const placeStart = '\uE000';
const placeEnd = '\uE001';

interface AlertTextPart {
  text: string;
  isPlace: boolean;
}

export function getAlertText(alert: PrunApi.Alert) {
  return getAlertTextParts(alert)
    .map(x => x.text)
    .join('');
}

export function getAlertTextParts(alert: PrunApi.Alert): AlertTextPart[] {
  return formatAlert(alert)
    .split(new RegExp(`(${placeStart}.*?${placeEnd})`))
    .filter(x => x !== '')
    .map(x =>
      x.startsWith(placeStart)
        ? { text: x.slice(1, -1), isPlace: true }
        : { text: x, isPlace: false },
    );
}

// Builds the sentence the game's notification panel shows, from the game's own
// localized template. Materials show as tickers.
function formatAlert(alert: PrunApi.Alert) {
  try {
    const template = lookupLocalization(L.Alert, alert.type) as ParametrizedLocalizationLeaf<
      Record<string, string | number>
    >;
    return template(getTemplateParameters(alert)) ?? readableType(alert.type);
  } catch (error) {
    // One template with an unexpected parameter must not take the list down.
    console.error(error);
    return readableType(alert.type);
  }
}

function readableType(type: string) {
  const words = type.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Template parameter names mean the same thing in every template except `type`,
// so one set of values serves them all.
function getTemplateParameters(alert: PrunApi.Alert) {
  const number = (key: string) => getAlertData<number>(alert, key) ?? 1;
  const name = (key: string) => entityName(getAlertData<NamedEntity>(alert, key));
  const gateway = (key: string) => placeName(name(key));
  const address = (key: string) => addressName(getAlertAddress(alert, key));
  const pair = getAlertData<{ base: PrunApi.Currency; quote: PrunApi.Currency }>(alert, 'pair');
  const shipId = getAlertData<string>(alert, 'shipId');
  const ship = shipsStore.getById(shipId);
  const shipName = firstText(
    ship?.name,
    ship?.registration,
    getAlertData<string>(alert, 'registration'),
  );
  const motionId = getAlertData<string>(alert, 'motionId');
  const originGateway = getAlertAddress(alert, 'originGatewayAddress');

  return {
    address: address('address'),
    addressName: address('address'),
    amount: number('amount'),
    category: localize(L.ExpertiseCategory, getAlertData(alert, 'expertiseCategory')).toLowerCase(),
    commodity: materialName(getAlertData(alert, 'commodity')),
    companyName: name('company'),
    conditionType: conditionType(alert),
    contract: contractId(alert),
    corporationName: name('corporation'),
    count: number('count'),
    destination: address('destination'),
    destinationGateway: gateway('destinationGateway'),
    exchangeName: exchangeName(getAlertData(alert, 'exchange')),
    gateway: gateway('gateway'),
    infrastructure: name('infrastructure'),
    inviteeName: name('invitee'),
    level: number('level'),
    material: materialName(getAlertData(alert, 'material')),
    motionId: firstText(motionId, alert.naturalId),
    motionName: firstText(getAlertData<string>(alert, 'motionName'), motionId, alert.naturalId),
    motionStatus: localize(
      L.MotionStatus,
      getAlertData<string>(alert, 'motionStatus')?.toLowerCase(),
    ),
    naturalId: alert.naturalId,
    originAddress: addressName(originGateway && { lines: originGateway.lines.slice(0, -1) }),
    originGateway: gateway('originGateway'),
    otherGateway: gateway('otherGateway'),
    pair: pair ? `${pair.base.code}/${pair.quote.code}` : unknown,
    partner: partnerName(getAlertData(alert, 'partner')),
    planetName: address('planet'),
    programName: localize(L.CoGCProgram, getAlertData(alert, 'program')),
    project: localize(L.PlanetaryProjects, getAlertData(alert, 'project')),
    quantity: number('quantity'),
    registration: shipName,
    route: routeName(shipId, getAlertData(alert, 'routeId')),
    ship: shipName,
    state: localize(L.InfrastructureOperationalState, getAlertData(alert, 'state')),
    trades: number('trades'),
    type: typeName(alert),
    user: getAlertData<{ username?: string }>(alert, 'user')?.username ?? unknown,
  };
}

function firstText(...values: (string | null | undefined)[]) {
  return values.find(x => x !== undefined && x !== null && x !== '') ?? unknown;
}

function typeName(alert: PrunApi.Alert) {
  const type = getAlertData<string>(alert, 'type');
  if (!type) {
    return unknown;
  }
  switch (alert.type) {
    case 'CORPORATION_PROJECT_FINISHED':
      return localize(L.CorporationProject, type.toLowerCase());
    case 'POPULATION_PROJECT_UPGRADED':
      return localize(L.Reactor, `${type}_name`);
    default:
      return localize(L.InfrastructureType, type);
  }
}

function localize<T>(node: T, key?: string | null) {
  if (!key) {
    return unknown;
  }
  return (lookupLocalization(node, key) as LiteralLocalizationLeaf)() ?? key;
}

function materialName(name?: string | null) {
  return materialsStore.getByName(name)?.ticker ?? name ?? unknown;
}

function entityName(entity?: NamedEntity | null) {
  return firstText(entity?.name, entity?.naturalId);
}

// A government partner arrives without a name, and its planet is not in a store.
function partnerName(partner?: PrunApi.ContractPartner | null) {
  return partner && !partner.name ? 'Planetary Government' : entityName(partner);
}

function contractId(alert: PrunApi.Alert) {
  return firstText(
    getAlertData<string>(alert, 'contract'),
    getAlertContract(alert)?.localId,
    alert.naturalId,
  );
}

function getAlertContract(alert: PrunApi.Alert) {
  return contractsStore.getByLocalId(alert.naturalId) ?? contractsStore.getById(alert.naturalId);
}

function conditionType(alert: PrunApi.Alert) {
  const conditionId = getAlertData<string>(alert, 'condition');
  if (!conditionId) {
    return unknown;
  }
  const condition = getAlertContract(alert)?.conditions.find(x => x.id === conditionId);
  return localize(L.ConditionType, condition && `CONDITION_${condition.type}`);
}

function routeName(shipId?: string | null, routeId?: string | null) {
  const route = shipId ? shipRoutesStore.getByShipId(shipId)?.route : undefined;
  if (route === undefined || route.id !== routeId) {
    return unknown;
  }
  return firstText(route.name, route.naturalId);
}

function placeName(name: string) {
  return name === unknown ? name : `${placeStart}${name}${placeEnd}`;
}

// Such as "Antares Station Commodity Exchange".
function exchangeName(exchange?: NamedEntity | null) {
  return entityName(exchange).replace(/^.+? Station\b/, placeName);
}

function addressName(address?: PrunApi.Address) {
  const last = address?.lines.at(-1);
  if (last === undefined) {
    return unknown;
  }
  if (last.type !== 'ORBIT' && !isPlanetLine(last) && !isStationLine(last)) {
    // A system, or a satellite such as a gateway.
    return placeName(entityName(last.entity));
  }
  return placeName(
    getEntityNameFromAddress(address) ?? entityName(address!.lines.find(isSystemLine)?.entity),
  );
}
