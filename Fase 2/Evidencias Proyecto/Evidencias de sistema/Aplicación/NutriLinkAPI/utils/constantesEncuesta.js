const DIETAS_VALIDAS = ['omnivoro', 'vegetariano', 'vegano'];
const OTRAS_DIETAS_VALIDAS = [
  'mediterranea', 'bajo_carbohidratos', 'sin_gluten',
  'sin_lactosa', 'bajo_sodio', 'ayuno_intermitente',
];
const SUPLEMENTOS_VALIDOS = [
  'b12', 'vitamina_d_calcio', 'hierro', 'omega3',
  'magnesio_zinc', 'probioticos', 'proteina_polvo',
];
 
const COLUMNA_VISIBILIDAD = {
  omnivoro: 'visible_omnivoro',
  vegetariano: 'visible_vegetariano',
  vegano: 'visible_vegano',
};

module.exports = { DIETAS_VALIDAS, OTRAS_DIETAS_VALIDAS, SUPLEMENTOS_VALIDOS, COLUMNA_VISIBILIDAD };