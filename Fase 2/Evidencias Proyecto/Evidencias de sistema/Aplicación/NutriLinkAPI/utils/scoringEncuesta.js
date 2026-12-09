function calcularPuntaje({ dieta, toma_b12, suplemento, valores }) {
  // valores: { codigo_alimento: veces_por_dia }  (0 si no se contestó)
  const dia = (codigo) => valores[codigo] || 0;
  const diaSum = (codigos) => codigos.reduce((s, c) => s + dia(c), 0);
  const semana = (codigo) => dia(codigo) * 7;
  const semanaSum = (codigos) => codigos.reduce((s, c) => s + semana(c), 0);

  let score = 0;
  const alertas = [];
  const detalle = {};

  // --- A. Alimentos protectores (máx 40) ---

  // A1. Frutas y verduras: raciones/día
  const fv = diaSum(['frutas', 'verduras_hoja', 'verduras_cruciferas', 'otras_verduras']);
  const ptsFV = fv >= 5 ? 15 : fv >= 3 ? 10 : fv >= 1 ? 5 : 0;
  score += ptsFV;
  detalle.frutas_verduras = { raciones_dia: round2(fv), puntos: ptsFV };

  // A2. Legumbres y frutos secos: veces/semana
  const legFs = semanaSum(['legumbres', 'frutos_secos']);
  const ptsLeg = legFs >= 3 ? 15 : legFs >= 1 ? 8 : 2;
  score += ptsLeg;
  detalle.legumbres_frutos_secos = { veces_semana: round2(legFs), puntos: ptsLeg };

  // A3. Cereales integrales: raciones/día de granos enteros
  //     (umbral elegido: >=1/día = "consumo diario", >0 = "ocasional")
  const granosEnteros = dia('granos_enteros');
  const ptsCereal = granosEnteros >= 1 ? 10 : granosEnteros > 0 ? 5 : 0;
  score += ptsCereal;
  detalle.cereales_integrales = { raciones_dia: round2(granosEnteros), puntos: ptsCereal };

  // --- B. Adecuación proteica según dieta (máx 25) ---
  let ptsProteina = 0;

  if (dieta === 'vegano') {
    const prot = diaSum(['tofu_tempeh', 'legumbres', 'frutos_secos']);
    ptsProteina = prot >= 2 ? 25 : prot >= 1 ? 18 : 8;
    if (!toma_b12) {
      score -= 15;
      alertas.push('Alerta crítica: en dietas veganas, la suplementación con Vitamina B12 es obligatoria.');
    }
  } else if (dieta === 'vegetariano') {
    const prot = diaSum(['legumbres', 'huevos', 'leche_vaca', 'yogur_queso', 'frutos_secos']);
    ptsProteina = prot >= 2 ? 25 : 15;
    if (!toma_b12) {
      score -= 15;
      alertas.push('Alerta crítica: en dietas vegetarianas, la suplementación con Vitamina B12 es obligatoria.');
    }
  } else {
    // omnivoro: ratio carnes rojas+procesadas / (pescado azul + legumbres)
    const buenas = diaSum(['pescado_azul', 'aves', 'legumbres']);
    const malas = diaSum(['carnes_rojas', 'carnes_procesadas']);
    const ratio = malas / (buenas || 0.001);
    ptsProteina = ratio > 2 ? 10 : 25;
    detalle.ratio_carnes_vs_pescado_legumbres = round2(ratio);
  }
  score += ptsProteina;
  detalle.proteina = { puntos: ptsProteina };

  // --- C. Grasas saludables vs. saturadas/trans (máx 20) ---
  let ptsGrasa = 0;
  // "uso preferente de AOVE": umbral elegido >=2 veces/semana
  if (semana('aove') >= 2) ptsGrasa += 10;
  // Omega-3: pescado azul al menos 1 vez/semana, o suplemento de omega-3
  const tieneOmega3 = semana('pescado_azul') >= 1 || suplemento.includes('omega3');
  if (tieneOmega3) ptsGrasa += 10;
  score += ptsGrasa;
  detalle.grasas = { puntos: ptsGrasa };

  // --- D. Penalización por ultraprocesados y azúcares (resta hasta 35) ---
  let penalizacion = 0;
  if (dia('bebidas_azucaradas') >= 1) penalizacion += 10;          // refrescos >=1/día
  if (semana('bolleria_ultraprocesados') >= 4) penalizacion += 10; // bollería/dulces >=4/semana
  if (dieta === 'omnivoro' && semana('carnes_procesadas') >= 3) penalizacion += 5;
  score -= penalizacion;
  detalle.penalizacion_ultraprocesados = penalizacion;

  score = Math.max(0, Math.min(100, score));

  let categoria;
  if (score >= 85) categoria = 'Excelente';
  else if (score >= 70) categoria = 'Buena';
  else if (score >= 50) categoria = 'Necesita Mejoras';
  else categoria = 'Deficiente';

  return { puntaje: round2(score), categoria, alertas, detalle };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = { calcularPuntaje };