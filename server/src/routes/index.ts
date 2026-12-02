import { Router } from 'express';
import multer from 'multer';
import { getCityEmployees } from '../controllers/employeeController';
import {
  getTimesheet,
  updateTimesheet,
  importTimesheetPhoto,
  listEmployeeTimesheets,
  getCityPaySummary,
} from '../controllers/timesheetController';
import { exportTimesheetToExcel, exportCityMonthToExcel, getCityMonthJson } from '../controllers/exportController';
import {
  previewCitySheetPhoto,
  previewCitySheetText,
  getManualCitySheetPrompt,
  confirmCitySheetImport,
  getManualRecheckPrompt,
  parseManualRecheck,
} from '../controllers/citySheetController';

const router = Router();

// Фото табеля потрібне лише на час запиту до AI — тримаємо в пам'яті,
// на диск не пишемо.
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/.test(file.mimetype);
    if (allowed) {
      cb(null, true);
    } else {
      cb(new Error('Only images are allowed'));
    }
  },
});

router.get('/:cityId/employees', getCityEmployees);
router.get('/:cityId/pay-summary', getCityPaySummary);
router.get('/:cityId/city-timesheet/:year/:month/export', exportCityMonthToExcel);
router.get('/:cityId/city-timesheet/:year/:month', getCityMonthJson);
router.get('/:employeeId/timesheets', listEmployeeTimesheets);
router.get('/:employeeId/timesheets/:year/:month', getTimesheet);
router.put('/:employeeId/timesheets/:year/:month', updateTimesheet);
router.get('/:employeeId/timesheets/:year/:month/export', exportTimesheetToExcel);
router.post(
  '/:employeeId/timesheets/:year/:month/import-photo',
  photoUpload.single('photo'),
  importTimesheetPhoto
);
// Крок 1: тільки розпізнати і показати прев'ю — нічого не пишемо в базу.
router.post('/import-city-sheet-photo', photoUpload.single('photo'), previewCitySheetPhoto);
// Той самий крок 1 без витрат токенів: відповідь чужої нейронки, вставлена текстом.
router.get('/import-city-sheet-prompt', getManualCitySheetPrompt);
router.post('/import-city-sheet-text', previewCitySheetText);
router.post('/import-city-sheet-recheck-prompt', getManualRecheckPrompt);
router.post('/import-city-sheet-recheck', parseManualRecheck);
// Крок 2: користувач підтвердив прев'ю — тільки тепер створюємо
// працівників, яких не було в базі, і зберігаємо табель.
router.post('/import-city-sheet-photo/confirm', confirmCitySheetImport);

export default router;