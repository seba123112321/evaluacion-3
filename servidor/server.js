require('dotenv').config();
const express = require('express'); // Librería que permite generar servidores JS
const cors = require('cors'); // Permite la ejecución de scripts entre máquinas distintas (cliente - servidor)
const mongoose = require('mongoose'); // ORM para trabajar con express (Object Relatonal Mapping)
const bcrypt = require('bcryptjs'); // Librería para encriptar contraseñas
const dns = require("node:dns/promises");

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

dns.setServers(["1.1.1.1"]);

const uri = process.env.URI

// Crear la conexion con MongoDB
mongoose.connect(uri)
    .then(() => console.log('Conexión Exitosa!'))
    .catch((err) => console.error('Error al conectar a la DB: ', err));

// Chequeamos el puerto en el que efectivamente está corriendo la app
app.listen(PORT, () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});

const direccion = new mongoose.Schema({
    comuna: String,
    calle: String,
    numero: String,
    departamento: String
});

// Creamos la ENTIDAD/MODELO en mongoose (ORM)
const usuario = new mongoose.Schema({
    nombre: {
        type: String,
        required: true
    },
    rut: {
        type: String,
        required: true
    },
    correo: {
        type: String,
        required: true
    },
    telefono: String,
    fechaNacimiento: {
        type: Date,
        required: true
    },
    nacionalidad: {
        type: String,
        required: true
    },
    genero: {
        type: String,
        enum: ['M', 'F', 'O'],
        required: true
    },
    direccion: {
        type: direccion,
        required: true
    },
    contrasena: {
        type: String,
        required: true
    },
    fechaRegistro: {
        type: Date,
        default: Date.now
    },
    activo: {
        type: Boolean,
        default: true
    }
});

const pais = new mongoose.Schema({
    nombre: String,
    nacionalidad: String,
    iso2: String
})

// Creamos el OBJETO en mongoose, usando el MODELO como patrón/base
const Usuario = mongoose.model('Usuario', usuario, 'usuarios');

const Pais = mongoose.model('Pais', pais, 'paises');

const solicitud = new mongoose.Schema({
    usuarioRut: {
        type: String,
        required: true
    },
    tipo: {
        type: String,
        required: true
    },
    descripcion: {
        type: String,
        required: true
    },
    estado: {
        type: String,
        enum: ['pendiente', 'aprobada', 'rechazada'],
        default: 'pendiente'
    },
    fechaSolicitud: {
        type: Date,
        default: Date.now
    }
});

const Solicitud = mongoose.model('Solicitud', solicitud, 'solicitudes');

// Crear el ENDPOINT para recibir los datos de usuario
app.post('/guardarUsuario', async (req, res) => {
    try {
        const { nombre, rut, correo, email, telefono, fechaNacimiento, contrasena, nacionalidad, genero, direccion } = req.body;
        const direccionUsuario = JSON.parse(direccion);
        const correoUsuario = correo || email;

        if (!nombre || !rut || !correoUsuario || !fechaNacimiento || !contrasena || !nacionalidad || !genero || !direccionUsuario) {
            return res.status(400).json({ message: 'Faltan campos obligatorios.' });
        }

        const fechaNacimientoDate = new Date(fechaNacimiento);
        if (isNaN(fechaNacimientoDate.getTime()) || fechaNacimientoDate >= new Date()) {
            return res.status(400).json({ message: 'Fecha de nacimiento inválida.' });
        }

        if (!['M', 'F', 'O'].includes(genero)) {
            return res.status(400).json({ message: 'Género permitido: M, F u O.' });
        }

        const salt = bcrypt.genSaltSync(10);
        const contrasenaEncriptada = bcrypt.hashSync(contrasena, salt);

        const nuevoUsuario = new Usuario({
            nombre,
            rut,
            correo: correoUsuario,
            telefono: telefono || '',
            fechaNacimiento: fechaNacimientoDate,
            nacionalidad,
            genero,
            direccion: direccionUsuario,
            contrasena: contrasenaEncriptada
        });

        await nuevoUsuario.save();
        res.status(200).json({ message: 'Datos guardados correctamente.' });
    } catch (err) {
        res.status(500).json({ message: 'Error al guardar los datos.', err });
    }
});

