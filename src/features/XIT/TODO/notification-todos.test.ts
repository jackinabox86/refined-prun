import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getNotificationTodo,
  getNotificationTodoList,
  toggleNotificationTodo,
} from '@src/features/XIT/TODO/notification-todos';
import { userData } from '@src/store/user-data';

vi.mock('@src/core/alert-text', () => ({ getAlertText: () => 'Ship arrived.' }));

const alert = {
  id: 'a1',
  type: 'SHIP_ROUTE_EXECUTION_COMPLETED',
  naturalId: 'AVI-1',
  data: [],
} as unknown as PrunApi.Alert;

describe('notification to-dos', () => {
  beforeEach(() => {
    userData.todo = [];
  });

  it('creates the NOTS list and copies the text and command', () => {
    toggleNotificationTodo(alert);
    expect(userData.todo).toHaveLength(1);
    expect(userData.todo[0]).toMatchObject({ id: 'NOTS', name: 'NOTS' });
    expect(getNotificationTodo('a1')).toMatchObject({
      type: 'Text',
      text: 'Ship arrived.',
      command: 'SHP AVI-1',
    });
  });

  it('removes the to-do on a second click', () => {
    toggleNotificationTodo(alert);
    toggleNotificationTodo(alert);
    expect(getNotificationTodo('a1')).toBeUndefined();
    expect(userData.todo).toHaveLength(1);
  });

  it('follows a renamed list, and adopts one the player already named NOTS', () => {
    toggleNotificationTodo(alert);
    userData.todo[0].name = 'Renamed';
    expect(getNotificationTodo('a1')).toBeDefined();

    userData.todo = [{ id: 'abc', name: 'NOTS', tasks: [] }];
    toggleNotificationTodo(alert);
    expect(userData.todo).toHaveLength(1);
    expect(getNotificationTodoList()!.id).toBe('abc');
  });
});
