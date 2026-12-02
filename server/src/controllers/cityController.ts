import { Request, Response } from 'express';
import City from '../models/City';
import { auditEntity } from '../utils/audit';

export const getCities = async (req: Request, res: Response) => {
  try {
    const cities = await City.find().sort({ createdAt: -1 });
    res.json(cities);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch cities' });
  }
};

export const createCity = async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'City name is required' });
    }
    const city = new City({ name });
    await city.save();
    await auditEntity(req, { action: 'city.create', cityId: city._id, cityName: city.name });
    res.status(201).json(city);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create city' });
  }
};

export const updateCity = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    const before = await City.findById(id).select('name');
    const city = await City.findByIdAndUpdate(id, { name }, { new: true });
    if (!city) {
      return res.status(404).json({ error: 'City not found' });
    }
    await auditEntity(req, {
      action: 'city.update',
      cityId: city._id,
      cityName: city.name,
      changes: before && before.name !== city.name ? [{ field: 'name', from: before.name, to: city.name }] : [],
    });
    res.json(city);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update city' });
  }
};

export const deleteCity = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const city = await City.findByIdAndDelete(id);
    if (!city) {
      return res.status(404).json({ error: 'City not found' });
    }
    await auditEntity(req, { action: 'city.delete', cityId: city._id, cityName: city.name });
    res.json({ message: 'City deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete city' });
  }
};
