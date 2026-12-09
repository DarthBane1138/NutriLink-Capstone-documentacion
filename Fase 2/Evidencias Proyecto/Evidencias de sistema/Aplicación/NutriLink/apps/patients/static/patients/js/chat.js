// Nombre propio para no chocar con constantes globales de utils.js / base.js
const CHAT_API = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/chat';

const listaEl        = document.getElementById('chat-lista');
const buscarEl       = document.getElementById('chat-buscar');
const vacioEl        = document.getElementById('chat-vacio');
const conversacionEl = document.getElementById('chat-conversacion');
const avatarEl       = document.getElementById('chat-avatar');
const nombreEl       = document.getElementById('chat-nombre');
const mensajesEl     = document.getElementById('chat-mensajes');

let conversaciones = [];   // lista que llegó de la API
let pacienteActivo = null; // conversación abierta ahora

// ---------- Utilidades ----------
function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function nombreCompleto(c) { return `${c.primer_nombre} ${c.apellido_paterno}`; }

function iniciales(c) {
  return ((c.primer_nombre?.[0] || '') + (c.apellido_paterno?.[0] || '')).toUpperCase();
}

function horaDe(iso) {
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
}

// Hoy -> hora, ayer -> "Ayer", antes -> dd/mm
function fechaCorta(iso) {
  const f = new Date(iso), hoy = new Date(), ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);
  if (f.toDateString() === hoy.toDateString()) return horaDe(iso);
  if (f.toDateString() === ayer.toDateString()) return 'Ayer';
  return f.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
}

// Texto reservado: invitación a videollamada
const MARCA_VIDEO = '[[VIDEOLLAMADA]]';

// Lo que se muestra en la lista de chats en lugar del texto reservado
function textoVisible(contenido) {
  return contenido === MARCA_VIDEO ? '📹 Videollamada' : contenido;
}

// ---------- Lista de chats ----------
function pintarLista(lista) {
  listaEl.replaceChildren();

  if (lista.length === 0) {
    const vacio = el('li', '', 'Sin conversaciones');
    vacio.style.padding = '16px';
    listaEl.appendChild(vacio);
    return;
  }

  lista.forEach((c) => {
    const li = el('li', 'chat-item');
    li.dataset.idPaciente = c.id_paciente;
    if (pacienteActivo && pacienteActivo.id_paciente === c.id_paciente) {
      li.classList.add('chat-item--activo');
    }

    const texto = el('div', 'chat-item__texto');
    const fila1 = el('div', 'chat-item__fila');
    fila1.append(el('span', 'chat-item__nombre', nombreCompleto(c)),
                 el('span', 'chat-item__hora', fechaCorta(c.ultima_fecha)));
    const fila2 = el('div', 'chat-item__fila');
    const prefijo = c.ultimo_emisor === 'nutricionista' ? 'Tú: ' : '';
    fila2.append(el('span', 'chat-item__ultimo', prefijo + textoVisible(c.ultimo_mensaje)));
    texto.append(fila1, fila2);

    li.append(el('div', 'avatar', iniciales(c)), texto);
    li.addEventListener('click', () => abrirChat(c));
    listaEl.appendChild(li);
  });
}

async function cargarConversaciones() {
  const res = await fetchProtegido(CHAT_API);
  if (!res.ok) {
    console.error('Error al cargar conversaciones:', res.status, await res.text());
    return;
  }
  conversaciones = await res.json();
  console.log('Conversaciones:', conversaciones);
  pintarLista(conversaciones);
}

// Filtro del buscador
function aplicarFiltro() {
  const q = buscarEl.value.trim().toLowerCase();
  pintarLista(conversaciones.filter((c) => nombreCompleto(c).toLowerCase().includes(q)));
}
buscarEl.addEventListener('input', aplicarFiltro);

// Conversación
function agregarMensaje(m) {
  if (mensajesEl.querySelector(`[data-id="${m.id}"]`)) return;
  const clase = m.emisor === 'nutricionista' ? 'mensaje--enviado' : 'mensaje--recibido';
  const div = el('div', `mensaje ${clase}`);
  div.dataset.id = m.id;
  const texto = m.contenido === MARCA_VIDEO
  ? (m.emisor === 'nutricionista' ? '📹 Iniciaste una videollamada' : '📹 El paciente inició una videollamada')
  : m.contenido;
  div.append(el('p', '', texto), el('span', 'mensaje__hora', horaDe(m.creado_en)));
  mensajesEl.appendChild(div);
}

