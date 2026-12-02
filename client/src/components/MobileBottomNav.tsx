import { Link, useLocation } from 'react-router-dom';
import { Home, Download, History, Moon, Sun } from 'lucide-react';

interface Props {
  isDark: boolean;
  onToggleTheme: () => void;
}

const mainItems = [
  { path: '/', label: 'Дашборд', icon: Home },
  { path: '/export', label: 'Експорт', icon: Download },
  { path: '/history', label: 'Історія', icon: History },
];

const itemClass = 'flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px]';

const MobileBottomNav = ({ isDark, onToggleTheme }: Props) => {
  const location = useLocation();
  const ThemeIcon = isDark ? Sun : Moon;

  return (
    <nav
      className="fixed left-0 right-0 bottom-0 z-30 bg-surface/95 backdrop-blur border-t border-line flex items-stretch h-[64px] md:hidden pb-[env(safe-area-inset-bottom)] no-print"
      aria-label="Головне меню"
    >
      {mainItems.map((item) => {
        const isActive = location.pathname === item.path;
        const Icon = item.icon;
        return (
          <Link
            key={item.path}
            to={item.path}
            aria-current={isActive ? 'page' : undefined}
            className={`${itemClass} ${isActive ? 'text-primary' : 'text-subtle'}`}
          >
            <Icon className="w-5 h-5" />
            <span className={`text-[11px] ${isActive ? 'font-semibold' : 'font-medium text-muted'}`}>
              {item.label}
            </span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
        className={`${itemClass} text-subtle`}
      >
        <ThemeIcon className="w-5 h-5" />
        <span className="text-[11px] font-medium text-muted">Тема</span>
      </button>
    </nav>
  );
};

export default MobileBottomNav;
