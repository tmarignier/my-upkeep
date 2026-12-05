// Daily run: computes the status of every task and notifies the phones of
// the tasks that just became "soon" or "overdue". A timer checks every 15
// minutes, so a missed day (add-on stopped) is caught up at the next check.
import type { Db } from './database.ts';
import type { HomeAssistantClient, Notification } from './home-assistant.ts';
import { getDailyRunHour, getSetting, setSetting } from './settings.ts';
import { listAllTasks } from './tasks.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import { describeDue, taskLabel } from '../shared/schedule-text.ts';
import type { DashboardItem } from '../shared/schemas.ts';

/** Above this many new tasks for a user, one summary is sent instead. */
export const MAX_SEPARATE_NOTIFICATIONS = 3;

export function shouldRun(lastRunOn: string | null, today: string, hour: number, runHour: number): boolean {
  return lastRunOn !== today && hour >= runHour;
}

export function taskNotification(item: DashboardItem, today: string): Notification {
  const due = describeDue(item.task.schedule, today, item.task.componentId !== null);
  return {
    title: `${item.equipment.name} : ${taskLabel(item.task)}`,
    message: item.task.schedule.status === 'overdue' ? `En retard : à faire ${due}.` : `À faire ${due}.`,
  };
}

export function summaryNotification(items: DashboardItem[]): Notification {
  const overdue = items.filter((item) => item.task.schedule.status === 'overdue').length;
  const soon = items.length - overdue;
  const parts = [
    overdue > 0 ? `${overdue} en retard` : null,
    soon > 0 ? `${soon} à faire bientôt` : null,
  ].filter(Boolean);
  return {
    title: `Entretien : ${items.length} tâches`,
    message: `${parts.join(', ')} : ${items.map((item) => `${item.equipment.name}${item.task.componentName ? `, ${item.task.componentName}` : ''} (${item.task.name})`).join(', ')}.`,
  };
}

export type DailyRunDeps = {
  db: Db;
  homeAssistant: HomeAssistantClient;
  now: () => Date;
};

export type DailyRunResult = { sent: number; failed: number };

/** Sends the notifications not sent yet. A failed send is retried at the next run. */
export async function runDaily({ db, homeAssistant, now }: DailyRunDeps): Promise<DailyRunResult> {
  const today = toLocalIsoDate(now());
  const result: DailyRunResult = { sent: 0, failed: 0 };
  if (!homeAssistant.enabled) {
    return result;
  }
  const users = await db.selectFrom('users').select(['id', 'notify_service']).where('notify_service', 'is not', null).execute();
  if (users.length === 0) {
    return result;
  }
  const due = (await listAllTasks(db, today)).filter(
    (item) => item.task.schedule.status !== 'ok' && !item.task.schedule.completed,
  );
  if (due.length === 0) {
    return result;
  }
  const sentRows = await db
    .selectFrom('task_notifications')
    .select(['task_id', 'status', 'due_key', 'user_id'])
    .where('task_id', 'in', due.map((item) => item.task.id))
    .execute();
  const sent = new Set(sentRows.map((row) => `${row.task_id}|${row.status}|${row.due_key}|${row.user_id}`));
  const url = await homeAssistant.panelPath();

  for (const user of users) {
    if (!user.notify_service) {
      continue;
    }
    const pending = due.filter(
      (item) => !sent.has(`${item.task.id}|${item.task.schedule.status}|${item.task.schedule.dueKey}|${user.id}`),
    );
    if (pending.length === 0) {
      continue;
    }
    const notifications: [Notification, DashboardItem[]][] =
      pending.length > MAX_SEPARATE_NOTIFICATIONS
        ? [[summaryNotification(pending), pending]]
        : pending.map((item) => [taskNotification(item, today), [item]]);
    for (const [notification, items] of notifications) {
      try {
        await homeAssistant.notify(user.notify_service, { ...notification, url });
      } catch (error) {
        console.error(`Notification to ${user.notify_service} failed:`, error);
        result.failed += 1;
        continue;
      }
      const sentAt = now().toISOString();
      await db
        .insertInto('task_notifications')
        .values(
          items.map((item) => ({
            task_id: item.task.id,
            status: item.task.schedule.status,
            due_key: item.task.schedule.dueKey,
            user_id: user.id,
            sent_at: sentAt,
          })),
        )
        .onConflict((oc) => oc.doNothing())
        .execute();
      result.sent += 1;
    }
  }
  return result;
}

/** Runs the daily run if today's has not been done and the hour has come. */
export async function runDailyIfDue(deps: DailyRunDeps): Promise<DailyRunResult | null> {
  const now = deps.now();
  const today = toLocalIsoDate(now);
  const lastRunOn = await getSetting(deps.db, 'last_daily_run_on');
  if (!shouldRun(lastRunOn, today, now.getHours(), await getDailyRunHour(deps.db))) {
    return null;
  }
  const result = await runDaily(deps);
  await setSetting(deps.db, 'last_daily_run_on', today);
  console.log(`Daily run of ${today}: ${result.sent} notification(s) sent, ${result.failed} failed`);
  return result;
}

const CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function startDailyRunTimer(deps: DailyRunDeps): () => void {
  let running = false;
  const check = () => {
    if (running) {
      return;
    }
    running = true;
    runDailyIfDue(deps)
      .catch((error: unknown) => console.error('Daily run failed:', error))
      .finally(() => {
        running = false;
      });
  };
  const first = setTimeout(check, 30_000);
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
