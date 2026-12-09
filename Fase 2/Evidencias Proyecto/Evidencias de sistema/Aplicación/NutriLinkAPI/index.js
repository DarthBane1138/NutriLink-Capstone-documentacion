const { PORT } = require('./config.js');
const express = require('express');
const app = express();
const cors = require("cors")
const despachador = require('./lector/despachador.js');
const http = require('http');
const { iniciarSocketIO } = require('./routes/socket');

// Ruta para el worker de la GPU (lector de exámenes). Va antes del parser global porque usa el
// suyo, de 1 MB, para el Markdown; y no lleva CORS, porque no la llama un navegador.
app.use("/api_nutrilink/worker_gpu", require("./routes/workerGpu.js"));

app.use(express.json());
app.use(cors())

// Ruta para verificar health
app.get("/api_nutrilink/health", (req, res) => {
  res.json({ status: "ok" });
});

// Ruta para obtener grupo alimenticio
app.use("/api_nutrilink/alimento", require("./routes/alimento.js"));

// Ruta para obtener cálculos de antropometría
app.use("/api_nutrilink/antropometria", require("./routes/antropometria.js"));

// Ruta para obtener cálculos de dieta
app.use("/api_nutrilink/dieta", require("./routes/dieta.js"));

// Ruta para obtener cálculos de requerimientos
app.use("/api_nutrilink/minuta", require("./routes/minuta.js"));

// Ruta para obtener cálculos de requerimientos
app.use("/api_nutrilink/nutricionista", require("./routes/nutricionista.js"));

// Ruta para obtener cálculos de requerimientos
app.use("/api_nutrilink/paciente", require("./routes/paciente.js"));

// Ruta para obtener cálculos de requerimientos
app.use("/api_nutrilink/requerimientos", require("./routes/requerimientos.js"));

// Ruta para diabetes
app.use("/api_nutrilink/diabetes", require("./routes/diabetes.js"));

// Ruta para nutrición deportiva
app.use("/api_nutrilink/deportiva", require("./routes/deportiva.js"));

// Ruta para pediatría
app.use("/api_nutrilink/pediatria", require("./routes/pediatria.js"));

// Ruta para enfermedad renal
app.use("/api_nutrilink/renal", require("./routes/renal.js"));

// Ruta para agenda
app.use("/api_nutrilink/agenda", require("./routes/agenda.js"));

// Ruta para pagos y suscripciones
app.use("/api_nutrilink/subscripcion", require("./routes/subscripcion.js"));

// Ruta para exámenes médicos (URLs firmadas contra el almacenamiento)
app.use("/api_nutrilink/examen", require("./routes/examen.js"));

// Ruta para el resumen del paciente para la consulta (lo pide la Web y lo escribe el proceso local)
app.use("/api_nutrilink/resumen_paciente", require("./routes/resumenPaciente.js"));

// Ruta para chat (historial de mensajes)
app.use("/api_nutrilink/chat", require("./routes/chat.js"));

// Ruta para videollamada (LiveKit)
app.use("/api_nutrilink/videollamada", require("./routes/videollamada.js"));

// Ruta de administrador para el panel de verificación registros
app.use('/api_nutrilink/admin', require('./routes/admin'));

const server = http.createServer(app);
iniciarSocketIO(server);

server.listen(PORT, () => {
  console.log(`Servidor corriendo en ${PORT}`);
  console.log(`http://localhost:${PORT}/api_nutrilink`);

  // Lector de exámenes: revisa la cola al arrancar y cada 30 s.
  despachador.iniciar();
});