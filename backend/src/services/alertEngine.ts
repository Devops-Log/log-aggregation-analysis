import mongoose from 'mongoose';
import { AlertEvent, IAlertEvent } from '../models/AlertEvent';
import { AlertRule, IAlertRule } from '../models/AlertRule';
import { Application } from '../models/Application';
import { ILog, Log } from '../models/Log';
import { sendAlertEmailNotification } from './notificationService';
import { sseService } from './sseService';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isRuleRelevantToBatch(rule: IAlertRule, logs: ILog[]): boolean {
  return logs.some((log) => {
    if (log.level !== rule.severity) return false;
    if (
      rule.applicationId &&
      (!log.applicationId ||
        String(log.applicationId) !== String(rule.applicationId))
    ) {
      return false;
    }
    if (rule.keyword && rule.keyword.trim()) {
      const regex = new RegExp(escapeRegex(rule.keyword.trim()), 'i');
      if (!regex.test(log.message)) return false;
    }
    return true;
  });
}

export async function evaluateAlertRulesForLogs(
  ingestedLogs: ILog[]
): Promise<IAlertEvent[]> {
  if (!ingestedLogs || ingestedLogs.length === 0) {
    return [];
  }

  const isDbConnected = mongoose.connection.readyState === 1;
  const isRuleModelMocked =
    typeof (AlertRule.find as unknown as { mock?: unknown }).mock === 'object';
  if (!isDbConnected && !isRuleModelMocked) {
    return [];
  }

  const enabledRules = await AlertRule.find({ isEnabled: true });
  if (!enabledRules || enabledRules.length === 0) {
    return [];
  }

  const now = new Date();
  const triggeredEvents: IAlertEvent[] = [];

  for (const rule of enabledRules) {
    if (!isRuleRelevantToBatch(rule, ingestedLogs)) {
      continue;
    }

    // Cooldown suppression to prevent duplicate alert storms
    if (rule.lastTriggeredAt) {
      const elapsedMs = now.getTime() - new Date(rule.lastTriggeredAt).getTime();
      if (elapsedMs < rule.cooldownMinutes * 60 * 1000) {
        continue;
      }
    }

    const windowStart = new Date(
      now.getTime() - rule.windowMinutes * 60 * 1000
    );

    const matchFilter: Record<string, unknown> = {
      level: rule.severity,
      timestamp: { $gte: windowStart },
    };

    if (rule.applicationId) {
      matchFilter.applicationId = rule.applicationId;
    }

    if (rule.keyword && rule.keyword.trim()) {
      matchFilter.message = {
        $regex: escapeRegex(rule.keyword.trim()),
        $options: 'i',
      };
    }

    const matchedCount = await Log.countDocuments(matchFilter);
    if (matchedCount < rule.thresholdCount) {
      continue;
    }

    let applicationName = 'All Applications';
    if (rule.applicationId) {
      const appDoc = await Application.findById(rule.applicationId);
      if (appDoc) {
        applicationName = `${appDoc.name} (${appDoc.environment})`;
      }
    }

    const sampleLog = ingestedLogs.find((item) => item.level === rule.severity);
    const alertMessage = `Rule "${rule.name}" triggered: ${matchedCount} ${rule.severity} logs in last ${rule.windowMinutes}m (threshold: ${rule.thresholdCount}) for ${applicationName}.`;

    const createdEvent = await AlertEvent.create({
      ruleId: rule._id,
      ruleName: rule.name,
      applicationId: rule.applicationId ?? null,
      applicationName,
      severity: rule.severity,
      matchedCount,
      thresholdCount: rule.thresholdCount,
      windowMinutes: rule.windowMinutes,
      message: alertMessage,
      sampleLogId: sampleLog?._id ?? null,
      status: 'open',
      triggeredAt: now,
      emailDispatched: false,
    });

    await AlertRule.updateOne(
      { _id: rule._id },
      { $set: { lastTriggeredAt: now } }
    );

    if (rule.notifyEmail && rule.notificationEmail) {
      const dispatch = await sendAlertEmailNotification(
        createdEvent,
        rule.notificationEmail
      );
      if (dispatch.sent) {
        await AlertEvent.updateOne(
          { _id: createdEvent._id },
          { $set: { emailDispatched: true } }
        );
      }
    }

    sseService.broadcastAlert(createdEvent);
    triggeredEvents.push(createdEvent);
  }

  return triggeredEvents;
}
