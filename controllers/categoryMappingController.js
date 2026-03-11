const { CategoryMapping, Category, Subcategory } = require('../models/associations');
const { Op } = require('sequelize');

const PROVIDERS = ['cdo', 'marpico', 'shopify', 'promoopcion', 'catalogos'];

exports.list = async (req, res) => {
  try {
    const { provider } = req.query;
    const where = provider ? { provider: provider.toLowerCase() } : {};
    if (provider && !PROVIDERS.includes(provider.toLowerCase())) {
      return res.status(400).json({ message: 'Provider no válido.' });
    }
    const rows = await CategoryMapping.findAll({
      where,
      include: [
        { model: Category, attributes: ['id', 'name'], required: false },
        { model: Subcategory, attributes: ['id', 'name'], required: false },
      ],
      order: [['provider', 'ASC'], ['providerCategoryKey', 'ASC']],
    });
    const list = rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      providerCategoryKey: row.providerCategoryKey,
      targetCategoryId: row.targetCategoryId,
      targetSubcategoryId: row.targetSubcategoryId,
      targetCategory: row.Category ? { id: row.Category.id, name: row.Category.name } : null,
      targetSubcategory: row.Subcategory ? { id: row.Subcategory.id, name: row.Subcategory.name } : null,
    }));
    res.json(list);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching category mappings', error: error.message });
  }
};

exports.create = async (req, res) => {
  const { provider, providerCategoryKey, targetCategoryId, targetSubcategoryId } = req.body;
  if (!provider || !providerCategoryKey || targetCategoryId == null) {
    return res.status(400).json({ message: 'provider, providerCategoryKey y targetCategoryId son requeridos.' });
  }
  const prov = provider.toLowerCase();
  if (!PROVIDERS.includes(prov)) {
    return res.status(400).json({ message: 'Provider no válido.' });
  }
  try {
    const category = await Category.findByPk(targetCategoryId);
    if (!category) {
      return res.status(400).json({ message: 'targetCategoryId no existe.' });
    }
    let subcategory = null;
    if (targetSubcategoryId) {
      subcategory = await Subcategory.findOne({
        where: { id: targetSubcategoryId, categoryId: targetCategoryId },
      });
      if (!subcategory) {
        return res.status(400).json({ message: 'targetSubcategoryId no existe o no pertenece a la categoría.' });
      }
    }
    const [mapping, created] = await CategoryMapping.findOrCreate({
      where: { provider: prov, providerCategoryKey: providerCategoryKey.trim() },
      defaults: {
        targetCategoryId,
        targetSubcategoryId: targetSubcategoryId || null,
      },
    });
    if (!created) {
      await mapping.update({ targetCategoryId, targetSubcategoryId: targetSubcategoryId || null });
    }
    const withIncludes = await CategoryMapping.findByPk(mapping.id, {
      include: [
        { model: Category, attributes: ['id', 'name'] },
        { model: Subcategory, attributes: ['id', 'name'], required: false },
      ],
    });
    res.status(created ? 201 : 200).json(withIncludes);
  } catch (error) {
    res.status(500).json({ message: 'Error saving category mapping', error: error.message });
  }
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { targetCategoryId, targetSubcategoryId } = req.body;
  if (targetCategoryId == null) {
    return res.status(400).json({ message: 'targetCategoryId es requerido.' });
  }
  try {
    const mapping = await CategoryMapping.findByPk(id);
    if (!mapping) {
      return res.status(404).json({ message: 'Mapeo no encontrado.' });
    }
    const category = await Category.findByPk(targetCategoryId);
    if (!category) {
      return res.status(400).json({ message: 'targetCategoryId no existe.' });
    }
    if (targetSubcategoryId) {
      const sub = await Subcategory.findOne({
        where: { id: targetSubcategoryId, categoryId: targetCategoryId },
      });
      if (!sub) {
        return res.status(400).json({ message: 'targetSubcategoryId no existe o no pertenece a la categoría.' });
      }
    }
    await mapping.update({
      targetCategoryId,
      targetSubcategoryId: targetSubcategoryId || null,
    });
    const updated = await CategoryMapping.findByPk(id, {
      include: [
        { model: Category, attributes: ['id', 'name'] },
        { model: Subcategory, attributes: ['id', 'name'], required: false },
      ],
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error updating category mapping', error: error.message });
  }
};

exports.remove = async (req, res) => {
  const { id } = req.params;
  try {
    const mapping = await CategoryMapping.findByPk(id);
    if (!mapping) {
      return res.status(404).json({ message: 'Mapeo no encontrado.' });
    }
    await mapping.destroy();
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ message: 'Error deleting category mapping', error: error.message });
  }
};
