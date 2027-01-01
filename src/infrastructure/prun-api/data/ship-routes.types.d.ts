declare namespace PrunApi {
  // Shapes recorded on apex staging, 2026-10-04: SHIP_ROUTES_EXECUTION(S).
  interface ShipRouteExecution {
    shipId: string;
    route: ShipRoute;
    state: ShipRouteExecutionState;
    // The waypoint the ship is flying to or working at.
    waypointIndex: number;
    // The step at that waypoint.
    stepIndex: number;
    flightId: string | null;
    // Set only for a timed step (WAITING).
    stepStartedAt: DateTime | null;
    stepEndsAt: DateTime | null;
  }

  type ShipRouteExecutionState =
    | 'PLANNING'
    | 'AWAITING_MISSION'
    | 'FLYING'
    | 'RUNNING_STEPS'
    | 'WAITING'
    | 'STEP_BLOCKED'
    // Route-level block. Named in the game's execution-state strings; live trigger not yet recorded.
    | 'BLOCKED';

  interface ShipRoute {
    id: string;
    naturalId: string;
    name: string | null;
    created: DateTime;
    repeats: boolean;
    waypoints: ShipRouteWaypoint[];
  }

  interface ShipRouteWaypoint {
    id: string;
    destination: Address;
    landing: boolean;
    // Fractions of full output: 0.25 is the editor's 25%.
    fuelUsageFactor: number;
    reactorUsageFactor: number;
    preferences?: {
      ftlPreference: string;
      useGateways: boolean;
    };
    steps: ShipRouteStep[];
  }

  interface ShipRouteStep {
    id: string;
    // LOAD, UNLOAD, UNLOAD_ALL, REFUEL, UNLOAD_FUEL, WAIT, LOAD_SHIPMENT, UNLOAD_SHIPMENT.
    type: string;
    // WAIT steps only: SECONDS, MINUTES, HOURS or DAYS.
    amount?: number;
    unit?: string;
    // LOAD and UNLOAD.
    material?: Material;
    // LOAD, UNLOAD, REFUEL and UNLOAD_FUEL.
    minimum?: ShipRouteLimit;
    maximum?: ShipRouteLimit;
    // LOAD only.
    retain?: number;
    // LOAD, UNLOAD and UNLOAD_ALL: BASE, WAREHOUSE or BASE_AND_WAREHOUSE.
    stores?: string;
    // REFUEL and UNLOAD_FUEL: STL or FTL.
    fuel?: string;
    // REFUEL only: LOCAL_STORE or SHIP_STORE.
    source?: string;
  }

  interface ShipRouteLimit {
    // ABSOLUTE uses units. CAPACITY means capacity on a load or refuel, all carried on an unload.
    type: string;
    units: number;
  }
}
