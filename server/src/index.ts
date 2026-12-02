import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import citiesRouter from './routes/cities';
import employeesRouter from './routes/employees';
import apiRouter from './routes/index';
import auditRouter from './routes/audit';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/timesheet';

console.log('MongoDB URI:', MONGODB_URI);

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.use('/api/cities', citiesRouter);
app.use('/api/employees', employeesRouter);
app.use('/api/cities', apiRouter);
app.use('/api/employees', apiRouter);
app.use('/api/audit', auditRouter);

// MongoDB connection
mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    console.log('✓ Connected to MongoDB');
   
    app.listen(PORT, () => {
      console.log(`✓ Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  });
