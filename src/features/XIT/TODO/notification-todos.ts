import { userData } from '@src/store/user-data';
import { createId } from '@src/store/create-id';
import { getAlertCommand } from '@src/core/alert-command';
import { getAlertText } from '@src/core/alert-text';
import removeArrayElement from '@src/utils/remove-array-element';

// XIT TODO finds a list by the start of its id, so XIT TODO NOTS opens this one
// even after the player renames it.
export const notificationTodoListId = 'NOTS';

export function getNotificationTodoList() {
  return (
    userData.todo.find(x => x.id === notificationTodoListId) ??
    userData.todo.find(x => x.name === notificationTodoListId)
  );
}

export function ensureNotificationTodoList() {
  const list = getNotificationTodoList();
  if (list !== undefined) {
    return list;
  }
  userData.todo.push({ id: notificationTodoListId, name: notificationTodoListId, tasks: [] });
  return getNotificationTodoList()!;
}

export function getNotificationTodo(alertId: string) {
  return getNotificationTodoList()?.tasks.find(x => x.alertId === alertId);
}

export function toggleNotificationTodo(alert: PrunApi.Alert) {
  const list = ensureNotificationTodoList();
  const existing = list.tasks.find(x => x.alertId === alert.id);
  if (existing !== undefined) {
    removeArrayElement(list.tasks, existing);
    return;
  }
  // The game deletes old notifications, so the task keeps its own copy of the
  // text and the command.
  const task: UserData.Task = {
    id: createId(),
    type: 'Text',
    text: getAlertText(alert),
    alertId: alert.id,
  };
  const command = getAlertCommand(alert);
  if (command !== undefined) {
    task.command = command;
  }
  list.tasks.push(task);
}
