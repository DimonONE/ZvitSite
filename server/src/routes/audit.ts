import { Router } from 'express';
import { listAudit } from '../controllers/auditController';

const router = Router();

router.get('/', listAudit);

export default router;
