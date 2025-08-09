// backend/controllers/pricingRuleController.js

const PricingRule = require('../models/PricingRule');
const { clearPricingRulesCache } = require('../utils/priceDecorator');

// GET /api/admin/pricing-rules - Obtener todas las reglas
exports.getRules = async (req, res) => {
  try {
    const rules = await PricingRule.findAll({ order: [['providerName', 'ASC']] });
    res.json(rules);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching rules', error: error.message });
  }
};

// POST /api/admin/pricing-rules - Crear o actualizar una regla (Upsert)
exports.upsertRule = async (req, res) => {
  const { providerName, operation, percentage, isEnabled } = req.body;

  if (!providerName || !operation || percentage === undefined) {
    return res.status(400).json({ message: 'Todos los campos son requeridos.' });
  }

  try {
    // Intenta encontrar una regla con el mismo nombre de proveedor.
    const [rule, created] = await PricingRule.findOrCreate({
      where: { providerName: providerName },
      defaults: { operation, percentage, isEnabled }
    });

    // Si no fue creada (es decir, ya existía), la actualizamos.
    if (!created) {
      await rule.update({ operation, percentage, isEnabled });
    }
    
    // Después de guardar exitosamente en la base de datos, limpiamos la caché.
    clearPricingRulesCache();

    res.status(created ? 201 : 200).json(rule);
  } catch (error) {
    res.status(500).json({ message: 'Error saving rule', error: error.message });
  }
};