/**
 * Mapa básico de RGB a nombre de color.
 * Normaliza el string quitando espacios para empatar las claves.
 * Amplíalo cuando recibas nuevos colores de Promo Opción.
 */
const map = {
  'rgb(254,1,154)':   'Fucsia',
  'rgb(255,128,0)':   'Naranja',
  'rgb(35,80,158)':   'Azul',
  'rgb(68,248,20)':   'Verde',
  'rgb(237,255,33)':  'Amarillo',
  'rgb(255,255,255)': 'Blanco',
  'rgb(0,0,0)':       'Negro',
  'rgb(192,192,192)': 'Silver',
  // añade más aquí …
};

module.exports = (rgbStr) => map[rgbStr.replace(/\s+/g, '')] || null;
