import { useEffect, useState } from 'react';
import { updateEmployee } from '../api';
import { Employee, City } from '../types';

interface MoveEmployeeModalProps {
  employee: Employee;
  cities: City[];
  onClose: () => void;
  onMoved: () => void;
}

const MoveEmployeeModal = ({ employee, cities, onClose, onMoved }: MoveEmployeeModalProps) => {
  const [selectedCityId, setSelectedCityId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const handleMove = async () => {
    if (!selectedCityId) return;

    setLoading(true);
    try {
      await updateEmployee(employee._id, { cityId: selectedCityId });
      onMoved();
      onClose();
    } catch (error) {
      console.error('Failed to move employee:', error);
      alert('Помилка переміщення працівника');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const availableCities = cities.filter(city => city._id !== employee.cityId);

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-employee-title"
        className="bg-surface border border-line shadow-xl rounded-2xl p-6 max-w-md w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="move-employee-title" className="text-lg font-bold text-ink mb-2">Перемістити працівника</h2>
        <p className="text-muted mb-4">
          Переміщення: <strong>{employee.fullName}</strong>
        </p>

        <select
          value={selectedCityId}
          onChange={(e) => setSelectedCityId(e.target.value)}
          className="w-full h-11 px-3 border border-line rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary mb-5"
          disabled={loading}
        >
          <option value="">Оберіть місто</option>
          {availableCities.map((city) => (
            <option key={city._id} value={city._id}>
              {city.name}
            </option>
          ))}
        </select>

        <div className="flex gap-3">
          <button
            onClick={handleMove}
            disabled={!selectedCityId || loading}
            className="flex-1 h-11 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? 'Переміщення...' : 'Перемістити'}
          </button>
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 h-11 bg-surface border border-line text-muted text-sm font-semibold rounded-lg hover:bg-surface-2 hover:text-ink transition-colors"
          >
            Скасувати
          </button>
        </div>
      </div>
    </div>
  );
};

export default MoveEmployeeModal;
