import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Camera,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  History as HistoryIcon,
  Loader2,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  AuditEntry,
  AuditFilters,
  getAuditLog,
  getCities,
  getCityEmployees,
  getDeviceId,
} from '../api';
import { City, Employee } from '../types';

const MONTHS_GEN = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня',
];
const MONTHS_NOM = [
  'січень', 'лютий', 'березень', 'квітень', 'травень', 'червень',
  'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень',
];
const WEEKDAYS = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const STATUS_LABEL: Record<string, string> = {
  worked: 'робочий',
  weekend: 'вихідний',
  dayoff: 'відгул',
  sick: 'лікарняний',
  vacation: 'відпустка',
};
const FIELD_LABEL: Record<string, string> = {
  fullName: "Ім'я",
  birthDate: 'Дата народження',
  cityId: 'Місто',
  name: 'Назва',
  hourlyRate: 'Ставка',
};

const PERIODS = [
  { value: '1', label: 'За добу' },
  { value: '7', label: 'За 7 днів' },
  { value: '30', label: 'За 30 днів' },
  { value: '', label: 'За весь час' },
];

const TYPES: { value: '' | 'timesheet' | 'employee' | 'city'; label: string }[] = [
  { value: '', label: 'Усе' },
  { value: 'timesheet', label: 'Табелі' },
  { value: 'employee', label: 'Працівники' },
  { value: 'city', label: 'Міста' },
];

const fmt = (v: number) => v.toLocaleString('uk-UA', { maximumFractionDigits: 2 });
const signed = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(Math.abs(v))}` : '0');
const shortDevice = (id: string) => `#${id.slice(0, 4)}`;

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const dayHeading = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return 'Сьогодні';
  if (same(d, yesterday)) return 'Вчора';
  const weekday = d.toLocaleDateString('uk-UA', { weekday: 'long' });
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}, ${weekday}`;
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });

const periodLabel = (e: AuditEntry) => (e.year && e.month ? `${MONTHS_NOM[e.month - 1]} ${e.year}` : '');

const hoursDelta = (e: AuditEntry) =>
  e.hoursAfter === null ? null : e.hoursAfter - (e.hoursBefore ?? 0);
const amountDelta = (e: AuditEntry) =>
  e.amountAfter === null && e.amountBefore === null ? null : (e.amountAfter ?? 0) - (e.amountBefore ?? 0);

const formatValue = (field: string, v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  if (field === 'status') return STATUS_LABEL[String(v)] ?? String(v);
  if (field === 'birthDate') {
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('uk-UA');
  }
  if (typeof v === 'number') return fmt(v);
  return String(v);
};

const actionText = (e: AuditEntry) => {
  const period = periodLabel(e);
  switch (e.action) {
    case 'timesheet.update':
      return `табель за ${period} змінено вручну`;
    case 'timesheet.photo':
      return `табель за ${period} — імпорт з фото`;
    case 'timesheet.sheet':
      return `табель за ${period} — імпорт аркуша`;
    case 'employee.create':
      return 'додано працівника';
    case 'employee.update':
      return 'змінено дані працівника';
    case 'employee.photo':
      return 'оновлено фото';
    case 'employee.delete':
      return 'працівника видалено';
    case 'city.create':
      return 'додано місто';
    case 'city.update':
      return 'змінено місто';
    case 'city.delete':
      return 'місто видалено';
  }
};

// Записи одного імпорту аркуша показуємо однією карткою.
type Group = { kind: 'single'; entry: AuditEntry } | { kind: 'batch'; batchId: string; entries: AuditEntry[] };

const groupEntries = (items: AuditEntry[]): Group[] => {
  const groups: Group[] = [];
  for (const e of items) {
    const last = groups[groups.length - 1];
    if (e.batchId && last?.kind === 'batch' && last.batchId === e.batchId) {
      last.entries.push(e);
    } else if (e.batchId) {
      groups.push({ kind: 'batch', batchId: e.batchId, entries: [e] });
    } else {
      groups.push({ kind: 'single', entry: e });
    }
  }
  return groups;
};

const DeltaBadge = ({
  hours,
  amount,
  isNew = false,
}: {
  hours: number | null;
  amount: number | null;
  isNew?: boolean;
}) => {
  if (hours === null && amount === null) return null;
  const up = (hours ?? 0) > 0 && !isNew;
  return (
    <div className="flex flex-col items-end gap-0.5 shrink-0 text-right">
      {hours !== null && hours !== 0 && (
        <span
          className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
            up ? 'bg-amber-50 text-amber-800' : 'bg-surface-3 text-muted'
          }`}
          title="Зміна годин за місяць"
        >
          {signed(hours)} год
        </span>
      )}
      {amount !== null && amount !== 0 && (
        <span className="text-[11px] text-muted tabular-nums" title="Зміна суми до виплати">
          {signed(amount)}
        </span>
      )}
    </div>
  );
};

