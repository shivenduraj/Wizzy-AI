const ScheduledWorkflow = require('../models/ScheduledWorkflow');
const User = require('../models/User');
const { createAgentPlan, runAgentTask } = require('./agentService');
const { getDailyQuotaStatus } = require('../middleware/rateLimitMiddleware');

function validateCronExpression(expr) {
  const parts = String(expr || '').trim().split(/\s+/);
  if (parts.length !== 5) {
    return { valid: false, message: 'Cron expression must have 5 fields (minute hour day month weekday).' };
  }
  const [minField] = parts;
  if (!/^\d{1,2}$/.test(minField) || Number(minField) < 0 || Number(minField) > 59) {
    return { valid: false, message: 'Minute field must be a specific minute (0–59) to run at most once per hour.' };
  }
  return { valid: true };
}

function matchCronField(field, value) {
  if (field === '*') return true;
  if (field.startsWith('*/')) {
    const step = Number(field.slice(2));
    return Number.isFinite(step) && step > 0 && value % step === 0;
  }
  return field.split(',').some((part) => Number(part.trim()) === value);
}

function getZonedParts(date, timeZone = 'UTC') {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      minute: 'numeric',
      hour: 'numeric',
      day: 'numeric',
      month: 'numeric',
      weekday: 'short',
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      minute: Number(parts.minute) % 60,
      hour: Number(parts.hour) % 24,
      day: Number(parts.day),
      month: Number(parts.month),
      weekday: weekdayMap[parts.weekday] ?? date.getUTCDay(),
    };
  } catch {
    return {
      minute: date.getUTCMinutes(),
      hour: date.getUTCHours(),
      day: date.getUTCDate(),
      month: date.getUTCMonth() + 1,
      weekday: date.getUTCDay(),
    };
  }
}

function cronMatchesDate(cronExpression, date, timeZone) {
  const parts = String(cronExpression || '').trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const [m, h, d, mo, w] = parts;
  const z = getZonedParts(date, timeZone);
  return (
    matchCronField(m, z.minute) &&
    matchCronField(h, z.hour) &&
    matchCronField(d, z.day) &&
    matchCronField(mo, z.month) &&
    matchCronField(w, z.weekday)
  );
}

async function executeScheduledJob(schedule) {
  const user = await User.findById(schedule.userId);
  if (!user) return null;

  const quota = await getDailyQuotaStatus(user);
  if (quota.remaining <= 0) {
    schedule.lastRunAt = new Date();
    schedule.lastStatus = 'Skipped';
    schedule.runHistory = [
      { ranAt: new Date(), status: 'Skipped', summary: 'Skipped: daily AI quota reached.' },
      ...(schedule.runHistory || []),
    ].slice(0, 10);
    await schedule.save();
    return { skipped: true };
  }

  try {
    const task = await createAgentPlan(user, schedule.goal, '');
    await runAgentTask(task._id, user);
    schedule.lastRunAt = new Date();
    schedule.lastStatus = 'Completed';
    schedule.runHistory = [
      { ranAt: new Date(), status: 'Completed', taskId: task._id, summary: `Executed "${schedule.name}"` },
      ...(schedule.runHistory || []),
    ].slice(0, 10);
    await schedule.save();
    return { task };
  } catch (err) {
    schedule.lastRunAt = new Date();
    schedule.lastStatus = 'Failed';
    schedule.runHistory = [
      { ranAt: new Date(), status: 'Failed', summary: String(err.message || 'Execution failed').slice(0, 280) },
      ...(schedule.runHistory || []),
    ].slice(0, 10);
    await schedule.save();
    return { error: err.message };
  }
}

let schedulerInterval = null;
function startScheduler() {
  if (schedulerInterval || process.env.NODE_ENV === 'test') return;
  schedulerInterval = setInterval(async () => {
    const now = new Date();
    try {
      const due = await ScheduledWorkflow.find({ enabled: true }).limit(50);
      for (const job of due) {
        if (job.lastRunAt && now - new Date(job.lastRunAt) < 55000) continue;
        if (cronMatchesDate(job.cronExpression, now, job.timezone)) {
          executeScheduledJob(job).catch(() => {});
        }
      }
    } catch {
      // Ignore transient DB tick errors
    }
  }, 60000);
}

module.exports = {
  validateCronExpression,
  cronMatchesDate,
  executeScheduledJob,
  startScheduler,
};
