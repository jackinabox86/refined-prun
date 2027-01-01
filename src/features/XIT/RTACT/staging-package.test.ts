import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PRODUCTION_HOST, STAGING_HOST } from './rt-host';
import { buildStagingPackage } from './staging-package';

describe('buildStagingPackage', () => {
  const spec = 'ZV-307d\nANT\n';

  it('does not build a package off the APEX game hosts', () => {
    const result = buildStagingPackage('example.com', '', spec);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result).not.toHaveProperty('pkg');
  });

  it('builds a package on the production host', () => {
    expect(buildStagingPackage(PRODUCTION_HOST, '', spec).ok).toBe(true);
  });

  it('builds a package on the staging host', () => {
    const result = buildStagingPackage(STAGING_HOST, '', spec);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.pkg.actions[0].type).toBe('Staging RT');
    expect(result.pkg.actions[0].routeSpec).toBe(spec);
  });
});

const here = dirname(fileURLToPath(import.meta.url));

describe('RT_BUILD source order', () => {
  const source = readFileSync(join(here, 'RT_BUILD.ts'), 'utf8');
  const execute = source.slice(source.indexOf('execute: async ctx'));

  it('blocks off the APEX game hosts before it requests a tile', () => {
    expect(execute.indexOf('rtRunBlock')).toBeGreaterThan(-1);
    expect(execute.indexOf('rtRunBlock')).toBeLessThan(execute.indexOf('requestTile('));
  });

  // A retry after the route id lookup must not click CREATE ROUTE again: that makes a second route.
  it('clicks CREATE ROUTE in a phase of its own, apart from the route id lookup', () => {
    const click = execute.indexOf("clickControl(list.anchor, 'CREATE ROUTE')");
    const lookup = execute.indexOf('const created = await retryOn');
    const logged = execute.indexOf('log.info(`Created');
    expect(click).toBeGreaterThan(-1);
    expect(click).toBeLessThan(lookup);
    expect(execute.slice(lookup, logged)).not.toContain('clickControl');
  });

  // A game failure must pause the build for a retry, not end the run. Only the host check and a
  // linked route that no longer exists may end it, both before the first change.
  it('ends the run only before the first change', () => {
    expect(execute.split(/\bfail\(/).length - 1).toBe(2);
    expect(execute.lastIndexOf('fail(')).toBeLessThan(execute.indexOf('CREATE ROUTE'));
    expect(execute).not.toMatch(/\bassert\(/);
  });
});

describe('route-dom click path', () => {
  const source = readFileSync(join(here, 'route-dom.ts'), 'utf8');
  const clickControl = source.slice(source.indexOf('export async function clickControl'));
  const modeWord = source.slice(source.indexOf('async function clickModeWord'));

  it('selects the control before clicking it', () => {
    expect(clickControl.indexOf('selectControlLabel')).toBeLessThan(
      clickControl.indexOf('clickElement'),
    );
  });

  it('refuses SAVE before a mode-word click', () => {
    expect(modeWord.indexOf('assertEditorClick')).toBeGreaterThan(-1);
    expect(modeWord.indexOf('assertEditorClick')).toBeLessThan(modeWord.indexOf('clickElement'));
  });
});

// Every change to a game route needs its own ACT press before it.
describe('route-apply gates', () => {
  const source = readFileSync(join(here, 'route-apply.ts'), 'utf8');

  it.each([
    ['pressOnce', 'await clickElement(button)'],
    ['pressOnce', 'reorder(op.movedId'],
    ['addStop', 'pressAddWaypoint('],
    ['addStep', 'await clickElement(button)'],
    ['editAndSave', 'await clickEditorSave('],
    ['setLoop', 'await pressLoopSwitch('],
  ])('%s waits for ACT before %s', (name, change) => {
    const start = source.indexOf(`async function ${name}(`);
    const body = source.slice(start, source.indexOf('\n}\n', start));
    // Before the gate, editAndSave opens the editor, which changes nothing in the game.
    const gate = body.indexOf('await ctx.waitAct(');
    expect(start).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(-1);
    expect(body.indexOf(change)).toBeGreaterThan(gate);
  });

  it('checks the add-waypoint gate before clicking ADD WAYPOINT', () => {
    const gate = source.indexOf('if (!shouldClickAddWaypoint');
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(source.indexOf("clickControl(tile.anchor, 'ADD WAYPOINT'"));
  });
});
