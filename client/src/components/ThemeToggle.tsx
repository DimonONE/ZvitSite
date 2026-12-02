import { Moon, Sun } from 'lucide-react';

interface Props {
  isDark: boolean;
  onToggle: () => void;
}

// Кнопка-перемикач теми для сайдбару (десктоп).
const ThemeToggle = ({ isDark, onToggle }: Props) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
    title={isDark ? 'Світла тема' : 'Темна тема'}
    className="flex items-center gap-2.5 h-10 px-3 rounded-lg text-[14px] font-medium text-muted hover:bg-surface-2 hover:text-ink transition-colors w-full"
  >
    {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    <span>{isDark ? 'Світла тема' : 'Темна тема'}</span>
  </button>
);

export default ThemeToggle;