async function abrirChat(c) {
  pacienteActivo = c;
  vacioEl.hidden = true;
  conversacionEl.hidden = false;
  avatarEl.textContent = iniciales(c);
  nombreEl.textContent = nombreCompleto(c);
  mensajesEl.replaceChildren();

  document.querySelectorAll('.chat-item').forEach((li) => {
    li.classList.toggle('chat-item--activo', Number(li.dataset.idPaciente) === c.id_paciente);
  });

  const unido = await unirseSala(c);              // 1) entrar a la sala
  if (!unido || pacienteActivo !== c) return;

  const res = await fetchProtegido(`${CHAT_API}/${c.id_paciente}`);   // 2) historial
  if (!res.ok) return;
  const mensajes = await res.json();

  if (pacienteActivo !== c) return;
  mensajes.forEach(agregarMensaje);
  mensajesEl.scrollTop = mensajesEl.scrollHeight;
}

// ---------- Socket ----------
const SOCKET_URL = 'https://nutrilinkapi-production.up.railway.app';

function obtenerToken() {
  return localStorage.getItem('jwt_token') || sessionStorage.getItem('jwt_token');
}

const socket = io(SOCKET_URL, {
  auth: (cb) => cb({ token: obtenerToken() })   // lee el token en cada intento de conexión
});

socket.on('connect_error', (err) => {
  console.error('Socket rechazado:', err.message);
  if (err.message === 'Authentication error') manejarSesionExpirada();
});

async function unirseSala(c) {
  const r = await socket.emitWithAck('unirse_chat', { idContraparte: c.id_paciente });
  if (!r.ok) Swal.fire('No se pudo abrir el chat', r.error || 'Intenta de nuevo', 'error');
  return r.ok;
}

// Si la conexión se cae y vuelve, el servidor olvida las salas, hay que volver a entrar
socket.on('connect', () => {
  if (pacienteActivo) unirseSala(pacienteActivo);
});

// Sube la conversación al primer lugar con su último mensaje
function actualizarConversacion(m) {
  const c = conversaciones.find((x) => x.id_paciente === m.id_paciente);
  if (!c) { cargarConversaciones(); return; }   // conversación nueva: recargar la lista
  c.ultimo_mensaje = m.contenido;
  c.ultimo_emisor = m.emisor;
  c.ultima_fecha = m.creado_en;
  conversaciones = [c, ...conversaciones.filter((x) => x !== c)];
  aplicarFiltro();
}

socket.on('mensaje_nuevo', (m) => {
  actualizarConversacion(m);
  if (pacienteActivo && m.id_paciente === pacienteActivo.id_paciente) {
    agregarMensaje(m);
    mensajesEl.scrollTop = mensajesEl.scrollHeight;
  }
});

// Enviar
document.getElementById('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const texto = input.value.trim();
  if (!texto || !pacienteActivo) return;

  input.value = '';
  const r = await socket.emitWithAck('enviar_mensaje', { contenido: texto });
  if (!r.ok) {
    input.value = texto;   // devolver el texto para no perderlo
    Swal.fire('No se pudo enviar', r.error || 'Intenta de nuevo', 'error');
  }
});

// ---------- Videollamada ----------
const VIDEO_API = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/videollamada';
const LK = LivekitClient;

const overlayEl = document.getElementById('video-overlay');
const tilesEl   = document.getElementById('video-tiles');
const btnVideo  = document.getElementById('btn-video');
const btnMic    = document.getElementById('video-mic');
const btnCam    = document.getElementById('video-cam');
const btnSalir  = document.getElementById('video-salir');

let sala = null;     // la conexión de LiveKit mientras hay llamada
let tiles = {};      // { local, remoto }

// Un recuadro: video + avatar (se ve cuando no hay cámara) + nombre
function crearTile(nombre, ini, esLocal) {
  const root = el('div', 'video-tile video-tile--sin-camara');
  const video = el('video');
  video.autoplay = true;
  video.playsInline = true;
  if (esLocal) {
    video.muted = true;
    video.classList.add('video-tile__video--espejo');
  }
  const aviso = el('div', 'video-tile__aviso', `Esperando a ${nombre}...`);
  aviso.hidden = esLocal;
  root.append(video, el('div', 'avatar video-tile__avatar', ini),
              el('div', 'video-tile__nombre', nombre), aviso);
  return { root, video, aviso };
}

// Muestra el video si la cámara está encendida; si no, el avatar
function actualizarTile(p) {
  const t = p.isLocal ? tiles.local : tiles.remoto;
  if (!t) return;
  const pub = p.getTrackPublication(LK.Track.Source.Camera);
  const hayVideo = !!(pub && pub.track && !pub.isMuted);
  t.root.classList.toggle('video-tile--sin-camara', !hayVideo);
}

// "Esperando a..." se ve solo mientras la otra persona no está en la sala
function actualizarAviso() {
  if (!sala || !tiles.remoto) return;
  tiles.remoto.aviso.hidden = sala.remoteParticipants.size > 0;
}

