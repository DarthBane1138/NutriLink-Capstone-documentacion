import { HttpErrorResponse } from '@angular/common/http';
import {
  ErrorAlmacenamiento, Examen, armarSolicitudSubida, fechaDelExamen, fechaHoraCita, filaExamen, formatearTamano,
  mensajeDelExamen, nombreDeCaptura, ordenarExamenes, subirAlAlmacenamiento, textoAtencion, validarArchivo
} from './examenes';

describe('exámenes', () => {
  const examen = (cambios: Partial<Examen>): Examen => ({
    uuid_examen: 'a', nombre_examen: 'Hemograma', nombre_original: 'hemograma.pdf', tipo_mime: 'application/pdf',
    tamano_bytes: 348160, fecha_examen: '2026-09-23T00:00:00.000Z', fecha_carga: '2026-11-06T15:00:00.000Z',
    tipo_examen: 'Laboratorio', estado_archivo: 'confirmado', cargado_por_nutricionista: 'Adenosina Trifosfato',
    cargado_por_el_paciente: false, fecha_hora_cita: null, ...cambios
  });

  it('la fila lleva el tipo, el formato, el tamaño, quién lo subió y la fecha del examen', () => {
    const fila = filaExamen(examen({}));
    expect(fila.detalle).toBe('Laboratorio · PDF · 340 KB');
    expect(fila.origen).toBe('Adenosina Trifosfato');
    expect(fila.fecha).toBe('23-09-2026');
    expect(fila.problema).toBe('');
    expect(fila.esImagen).toBeFalse();

    const delPaciente = filaExamen(examen({ cargado_por_el_paciente: true, cargado_por_nutricionista: null, tipo_mime: 'image/jpeg' }));
    expect(delPaciente.origen).toBe('Subido por el paciente');
    expect(delPaciente.esImagen).toBeTrue();
  });

  it('un examen sin archivo confirmado muestra el problema de la web, sin formato ni tamaño', () => {
    const fila = filaExamen(examen({ estado_archivo: 'pendiente' }));
    expect(fila.problema).toBe('Pendiente de confirmar');
    expect(fila.detalle).toBe('Laboratorio');
    expect(filaExamen(examen({ estado_archivo: 'error' })).problema).toBe('Error al subir');
  });

  it('sin fecha del examen usa la de carga, y ordena del más reciente al más antiguo', () => {
    expect(fechaDelExamen({ fecha_examen: null, fecha_carga: '2026-11-06T15:00:00.000Z' })).toBe('06-11-2026');
    const orden = ordenarExamenes([
      examen({ uuid_examen: 'viejo', fecha_examen: '2026-01-10T00:00:00.000Z' }),
      examen({ uuid_examen: 'nuevo', fecha_examen: '2026-10-01T00:00:00.000Z' })
    ]).map(item => item.uuid_examen);
    expect(orden).toEqual(['nuevo', 'viejo']);
  });

  it('el tamaño se escribe como en la web, y el error muestra el mensaje de la API', () => {
    expect(formatearTamano(null)).toBe('—');
    expect(formatearTamano(1258291)).toBe('1,2 MB');
    expect(mensajeDelExamen(new HttpErrorResponse({ status: 403, error: { mensaje: 'Sin acceso.' } }), 'Por defecto')).toBe('Sin acceso.');
    expect(mensajeDelExamen(new HttpErrorResponse({ status: 0 }), 'Por defecto'))
      .toBe('No se pudo conectar con el servidor. Intenta nuevamente.');
  });

  it('revisa el archivo antes de pedir la subida: tipo, HEIC, vacío y 5 MB', () => {
    const mb = 1024 * 1024;
    expect(validarArchivo({ name: 'examen.pdf', type: 'application/pdf', size: 5 * mb })).toBe('');
    expect(validarArchivo({ name: 'foto.jpg', type: '', size: 1000 })).toBe('');
    expect(validarArchivo({ name: 'foto.heic', type: 'image/heic', size: 1000 }))
      .toBe('Las fotos en formato HEIC no se aceptan. Tómala desde la app o guárdala como JPG.');
    expect(validarArchivo({ name: 'informe.docx', type: 'application/msword', size: 1000 }))
      .toBe('Solo se aceptan archivos PDF, JPG, PNG o WEBP.');
    expect(validarArchivo({ name: 'vacio.pdf', type: 'application/pdf', size: 0 })).toBe('El archivo está vacío.');
    expect(validarArchivo({ name: 'grande.pdf', type: 'application/pdf', size: 6.3 * mb }))
      .toBe('El archivo pesa 6,3 MB y el máximo son 5 MB.');
  });

  it('el cuerpo de la subida lleva el tipo del archivo, y el tipo de examen y la fecha solo si vienen', () => {
    const archivo = { name: 'foto.jpg', type: 'image/jpg', size: 2048 };
    expect(armarSolicitudSubida(archivo, '  Hemograma ', null, '')).toEqual({
      nombre_original: 'foto.jpg', nombre_examen: 'Hemograma', tipo_mime: 'image/jpeg', tamano_bytes: 2048
    });
    const completo = armarSolicitudSubida(archivo, 'Hemograma', 3, '2026-10-15');
    expect(completo['id_tipo_examen']).toBe(3);
    expect(completo['fecha_examen']).toBe('2026-10-15');
  });

  it('la cita va con la fecha y la hora de la agenda, sin zona, y se muestra en la lista', () => {
    const fechaHora = fechaHoraCita('2026-11-06T00:00:00.000Z', '22:00:00');
    expect(fechaHora).toBe('2026-11-06T22:00:00');
    expect(textoAtencion(fechaHora)).toBe('06-11-2026 22:00');

    const cuerpo = armarSolicitudSubida({ name: 'a.pdf', type: 'application/pdf', size: 10 }, 'Hemograma', null, '',
      { idNutricionista: 109, fechaHora });
    expect(cuerpo['id_nutricionista_cita']).toBe(109);
    expect(cuerpo['fecha_hora_cita']).toBe('2026-11-06T22:00:00');
    expect(armarSolicitudSubida({ name: 'a.pdf', type: 'application/pdf', size: 10 }, 'Hemograma', null, '')['fecha_hora_cita'])
      .toBeUndefined();

    expect(filaExamen(examen({ fecha_hora_cita: '2026-11-06T22:00:00' })).atencion).toBe('Atención del 06-11-2026 22:00');
    expect(filaExamen(examen({})).atencion).toBe('');
  });

  it('la foto y el escaneo se nombran con la fecha y la hora del teléfono', () => {
    const fecha = new Date(2026, 10, 6, 9, 5);
    expect(nombreDeCaptura('foto', 'jpg', fecha)).toBe('foto-20261106-0905.jpg');
    expect(nombreDeCaptura('escaneo', 'pdf', fecha)).toBe('escaneo-20261106-0905.pdf');
  });

  it('si el almacenamiento rechaza el archivo, el error lleva el código y no la URL firmada', async () => {
    spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 403 }));
    const url = 'https://almacenamiento.example/clave?firma=secreta';
    let error: unknown = null;
    try {
      await subirAlAlmacenamiento({ url, metodo: 'PUT', encabezados: {} }, new Blob(['x']));
    } catch (rechazo) {
      error = rechazo;
    }
    expect(error instanceof ErrorAlmacenamiento).toBeTrue();
    expect((error as ErrorAlmacenamiento).status).toBe(403);
    expect((error as ErrorAlmacenamiento).message).not.toContain('firma');
  });
});
