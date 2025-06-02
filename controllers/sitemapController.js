const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const ProductCategory = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const BASE_URL = process.env.BASE_URL; // ej. 'https://www.promocionalesenstock.com'
const PRODUCTS_PER_PAGE = 12; // Asegúrate que coincida con tu frontend
const CATEGORY_PER_PAGE = 12; // Asegúrate que coincida con tu frontend
const SUBCATEGORY_PER_PAGE = 12; // Asegúrate que coincida con tu frontend

const generateSitemap = async (req, res) => {
  try {
    const todayISO = new Date().toISOString().split('T')[0];

    // 1) Obtener todas las categorías y subcategorías activas/con contenido si es posible
    const categories = await Category.findAll({
      attributes: ['id', 'slug', 'updatedAt'],
      // where: { isActive: true }, // Si tienes un flag de actividad
      order: [['updatedAt', 'DESC']],
    });
    const subcategories = await Subcategory.findAll({
      attributes: ['id', 'slug', 'categoryId', 'updatedAt'],
      // where: { isActive: true }, // Si tienes un flag de actividad
      order: [['updatedAt', 'DESC']],
    });

    // Para lastmod de las listas generales de productos (/productos/todos)
    // Idealmente, la fecha del último producto añadido/actualizado.
    // Si es difícil de obtener, la fecha actual es una aproximación aceptable.
    let lastmodProductList = todayISO;
    const latestProduct = await Product.findOne({
        attributes: ['updatedAt'],
        order: [['updatedAt', 'DESC']],
        limit: 1
    });
    if (latestProduct) {
        lastmodProductList = latestProduct.updatedAt.toISOString().split('T')[0];
    }


    // 2) Contar total de productos para paginación global
    const totalProducts = await Product.count(); // Considera contar solo productos activos/visibles
    const totalProductPages = Math.ceil(totalProducts / PRODUCTS_PER_PAGE);

    // 3) Cabecera XML
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    // 4) Home
    xml += `  <url>\n`;
    xml += `    <loc>${BASE_URL}/</loc>\n`;
    xml += `    <lastmod>${todayISO}</lastmod>\n`; // O la fecha real de última modificación de la home si es diferente
    xml += `    <changefreq>daily</changefreq>\n`;
    xml += `    <priority>1.0</priority>\n`;
    xml += `  </url>\n\n`;

    // 5) Páginas de “/productos/todos?page=N”
    // Ahora consistente con tus canónicas: página 1 es la URL base.
    if (totalProductPages > 0) {
      for (let page = 1; page <= totalProductPages; page++) {
        const pageUrl = page === 1
            ? `${BASE_URL}/productos/todos`
            : `${BASE_URL}/productos/todos?page=${page}`;
        xml += `  <url>\n`;
        xml += `    <loc>${pageUrl}</loc>\n`;
        xml += `    <lastmod>${lastmodProductList}</lastmod>\n`;
        xml += `    <changefreq>weekly</changefreq>\n`; // Si se añaden/actualizan productos regularmente
        xml += `    <priority>0.8</priority>\n`;
        xml += `  </url>\n\n`;
      }
    }

    // 6) Páginas de cada categoría con paginación
    for (const cat of categories) {
      const countInCategory = await ProductCategory.count({
        where: { CategoryId: cat.id }, // Asegúrate que 'CategoryId' es el nombre correcto de la FK
      });

      // Solo generar URLs para categorías con productos O si la página de categoría vacía es útil
      if (countInCategory > 0) { // O Math.max(1, ...) si quieres URLs para categorías vacías
          const totalCatPages = Math.ceil(countInCategory / CATEGORY_PER_PAGE);
          const lastmodCat = cat.updatedAt.toISOString().split('T')[0];

          for (let page = 1; page <= totalCatPages; page++) {
            const catUrl =
              page === 1
                ? `${BASE_URL}/categorias/${cat.slug}`
                : `${BASE_URL}/categorias/${cat.slug}?page=${page}`;
            xml += `  <url>\n`;
            xml += `    <loc>${catUrl}</loc>\n`;
            xml += `    <lastmod>${lastmodCat}</lastmod>\n`; // Fecha de actualización de la categoría
            xml += `    <changefreq>weekly</changefreq>\n`;
            xml += `    <priority>0.8</priority>\n`;
            xml += `  </url>\n\n`;
          }
      }
    }

    // 7) Páginas de cada subcategoría con paginación
    for (const subcat of subcategories) {
      const parentCategory = categories.find((c) => c.id === subcat.categoryId);
      if (!parentCategory) continue;

      const countInSubcat = await ProductSubcategory.count({
        where: { SubcategoryId: subcat.id }, // Asegúrate que 'SubcategoryId' es el nombre correcto de la FK
      });
      
      // Solo generar URLs para subcategorías con productos O si la página de subcategoría vacía es útil
      if (countInSubcat > 0) { // O Math.max(1, ...) si quieres URLs para subcategorías vacías
          const totalSubcatPages = Math.ceil(countInSubcat / SUBCATEGORY_PER_PAGE);
          const lastmodSubcat = subcat.updatedAt.toISOString().split('T')[0];

          for (let page = 1; page <= totalSubcatPages; page++) {
            const subcatUrl =
              page === 1
                ? `${BASE_URL}/categorias/${parentCategory.slug}/${subcat.slug}`
                : `${BASE_URL}/categorias/${parentCategory.slug}/${subcat.slug}?page=${page}`;
            xml += `  <url>\n`;
            xml += `    <loc>${subcatUrl}</loc>\n`;
            xml += `    <lastmod>${lastmodSubcat}</lastmod>\n`; // Fecha de actualización de la subcategoría
            xml += `    <changefreq>weekly</changefreq>\n`;
            xml += `    <priority>0.7</priority>\n`;
            xml += `  </url>\n\n`;
          }
      }
    }

    // 8) Productos individuales
    // Considera paginar esta consulta si tienes una cantidad masiva de productos
    // para no agotar la memoria del servidor al generar el sitemap.
    const products = await Product.findAll({
      attributes: ['slug', 'updatedAt'],
      // where: { isActive: true, stock: { [Op.gt]: 0 } }, // Ejemplo: Solo productos activos y en stock
      order: [['updatedAt', 'DESC']],
    });

    for (const prod of products) {
      const prodUrl = `${BASE_URL}/productos/${prod.slug}`;
      const lastmodProd = prod.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n`;
      xml += `    <loc>${prodUrl}</loc>\n`;
      xml += `    <lastmod>${lastmodProd}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`; // O 'monthly' si los productos cambian con poca frecuencia
      xml += `    <priority>0.9</priority>\n`; // Los productos individuales suelen ser muy importantes
      xml += `  </url>\n\n`;
    }

    xml += `</urlset>`;

    res.header('Content-Type', 'application/xml');
    return res.send(xml);
  } catch (error) {
    console.error('Error generating sitemap:', error);
    return res.status(500).send('Internal error generating sitemap');
  }
};

module.exports = { generateSitemap };