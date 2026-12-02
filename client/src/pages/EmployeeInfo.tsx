import { Pencil, Trash2, Calendar, MapPin, Clock } from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';

interface EmployeeStats {
  filledDays: number;
  weekendDays: number;
  workedDays: number;
  lastUpdated: string;
}

const EmployeeInfo = () => {
  const { cityId, employeeId } = useParams<{ cityId: string; employeeId: string }>();
  const navigate = useNavigate();

  // TODO: замінити на реальні дані з API, наприклад getEmployee(employeeId)
  const employee = {
    name: 'Іван Петренко',
    birthDate: '07.05.1990',
    city: 'Київ',
    addedDate: '01.01.2026',
  };

  const stats: EmployeeStats = {
    filledDays: 22,
    weekendDays: 9,
    workedDays: 13,
    lastUpdated: '07.07.2026',
  };

  const initials = employee.name
    .split(' ')
    .map((part) => part[0])
    .join('');

  const handleEdit = () => {
    navigate(`/cities/${cityId}/employees/${employeeId}/edit`);
  };

  const handleDelete = () => {
    const confirmed = window.confirm(
      `Видалити працівника «${employee.name}»? Цю дію не можна скасувати.`
    );
    if (!confirmed) return;

    // TODO: викликати API видалення, наприклад deleteEmployee(employeeId)
    navigate(-1);
  };

  return (
    <div className="bg-bg min-h-screen px-4 py-4 md:px-10 md:py-8">
      {/* Breadcrumb */}
      <p className="text-muted text-xs mb-2">
        Міста / {employee.city} / {employee.name}
      </p>

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-ink text-2xl font-bold">Картка працівника</h1>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleEdit}
            className="bg-surface border border-line h-10 flex items-center gap-2 px-4 rounded-lg text-ink text-sm font-medium hover:bg-surface-2 transition-colors"
          >
            <Pencil className="w-4 h-4" aria-hidden />
            <span>Редагувати</span>
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="bg-surface border border-red-200 h-10 flex items-center gap-2 px-4 rounded-lg text-red-600 text-sm font-medium hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" aria-hidden />
            <span>Видалити</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex gap-5 items-start">
        {/* Profile card */}
        <div className="bg-surface border border-line rounded-2xl w-[342px] py-9 px-6 flex flex-col items-center">
          <div className="size-24 rounded-full bg-primary-soft flex items-center justify-center shrink-0">
            <span className="text-primary text-2xl font-semibold">{initials}</span>
          </div>
          <div className="text-ink text-lg font-bold mt-4 mb-6">
            {employee.name}
          </div>

          <div className="flex flex-col gap-6 w-full">
            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-subtle shrink-0" aria-hidden />
              <div className="flex flex-col gap-0.5">
                <span className="text-muted text-xs">Дата народження</span>
                <span className="text-ink text-sm font-medium">
                  {employee.birthDate}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-subtle shrink-0" aria-hidden />
              <div className="flex flex-col gap-0.5">
                <span className="text-muted text-xs">Місто</span>
                <span className="text-ink text-sm font-medium">
                  {employee.city}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-subtle shrink-0" aria-hidden />
              <div className="flex flex-col gap-0.5">
                <span className="text-muted text-xs">Додано</span>
                <span className="text-ink text-sm font-medium">
                  {employee.addedDate}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Stats card */}
        <div className="bg-surface border border-line rounded-2xl w-[360px] p-6">
          <h2 className="text-ink text-base font-semibold mb-6">Статистика</h2>
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <span className="text-muted text-sm">Заповнено днів</span>
              <span className="text-ink text-base font-semibold">
                {stats.filledDays}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted text-sm">Вихідних днів</span>
              <span className="text-ink text-base font-semibold">
                {stats.weekendDays}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted text-sm">Робочих днів</span>
              <span className="text-ink text-base font-semibold">
                {stats.workedDays}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted text-sm">Останнє оновлення</span>
              <span className="text-ink text-base font-semibold">
                {stats.lastUpdated}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeInfo;