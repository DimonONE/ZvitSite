import { Request, Response } from 'express';
import Employee from '../models/Employee';
import Timesheet from '../models/Timesheet';
import City from '../models/City';
import { auditEntity, diffFields } from '../utils/audit';

export const getCityEmployees = async (req: Request, res: Response) => {
  try {
    const { cityId } = req.params;
    // У місті показуємо і «домашніх» працівників, і тих, хто має тут табелі
    // (працівник може працювати в кількох місцях).
    const employeeIdsWithSheets = await Timesheet.distinct('employeeId', { cityId });
    const employees = await Employee.find({
      $or: [{ cityId }, { _id: { $in: employeeIdsWithSheets } }],
    }).sort({ createdAt: -1 });
    res.json(employees);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
};

export const getEmployee = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const employee = await Employee.findById(id);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
};

export const createEmployee = async (req: Request, res: Response) => {
  try {
    const { cityId, fullName, birthDate } = req.body;
    if (!cityId || !fullName) {
      return res.status(400).json({ error: 'cityId and fullName are required' });
    }
    const employee = new Employee({ cityId, fullName, birthDate });
    await employee.save();
    await auditEntity(req, { action: 'employee.create', employeeId: employee._id, employeeName: employee.fullName, cityId });
    res.status(201).json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create employee' });
  }
};

export const updateEmployee = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const before = await Employee.findById(id).lean();
    const employee = await Employee.findByIdAndUpdate(id, req.body, { new: true });
    if (!employee || !before) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    const changes = diffFields(before as any, req.body || {}, ['fullName', 'birthDate', 'cityId']);
    // Місто в журналі — назвою, а не id.
    for (const c of changes) {
      if (c.field !== 'cityId') continue;
      const [from, to] = await Promise.all([
        c.from ? City.findById(c.from).select('name') : null,
        c.to ? City.findById(c.to).select('name') : null,
      ]);
      c.from = from?.name ?? c.from;
      c.to = to?.name ?? c.to;
    }
    await auditEntity(req, {
      action: 'employee.update',
      employeeId: employee._id,
      employeeName: employee.fullName,
      cityId: employee.cityId,
      changes,
    });
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update employee' });
  }
};

export const deleteEmployee = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const employee = await Employee.findByIdAndDelete(id);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    const sheets = await Timesheet.find({ employeeId: id }).select('days');
    const hours = sheets.reduce((sum, t) => sum + t.days.reduce((s, d) => s + (d.hours ?? 0), 0), 0);
    await Timesheet.deleteMany({ employeeId: id });
    await auditEntity(req, {
      action: 'employee.delete',
      employeeId: employee._id,
      employeeName: employee.fullName,
      cityId: employee.cityId,
      hoursBefore: hours,
      note: sheets.length ? `Разом із табелями: ${sheets.length} (усього ${hours} год)` : null,
    });
    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete employee' });
  }
};

export const uploadPhoto = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const photoUrl = `/uploads/${req.file.filename}`;
    const employee = await Employee.findByIdAndUpdate(
      id,
      { photoUrl },
      { new: true }
    );
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    await auditEntity(req, { action: 'employee.photo', employeeId: employee._id, employeeName: employee.fullName, cityId: employee.cityId });
    res.json({ photoUrl });
  } catch (error) {
    res.status(500).json({ error: 'Failed to upload photo' });
  }
};