app.post('/guardarSolicitud', async (req, res) => {
    try {
        const { usuarioRut, tipo, descripcion } = req.body;

        if (!usuarioRut || !tipo || !descripcion) {
            return res.status(400).json({ message: 'Faltan datos obligatorios para la solicitud.' });
        }

        const usuarioExistente = await Usuario.findOne({ rut: usuarioRut });
        if (!usuarioExistente) {
            return res.status(404).json({ message: 'Usuario no encontrado para la solicitud.' });
        }

        const nuevaSolicitud = new Solicitud({ usuarioRut, tipo, descripcion });
        await nuevaSolicitud.save();

        res.status(200).json({ message: 'Solicitud guardada correctamente.' });
    } catch (err) {
        res.status(500).json({ message: 'Error al guardar la solicitud.', err });
    }
});

// Crear el ENDPOINT para leer los datos de usuario
app.get('/obtenerUsuarios', async (req, res) => {
    try {
        const usuarios = await Usuario.aggregate([
            {
                $match: { activo: true }
            },
            {
                $lookup: {
                    from: 'paises',
                    localField: 'nacionalidad',
                    foreignField: 'iso2',
                    as: 'paisOrigen'
                }
            }
        ]);

        res.status(200).json(usuarios);
    } catch (err) {
        res.status(500).json({ message: 'Error al obtener los datos.', err });
    }
});

app.get('/buscarUsuarios', async (req, res) => {
    try {
        const { nombre, rut, correo, nacionalidad, genero, activo, comuna, calle, departamento } = req.query;
        const match = {};

        if (nombre) match.nombre = { $regex: nombre, $options: 'i' };
        if (rut) match.rut = { $regex: `^${rut}`, $options: 'i' };
        if (correo) match.correo = { $regex: correo, $options: 'i' };
        if (nacionalidad) match.nacionalidad = nacionalidad;
        if (genero) match.genero = genero;
        if (activo !== undefined) match.activo = activo === 'true';
        if (comuna) match['direccion.comuna'] = { $regex: comuna, $options: 'i' };
        if (calle) match['direccion.calle'] = { $regex: calle, $options: 'i' };
        if (departamento) match['direccion.departamento'] = { $regex: departamento, $options: 'i' };

        const usuarios = await Usuario.aggregate([
            { $match: match },
            {
                $lookup: {
                    from: 'paises',
                    localField: 'nacionalidad',
                    foreignField: 'iso2',
                    as: 'paisOrigen'
                }
            }
        ]);

        res.status(200).json(usuarios);
    } catch (err) {
        res.status(500).json({ message: 'Error al buscar usuarios.', err });
    }
});

app.get('/obtenerSolicitudes', async (req, res) => {
    try {
        const solicitudes = await Solicitud.aggregate([
            {
                $lookup: {
                    from: 'usuarios',
                    localField: 'usuarioRut',
                    foreignField: 'rut',
                    as: 'usuario'
                }
            }
        ]);

        res.status(200).json(solicitudes);
    } catch (err) {
        res.status(500).json({ message: 'Error al obtener las solicitudes.', err });
    }
});

app.get('/buscarSolicitudes', async (req, res) => {
    try {
        const { usuarioRut, tipo, estado } = req.query;
        const match = {};
        if (usuarioRut) match.usuarioRut = { $regex: `^${usuarioRut}`, $options: 'i' };
        if (tipo) match.tipo = { $regex: tipo, $options: 'i' };
        if (estado) match.estado = estado;

        const solicitudes = await Solicitud.aggregate([
            { $match: match },
            {
                $lookup: {
                    from: 'usuarios',
                    localField: 'usuarioRut',
                    foreignField: 'rut',
                    as: 'usuario'
                }
            }
        ]);

        res.status(200).json(solicitudes);
    } catch (err) {
        res.status(500).json({ message: 'Error al buscar solicitudes.', err });
    }
});

// Crear el ENDPOINT para leer los datos de paises
app.get('/obtenerPaises', async (req, res) => {
    try {
        // Obtenemos una lista de paises desde DB
        const paises = await Pais.find();
        res.status(200).json(paises);
    } catch (err) {
        res.status(500).json({ message: 'Error al obtener los datos.', err });
    }
});