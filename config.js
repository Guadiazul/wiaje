// Configuración de Wiaje.
// CLIENT_ID: el mismo cliente de Google que Wastos y Witácora (mismo sitio guadiazul.github.io).
// SPREADSHEET_ID: la planilla "Wiaje" (la parte larga de su dirección).
window.CONFIG = {
  CLIENT_ID: '797821900844-r0tnf4iirmnvm6s3k8i77pdf680q43b7.apps.googleusercontent.com',
  SPREADSHEET_ID: '1nxRQvFLCwbX4i4AXB9Mdd_2W_Z7o8onUXWnGEL26ms0',
};

// Las apps de Wawapps que se abren desde Wiaje (comparten el login).
window.APPS = [
  { name: 'Wastos',   sub: 'Gastos y metas',          url: 'https://guadiazul.github.io/wastos/',   icon: 'https://guadiazul.github.io/wastos/icons/icon-192.png' },
  { name: 'Witácora', sub: 'Libros, pelis y ganas',   url: 'https://guadiazul.github.io/witacora/', icon: 'https://guadiazul.github.io/witacora/icons/icon-192.png' },
];
