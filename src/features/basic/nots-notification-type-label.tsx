import $style from './nots-notification-type-label.module.css';
import { getPrunId } from '@src/infrastructure/prun-ui/attributes';
import { getAlertTypeLabel } from '@src/core/alert-types';
import { alertsStore } from '@src/infrastructure/prun-api/data/alerts';
import { waitNotificationLoaded } from '@src/infrastructure/prun-ui/notifications';

function onTileReady(tile: PrunTile) {
  subscribe($$(tile.anchor, C.AlertListItem.container), processNotification);
}

async function processNotification(container: HTMLElement) {
  const content = await waitNotificationLoaded(container);

  const id = getPrunId(container);
  const alert = alertsStore.getById(id);
  if (!alert) {
    return;
  }

  const label = getAlertTypeLabel(alert.type);
  if (!label) {
    return;
  }

  const textSpan = _$(content, 'span');
  if (!textSpan) {
    return;
  }

  createFragmentApp(() => (
    <div class={$style.label} style={{ color: label.color }}>
      {label.label}
    </div>
  )).before(textSpan);
}

function init() {
  applyCssRule('NOTS', `.${C.AlertListItem.content}`, $style.content);
  applyCssRule('NOTS', `.${C.AlertListItem.time}`, $style.time);

  tiles.observe('NOTS', onTileReady);
}

features.add(import.meta.url, init, 'NOTS: Adds a colored notification type label.');
