// migrations/20250506120500-insert-deal-products.js
'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const now = new Date();

    // Listado de referencias para reutilizar
    const references = [
      'LL-IC-01','LL-MB-03','PL-SF-02','PN-HC-01',
      'PL-DD-01','PEN-CF-01','PEN-MT-02',
      'BLL-BK-01','BLL-BR-04'
    ];

    // 1) Inserción de productos
    await queryInterface.bulkInsert('Products', [
      {
        title: 'Llavero Dúo Iconic',
        reference: 'LL-IC-01',
        description: 'Pareja de llaveros metálicos con siluetas clásicas de hombre y mujer. Diseño minimalista en acero inoxidable, ideal para regalos simbólicos, parejas o decoración elegante. El precio unitario incluye marcación. Se vende por pareja o por separado.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Plateado: '1720' }),
        price:      JSON.stringify({ Precio: '$3.800' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Llavero Minimal Box',
        reference: 'LL-MB-03',
        description: 'Llavero metálico con figura unisex en acabado mate, presentado en una caja de regalo de alta gama. Perfecto para detalles corporativos o personales con estilo moderno. El precio incluye marcación.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Plateado: '2200' }),
        price:      JSON.stringify({ Precio: '$3.800' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Porta Lápices Smiley Float',
        reference: 'PL-SF-02',
        description: 'Organizador de escritorio con líquido azul y caritas felices flotantes. Aporta un toque divertido y antiestrés a cualquier espacio de trabajo.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Transparente: '230' }),
        price:      JSON.stringify({ Precio: '$5.000' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Porta Notas Happy Clip',
        reference: 'PN-HC-01',
        description: 'Base líquida con esfera sonriente y pinza metálica para sujetar notas, fotos o recordatorios. Ideal para escritorios creativos o ambientes juveniles.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Transparente: '600' }),
        price:      JSON.stringify({ Precio: '$2.300' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Set Multifuncional DeskDock',
        reference: 'PL-DD-01',
        description: 'Accesorio de escritorio todo en uno con compartimentos para bolígrafos, tarjetas y clips. Base líquida con diseño alegre y funcionalidad compacta.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Transparente: '950' }),
        price:      JSON.stringify({ Precio: '$5.000' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Penaroma Café',
        reference: 'PEN-CF-01',
        description: 'Bolígrafo metálico elegante con cápsula de granos de café real en su interior. Aroma natural y diseño sofisticado para los amantes del café.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Café: '500' }),
        price:      JSON.stringify({ Precio: '$6.500' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Penaroma Menta',
        reference: 'PEN-MT-02',
        description: 'Bolígrafo metálico con cuerpo acrílico verde y cápsula aromática de menta. Estimula la concentración y refresca tu rutina de escritura.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Menta: '230' }),
        price:      JSON.stringify({ Precio: '$6.500' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 1,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Billetera Clásica Urban',
        reference: 'BLL-BK-01',
        description: 'Diseño sobrio y funcional en cuero sintético negro. Compacta, con grabado sutil, ideal para quienes prefieren estilo y orden sin complicaciones.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Negro: '290' }),
        price:      JSON.stringify({ Precio: '$8.000' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 3,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      },
      {
        title: 'Billetera Elegancia Chocolate',
        reference: 'BLL-BR-04',
        description: 'Billetera en tono marrón con acabado brillante y costuras delicadas. Diseño vertical práctico y elegante para mujeres que valoran el detalle.',
        cleanUnitsPerPackage: null,
        cleanPackage: null,
        variations: JSON.stringify({ Negro: '230', Café: '230' }),
        price:      JSON.stringify({ Precio: '$8.000' }),
        priceUpdate: null,
        warehouse: 'En-stock',
        warehouseUrl: null,
        slug: null,
        image_count: 3,
        type: 'deal',
        createdAt: now,
        updatedAt: now
      }
    ], {});

    // 2) Asociaciones de categoría y subcategoría
    await queryInterface.sequelize.query(`
      INSERT INTO "ProductCategories"("ProductId","CategoryId","createdAt","updatedAt")
      SELECT id, 39, NOW(), NOW()
      FROM "Products"
      WHERE reference IN (${references.map(r => `'${r}'`).join(',')});
    `);

    await queryInterface.sequelize.query(`
      INSERT INTO "ProductSubcategories"("ProductId","SubcategoryId","createdAt","updatedAt")
      SELECT id, 192, NOW(), NOW()
      FROM "Products"
      WHERE reference IN (${references.map(r => `'${r}'`).join(',')});
    `);
  },

  down: async (queryInterface) => {
    const references = [
      'LL-IC-01','LL-MB-03','PL-SF-02','PN-HC-01',
      'PL-DD-01','PEN-CF-01','PEN-MT-02',
      'BLL-BK-01','BLL-BR-04'
    ];
    await queryInterface.bulkDelete('ProductCategories', { CategoryId: 39 }, {});
    await queryInterface.bulkDelete('ProductSubcategories', { SubcategoryId: 192 }, {});
    await queryInterface.bulkDelete('Products', { reference: references }, {});
  }
};
