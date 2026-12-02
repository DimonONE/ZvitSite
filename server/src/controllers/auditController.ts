import { Request, Response } from 'express';
import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog';

const TYPE_PREFIX: Record<string, string> = {
  timesheet: 'timesheet.',
  employee: 'employee.',
  city: 'city.',
};

const asId = (v: unknown) =>
  typeof v === 'string' && mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(v) : null;

// GET /api/audit — журнал змін, від нових до старих, порціями.
// Фільтри: cityId, employeeId, year+month, type (timesheet|employee|city),
// increases=1 (лише ті, де годин стало більше), ip, deviceId, days (за останні N днів),
// before (курсор «ISO-час_id» останнього отриманого запису).
export const listAudit = async (req: Request, res: Response) => {
  try {
    const q = req.query;
    const filter: Record<string, any> = {};

    const cityId = asId(q.cityId);
    if (cityId) filter.cityId = cityId;
    const employeeId = asId(q.employeeId);
    if (employeeId) filter.employeeId = employeeId;

    const year = Number(q.year);
    const month = Number(q.month);
    if (year && month) {
      filter.year = year;
      filter.month = month;
    }

    if (typeof q.type === 'string' && TYPE_PREFIX[q.type]) {
      filter.action = { $regex: `^${TYPE_PREFIX[q.type].replace('.', '\\.')}` };
    }

    if (q.increases === '1') {
      filter.$expr = { $gt: ['$hoursAfter', { $ifNull: ['$hoursBefore', 0] }] };
    }

    if (typeof q.ip === 'string' && q.ip) filter['actor.ip'] = q.ip;
    if (typeof q.deviceId === 'string' && q.deviceId) filter['actor.deviceId'] = q.deviceId;

    const at: Record<string, Date> = {};
    const days = Number(q.days);
    if (days > 0) at.$gte = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    if (Object.keys(at).length) filter.at = at;

    // Курсор «час_id»: записи одного імпорту мають однаковий час, тож лише
    // за часом можна загубити частину на межі порцій.
    if (typeof q.before === 'string' && q.before.includes('_')) {
      const [iso, id] = q.before.split('_');
      const t = new Date(iso);
      if (!Number.isNaN(t.getTime()) && mongoose.isValidObjectId(id)) {
        filter.$and = [
          { $or: [{ at: { $lt: t } }, { at: t, _id: { $lt: new mongoose.Types.ObjectId(id) } }] },
        ];
      }
    }

    const limit = Math.min(Math.max(Number(q.limit) || 50, 1), 200);
    const items = await AuditLog.find(filter).sort({ at: -1, _id: -1 }).limit(limit + 1).lean();
    const hasMore = items.length > limit;
    const page = hasMore ? items.slice(0, limit) : items;

    res.json({
      items: page.map(({ actor, ...rest }) => ({
        ...rest,
        // Повний User-Agent не потрібен у списку — лише короткий опис пристрою.
        actor: {
          userId: actor?.userId ?? null,
          name: actor?.name ?? null,
          ip: actor?.ip ?? null,
          device: actor?.device ?? null,
          deviceId: actor?.deviceId ?? null,
        },
      })),
      nextCursor: hasMore ? `${page[page.length - 1].at.toISOString()}_${page[page.length - 1]._id}` : null,
    });
  } catch (error) {
    console.error('Audit list error:', error);
    res.status(500).json({ error: 'Failed to load history' });
  }
};
