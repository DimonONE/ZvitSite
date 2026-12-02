import mongoose, { Schema, Document } from 'mongoose';

export type DayStatus = 'worked' | 'weekend' | 'dayoff' | 'sick' | 'vacation';

export interface ITimesheetDay {
  day: number;
  status: DayStatus;
  hours: number | null;
}

export interface ITimesheet extends Document {
  employeeId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  year: number;
  month: number;
  days: ITimesheetDay[];
  // Ставка за годину саме для цього місця і місяця; null — ще не задана.
  hourlyRate: number | null;
  // Позиція рядка на оригінальному аркуші (зі скану); за нею впорядковується
  // зведений табель міста. null — табель створено не з аркуша.
  sheetOrder: number | null;
  updatedAt: Date;
}

const TimesheetDaySchema = new Schema<ITimesheetDay>({
  day: {
    type: Number,
    required: true,
    min: 1,
    max: 31,
  },
  status: {
    type: String,
    enum: ['worked', 'weekend', 'dayoff', 'sick', 'vacation'],
    default: 'worked',
  },
  hours: {
    type: Number,
    default: null,
  },
}, { _id: false });

const TimesheetSchema = new Schema<ITimesheet>({
  employeeId: {
    type: Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  cityId: {
    type: Schema.Types.ObjectId,
    ref: 'City',
    required: true,
  },
  year: {
    type: Number,
    required: true,
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  days: [TimesheetDaySchema],
  hourlyRate: {
    type: Number,
    default: null,
    min: 0,
  },
  sheetOrder: {
    type: Number,
    default: null,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

TimesheetSchema.index({ employeeId: 1, cityId: 1, year: 1, month: 1 }, { unique: true });
TimesheetSchema.index({ cityId: 1, year: 1, month: 1 });

export default mongoose.model<ITimesheet>('Timesheet', TimesheetSchema);