const ActorLine = ({
  entry,
  myDeviceId,
  onDevice,
}: {
  entry: AuditEntry;
  myDeviceId: string | null;
  onDevice: (id: string) => void;
}) => {
  const a = entry.actor;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
      <span className="flex items-center gap-1">
        {a.name ? <User className="w-3 h-3" aria-hidden /> : <Smartphone className="w-3 h-3" aria-hidden />}
        {a.name ?? a.device ?? 'Невідомий пристрій'}
      </span>
      {a.deviceId && (
        <button
          type="button"
          onClick={() => onDevice(a.deviceId!)}
          className="px-1.5 py-0.5 rounded bg-surface-3 hover:bg-line text-ink font-mono transition-colors"
          title="Показати всі зміни з цього пристрою"
        >
          пристрій {shortDevice(a.deviceId)}
        </button>
      )}
      {a.deviceId && a.deviceId === myDeviceId && (
        <span className="px-1.5 py-0.5 rounded bg-primary-soft text-primary font-semibold">це ви</span>
      )}
      {!a.deviceId && !a.name && <span className="text-subtle">пристрій не визначено</span>}
      {a.ip && <span className="font-mono text-subtle">IP {a.ip}</span>}
    </div>
  );
};

const ChangeList = ({ entry }: { entry: AuditEntry }) => {
  const [open, setOpen] = useState(false);
  if (entry.changes.length === 0) return null;
  const limit = 6;
  const shown = open ? entry.changes : entry.changes.slice(0, limit);

  const dayLabel = (day: number) => {
    if (!entry.year || !entry.month) return `${day}`;
    const wd = new Date(entry.year, entry.month - 1, day).getDay();
    const dd = String(day).padStart(2, '0');
    const mm = String(entry.month).padStart(2, '0');
    return `${dd}.${mm} (${WEEKDAYS[wd]})`;
  };

  return (
    <div className="mt-2">
      <ul className="flex flex-wrap gap-1.5">
        {shown.map((c, i) => {
          const isHours = c.field === 'hours';
          const from = typeof c.from === 'number' ? c.from : 0;
          const to = typeof c.to === 'number' ? c.to : 0;
          // Жовтим — лише збільшення в уже існуючому табелі; новий табель — нейтрально.
          const up = isHours && to > from && entry.hoursBefore !== null;
          const label = c.day ? dayLabel(c.day) : FIELD_LABEL[c.field] ?? c.field;
          return (
            <li
              key={i}
              className={`text-xs rounded-md border px-2 py-1 flex items-center gap-1.5 ${
                up ? 'border-amber-300 bg-amber-50' : 'border-line bg-surface-2'
              }`}
            >
              <span className="text-muted">{label}:</span>
              <span className="text-subtle line-through decoration-1">{formatValue(c.field, c.from)}</span>
              <ArrowRight className="w-3 h-3 text-subtle" aria-hidden />
              <span className={`font-semibold ${up ? 'text-amber-800' : 'text-ink'}`}>
                {formatValue(c.field, c.to)}
                {isHours && c.to !== null ? ' год' : ''}
              </span>
            </li>
          );
        })}
      </ul>
      {entry.changes.length > limit && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1.5 text-xs text-primary font-medium hover:underline"
        >
          {open ? 'Згорнути' : `Показати всі зміни (${entry.changes.length})`}
        </button>
      )}
    </div>
  );
};

