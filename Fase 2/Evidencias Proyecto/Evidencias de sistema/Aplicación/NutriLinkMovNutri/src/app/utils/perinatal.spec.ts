import { PerfilPediatrico } from 'src/app/services/historial.service';
import { FilaPerinatal, filasPerinatal } from './perinatal';

describe('perfil perinatal', () => {
  // Los datos de Prueba Recién nacido, como los entrega la API: las columnas numeric, como texto
  const PERFIL: PerfilPediatrico = {
    edad_gestacional_sem: '36.5', peso_nacimiento_g: 2400, talla_nacimiento_cm: '46.5', pc_nacimiento_cm: '32.0',
    talla_padre_cm: '175.0', talla_madre_cm: '162.0', tipo_parto: 'Cesárea',
    clasif_eg: 'pretermino', clasif_peso_nacimiento: 'bajo', clasif_peso_eg: 'aeg', subtipo_peg: null,
    clasif_talla_rn: 'normal', clasif_pc_rn: 'bajo', indice_ponderal: '2.39', rciu: null
  };

  const valor = (filas: FilaPerinatal[], nombre: string) => filas.find(fila => fila.nombre === nombre)?.valor;

  it('muestra los nombres de la web, y el PC bajo no se confunde con el bajo peso', () => {
    const filas = filasPerinatal(PERFIL);
    expect(filas.map(fila => fila.nombre)).toEqual([
      'Edad gestacional', 'Peso de nacimiento', 'Peso para la edad gestacional', 'Talla al nacer', 'PC al nacer', 'Índice ponderal', 'RCIU'
    ]);
    expect(valor(filas, 'Edad gestacional')).toBe('pretérmino');
    expect(valor(filas, 'Peso de nacimiento')).toBe('bajo peso de nacimiento');
    expect(valor(filas, 'Peso para la edad gestacional')).toBe('adecuado para la edad gestacional');
    expect(valor(filas, 'Talla al nacer')).toBe('normal');
    expect(valor(filas, 'PC al nacer')).toBe('bajo');
    expect(valor(filas, 'Índice ponderal')).toBe('2,39');
    expect(valor(filas, 'RCIU')).toBe('—');
  });

  it('un PEG lleva su subtipo, y un código sin nombre se muestra sin guiones bajos', () => {
    const filas = filasPerinatal({
      ...PERFIL, clasif_peso_eg: 'peg', subtipo_peg: 'leve_moderado', rciu: 'asimetrico', clasif_peso_nacimiento: 'muy_bajo', indice_ponderal: 2.1
    });
    expect(valor(filas, 'Peso para la edad gestacional')).toBe('pequeño para la edad gestacional, leve a moderado');
    expect(valor(filas, 'RCIU')).toBe('asimétrico');
    expect(valor(filas, 'Peso de nacimiento')).toBe('muy bajo peso de nacimiento');
    expect(valor(filas, 'Índice ponderal')).toBe('2,10');

    expect(valor(filasPerinatal({ ...PERFIL, clasif_eg: 'otro_codigo' }), 'Edad gestacional')).toBe('otro codigo');
  });

  it('fuera de la curva lo dice, si hay medida; sin perfil, todo en «—»', () => {
    const fuera = filasPerinatal({
      ...PERFIL, edad_gestacional_sem: '23.0', pc_nacimiento_cm: null,
      clasif_peso_eg: null, clasif_talla_rn: null, clasif_pc_rn: null
    });
    expect(valor(fuera, 'Peso para la edad gestacional')).toBe('sin curva para esa edad gestacional');
    expect(valor(fuera, 'Talla al nacer')).toBe('sin curva para esa edad gestacional');
    expect(valor(fuera, 'PC al nacer')).toBe('—');

    // Dentro de la curva y sin clasificación (la curva no está cargada): '—', como la web
    expect(valor(filasPerinatal({ ...PERFIL, clasif_peso_eg: null }), 'Peso para la edad gestacional')).toBe('—');

    expect(filasPerinatal(null).every(fila => fila.valor === '—')).toBeTrue();
  });
});
