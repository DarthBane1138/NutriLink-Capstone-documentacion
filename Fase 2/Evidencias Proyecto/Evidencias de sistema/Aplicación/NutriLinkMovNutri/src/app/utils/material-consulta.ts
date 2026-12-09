import { normalizar } from './personas';

// El material de consulta del historial, como en la web (historial-clinico.html:298-470 y pediatria.js:524-616).
// Solo se lee: son los catálogos de pediatría y embarazo.

export type TipoMaterial = 'embarazo' | 'pediatrico';

export type CatalogoMaterial = 'vacunas' | 'controles' | 'suplementos' | 'pnac' | 'reconstitucion' | 'ganancia' | 'incrementos';

export type FilaCatalogo = Record<string, unknown>;

// En el teléfono las tablas anchas se ven como listas: cada fila, un título y sus líneas
export type FilaMaterial = {
  titulo: string;
  detalle: string[];
};

// Las secciones de cada material, en el orden de la web
export const SECCIONES_MATERIAL: Record<TipoMaterial, { catalogo: CatalogoMaterial; titulo: string }[]> = {
  embarazo: [
    { catalogo: 'vacunas', titulo: 'Calendario de vacunas' },
    { catalogo: 'suplementos', titulo: 'Suplementos por grupo' },
    { catalogo: 'pnac', titulo: 'PNAC' },
    { catalogo: 'ganancia', titulo: 'Ganancia gestacional' }
  ],
  pediatrico: [
    { catalogo: 'vacunas', titulo: 'Calendario de vacunas' },
    { catalogo: 'controles', titulo: 'Controles infantiles' },
    { catalogo: 'suplementos', titulo: 'Suplementos por grupo' },
    { catalogo: 'pnac', titulo: 'PNAC' },
    { catalogo: 'reconstitucion', titulo: 'Reconstitución de fórmulas' },
    { catalogo: 'incrementos', titulo: 'Incrementos del primer año (OMS)' }
  ]
};

const ESTADO_INICIAL: Record<string, string> = {
  bajo_peso: 'Bajo peso',
  normal: 'Normal',
  sobrepeso: 'Sobrepeso',
  obesidad: 'Obesidad'
};

// Los grupos 'embarazo' y 'Preconcepción y embarazo'. La web compara con 'embarazo' exacto,
// y así el ácido fólico de la preconcepción queda en el material pediátrico.
export function esDeEmbarazo(grupo: unknown): boolean {
  return normalizar(String(grupo ?? '')).includes('embarazo');
}

// Vacunas y suplementos se reparten entre los dos materiales según su grupo. El PNAC va completo en los dos, como en la web.
export function filasDelMaterial(tipo: TipoMaterial, catalogo: CatalogoMaterial, filas: FilaCatalogo[]): FilaMaterial[] {
  const propias = catalogo === 'vacunas' || catalogo === 'suplementos'
    ? filas.filter(fila => esDeEmbarazo(fila['grupo']) === (tipo === 'embarazo'))
    : filas;
  return propias.map(fila => FORMATOS[catalogo](fila));
}

const FORMATOS: Record<CatalogoMaterial, (fila: FilaCatalogo) => FilaMaterial> = {
  vacunas: fila => ({
    titulo: texto(fila['vacuna']),
    detalle: [texto(fila['edad']), `Protege contra: ${texto(fila['protege_contra'])}`]
  }),
  controles: fila => ({
    titulo: texto(fila['edad']),
    detalle: [`${texto(fila['etapa'])} · ${texto(fila['profesional'])}`]
  }),
  suplementos: fila => ({
    titulo: texto(fila['suplemento']),
    detalle: [
      `${texto(fila['grupo'])} · ${texto(fila['condicion'])}`,
      `Dosis: ${texto(fila['dosis'])}`,
      `Ventana: ${texto(fila['ventana'])}`
    ]
  }),
  pnac: fila => ({
    titulo: texto(fila['producto']),
    detalle: [
      `${texto(fila['subprograma'])} · ${texto(fila['formato'])}`,
      `Desde ${texto(fila['desde_edad'])} hasta ${texto(fila['hasta_edad'])}`,
      `Beneficiario: ${texto(fila['beneficiario'])}`
    ]
  }),
  reconstitucion: fila => ({
    titulo: texto(fila['producto']),
    detalle: [
      `${texto(fila['g_medida'])} g por medida · ${texto(fila['agua_ml'])} ml de agua`,
      `${texto(fila['g_200ml'])} g y ${texto(fila['medidas_200ml'])} medidas en 200 ml · dilución ${texto(fila['dilucion_porc'])} %`
    ]
  }),
  ganancia: fila => ({
    titulo: ESTADO_INICIAL[String(fila['en_inicial'])] ?? texto(fila['en_inicial']),
    detalle: [
      `Ganancia: ${rango(fila['kg_min'], fila['kg_max'], 'kg')}`,
      `Por semana: ${rango(fila['g_semana_min'], fila['g_semana_max'], 'g')}`,
      `Embarazo múltiple: ${rango(fila['multiple_kg_min'], fila['multiple_kg_max'], 'kg')}`
    ]
  }),
  // Ya vienen solo los del sexo del paciente
  incrementos: fila => ({
    titulo: `Mes ${texto(fila['mes'])}`,
    detalle: [`Peso: ${texto(fila['peso_g'])} g · Talla: ${texto(fila['talla_cm'])} cm`]
  })
};

function texto(valor: unknown): string {
  return valor === null || valor === undefined || String(valor).trim() === '' ? '—' : String(valor);
}

// Sin datos, como la web: '—'
function rango(desde: unknown, hasta: unknown, unidad: string): string {
  return desde === null && hasta === null ? '—' : `${texto(desde)} – ${texto(hasta)} ${unidad}`;
}