const entryIcon = (e: AuditEntry) => {
  const up = (hoursDelta(e) ?? 0) > 0 && e.hoursBefore !== null;
  if (e.action.endsWith('.delete')) return { Icon: Trash2, cls: 'bg-red-50 text-red-600' };
  if (e.action === 'timesheet.photo') return { Icon: Camera, cls: up ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-500' };
  if (e.action.startsWith('timesheet.')) return { Icon: Clock, cls: up ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-500' };
  if (e.action.startsWith('city.')) return { Icon: Building2, cls: 'bg-violet-50 text-violet-500' };
  return { Icon: User, cls: 'bg-emerald-50 text-emerald-500' };
};

const timesheetLink = (e: AuditEntry) =>
  e.employeeId && e.cityId
    ? `/employees/${e.employeeId}/timesheet?cityId=${e.cityId}${e.year && e.month ? `&year=${e.year}&month=${e.month}` : ''}`
    : null;

const EntryCard = ({
  entry,
  myDeviceId,
  onDevice,
  compact = false,
  isNew = false,
}: {
  entry: AuditEntry;
  myDeviceId: string | null;
  onDevice: (id: string) => void;
  compact?: boolean;
  isNew?: boolean;
}) => {
  const { Icon, cls } = entryIcon(entry);
  const link = !entry.action.endsWith('.delete') ? timesheetLink(entry) : null;
  const subject = entry.employeeName ?? entry.cityName ?? '—';
  return (
    <div className={`flex gap-3 ${compact ? 'py-3' : 'p-4'}`}>
      {!compact && (
        <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${cls}`}>
          <Icon className="w-4 h-4" aria-hidden />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink leading-snug">
              {link ? (
                <Link to={link} className="font-semibold hover:text-primary transition-colors">
                  {subject}
                </Link>
              ) : (
                <span className="font-semibold">{subject}</span>
              )}{' '}
              {isNew && (
                <span className="text-[10px] font-semibold text-primary bg-primary-soft rounded px-1.5 py-0.5 align-middle mr-1">
                  новий
                </span>
              )}
              <span className="text-muted">— {actionText(entry)}</span>
            </p>
            <p className="text-xs text-subtle mt-0.5">
              {timeOf(entry.at)}
              {entry.employeeName && entry.cityName ? ` · ${entry.cityName}` : ''}
              {entry.hoursAfter !== null && (
                <>
                  {' · '}
                  {entry.hoursBefore === null ? 'новий табель: ' : `${fmt(entry.hoursBefore)} → `}
                  {fmt(entry.hoursAfter)} год
                </>
              )}
            </p>
          </div>
          <DeltaBadge hours={hoursDelta(entry)} amount={amountDelta(entry)} isNew={entry.hoursBefore === null} />
        </div>
        {entry.note && <p className="text-xs text-muted mt-1.5">{entry.note}</p>}
        <ChangeList entry={entry} />
        {!compact && (
          <div className="mt-2.5">
            <ActorLine entry={entry} myDeviceId={myDeviceId} onDevice={onDevice} />
          </div>
        )}
      </div>
    </div>
  );
};

const BatchCard = ({
  entries,
  myDeviceId,
  onDevice,
}: {
  entries: AuditEntry[];
  myDeviceId: string | null;
  onDevice: (id: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  // У групі імпорту: табелі + створені під час імпорту працівники/місто.
  const created = new Set(entries.filter((e) => e.action === 'employee.create').map((e) => e.employeeId));
  const cityCreated = entries.some((e) => e.action === 'city.create');
  const sheetEntries = entries.filter((e) => e.action === 'timesheet.sheet');
  const rows = sheetEntries.length > 0 ? sheetEntries : entries;
  const first = rows[0];
  const totalHours = rows.reduce((s, e) => s + (hoursDelta(e) ?? 0), 0);
  const totalAmount = rows.reduce((s, e) => s + (amountDelta(e) ?? 0), 0);
  const increased = rows.filter((e) => (hoursDelta(e) ?? 0) > 0 && e.hoursBefore !== null).length;
  return (
    <div>
      <div className="flex gap-3 p-4">
        <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-blue-50 text-blue-500">
          <FileSpreadsheet className="w-4 h-4" aria-hidden />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-ink leading-snug">
                <span className="font-semibold">Імпорт аркуша</span>{' '}
                <span className="text-muted">
                  — {first.cityName ?? 'місто'}, {periodLabel(first)}
                </span>
              </p>
              <p className="text-xs text-subtle mt-0.5">
                {timeOf(first.at)} · змінено табелів: {rows.length}
                {created.size > 0 && ` · нових працівників: ${created.size}`}
                {cityCreated && ' · нове місто'}
                {increased > 0 && ` · у ${increased} існуючих стало більше годин`}
              </p>
            </div>
            <DeltaBadge hours={totalHours} amount={totalAmount || null} isNew={increased === 0} />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <ActorLine entry={first} myDeviceId={myDeviceId} onDevice={onDevice} />
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="ml-auto text-xs text-primary font-medium flex items-center gap-1 hover:underline"
            >
              {open ? 'Згорнути' : 'Деталі по працівниках'}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          </div>
        </div>
      </div>
      {open && (
        <div className="border-t border-line mx-4 divide-y divide-line">
          {rows.map((e) => (
            <EntryCard
              key={e._id}
              entry={e}
              myDeviceId={myDeviceId}
              onDevice={onDevice}
              compact
              isNew={created.has(e.employeeId)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const selectClass =
  'h-10 px-3 border border-line rounded-lg text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary min-w-0';

const History = () => {
  const [params, setParams] = useSearchParams();
  const [cities, setCities] = useState<City[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const myDeviceId = useMemo(() => getDeviceId(), []);

  const cityId = params.get('cityId') || '';
  const employeeId = params.get('employeeId') || '';
  const type = (params.get('type') || '') as AuditFilters['type'] | '';
  const increases = params.get('increases') === '1';
  const deviceId = params.get('deviceId') || '';
  const days = params.has('days') ? params.get('days') || '' : '30';
  const year = Number(params.get('year')) || undefined;
  const month = Number(params.get('month')) || undefined;

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const filters: AuditFilters = useMemo(
    () => ({
      cityId: cityId || undefined,
      employeeId: employeeId || undefined,
      type: type || undefined,
      increases,
      deviceId: deviceId || undefined,
      days: days ? Number(days) : undefined,
      year,
      month,
    }),
    [cityId, employeeId, type, increases, deviceId, days, year, month]
  );

  useEffect(() => {
    getCities()
      .then((r) => setCities(r.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!cityId) {
      setEmployees([]);
      return;
    }
    getCityEmployees(cityId)
      .then((r) => setEmployees(r.data))
      .catch(() => setEmployees([]));
  }, [cityId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAuditLog(filters)
      .then((r) => {
        if (cancelled) return;
        setItems(r.data.items);
        setCursor(r.data.nextCursor);
      })
      .catch(() => !cancelled && setError('Не вдалося завантажити історію.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const r = await getAuditLog(filters, cursor);
      setItems((prev) => [...prev, ...r.data.items]);
      setCursor(r.data.nextCursor);
    } catch {
      setError('Не вдалося завантажити наступні записи.');
    } finally {
      setLoadingMore(false);
    }
  };

  // Групи по днях, а всередині — записи/імпорти.
  const byDay = useMemo(() => {
    const days: { key: string; heading: string; entries: AuditEntry[] }[] = [];
    for (const e of items) {
      const key = dayKey(e.at);
      const last = days[days.length - 1];
      if (last && last.key === key) last.entries.push(e);
      else days.push({ key, heading: dayHeading(e.at), entries: [e] });
    }
    return days.map((d) => ({ key: d.key, heading: d.heading, groups: groupEntries(d.entries) }));
  }, [items]);

  const employeeName =
    employees.find((e) => e._id === employeeId)?.fullName ??
    items.find((e) => e.employeeId === employeeId)?.employeeName ??
    null;

  const hasFilters = Boolean(cityId || employeeId || type || increases || deviceId || year || days !== '30');

  return (
    <div className="bg-bg min-h-screen px-3 py-4 md:px-10 md:py-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-5">
          <h1 className="text-xl md:text-[26px] font-bold text-ink flex items-center gap-2">
            <HistoryIcon className="w-6 h-6 text-primary" aria-hidden /> Історія змін
          </h1>
          <p className="text-sm text-muted mt-1">
            Хто, коли і що змінював у табелях, працівниках і містах.
          </p>
        </div>

        {/* Фільтри */}
        <div className="bg-surface border border-line rounded-2xl p-3 md:p-4 mb-5 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Місто"
              value={cityId}
              onChange={(e) => setParam({ cityId: e.target.value || null, employeeId: null })}
              className={selectClass}
            >
              <option value="">Усі міста</option>
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Працівник"
              value={employeeId}
              onChange={(e) => setParam({ employeeId: e.target.value || null })}
              disabled={!cityId && !employeeId}
              className={`${selectClass} disabled:opacity-50`}
            >
              <option value="">{cityId ? 'Усі працівники' : 'Спершу оберіть місто'}</option>
              {employeeId && !employees.some((e) => e._id === employeeId) && (
                <option value={employeeId}>{employeeName ?? 'Обраний працівник'}</option>
              )}
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.fullName}
                </option>
              ))}
            </select>
            <select
              aria-label="Період"
              value={days}
              onChange={(e) => setParam({ days: e.target.value })}
              className={selectClass}
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-surface-2 rounded-lg p-1 gap-1" role="group" aria-label="Тип змін">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setParam({ type: t.value || null })}
                  aria-pressed={type === t.value}
                  className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${
                    type === t.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setParam({ increases: increases ? null : '1' })}
              aria-pressed={increases}
              className={`h-10 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                increases
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden />
              Лише де годин стало більше
            </button>
          </div>

          {(deviceId || year || hasFilters) && (
            <div className="flex flex-wrap items-center gap-2">
              {deviceId && (
                <span className="h-7 pl-2.5 pr-1 rounded-full bg-surface-3 text-xs text-ink flex items-center gap-1">
                  Пристрій <span className="font-mono">{shortDevice(deviceId)}</span>
                  {deviceId === myDeviceId && <span className="text-primary font-semibold">(ви)</span>}
                  <button
                    type="button"
                    onClick={() => setParam({ deviceId: null })}
                    aria-label="Прибрати фільтр пристрою"
                    className="w-5 h-5 rounded-full hover:bg-line flex items-center justify-center"
                  >
                    <X className="w-3 h-3" aria-hidden />
                  </button>
                </span>
              )}
              {year && month && (
                <span className="h-7 pl-2.5 pr-1 rounded-full bg-surface-3 text-xs text-ink flex items-center gap-1">
                  Табель за {MONTHS_NOM[month - 1]} {year}
                  <button
                    type="button"
                    onClick={() => setParam({ year: null, month: null })}
                    aria-label="Прибрати фільтр місяця"
                    className="w-5 h-5 rounded-full hover:bg-line flex items-center justify-center"
                  >
                    <X className="w-3 h-3" aria-hidden />
                  </button>
                </span>
              )}
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => setParams(new URLSearchParams(), { replace: true })}
                  className="text-xs text-primary font-medium hover:underline ml-auto"
                >
                  Скинути фільтри
                </button>
              )}
            </div>
          )}
        </div>

        {/* Список */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-subtle text-sm">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Завантаження...
          </div>
        ) : error && items.length === 0 ? (
          <p className="text-center py-16 text-sm text-red-600">{error}</p>
        ) : items.length === 0 ? (
          <div className="text-center py-16">
            <HistoryIcon className="w-10 h-10 text-subtle mx-auto mb-3" aria-hidden />
            <p className="text-ink font-medium">Змін не знайдено</p>
            <p className="text-sm text-muted mt-1">
              {hasFilters ? 'Спробуйте змінити або скинути фільтри.' : 'Тут з’являтимуться всі зміни табелів, працівників і міст.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {byDay.map((day) => (
              <section key={day.key} aria-label={day.heading}>
                <h2 className="text-xs font-semibold text-muted uppercase tracking-wide mb-2 px-1">{day.heading}</h2>
                <div className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
                  {day.groups.map((g) =>
                    g.kind === 'batch' ? (
                      <BatchCard
                        key={g.batchId}
                        entries={g.entries}
                        myDeviceId={myDeviceId}
                        onDevice={(id) => setParam({ deviceId: id })}
                      />
                    ) : (
                      <EntryCard
                        key={g.entry._id}
                        entry={g.entry}
                        myDeviceId={myDeviceId}
                        onDevice={(id) => setParam({ deviceId: id })}
                      />
                    )
                  )}
                </div>
              </section>
            ))}
            {cursor && (
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="self-center h-10 px-5 rounded-lg bg-surface border border-line text-sm font-semibold text-ink hover:bg-surface-2 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                Показати ще
              </button>
            )}
            {error && items.length > 0 && <p className="text-center text-sm text-red-600">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default History;
