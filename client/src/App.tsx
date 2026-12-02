import { Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import MobileBottomNav from './components/MobileBottomNav';
import Dashboard from './pages/Dashboard';
import CityEmployees from './pages/CityEmployees';
import EmployeeTimesheet from './pages/EmployeeTimesheet';
import EmployeeInfo from './pages/EmployeeInfo';
import Export from './pages/Export';
import History from './pages/History';
import { useTheme } from './hooks/useTheme';

function App() {
  const { isDark, toggle } = useTheme();

  return (
    <div className="flex min-h-screen bg-bg w-full">
      <Sidebar isDark={isDark} onToggleTheme={toggle} />
      <main className="flex-1 min-w-0 pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/cities/:cityId/employees" element={<CityEmployees />} />
          <Route path="/employees/:employeeId/timesheet" element={<EmployeeTimesheet />} />
          <Route path="/employees/:employeeId" element={<EmployeeInfo />} />
          <Route path="/export" element={<Export />} />
          <Route path="/history" element={<History />} />
        </Routes>
      </main>
      <MobileBottomNav isDark={isDark} onToggleTheme={toggle} />
    </div>
  );
}

export default App;
