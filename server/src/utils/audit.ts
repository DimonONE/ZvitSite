import { Request } from 'express';
import AuditLog, { AuditAction, IAuditActor, IAuditChange } from '../models/AuditLog';
import Employee from '../models/Employee';
import City from '../models/City';
import { ITimesheetDay } from '../models/Timesheet';

// Короткий опис пристрою з User-Agent: «Chrome · Android». Без сторонніх
// бібліотек — для журналу точності «браузер + ОС» достатньо.
export const describeDevice = (ua: string | null | undefined): string | null => {
  if (!ua) return null;
  const browser =
    (/EdgA?\/|Edg\//.test(ua) && 'Edge') ||
    (/SamsungBrowser\//.test(ua) && 'Samsung Internet') ||
    (/OPR\/|Opera/.test(ua) && 'Opera') ||
    (/Firefox\/|FxiOS\//.test(ua) && 'Firefox') ||
    (/CriOS\/|Chrome\//.test(ua) && 'Chrome') ||
    (/Safari\//.test(ua) && 'Safari') ||
    null;
  const os =
    (/Android/.test(ua) && 'Android') ||
    (/iPhone|iPad|iPod/.test(ua) && 'iOS') ||
    (/Windows/.test(ua) && 'Windows') ||
    (/Mac OS X|Macintosh/.test(ua) && 'macOS') ||
    (/Linux/.test(ua) && 'Linux') ||
    null;
  const parts = [browser, os].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Невідомий пристрій';
};

const isPrivateIp = (ip: string) =>
  /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(ip);

// IP беремо лише з X-Real-IP, який виставляє НАШ nginx ($remote_addr) —
// його клієнт підробити не може (на відміну від X-Forwarded-For).
// Внутрішні адреси (Docker, тунель) нічого не кажуть про людину — не зберігаємо.
const clientIp = (req: Request): string | null => {
  const header = req.headers['x-real-ip'];
  const raw = (Array.isArray(header) ? header[0] : header) || req.socket.remoteAddress || '';
  const ip = raw.trim().replace(/^::ffff:/, '');
  return ip && !isPrivateIp(ip) ? ip : null;
};

const deviceIdOf = (req: Request): string | null => {
  const raw = req.headers['x-device-id'];
  const id = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  return id && /^[a-z0-9]{8,40}$/.test(id) ? id : null;
};

export const getActor = (req: Request): IAuditActor => {
  // Коли з'явиться авторизація, middleware покладе користувача в req.user.
  const user = (req as any).user as { id?: string; _id?: unknown; name?: string } | undefined;
  const ua = (req.headers['user-agent'] as string | undefined) ?? null;
  return {
    userId: user ? String(user.id ?? user._id ?? '') || null : null,
    name: user?.name ?? null,
    ip: clientIp(req),
    userAgent: ua,
    device: describeDevice(ua),
    deviceId: deviceIdOf(req),
  };
};

const sumHours = (days: ITimesheetDay[] | undefined | null) =>
  (days || []).reduce((sum, d) => sum + (typeof d.hours === 'number' ? d.hours : 0), 0);

const money = (hours: number, rate: number | null | undefined) =>
  rate === null || rate === undefined ? null : Math.round(hours * rate * 100) / 100;

const sameValue = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

// Різниця між двома станами табеля: по днях (години і статус) + ставка.
export const diffTimesheet = (
  before: { days?: ITimesheetDay[] | null; hourlyRate?: number | null } | null,
  after: { days?: ITimesheetDay[] | null; hourlyRate?: number | null }
): IAuditChange[] => {
  const changes: IAuditChange[] = [];
  const oldByDay = new Map((before?.days || []).map((d) => [d.day, d]));
  const newByDay = new Map((after.days || []).map((d) => [d.day, d]));
  const allDays = [...new Set([...oldByDay.keys(), ...newByDay.keys()])].sort((a, b) => a - b);
  for (const day of allDays) {
    const o = oldByDay.get(day);
    const n = newByDay.get(day);
    if (!sameValue(o?.hours, n?.hours)) changes.push({ field: 'hours', day, from: o?.hours ?? null, to: n?.hours ?? null });
    // Статус показуємо лише якщо він змінився «по суті» (лікарняний, відпустка…),
    // а не як наслідок появи/зникнення годин.
    const os = o?.status ?? null;
    const ns = n?.status ?? null;
    const meaningful = (s: string | null) => s === 'sick' || s === 'vacation' || s === 'dayoff';
    if (os !== ns && (meaningful(os) || meaningful(ns))) changes.push({ field: 'status', day, from: os, to: ns });
  }
  if (after.hourlyRate !== undefined && !sameValue(before?.hourlyRate, after.hourlyRate)) {
    changes.push({ field: 'hourlyRate', from: before?.hourlyRate ?? null, to: after.hourlyRate ?? null });
  }
  return changes;
};

interface TimesheetAuditInput {
  action: Extract<AuditAction, 'timesheet.update' | 'timesheet.photo' | 'timesheet.sheet'>;
  employeeId: unknown;
  cityId: unknown;
  year: number;
  month: number;
  before: { days?: ITimesheetDay[] | null; hourlyRate?: number | null } | null;
  after: { days?: ITimesheetDay[] | null; hourlyRate?: number | null };
  batchId?: string | null;
  note?: string | null;
}

const nameOf = async (model: 'employee' | 'city', id: unknown): Promise<string | null> => {
  if (!id) return null;
  try {
    const doc =
      model === 'employee'
        ? await Employee.findById(id).select('fullName')
        : await City.findById(id).select('name');
    return doc ? ((doc as any).fullName ?? (doc as any).name ?? null) : null;
  } catch {
    return null;
  }
};

// Журнал не повинен ламати основну дію: помилка запису лише логується.
const safeCreate = async (entry: Record<string, unknown>) => {
  try {
    await AuditLog.create(entry);
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
};

export const auditTimesheet = async (req: Request, input: TimesheetAuditInput) => {
  const changes = diffTimesheet(input.before, input.after);
  if (changes.length === 0) return;
  const rateBefore = input.before?.hourlyRate ?? null;
  const rateAfter = input.after.hourlyRate !== undefined ? input.after.hourlyRate ?? null : rateBefore;
  const hoursBefore = input.before ? sumHours(input.before.days) : null;
  const hoursAfter = sumHours(input.after.days);
  await safeCreate({
    action: input.action,
    actor: getActor(req),
    employeeId: input.employeeId ?? null,
    employeeName: await nameOf('employee', input.employeeId),
    cityId: input.cityId ?? null,
    cityName: await nameOf('city', input.cityId),
    year: input.year,
    month: input.month,
    changes,
    hoursBefore,
    hoursAfter,
    amountBefore: hoursBefore === null ? null : money(hoursBefore, rateBefore),
    amountAfter: money(hoursAfter, rateAfter),
    batchId: input.batchId ?? null,
    note: input.note ?? null,
  });
};

interface EntityAuditInput {
  action: Exclude<AuditAction, 'timesheet.update' | 'timesheet.photo' | 'timesheet.sheet'>;
  employeeId?: unknown;
  employeeName?: string | null;
  cityId?: unknown;
  cityName?: string | null;
  changes?: IAuditChange[];
  note?: string | null;
  hoursBefore?: number | null;
  batchId?: string | null;
}

export const auditEntity = async (req: Request, input: EntityAuditInput) => {
  if (input.action.endsWith('.update') && (!input.changes || input.changes.length === 0)) return;
  await safeCreate({
    action: input.action,
    actor: getActor(req),
    employeeId: input.employeeId ?? null,
    employeeName: input.employeeName ?? null,
    cityId: input.cityId ?? null,
    cityName: input.cityName ?? (input.cityId ? await nameOf('city', input.cityId) : null),
    changes: input.changes ?? [],
    note: input.note ?? null,
    hoursBefore: input.hoursBefore ?? null,
    batchId: input.batchId ?? null,
  });
};

export const diffFields = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[]
): IAuditChange[] => {
  const norm = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === undefined ? null : v === null ? null : String(v));
  return fields
    .filter((f) => f in after && norm(before[f]) !== norm(after[f]))
    .map((f) => ({ field: f, from: norm(before[f]), to: norm(after[f]) }));
};