function actualizarBotones() {
  if (!sala) return;
  const lp = sala.localParticipant;
  btnMic.textContent = lp.isMicrophoneEnabled ? 'Silenciar' : 'Activar micrófono';
  btnCam.textContent = lp.isCameraEnabled ? 'Apagar cámara' : 'Encender cámara';
  btnMic.classList.toggle('video-btn--off', !lp.isMicrophoneEnabled);
  btnCam.classList.toggle('video-btn--off', !lp.isCameraEnabled);
}

function cerrarVideollamada() {
  const s = sala;
  sala = null;
  if (s) s.disconnect();
  tilesEl.replaceChildren();
  overlayEl.hidden = true;
}

async function iniciarVideollamada() {
  if (!pacienteActivo || sala) return;
  const c = pacienteActivo;
  btnVideo.disabled = true;

  try {
    // 1) Pedir a la API el acceso a la sala (valida el vínculo)
    const res = await fetchProtegido(`${VIDEO_API}/${c.id_paciente}`, { method: 'POST' });
    if (!res.ok) throw new Error('La API respondió ' + res.status);
    const { url, token } = await res.json();

    // 2) Dibujar la pantalla con los dos recuadros
    tiles.local  = crearTile('Tú', 'Tú', true);
    tiles.remoto = crearTile(nombreCompleto(c), iniciales(c), false);
    tilesEl.replaceChildren(tiles.remoto.root, tiles.local.root);
    overlayEl.hidden = false;

    // 3) Conectar y reaccionar a lo que llega de la otra persona
    sala = new LK.Room();

    sala.on(LK.RoomEvent.TrackSubscribed, (track, pub, p) => {
      if (track.kind === LK.Track.Kind.Video) track.attach(tiles.remoto.video);
      else tilesEl.appendChild(track.attach());       // audio: no se ve, pero suena
      actualizarTile(p);
    });
    sala.on(LK.RoomEvent.TrackUnsubscribed, (track, pub, p) => {
      track.detach().forEach((e) => { if (e.tagName === 'AUDIO') e.remove(); });
      actualizarTile(p);
    });
    sala.on(LK.RoomEvent.TrackMuted,   (pub, p) => actualizarTile(p));
    sala.on(LK.RoomEvent.TrackUnmuted, (pub, p) => actualizarTile(p));
    sala.on(LK.RoomEvent.ParticipantConnected,    () => actualizarAviso());
    sala.on(LK.RoomEvent.ParticipantDisconnected, (p) => { actualizarTile(p); actualizarAviso(); });
    sala.on(LK.RoomEvent.Disconnected, cerrarVideollamada);

    await sala.connect(url, token);

    actualizarAviso();

    // Avisar por el chat al paciente
    if (pacienteActivo === c && sala.remoteParticipants.size === 0) {
      const r = await socket.emitWithAck('enviar_mensaje', { contenido: MARCA_VIDEO });
      if (!r.ok) {
        Swal.fire('No se pudo avisar al paciente', 'La llamada sigue abierta, pero no le llegó la invitación', 'warning');
      }
    }

    // 4) Encender cámara y micrófono (permiso de navegador)
    try {
      const pub = await sala.localParticipant.setCameraEnabled(true);
      if (pub && pub.track) pub.track.attach(tiles.local.video);
      await sala.localParticipant.setMicrophoneEnabled(true);
    } catch (e) {
      Swal.fire('Cámara o micrófono no disponibles',
                'Revisa los permisos del navegador para este sitio', 'warning');
    }
    actualizarTile(sala.localParticipant);
    actualizarBotones();
  } catch (e) {
    console.error('Videollamada:', e.message);
    cerrarVideollamada();
    Swal.fire('No se pudo iniciar la videollamada', 'Intenta de nuevo', 'error');
  } finally {
    btnVideo.disabled = false;
  }
}

btnVideo.addEventListener('click', iniciarVideollamada);
btnSalir.addEventListener('click', cerrarVideollamada);

btnMic.addEventListener('click', async () => {
  if (!sala) return;
  await sala.localParticipant.setMicrophoneEnabled(!sala.localParticipant.isMicrophoneEnabled);
  actualizarBotones();
});

btnCam.addEventListener('click', async () => {
  if (!sala) return;
  try {
    const pub = await sala.localParticipant.setCameraEnabled(!sala.localParticipant.isCameraEnabled);
    if (pub && pub.track) pub.track.attach(tiles.local.video);
  } catch (e) { /* sin permiso: se queda apagada */ }
  actualizarTile(sala.localParticipant);
  actualizarBotones();
});

window.addEventListener('beforeunload', () => { if (sala) sala.disconnect(); });

cargarConversaciones();