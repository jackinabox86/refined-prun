import { Logger } from '@src/features/XIT/ACT/runner/logger';

export interface ActionPackageConfig {
  materialGroups: Record<string, unknown>[];
  actions: Record<string, unknown>[];
}

export interface ActionStep {
  type: string;
}

export interface ActionRunnerContext<T> {
  data: T;
  log: Logger;
}

export interface MaterialGroupGenerateContext<TConfig>
  extends ActionRunnerContext<UserData.MaterialGroupData> {
  config: TConfig;
  setStatus: (status: string) => void;
  setPrices: (prices: Record<string, number>) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AssertFn = (condition: any, message: string) => asserts condition;

export interface ActionStepGenerateContext<TConfig>
  extends ActionRunnerContext<UserData.ActionData> {
  config: TConfig;
  packageName: string;
  preview: boolean;
  fail: (message?: string) => void;
  assert: AssertFn;
  getMaterialGroup: (name: string | undefined) => Promise<Record<string, number> | undefined>;
  getMaterialGroupPrices: (name: string | undefined) => Record<string, number> | undefined;
  getMaterialGroupPlanet: (name: string | undefined) => string | undefined;
  // What the player configured for a group, for actions that need more than its bill.
  getMaterialGroupConfig: (name: string | undefined) => unknown;
  emitStep: (step: ActionStep) => void;
  state: {
    WAR: {
      [exchange: string]: {
        [mat: string]: number;
      };
    };
    // CX stock held back for running routes, per exchange, already left out of WAR.
    routeHeld: {
      [exchange: string]: {
        [mat: string]: number;
      };
    };
    // What the running routes need beyond the stock there, per exchange. Only Route
    // Restock buys it.
    routeShort: {
      [exchange: string]: {
        [mat: string]: number;
      };
    };
    // Agent message ids handed out during this generation pass but not yet posted.
    // Every action generates its steps before any of them run, so the channel history
    // looks identical to all of them and can't keep two ships' chains apart on its own.
    reservedAgentIds: Set<string>;
  };
}

export interface ActionStepExecuteContext<T> extends ActionRunnerContext<T> {
  // False once an earlier step of the same type has started in this run. Only for pauses
  // that space a step from the previous one of its kind — there is nothing to space the
  // first one from.
  isFirstOfType: boolean;
  setStatus: (status: string) => void;
  waitAct: (status?: string, opts?: { actDelayMs?: number }) => Promise<void>;
  // Status + SKIP/CANCEL only. ACT stays gray until the event or skip settles.
  waitSkipOr: (status: string, event: Promise<void>) => Promise<'skip' | 'ready'>;
  // Resolves with the game's error message when recoverable is set, so the step can pause and
  // retry instead of ending the run. Without it, an error ends the run and never returns.
  waitActionFeedback: (
    tile: PrunTile,
    opts?: { recoverable?: boolean },
  ) => Promise<string | undefined>;
  cacheDescription: () => void;
  complete: () => void;
  skip: (opts?: { silent?: boolean }) => void;
  fail: (message?: string) => never;
  assert: AssertFn;
  // Opening a buffer costs the player an ACT click (actGate defaults to true). Pass false
  // when the step has already gated itself and the open must not cost a second one.
  requestTile: (command: string, opts?: { actGate?: boolean }) => Promise<PrunTile | undefined>;
  // The XIT ACT tile running this package — overlays that must be dismissed before Act/Skip.
  actTile: PrunTile;
}

export const configurableValue = 'Configure on Execution';
export const groupTargetPrefix = 'group:';
