import { Link, useLocation } from 'react-router-dom';
import { Home, Download } from 'lucide-react';
import ThemeToggle from './ThemeToggle';

interface Props {
  isDark: boolean;
  onToggleTheme: () => void;
}

const menuItems = [
  { path: '/', label: 'Дашборд', icon: Home },
  { path: '/export', label: 'Експорт', icon: Download },
];

const Sidebar = ({ isDark, onToggleTheme }: Props) => {
  const location = useLocation();

  return (
    <aside className="hidden md:flex w-60 shrink-0 sticky top-0 h-screen bg-surface border-r border-line flex-col gap-1 pt-6 px-4">
      {/* Logo */}
      <div className="flex items-center gap-2.5 shrink-0 mb-6 px-2">
        <div className="w-8 h-8 bg-primary rounded-lg shrink-0 flex items-center justify-center text-white text-sm font-bold">
          M
        </div>
        <span className="text-[16px] font-bold text-ink whitespace-nowrap tracking-tight">
          S.R.O. Monostav
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-1" aria-label="Головне меню">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-2.5 h-10 px-3 rounded-lg transition-colors text-[14px] ${
                isActive
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-muted font-medium hover:bg-surface-2 hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />

      {/* User section */}
      <div className="flex items-center gap-2.5 mt-2 py-4 border-t border-line shrink-0 px-2">
        <div className="w-9 h-9 rounded-full bg-primary-soft flex items-center justify-center shrink-0 text-[13px] font-semibold text-primary">
          ІП
        </div>
        <div className="flex flex-col gap-0.5 whitespace-nowrap min-w-0">
          <span className="text-[13px] font-semibold text-ink truncate">Іван Петренко</span>
          <span className="text-[12px] text-muted">Адміністратор</span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
