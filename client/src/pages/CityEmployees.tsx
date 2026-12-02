import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import { getCityEmployees, createEmployee, deleteEmployee, getCities, getCityPaySummary, CityPaySummary } from '../api';
import { Employee, City } from '../types';
import MoveEmployeeModal from '../components/MoveEmployeeModal';
import PhotoUpload from '../components/PhotoUpload';

const MONTH_NAMES = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

const fmt = (value: number) => value.toLocaleString('uk-UA', { maximumFractionDigits: 2 });

const CityEmployees = () => {
  const { cityId } = useParams<{ cityId: string }>();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [moveEmployee, setMoveEmployee] = useState<Employee | null>(null);
  const [search, setSearch] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  // Оплата за місяць: години, ставка і сума з табелів цього міста.
  // payMonth = null — сервер сам бере найсвіжіший місяць із табелями.
  const [pay, setPay] = useState<CityPaySummary | null>(null);
  const [payMonth, setPayMonth] = useState<{ year: number; month: number } | null>(null);
  const [formData, setFormData] = useState({
    fullName: '',
    birthDate: '',
  });
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null); 

  useEffect(() => {
    loadEmployees();
    loadCities();
    setPayMonth(null);
  }, [cityId]);

  useEffect(() => {
    if (!cityId) return;
    getCityPaySummary(cityId, payMonth?.year, payMonth?.month)
      .then((res) => setPay(res.data))
      .catch((error) => console.error('Failed to load pay summary:', error));
  }, [cityId, payMonth]);

  const timesheetUrl = (employeeId: string) =>
    `/employees/${employeeId}/timesheet?cityId=${cityId}` +
    (pay ? `&year=${pay.year}&month=${pay.month}` : '');

  const payFor = (employeeId: string) => pay?.employees[employeeId] ?? null;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideDesktop = menuRef.current?.contains(target);
      const insideMobile = mobileMenuRef.current?.contains(target);
      if (!insideDesktop && !insideMobile) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadCities = async () => {
    try {
      const response = await getCities();
      setCities(response.data);
    } catch (error) {
      console.error('Failed to load cities:', error);
    }
  };

  const loadEmployees = async () => {
    if (!cityId) return;
    try {
      const response = await getCityEmployees(cityId);
      setEmployees(response.data);
    } catch (error) {
      console.error('Failed to load employees:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEmployee = async () => {
    if (!formData.fullName.trim() || !cityId) return;

    try {
      await createEmployee({
        cityId,
        fullName: formData.fullName,
        birthDate: formData.birthDate || null,
      });
      setFormData({ fullName: '', birthDate: '' });
      setIsAdding(false);
      loadEmployees();
    } catch (error) {
      console.error('Failed to create employee:', error);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!confirm('Видалити працівника?')) return;

    try {
      await deleteEmployee(id);
      loadEmployees();
    } catch (error) {
      console.error('Failed to delete employee:', error);
    } finally {
      setOpenMenuId(null);
    }
  };

  const currentCity = cities.find((c) => c._id === cityId);

  const filteredEmployees = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.trim().toLowerCase();
    return employees.filter((e) => e.fullName.toLowerCase().includes(q));
  }, [employees, search]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-subtle text-sm">Завантаження...</div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-10 bg-bg min-h-screen">
      <div className="max-w-6xl mx-auto">
        {/* Mobile header */}
        <div className="flex items-center gap-2 mb-1 md:hidden">
          <button onClick={() => navigate(-1)} className="text-ink -ml-1 p-1.5">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold text-ink truncate">
            {currentCity?.name ?? ''}
          </h1>
        </div>
        <p className="text-sm text-subtle mb-4 md:hidden">
          {employees.length} працівників
        </p>

        {/* Desktop breadcrumb + header */}
        <div className="hidden md:block text-xs text-subtle mb-2">
          <button onClick={() => navigate('/')} className="hover:text-muted">
            Міста
          </button>
          {currentCity && <span> / {currentCity.name}</span>}
        </div>
        <div className="hidden md:block mb-6">
          <h1 className="text-[26px] font-bold text-ink">
            Працівники міста {currentCity?.name ?? ''}
          </h1>
          <p className="text-sm text-muted mt-1">{employees.length} працівників</p>
        </div>

        {/* Toolbar: search on top, button below on mobile (thanks to flex-col-reverse) */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 mb-6">
          <button
            onClick={() => setIsAdding(true)}
            className="bg-primary text-white w-full sm:w-auto px-5 py-2.5 rounded-lg hover:bg-primary-hover transition-colors text-sm font-semibold whitespace-nowrap"
          >
            + Додати працівника
          </button>
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle pointer-events-none" aria-hidden />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Пошук працівника"
              className="w-full pl-9 pr-4 py-2.5 border border-line rounded-lg text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>
        </div>

        {/* Оплата за місяць */}
        {pay && pay.months.length > 0 && (
          <div className="bg-surface border border-line rounded-2xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <label className="flex items-center gap-2 text-sm text-muted shrink-0">
              Місяць
              <select
                value={`${pay.year}-${pay.month}`}
                onChange={(e) => {
                  const [year, month] = e.target.value.split('-').map(Number);
                  setPayMonth({ year, month });
                }}
                className="h-10 px-3 border border-line rounded-lg text-sm text-ink font-medium focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              >
                {pay.months.map((m) => (
                  <option key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
                    {MONTH_NAMES[m.month - 1]} {m.year}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-6 text-sm">
              <div>
                <div className="text-xs text-muted">Годин разом</div>
                <div className="font-semibold text-ink">{fmt(pay.totalHours)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">До виплати разом</div>
                <div className="font-semibold text-primary">{fmt(pay.totalAmount)}</div>
              </div>
            </div>
          </div>
        )}

        {/* Add Employee Form */}
        {isAdding && (
          <div className="bg-surface p-5 rounded-2xl border border-line mb-6">
            <h2 className="text-base font-semibold text-ink mb-4">Новий працівник</h2>
            <div className="space-y-3">
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                placeholder="Повне ім'я"
                className="w-full px-4 py-2.5 border border-line rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                autoFocus
              />
              <input
                type="date"
                value={formData.birthDate}
                onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })}
                className="w-full px-4 py-2.5 border border-line rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleCreateEmployee}
                  className="bg-primary text-white px-5 py-2.5 rounded-lg hover:bg-primary-hover transition-colors text-sm font-semibold"
                >
                  Зберегти
                </button>
                <button
                  onClick={() => {
                    setIsAdding(false);
                    setFormData({ fullName: '', birthDate: '' });
                  }}
                  className="bg-surface text-muted border border-line px-5 py-2.5 rounded-lg hover:bg-surface-2 transition-colors text-sm font-semibold"
                >
                  Скасувати
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Desktop table */}
        {filteredEmployees.length > 0 && (
          <div className="hidden md:block bg-surface rounded-2xl pb-20 border border-line overflow-hidden">
            <div className="flex items-center px-6 py-3 bg-bg border-b border-line text-xs font-semibold text-subtle">
              <div className="flex-1">Працівник</div>
              <div className="w-32">Дата народження</div>
              <div className="w-24 text-right">Годин</div>
              <div className="w-24 text-right">Ставка</div>
              <div className="w-32 text-right">До виплати</div>
              <div className="w-4" />
              <div className="w-10" />
            </div>

            {filteredEmployees.map((employee) => {
              const p = payFor(employee._id);
              return (
                <div
                  key={employee._id}
                  className="flex items-center px-6 py-4 border-b border-line last:border-b-0 hover:bg-surface-2/60 transition-colors"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                      <PhotoUpload
                        employeeId={employee._id}
                        currentPhotoUrl={employee.photoUrl}
                        onPhotoUpdated={() => loadEmployees()}
                        size="sm"
                      />
                    </div>
                    <button
                      onClick={() => navigate(timesheetUrl(employee._id))}
                      className="text-sm font-semibold text-ink hover:text-primary transition-colors text-left truncate"
                    >
                      {employee.fullName}
                    </button>
                  </div>

                  <div className="w-32 text-sm text-muted">
                    {employee.birthDate
                      ? new Date(employee.birthDate).toLocaleDateString('uk-UA')
                      : '—'}
                  </div>

                  <div className="w-24 text-sm text-ink text-right tabular-nums">
                    {p ? fmt(p.hours) : <span className="text-subtle">—</span>}
                  </div>
                  <div className="w-24 text-sm text-right tabular-nums">
                    {p?.hourlyRate != null ? (
                      <span className="text-ink">{fmt(p.hourlyRate)}</span>
                    ) : (
                      <span className="text-subtle">{p ? 'не задана' : '—'}</span>
                    )}
                  </div>
                  <div className="w-32 text-sm text-right tabular-nums font-semibold">
                    {p?.amount != null ? (
                      <span className="text-primary">{fmt(p.amount)}</span>
                    ) : (
                      <span className="text-subtle font-normal">—</span>
                    )}
                  </div>
                  <div className="w-4" />

                  <div
                    className="relative w-10 flex justify-end"
                    ref={openMenuId === employee._id ? menuRef : null}
                  >
                    <button
                      onClick={() => setOpenMenuId(openMenuId === employee._id ? null : employee._id)}
                      className="text-subtle hover:text-muted px-1 text-lg leading-none"
                      aria-label="Опції працівника"
                    >
                      •••
                    </button>

                    {openMenuId === employee._id && (
                      <div className="absolute right-0 top-6 mt-1 w-44 bg-surface border border-line rounded-lg shadow-lg py-1 z-10">
                        <button
                          onClick={() => {
                            setOpenMenuId(null);
                            navigate(timesheetUrl(employee._id));
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-surface-2"
                        >
                          Робочі дні
                        </button>
                        <button
                          onClick={() => {
                            setOpenMenuId(null);
                            setMoveEmployee(employee);
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-surface-2"
                        >
                          Перемістити
                        </button>
                        <button
                          onClick={() => handleDeleteEmployee(employee._id)}
                          className="w-full text-left px-3 py-2 text-sm text-red-500 hover:bg-red-50"
                        >
                          Видалити
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Mobile card list */}
        {filteredEmployees.length > 0 && (
          <div className="md:hidden space-y-3 pb-4">
            {filteredEmployees.map((employee) => (
              <div
                key={employee._id}
                className="relative flex items-center gap-3 bg-surface rounded-2xl border border-line p-3"
              >
                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                  <PhotoUpload
                    employeeId={employee._id}
                    currentPhotoUrl={employee.photoUrl}
                    onPhotoUpdated={() => loadEmployees()}
                    size="sm"
                  />
                </div>

                <button
                  onClick={() => navigate(timesheetUrl(employee._id))}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-sm font-semibold text-ink truncate">
                    {employee.fullName}
                  </div>
                  <MobilePayLine pay={payFor(employee._id)} monthLabel={pay ? MONTH_NAMES[pay.month - 1].toLowerCase() : ''} />
                </button>

                <button
                  onClick={() => setOpenMenuId(openMenuId === employee._id ? null : employee._id)}
                  className="text-subtle px-1 shrink-0 text-lg leading-none"
                  aria-label="Опції працівника"
                >
                  •••
                </button>

                <ChevronRight
                  onClick={() => navigate(timesheetUrl(employee._id))}
                  className="w-4 h-4 text-subtle shrink-0 cursor-pointer"
                />

                {openMenuId === employee._id && (
                  <div
                    ref={mobileMenuRef}
                    className="absolute right-3 top-12 w-44 bg-surface border border-line rounded-lg shadow-lg py-1 z-10"
                  >
                    <button
                      onClick={() => {
                        setOpenMenuId(null);
                        navigate(timesheetUrl(employee._id));
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-surface-2"
                    >
                      Робочі дні
                    </button>
                    <button
                      onClick={() => {
                        setOpenMenuId(null);
                        setMoveEmployee(employee);
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-surface-2"
                    >
                      Перемістити
                    </button>
                    <button
                      onClick={() => handleDeleteEmployee(employee._id)}
                      className="w-full text-left px-3 py-2 text-sm text-red-500 hover:bg-red-50"
                    >
                      Видалити
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {employees.length === 0 && !isAdding && (
          <div className="text-center py-16 text-subtle">
            <p className="text-base">Працівників ще немає</p>
            <p className="text-sm mt-1">Натисніть «Додати працівника» для створення</p>
          </div>
        )}

        {employees.length > 0 && filteredEmployees.length === 0 && (
          <div className="text-center py-16 text-subtle">
            <p className="text-base">Нічого не знайдено</p>
            <p className="text-sm mt-1">Спробуйте інший запит пошуку</p>
          </div>
        )}

        {/* Move Employee Modal */}
        {moveEmployee && (
          <MoveEmployeeModal
            employee={moveEmployee}
            cities={cities}
            onClose={() => setMoveEmployee(null)}
            onMoved={loadEmployees}
          />
        )}
      </div>
    </div>
  );
};

// Рядок під ім'ям у мобільному списку: години · ставка · сума до виплати.
const MobilePayLine = ({
  pay,
  monthLabel,
}: {
  pay: { hours: number; hourlyRate: number | null; amount: number | null } | null;
  monthLabel: string;
}) => {
  if (!pay) {
    return <div className="text-xs text-subtle mt-0.5">Немає табеля{monthLabel ? ` за ${monthLabel}` : ''}</div>;
  }
  return (
    <div className="text-xs mt-0.5 flex flex-wrap items-center gap-x-1.5 tabular-nums">
      <span className="text-muted">{fmt(pay.hours)} год</span>
      <span className="text-subtle">·</span>
      {pay.hourlyRate != null ? (
        <>
          <span className="text-muted">{fmt(pay.hourlyRate)}/год</span>
          <span className="text-subtle">·</span>
          <span className="text-primary font-semibold">{fmt(pay.amount ?? 0)}</span>
        </>
      ) : (
        <span className="text-subtle">ставка не задана</span>
      )}
    </div>
  );
};

export default CityEmployees;