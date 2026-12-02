import { AlertTriangle, Ban, Camera, RefreshCw, Check, CheckCircle2, ChevronRight, ClipboardCopy, FileDown, Loader2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  previewCitySheetPhoto,
  previewCitySheetText,
  getManualCitySheetPrompt,
  confirmCitySheetImport,
  getCityEmployees,
  exportCityMonth,
  getManualRecheckPrompt,
  parseManualRecheck,
  CitySheetPreviewResult,
  CitySheetConfirmResult,
  CitySheetConfirmRow,
} from '../api';
import { Employee } from '../types';

interface QuickPhotoImportModalProps {
  onClose: () => void;
  onDataChanged: () => void;
}

// Один рядок прев'ю, який користувач може відредагувати перед збереженням:
// поправити ім'я (якщо OCR помилився), обрати "це вже існуючий працівник",
// поправити години в конкретний день, або взагалі виключити рядок з імпорту.
interface EditableRow {
  recognizedName: string;
  hours: (number | null)[];
  totalHours: number;
  photoTotal: number | null; // підсумок з фото — для звірки з сумою днів
  employeeId: string; // '' = буде створено нового працівника
  skip: boolean;
}

const monthLabel = (year: number, month: number) => `${month.toString().padStart(2, '0')}.${year}`;

