const PricingRule = require('../models/PricingRule');

// GET /api/admin/pricing-rules - Obtener todas las reglas
exports.getRules = async (req, res) => {
  try {
    const rules = await PricingRule.findAll({ order: [['providerName', 'ASC']] });
    res.json(rules);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching rules', error: error.message });
  }
};

// POST /api/admin/pricing-rules - Crear o actualizar una regla
exports.upsertRule = async (req, res) => {
  const { providerName, operation, percentage, isEnabled } = req.body;

  if (!providerName || !operation || percentage === undefined) {
    return res.status(400).json({ message: 'Todos los campos son requeridos.' });
  }

  try {
    // findOrCreate devuelve [instancia, created(boolean)]
    const [rule, created] = await PricingRule.findOrCreate({
      where: { providerName: providerName },
      defaults: { operation, percentage, isEnabled }
    });

    if (!created) {
      // Si no fue creado, significa que ya existía, así que lo actualizamos.
      await rule.update({ operation, percentage, isEnabled });
    }
    
    res.status(created ? 201 : 200).json(rule);
  } catch (error) {
    res.status(500).json({ message: 'Error saving rule', error: error.message });
  }
};