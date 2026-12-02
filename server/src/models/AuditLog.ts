import mongoose, { Schema, Document } from 'mongoose';

// Журнал змін: хто, коли і що змінив. Імена працівника/міста зберігаються
// «знімком» на момент зміни — щоб запис лишався зрозумілим, навіть якщо
// працівника потім перейменують або видалять.

export type AuditAction =
  | 'timesheet.update' // ручне редагування табеля
  | 'timesheet.photo' // імпорт табеля одного працівника з фото
  | 'timesheet.sheet' // імпорт зведеного аркуша міста (один запис на працівника)
  | 'employee.create'
  | 'employee.update'
  | 'employee.photo'
  | 'employee.delete'
  | 'city.create'
  | 'city.update'
  | 'city.delete';

export interface IAuditChange {
  field: string; // 'hours' | 'status' | 'hourlyRate' | 'fullName' | 'birthDate' | 'cityId' | 'name' | ...
  day?: number; // для змін по днях табеля
  from: unknown;
  to: unknown;
}

export interface IAuditActor {
  // Заповниться, коли з'являться користувачі й авторизація.
  userId: string | null;
  name: string | null;
  ip: string | null;
  userAgent: string | null;
  device: string | null; // «Chrome · Android» — для швидкого перегляду
  deviceId: string | null; // випадковий id браузера (localStorage) — до появи авторизації
}

export interface IAuditLog extends Document {
  at: Date;
  action: AuditAction;
  actor: IAuditActor;
  employeeId: mongoose.Types.ObjectId | null;
  employeeName: string | null;
  cityId: mongoose.Types.ObjectId | null;
  cityName: string | null;
  year: number | null;
  month: number | null;
  changes: IAuditChange[];
  // Підсумки табеля до/після — щоб одразу бачити, на скільки змінилися години й сума.
  hoursBefore: number | null;
  hoursAfter: number | null;
  amountBefore: number | null;
  amountAfter: number | null;
  batchId: string | null; // групує записи одного імпорту аркуша
  note: string | null;
}

const AuditChangeSchema = new Schema<IAuditChange>(
  {
    field: { type: String, required: true },
    day: { type: Number },
    from: { type: Schema.Types.Mixed, default: null },
    to: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const AuditLogSchema = new Schema<IAuditLog>(
  {
    at: { type: Date, default: Date.now, index: true },
    action: { type: String, required: true },
    actor: {
      userId: { type: String, default: null },
      name: { type: String, default: null },
      ip: { type: String, default: null },
      userAgent: { type: String, default: null },
      device: { type: String, default: null },
      deviceId: { type: String, default: null },
    },
    employeeId: { type: Schema.Types.ObjectId, default: null },
    employeeName: { type: String, default: null },
    cityId: { type: Schema.Types.ObjectId, default: null },
    cityName: { type: String, default: null },
    year: { type: Number, default: null },
    month: { type: Number, default: null },
    changes: { type: [AuditChangeSchema], default: [] },
    hoursBefore: { type: Number, default: null },
    hoursAfter: { type: Number, default: null },
    amountBefore: { type: Number, default: null },
    amountAfter: { type: Number, default: null },
    batchId: { type: String, default: null },
    note: { type: String, default: null },
  },
  { versionKey: false }
);

AuditLogSchema.index({ employeeId: 1, at: -1 });
AuditLogSchema.index({ cityId: 1, at: -1 });
AuditLogSchema.index({ action: 1, at: -1 });
AuditLogSchema.index({ 'actor.deviceId': 1, at: -1 });

export default mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
