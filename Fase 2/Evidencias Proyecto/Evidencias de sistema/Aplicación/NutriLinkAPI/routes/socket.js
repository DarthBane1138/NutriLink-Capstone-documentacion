const { Server } = require('socket.io');
const pool = require('../db/db')
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config.js');

function iniciarSocketIO(server) {
    const io = new Server(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"]
        }
    });

    io.use((socket, next) => {
        const token = socket.handshake.auth.token;
        try {
            socket.usuario = jwt.verify(token, JWT_SECRET);
            next();
        } catch (error) {
            next(new Error('Authentication error'));
        }
    });

    io.on('connection', (socket) => {
    const u = socket.usuario;
    const esNutri = u.rol === 'nutricionista';
    const miId = esNutri ? u.id_nutricionista : u.id_paciente;

    socket.on('unirse_chat', async ({ idContraparte }, ack = () => {}) => {
        try {
            const idNutricionista = esNutri ? miId : Number(idContraparte);
            const idPaciente = esNutri ? Number(idContraparte) : miId;

            // Verificar Vinculación 
            const { rows } = await pool.query(
                'SELECT 1 FROM cita WHERE nutricionista_id_nutricionista = $1 AND paciente_id_paciente = $2 LIMIT 1',
                [idNutricionista, idPaciente]
            );
            if (rows.length === 0) return ack({ ok: false, error: 'Sin vínculo' });

            socket.sala = `chat_${idNutricionista}_${idPaciente}`;
            socket.pareja = { idNutricionista, idPaciente };
            socket.join(socket.sala);
            ack({ ok: true });
        } catch (err) {
            console.error(err);
            ack({ ok: false, error: 'Error del servidor' });
        }
    });

    socket.on('enviar_mensaje', async ({ contenido }, ack = () => {}) => {
        try {
            if (!socket.sala || !contenido?.trim()) {
                return ack({ ok: false, error: 'Mensaje inválido' });
            }
            const { rows } = await pool.query(
                `INSERT INTO mensaje (id_nutricionista, id_paciente, emisor, contenido)
                 VALUES ($1, $2, $3, $4) RETURNING *`,
                [socket.pareja.idNutricionista, socket.pareja.idPaciente, u.rol, contenido.trim()]
            );
            io.to(socket.sala).emit('mensaje_nuevo', rows[0]);
            ack({ ok: true });
        } catch (err) {
            console.error(err);
            ack({ ok: false, error: 'Error del servidor' });
        }
    });
});
}

module.exports = { iniciarSocketIO };