import axios from 'axios';
import { City, Employee, Timesheet } from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Випадковий id цього браузера — для журналу змін («з якого пристрою змінили»),
// поки немає входу користувачів. Зберігається в localStorage.
const DEVICE_ID_KEY = 'deviceId';
export const getDeviceId = (): string | null => {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || !/^[a-z0-9]{8,40}$/.test(id)) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
};

api.interceptors.request.use((config) => {
  const id = getDeviceId();
  if (id) config.headers.set('X-Device-Id', id);
  return config;
});

// Cities
export const getCities = () => api.get<City[]>('/cities');
export const createCity = (name: string) => api.post<City>('/cities', { name });
export const updateCity = (id: string, name: string) => api.patch<City>(`/cities/${id}`, { name });
export const deleteCity = (id: string) => api.delete(`/cities/${id}`);

// Employees
export const getCityEmployees = (cityId: string) => api.get<Employee[]>(`/cities/${cityId}/employees`);
export const getEmployee = (id: string) => api.get<Employee>(`/employees/${id}`);
export const createEmployee = (data: Partial<Employee>) => api.post<Employee>('/employees', data);
export const updateEmployee = (id: string, data: Partial<Employee>) => api.patch<Employee>(`/employees/${id}`, data);
export const deleteEmployee = (id: string) => api.delete(`/employees/${id}`);
export const uploadEmployeePhoto = (id: string, file: File) => {
  const formData = new FormData();
  formData.append('photo', file);
  return api.post<{ photoUrl: string }>(`/employees/${id}/photo`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Timesheets
// Табель належить парі «працівник + місто» (працівник може працювати в кількох
// місцях). cityId необов'язковий: без нього сервер бере «домашнє» місто працівника.
const cityQuery = (cityId?: string) => (cityId ? { params: { cityId } } : {});

export interface TimesheetSummary {
  cityId: string;
  year: number;
  month: number;
  totalHours: number;
  hourlyRate: number | null;
}

// Усі збережені табелі працівника (усі міста/місяці), від найновішого.
export const listEmployeeTimesheets = (employeeId: string) =>
  api.get<TimesheetSummary[]>(`/employees/${employeeId}/timesheets`);

export const getTimesheet = (employeeId: string, year: number, month: number, cityId?: string) =>
  api.get<Timesheet>(`/employees/${employeeId}/timesheets/${year}/${month}`, cityQuery(cityId));
export const updateTimesheet = (
  employeeId: string,
  year: number,
  month: number,
  data: Partial<Timesheet>,
  cityId?: string
) => api.put<Timesheet>(`/employees/${employeeId}/timesheets/${year}/${month}`, data, cityQuery(cityId));
export const exportTimesheet = (employeeId: string, year: number, month: number, cityId?: string) =>
  api.get(`/employees/${employeeId}/timesheets/${year}/${month}/export`, {
    responseType: 'blob',
    ...cityQuery(cityId),
  });
export const importTimesheetPhoto = (
  employeeId: string,
  year: number,
  month: number,
  file: File,
  cityId?: string
) => {
  const formData = new FormData();
  formData.append('photo', file);
  return api.post<Timesheet>(
    `/employees/${employeeId}/timesheets/${year}/${month}/import-photo`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' }, ...cityQuery(cityId) }
  );
};

export interface CityMonthRow {
  employeeId: string;
  fullName: string;
  hours: (number | null)[];
  totalHours: number;
}

export interface CityMonthResult {
  cityId: string;
  cityName: string;
  year: number;
  month: number;
  rows: CityMonthRow[];
}

// Зведений табель міста за місяць (години саме з цього міста).
export const getCityMonth = (cityId: string, year: number, month: number) =>
  api.get<CityMonthResult>(`/cities/${cityId}/city-timesheet/${year}/${month}`);

export interface CitySheetRow {
  recognizedName: string;
  hours: (number | null)[];
  totalHours: number;
  // підсумок з фото (колонка «Hod. celkem»), для звірки; null — не розпізнано
  photoTotal: number | null;
  matchedEmployeeId: string | null;
  matchedEmployeeName: string | null;
}

export interface CitySheetPreviewResult {
  year: number;
  month: number;
  totalDays: number;
  detectedCityName: string | null;
  resolvedCity: { _id: string; name: string } | null;
  rows: CitySheetRow[];
}

export interface CitySheetConfirmRow {
  recognizedName: string;
  hours: (number | null)[];
  // employeeId: прив'язати до існуючого працівника; відсутнє/null — створити нового
  employeeId?: string | null;
  // skip: не імпортувати цей рядок узагалі
  skip?: boolean;
}

export interface CitySheetConfirmResult {
  year: number;
  month: number;
  cityId: string;
  cityName: string;
  cityCreated: boolean;
  saved: Array<{ employeeId: string; employeeName: string; totalHours: number; created: boolean }>;
  skipped: number;
}

// Крок 1 — тільки розпізнати фото зведеного табеля по місту і повернути
// прев'ю (точно в тому вигляді, в якому воно піде в базу/Excel). У базу
// НІЧОГО не пишеться, поки користувач не підтвердить прев'ю (див. нижче).
export const previewCitySheetPhoto = (
  file: File,
  options?: { cityId?: string; year?: number; month?: number }
) => {
  const formData = new FormData();
  formData.append('photo', file);
  if (options?.cityId) formData.append('cityId', options.cityId);
  if (options?.year) formData.append('year', String(options.year));
  if (options?.month) formData.append('month', String(options.month));
  return api.post<CitySheetPreviewResult>('/cities/import-city-sheet-photo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Крок 1 без токенів: промпт для безкоштовної нейронки і розбір її відповіді,
// яку користувач вставив текстом. Повертає таке саме прев'ю, як і для фото.
export const getManualCitySheetPrompt = () =>
  api.get<{ prompt: string }>('/cities/import-city-sheet-prompt');

export const previewCitySheetText = (text: string) =>
  api.post<CitySheetPreviewResult>('/cities/import-city-sheet-text', { text });

// Другий прохід ручного режиму: промпт лише для рядків, що не зійшлися з
// підсумком на фото, і розбір відповіді (index — позиція в names, -1 = не знайдено).
export interface RecheckRowPayload {
  name: string;
  hours: (number | null)[];
  total: number | null;
}

export interface RecheckResultRow {
  name: string;
  hours: (number | null)[];
  total: number | null;
  index: number;
}

export const getManualRecheckPrompt = (names: string[], rows: RecheckRowPayload[]) =>
  api.post<{ prompt: string }>('/cities/import-city-sheet-recheck-prompt', { names, rows });

export const parseManualRecheck = (text: string, names: string[], totalDays: number) =>
  api.post<{ rows: RecheckResultRow[] }>('/cities/import-city-sheet-recheck', { text, names, totalDays });

// Крок 2 — користувач підтвердив прев'ю: тільки тепер створюємо
// працівників, яких не було в базі, і зберігаємо табель за місяць.
export const confirmCitySheetImport = (data: {
  year: number;
  month: number;
  // Місто завжди береться з розпізнаного фото (можна лише виправити текст
  // в прев'ю) — не обирається зі списку. Якщо такого місця ще нема в базі,
  // воно буде створене автоматично.
  cityName: string;
  rows: CitySheetConfirmRow[];
}) => api.post<CitySheetConfirmResult>('/cities/import-city-sheet-photo/confirm', data);

export const exportCityMonth = (cityId: string, year: number, month: number) =>
  api.get(`/cities/${cityId}/city-timesheet/${year}/${month}/export`, { responseType: 'blob' });
// Зведення оплати по місту за місяць (без year/month — найсвіжіший місяць з табелями).
export interface CityPaySummary {
  year: number;
  month: number;
  months: { year: number; month: number }[];
  employees: Record<string, { hours: number; hourlyRate: number | null; amount: number | null }>;
  totalHours: number;
  totalAmount: number;
}

export const getCityPaySummary = (cityId: string, year?: number, month?: number) =>
  api.get<CityPaySummary>(`/cities/${cityId}/pay-summary`, {
    params: year && month ? { year, month } : undefined,
  });

// ---- Журнал змін ----------------------------------------------------------

export type AuditAction =
  | 'timesheet.update'
  | 'timesheet.photo'
  | 'timesheet.sheet'
  | 'employee.create'
  | 'employee.update'
  | 'employee.photo'
  | 'employee.delete'
  | 'city.create'
  | 'city.update'
  | 'city.delete';

export interface AuditChange {
  field: string;
  day?: number;
  from: unknown;
  to: unknown;
}

export interface AuditEntry {
  _id: string;
  at: string;
  action: AuditAction;
  actor: { userId: string | null; name: string | null; ip: string | null; device: string | null; deviceId: string | null };
  employeeId: string | null;
  employeeName: string | null;
  cityId: string | null;
  cityName: string | null;
  year: number | null;
  month: number | null;
  changes: AuditChange[];
  hoursBefore: number | null;
  hoursAfter: number | null;
  amountBefore: number | null;
  amountAfter: number | null;
  batchId: string | null;
  note: string | null;
}

export interface AuditFilters {
  cityId?: string;
  employeeId?: string;
  year?: number;
  month?: number;
  type?: 'timesheet' | 'employee' | 'city';
  increases?: boolean;
  deviceId?: string;
  days?: number;
}

export const getAuditLog = (filters: AuditFilters, before?: string | null) =>
  api.get<{ items: AuditEntry[]; nextCursor: string | null }>('/audit', {
    params: {
      ...filters,
      increases: filters.increases ? 1 : undefined,
      before: before || undefined,
      limit: 50,
    },
  });
