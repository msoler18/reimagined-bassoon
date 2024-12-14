const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');

// Función para normalizar nombres
const normalizeName = (name) => {
  return name
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/[áàäâ]/g, 'a')
    .replace(/[éèëê]/g, 'e')
    .replace(/[íìïî]/g, 'i')
    .replace(/[óòöô]/g, 'o')
    .replace(/[úùüû]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/[^\w\s]/g, '');
};

const updateNormalizedNames = async () => {
  try {
    // Normalizar nombres de categorías
    const categories = await Category.findAll();
    for (const category of categories) {
      const normalizedName = normalizeName(category.name);
      category.normalizedName = normalizedName;
      await category.save();
    }

    // Normalizar nombres de subcategorías
    const subcategories = await Subcategory.findAll();
    for (const subcategory of subcategories) {
      const normalizedName = normalizeName(subcategory.name);
      subcategory.normalizedName = normalizedName;
      await subcategory.save();
    }

    console.log('Normalized names updated successfully');
  } catch (error) {
    console.error('Error updating normalized names:', error);
  }
};

updateNormalizedNames();
