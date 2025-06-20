// backend/debug-nodemailer-v2.js
console.log('=== Debug Nodemailer V2 ===');

try {
  // Probar diferentes formas de importar
  console.log('1. Probando require normal:');
  const nodemailer1 = require('nodemailer');
  console.log('Tipo:', typeof nodemailer1);
  console.log('Keys:', Object.keys(nodemailer1));
  
  console.log('\n2. Verificando si es un default export:');
  if (nodemailer1.default) {
    console.log('Es un default export');
    const transporter = nodemailer1.default.createTransporter({
      host: 'smtp.ipage.com',
      port: 587,
    });
    console.log('✅ Transporter creado con .default');
  } else if (typeof nodemailer1.createTransporter === 'function') {
    console.log('createTransporter está disponible directamente');
    const transporter = nodemailer1.createTransporter({
      host: 'smtp.ipage.com',
      port: 587,
    });
    console.log('✅ Transporter creado directamente');
  } else {
    console.log('❌ No se encontró createTransporter');
  }

  console.log('\n3. Contenido del módulo:');
  console.log(JSON.stringify(Object.keys(nodemailer1), null, 2));
  
} catch (error) {
  console.error('❌ Error completo:', error);
}

// Verificar la versión instalada
console.log('\n=== Verificando instalación ===');
try {
  const { execSync } = require('child_process');
  const version = execSync('npm list nodemailer', { encoding: 'utf8' });
  console.log('Versión instalada:');
  console.log(version);
} catch (err) {
  console.error('Error verificando versión');
}