// Модалка на дашборді: завантажуєте ОДНЕ фото зведеного табеля по місту —
// система розпізнає місце, всіх працівників і години, показує ТОЧНЕ прев'ю
// таблиці (у вигляді, в якому вона піде в Excel), і тільки після
// підтвердження користувачем: створює відсутнє місце (якщо такого ще нема
// в базі), створює відсутніх працівників і зберігає табель у базу.
//
// Місце НІКОЛИ не обирається вручну зі списку — воно завжди береться з
// того, що розпізналось на фото (користувач може лише виправити текст,
// якщо OCR помилився).
const QuickPhotoImportModal = ({ onClose, onDataChanged }: QuickPhotoImportModalProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'upload' | 'preview' | 'saved'>('upload');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<CitySheetPreviewResult | null>(null);
  const [cityName, setCityName] = useState<string>('');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [cityEmployees, setCityEmployees] = useState<Employee[]>([]);
  const [saved, setSaved] = useState<CitySheetConfirmResult | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // 'photo' — розпізнаємо на сервері (витрачає токени);
  // 'text' — користувач сам відправив фото в безкоштовну нейронку і вставляє її відповідь.
  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [aiText, setAiText] = useState('');
  const [manualPrompt, setManualPrompt] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);

  // Другий прохід: перепитати нейронку лише про рядки, що не зійшлися з «Всього».
  const [recheckOpen, setRecheckOpen] = useState(false);
  const [recheckPrompt, setRecheckPrompt] = useState('');
  const [recheckText, setRecheckText] = useState('');
  const [recheckBusy, setRecheckBusy] = useState(false);
  const [recheckCopied, setRecheckCopied] = useState(false);
  const [recheckMessage, setRecheckMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Якщо фото розпізналось як вже існуюче місце — підвантажуємо його
  // працівників, щоб можна було вручну прив'язати рядок до когось із них
  // замість створення нового. Для нового місця (якого ще нема в базі)
  // список завжди порожній — і це правильно, там ще нікого немає.
  useEffect(() => {
    const existingCityId = preview?.resolvedCity?._id;
    if (!existingCityId) {
      setCityEmployees([]);
      return;
    }
    getCityEmployees(existingCityId)
      .then((res) => setCityEmployees(res.data))
      .catch((err) => console.error('Failed to load city employees:', err));
  }, [preview?.resolvedCity?._id]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Оберіть, будь ласка, зображення');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const response = await previewCitySheetPhoto(file);
      applyPreview(response.data);
    } catch (err: any) {
      console.error('Failed to preview city sheet photo:', err);
      const detail = err?.response?.data?.error;
      setError(
        detail === 'Could not detect month/year from the photo'
          ? 'Не вдалося визначити місяць/рік із фото. Спробуйте чіткіший знімок шапки документа.'
          : 'Не вдалося розпізнати фото. Перевірте якість знімку і спробуйте ще раз.'
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const applyPreview = (data: CitySheetPreviewResult) => {
    setPreview(data);
    setDrafts({});
    setRecheckOpen(false);
    setRecheckPrompt('');
    setRecheckText('');
    setRecheckMessage(null);
    // Місце береться автоматично з фото: якщо таке вже є в базі —
    // береться його точна назва з бази, інакше — те, що розпізналось.
    setCityName(data.resolvedCity?.name || data.detectedCityName || '');
    setRows(
      data.rows.map((r) => ({
        recognizedName: r.recognizedName,
        hours: r.hours,
        totalHours: r.totalHours,
        photoTotal: r.photoTotal ?? null,
        employeeId: r.matchedEmployeeId || '',
        skip: false,
      }))
    );
    setStep('preview');
  };

  // Ручний режим (коли нема токенів): промпт підвантажується з сервера,
  // щоб він завжди збігався з тим, що вміє розбирати сервер.
  useEffect(() => {
    if (mode !== 'text' || manualPrompt) return;
    getManualCitySheetPrompt()
      .then((res) => setManualPrompt(res.data.prompt))
      .catch((err) => console.error('Failed to load manual prompt:', err));
  }, [mode, manualPrompt]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(manualPrompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
    } catch {
      setShowPrompt(true); // буфер обміну недоступний — нехай скопіюють вручну
    }
  };

  const handleTextSubmit = async () => {
    if (!aiText.trim()) return;
    setUploading(true);
    setError(null);
    try {
      const response = await previewCitySheetText(aiText);
      applyPreview(response.data);
    } catch (err: any) {
      console.error('Failed to preview city sheet text:', err);
      const detail = err?.response?.data?.error;
      setError(
        detail === 'Could not detect month/year from the photo'
          ? 'У відповіді немає дати («date») — допишіть її вручну у форматі "1.09.2026" і спробуйте ще раз.'
          : 'Не вдалося розібрати відповідь. Вставте її повністю — це має бути JSON, отриманий за промптом нижче.'
      );
    } finally {
      setUploading(false);
    }
  };

  const updateRow = (index: number, patch: Partial<EditableRow>) => {
    setRows((prev) => {
      const next = [...prev];
      const merged = { ...next[index], ...patch };
      if (patch.hours) {
        merged.totalHours = patch.hours.reduce((sum: number, h) => sum + (h ?? 0), 0);
      }
      next[index] = merged;
      return next;
    });
  };

  const updateHour = (rowIndex: number, dayIndex: number, raw: string) => {
    const value = raw.trim() === '' ? null : Number(raw.replace(',', '.'));
    const hours = [...rows[rowIndex].hours];
    hours[dayIndex] = value === null || Number.isNaN(value) ? null : value;
    updateRow(rowIndex, { hours });
  };

  const canConfirm = cityName.trim().length > 0;
  const isNewCity = canConfirm && !preview?.resolvedCity;

  const handleConfirm = async () => {
    if (!preview || !canConfirm) return;
    setSaving(true);
    setError(null);
    try {
      const payloadRows: CitySheetConfirmRow[] = rows.map((r) => ({
        recognizedName: r.recognizedName,
        hours: r.hours,
        employeeId: r.employeeId || null,
        skip: r.skip,
      }));
      const response = await confirmCitySheetImport({
        year: preview.year,
        month: preview.month,
        cityName: cityName.trim(),
        rows: payloadRows,
      });
      setSaved(response.data);
      setStep('saved');
      onDataChanged();
    } catch (err) {
      console.error('Failed to confirm city sheet import:', err);
      setError('Не вдалося зберегти табель. Спробуйте ще раз.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    if (!saved) return;
    const res = await exportCityMonth(saved.cityId, saved.year, saved.month);
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${saved.cityName.replace(/\s+/g, '_')}__${saved.month
      .toString()
      .padStart(2, '0')}_${(saved.year % 100).toString().padStart(2, '0')}_.xlsx`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const activeRowsCount = rows.filter((r) => !r.skip).length;
  const newEmployeesCount = rows.filter((r) => !r.skip && !r.employeeId).length;

  // Звірка з підсумком на фото: якщо сума днів не збігається — якась клітинка
  // розпізнана неправильно (найчастіше «x» замість годин).
  const isMismatch = (r: EditableRow) =>
    !r.skip && r.photoTotal !== null && Math.abs(r.photoTotal - r.totalHours) > 0.001;
  const mismatchCount = rows.filter(isMismatch).length;

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  // Збирає промпт лише для підсвічених рядків і одразу копіює його.
  const handleBuildRecheck = async () => {
    const bad = rows.filter(isMismatch);
    if (bad.length === 0) return;
    setRecheckBusy(true);
    setRecheckMessage(null);
    try {
      const res = await getManualRecheckPrompt(
        rows.map((r) => r.recognizedName),
        bad.map((r) => ({ name: r.recognizedName, hours: r.hours, total: r.photoTotal }))
      );
      setRecheckPrompt(res.data.prompt);
      setRecheckText('');
      setRecheckOpen(true);
      if (await copyText(res.data.prompt)) {
        setRecheckCopied(true);
        setTimeout(() => setRecheckCopied(false), 2000);
      }
    } catch (err) {
      console.error('Failed to build recheck prompt:', err);
      setRecheckMessage({ kind: 'error', text: 'Не вдалося підготувати промпт. Спробуйте ще раз.' });
    } finally {
      setRecheckBusy(false);
    }
  };

  // Підставляє перечитані рядки в таблицю; решта правок користувача лишається.
  const handleApplyRecheck = async () => {
    if (!recheckText.trim() || !preview) return;
    setRecheckBusy(true);
    setRecheckMessage(null);
    try {
      const res = await parseManualRecheck(
        recheckText,
        rows.map((r) => r.recognizedName),
        preview.totalDays
      );
      const found = res.data.rows.filter((r) => r.index >= 0 && r.index < rows.length);
      if (found.length === 0) {
        setRecheckMessage({ kind: 'error', text: 'У відповіді не знайшлося жодного рядка з таблиці — перевірте імена.' });
        return;
      }
      const next = [...rows];
      for (const r of found) {
        // Порожня відповідь по клітинках (нейронка не переписала рядок) не
        // повинна стерти вже розпізнані години — тоді беремо лише підсумок.
        const empty = r.hours.every((h) => h === null);
        const hours = empty
          ? next[r.index].hours
          : Array.from({ length: next[r.index].hours.length }, (_, i) => r.hours[i] ?? null);
        next[r.index] = {
          ...next[r.index],
          hours,
          totalHours: hours.reduce<number>((sum, h) => sum + (h ?? 0), 0),
          photoTotal: r.total ?? next[r.index].photoTotal,
        };
      }
      setRows(next);
      setDrafts({});
      const stillBad = next.filter(isMismatch).length;
      setRecheckText('');
      setRecheckMessage({
        kind: 'ok',
        text:
          `Оновлено рядків: ${found.length}. ` +
          (stillBad === 0
            ? 'Тепер усі суми збігаються з фото.'
            : `Ще не збігаються: ${stillBad} — можна перепитати ще раз або виправити вручну.`),
      });
      if (stillBad === 0) setRecheckOpen(false);
    } catch (err) {
      console.error('Failed to apply recheck:', err);
      setRecheckMessage({ kind: 'error', text: 'Не вдалося розібрати відповідь. Вставте її повністю — це має бути JSON.' });
    } finally {
      setRecheckBusy(false);
    }
  };

  // Два рядки на одного працівника → другий перезапише перший.
  const idCounts = new Map<string, number>();
  rows.forEach((r) => {
    if (!r.skip && r.employeeId) idCounts.set(r.employeeId, (idCounts.get(r.employeeId) || 0) + 1);
  });
  const isDuplicate = (r: EditableRow) => !r.skip && !!r.employeeId && (idCounts.get(r.employeeId) || 0) > 1;
  const hasDuplicates = rows.some(isDuplicate);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-import-title"
        className="bg-surface border border-line shadow-xl rounded-2xl w-full max-w-4xl p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="quick-import-title" className="text-ink text-lg font-bold flex items-center gap-2">
            <Camera className="w-5 h-5 text-primary" aria-hidden /> Завантажити фото табеля
          </h2>
          <button
            onClick={onClose}
            aria-label="Закрити"
            className="w-9 h-9 -mr-2 flex items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink transition-colors"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        {step === 'upload' && (
          <>
            <div className="flex bg-surface-2 rounded-lg p-1 gap-1">
              {([
                ['photo', 'Фото'],
                ['text', 'Вставити відповідь ШІ'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setMode(value);
                    setError(null);
                  }}
                  className={`flex-1 h-9 rounded-md text-sm font-semibold transition-colors ${
                    mode === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'upload' && mode === 'text' && (
          <>
            <ol className="text-muted text-sm list-decimal pl-5 flex flex-col gap-1">
              <li>Скопіюйте промпт нижче.</li>
              <li>
                Відкрийте будь-яку безкоштовну нейронку (ChatGPT, Gemini, Claude тощо), прикріпіть
                фото табеля і відправте разом із промптом.
              </li>
              <li>Скопіюйте її відповідь повністю і вставте в поле нижче.</li>
            </ol>

            <div className="border border-line rounded-lg">
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-2 rounded-t-lg">
                <button
                  type="button"
                  onClick={() => setShowPrompt((v) => !v)}
                  className="text-sm font-semibold text-ink flex items-center gap-1 hover:text-primary transition-colors"
                  aria-expanded={showPrompt}
                >
                  <ChevronRight className={`w-4 h-4 transition-transform ${showPrompt ? 'rotate-90' : ''}`} aria-hidden />
                  Промпт для нейронки
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  disabled={!manualPrompt}
                  className="h-8 px-3 rounded-md bg-primary hover:bg-primary-hover transition-colors text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                >
                  {promptCopied ? <Check className="w-3.5 h-3.5" aria-hidden /> : <ClipboardCopy className="w-3.5 h-3.5" aria-hidden />}
                  {promptCopied ? 'Скопійовано' : 'Копіювати промпт'}
                </button>
              </div>
              {showPrompt && (
                <textarea
                  readOnly
                  value={manualPrompt || 'Завантаження...'}
                  onFocus={(e) => e.target.select()}
                  className="w-full h-48 p-3 text-xs font-mono text-ink bg-surface rounded-b-lg resize-y outline-none"
                />
              )}
            </div>

            <textarea
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              placeholder='Вставте сюди відповідь нейронки — JSON вигляду { "cityName": ..., "date": ..., "rows": [...] }'
              className="w-full h-40 p-3 text-xs font-mono bg-surface-2 border border-line rounded-lg resize-y"
            />
            <button
              type="button"
              onClick={handleTextSubmit}
              disabled={uploading || !aiText.trim()}
              className="h-11 rounded-lg text-sm font-semibold bg-primary hover:bg-primary-hover transition-colors text-white disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {uploading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              {uploading ? 'Обробляємо...' : 'Показати прев\'ю'}
            </button>
            {error && <p className="text-red-600 text-xs">{error}</p>}
          </>
        )}

        {step === 'upload' && mode === 'photo' && (
          <>
            <p className="text-muted text-sm">
              Сфотографуйте зведений табель по місту — місце, місяць і кожного працівника
              програма визначить сама з фото. Спочатку покажемо прев'ю для перевірки — у базу
              нічого не запишеться, поки ви не підтвердите.
            </p>
            <label
              className={`h-11 flex items-center justify-center gap-2 rounded-lg text-sm font-semibold cursor-pointer ${
                uploading ? 'bg-surface-3 text-subtle cursor-not-allowed' : 'bg-primary hover:bg-primary-hover transition-colors text-white'
              }`}
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Camera className="w-4 h-4" aria-hidden />}
              {uploading ? 'Розпізнаємо фото...' : 'Обрати фото та завантажити'}
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            {error && <p className="text-red-600 text-xs">{error}</p>}
          </>
        )}

        {step === 'preview' && preview && (
          <div className="flex flex-col gap-4">
            <div className="bg-primary-soft border border-primary-line rounded-lg p-3 text-sm text-ink">
              Розпізнано за <strong>{monthLabel(preview.year, preview.month)}</strong>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm font-semibold text-ink shrink-0">Місце:</label>
              <input
                value={cityName}
                onChange={(e) => setCityName(e.target.value)}
                placeholder="Не вдалось розпізнати — введіть вручну"
                className="bg-surface-2 border border-line h-9 px-2 rounded-lg text-sm flex-1"
              />
              {isNewCity && (
                <span className="text-[10px] text-primary font-semibold whitespace-nowrap shrink-0">
                  нове, буде створено
                </span>
              )}
            </div>
            <p className="text-xs text-muted -mt-2">
              Визначається автоматично з фото. Виправте тут, тільки якщо розпізнавання
              помилилось у назві — вибирати зі списку не потрібно.
            </p>
            {!canConfirm && (
              <p className="text-xs text-amber-600">
                Не вдалося розпізнати назву місця з фото — введіть її вручну, інакше зберегти не вийде.
              </p>
            )}

            <p className="text-xs text-muted">
              Перевірте таблицю нижче — вона точно у тому вигляді, у якому піде в Excel.
              Виправте помилки розпізнавання прямо тут, приберіть зайві рядки або прив'яжіть
              їх до вже існуючих працівників. Нічого не буде збережено, поки ви не натиснете
              «Підтвердити і зберегти».
            </p>

            {mismatchCount > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs text-amber-800 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden />
                <span>У <strong>{mismatchCount}</strong> рядках сума днів не збігається з підсумком на фото
                (підсвічено). Швидше за все, якісь клітинки розпізнано як «x» або з іншим числом.
                У колонці «Всього» показано, що написано на фото, — знайдіть і виправте день.
                </span>
              </div>
            )}
            {mismatchCount > 0 && (
              <div className="border border-line rounded-lg p-3 flex flex-col gap-2.5 bg-surface-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
                  <p className="text-xs text-muted">
                    Попросіть нейронку перечитати тільки ці рядки: скопіюйте промпт, надішліть його{' '}
                    <strong className="text-ink">разом із тим самим фото</strong> і вставте відповідь нижче.
                  </p>
                  <button
                    type="button"
                    onClick={handleBuildRecheck}
                    disabled={recheckBusy}
                    className="h-9 px-3 rounded-lg bg-primary hover:bg-primary-hover transition-colors text-white text-xs font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {recheckCopied ? <Check className="w-3.5 h-3.5" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
                    {recheckCopied ? 'Промпт скопійовано' : `Перепровірити рядки з помилками (${mismatchCount})`}
                  </button>
                </div>
                {recheckOpen && (
                  <>
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted hover:text-ink">Показати промпт (якщо не скопіювався)</summary>
                      <textarea
                        readOnly
                        value={recheckPrompt}
                        onFocus={(e) => e.currentTarget.select()}
                        className="mt-2 w-full h-32 border border-line rounded-lg p-2 font-mono text-[11px]"
                      />
                    </details>
                    <textarea
                      value={recheckText}
                      onChange={(e) => setRecheckText(e.target.value)}
                      placeholder='Вставте сюди відповідь нейронки ({"rows": [...]})'
                      className="w-full h-28 border border-line rounded-lg p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={handleApplyRecheck}
                      disabled={recheckBusy || !recheckText.trim()}
                      className="h-9 rounded-lg bg-surface border border-line hover:bg-surface-3 transition-colors text-ink text-xs font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      {recheckBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}
                      Підставити перечитані рядки
                    </button>
                  </>
                )}
              </div>
            )}
            {recheckMessage && (
              <p
                role="status"
                className={`text-xs ${recheckMessage.kind === 'ok' ? 'text-primary' : 'text-red-600'}`}
              >
                {recheckMessage.text}
              </p>
            )}
            {hasDuplicates && (
              <div className="bg-red-50 border border-red-300 rounded-lg p-3 text-xs text-red-700 flex gap-2" role="alert">
                <Ban className="w-4 h-4 shrink-0" aria-hidden />
                <span>Два рядки прив'язані до одного працівника — другий перезаписав би години першого.
                Змініть «Прив'язку» (наприклад, на «+ новий працівник») або пропустіть зайвий рядок.
                </span>
              </div>
            )}

            <div className="overflow-x-auto border border-line rounded-lg">
              <table className="text-xs border-collapse w-full">
                <thead>
                  <tr className="bg-surface-2">
                    <th className="sticky left-0 bg-surface-2 p-2 text-left border-b border-line min-w-[160px]">Ім'я</th>
                    {Array.from({ length: preview.totalDays }, (_, i) => (
                      <th key={i} className="p-1 border-b border-line w-9 text-center font-normal text-muted">
                        {i + 1}
                      </th>
                    ))}
                    <th className="p-2 border-b border-line text-center min-w-[70px]">Всього</th>
                    <th className="p-2 border-b border-line text-center min-w-[90px]">Прив'язка</th>
                    <th className="p-2 border-b border-line text-center">—</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rIdx) => {
                    const bad = isMismatch(row);
                    const dup = isDuplicate(row);
                    return (
                    <tr key={rIdx} className={`${row.skip ? 'opacity-40' : ''} ${bad ? 'bg-amber-50' : ''}`}>
                      <td className="sticky left-0 bg-surface p-1 border-b border-line">
                        <input
                          value={row.recognizedName}
                          onChange={(e) => updateRow(rIdx, { recognizedName: e.target.value })}
                          disabled={row.skip}
                          className="w-full bg-surface-2 border border-line rounded px-1.5 py-1 text-xs"
                        />
                      </td>
                      {row.hours.map((h, dIdx) => (
                        <td key={dIdx} className="p-0.5 border-b border-line">
                          <input
                            inputMode="decimal"
                            value={drafts[`${rIdx}:${dIdx}`] ?? (h ?? '')}
                            onChange={(e) => {
                              const key = `${rIdx}:${dIdx}`;
                              const text = e.target.value;
                              setDrafts((prev) => ({ ...prev, [key]: text }));
                              updateHour(rIdx, dIdx, text);
                            }}
                            onBlur={() => {
                              const key = `${rIdx}:${dIdx}`;
                              setDrafts((prev) => {
                                const { [key]: _drop, ...rest } = prev;
                                return rest;
                              });
                            }}
                            disabled={row.skip}
                            placeholder="x"
                            className="w-9 text-center bg-surface-2 border border-line rounded py-1 text-xs"
                          />
                        </td>
                      ))}
                      <td
                        className={`p-1 border-b border-line text-center font-semibold ${
                          bad ? 'text-red-600' : ''
                        }`}
                      >
                        {row.totalHours}
                        {bad && (
                          <div className="text-[10px] font-normal whitespace-nowrap">
                            на фото: {row.photoTotal}
                          </div>
                        )}
                      </td>
                      <td className="p-1 border-b border-line">
                        <select
                          value={row.employeeId}
                          onChange={(e) => updateRow(rIdx, { employeeId: e.target.value })}
                          disabled={row.skip}
                          className={`w-full bg-surface-2 border rounded px-1 py-1 text-[11px] ${
                            dup ? 'border-red-500' : 'border-line'
                          }`}
                        >
                          <option value="">+ новий працівник</option>
                          {cityEmployees.map((e) => (
                            <option key={e._id} value={e._id}>{e.fullName}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1 border-b border-line text-center">
                        <button
                          type="button"
                          onClick={() => updateRow(rIdx, { skip: !row.skip })}
                          className="text-muted text-xs underline"
                        >
                          {row.skip ? 'повернути' : 'пропустити'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-muted">
              Буде збережено рядків: <strong>{activeRowsCount}</strong>, з них нових працівників
              створиться: <strong>{newEmployeesCount}</strong>.
            </p>

            {error && <p className="text-red-600 text-xs">{error}</p>}

            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => {
                  setStep('upload');
                  setPreview(null);
                  setRows([]);
                }}
                className="flex-1 bg-surface border border-line h-10 rounded-lg text-sm font-semibold text-muted"
              >
                ← Переробити знімок
              </button>
              <button
                onClick={handleConfirm}
                disabled={!canConfirm || activeRowsCount === 0 || saving || hasDuplicates}
                className="flex-[2] bg-primary hover:bg-primary-hover transition-colors h-10 rounded-lg text-sm font-semibold text-white disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Check className="w-4 h-4" aria-hidden />}
                {saving ? 'Зберігаємо...' : 'Підтвердити і зберегти'}
              </button>
            </div>
          </div>
        )}

        {step === 'saved' && saved && (
          <div className="flex flex-col gap-4">
            <div className="bg-primary-soft border border-primary-line rounded-lg p-3 text-sm text-ink">
              Збережено за <strong>{monthLabel(saved.year, saved.month)}</strong> · місце{' '}
              <strong>{saved.cityName}</strong>
              {saved.cityCreated && (
                <span className="ml-1.5 text-[10px] text-primary font-semibold">НОВЕ МІСЦЕ</span>
              )}
            </div>
            <div>
              <h3 className="text-ink text-sm font-semibold mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden /> Збережено ({saved.saved.length})
              </h3>
              <div className="flex flex-col gap-1.5">
                {saved.saved.map((s) => (
                  <div key={s.employeeId} className="flex justify-between text-sm bg-surface-2 rounded-lg px-3 py-2">
                    <span className="text-ink">
                      {s.employeeName}
                      {s.created && <span className="ml-1.5 text-[10px] text-primary font-semibold">НОВИЙ</span>}
                    </span>
                    <span className="text-muted">{s.totalHours} год</span>
                  </div>
                ))}
              </div>
            </div>
            {saved.skipped > 0 && (
              <p className="text-xs text-muted">Пропущено рядків: {saved.skipped}</p>
            )}
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={onClose}
                className="flex-1 bg-surface border border-line h-10 rounded-lg text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink transition-colors"
              >
                Закрити
              </button>
              <button
                onClick={handleDownload}
                className="flex-1 bg-primary hover:bg-primary-hover transition-colors h-10 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2"
              >
                <FileDown className="w-4 h-4" aria-hidden /> Excel по місту
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QuickPhotoImportModal;