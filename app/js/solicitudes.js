window.onload = function () {
    cargarSolicitudes();
    document.getElementById('btnBuscar').addEventListener('click', cargarSolicitudes);
};

async function cargarSolicitudes() {
    try {
        const usuarioRut = document.getElementById('inputUsuarioRut').value.trim();
        const tipo = document.getElementById('inputTipo').value.trim();
        const estado = document.getElementById('selectEstado').value;

        const params = new URLSearchParams();
        if (usuarioRut) params.append('usuarioRut', usuarioRut);
        if (tipo) params.append('tipo', tipo);
        if (estado) params.append('estado', estado);

        const response = await fetch(`http://localhost:3000/buscarSolicitudes?${params.toString()}`);
        const solicitudes = await response.json();

        new DataTable('#solicitudes', {
            data: solicitudes,
            destroy: true,
            columns: [
                { data: 'usuarioRut' },
                { data: 'usuario[0].nombre' },
                { data: 'tipo' },
                { data: 'descripcion' },
                { data: 'estado' },
                {
                    data: 'fechaSolicitud',
                    render: function (data, type, row) {
                        if (type === 'sort' || type === 'type') {
                            return data;
                        }
                        if (!data) return '';
                        let date = new Date(data);
                        return date.toLocaleDateString('es-CL', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit'
                        });
                    }
                }
            ]
        });
    } catch (error) {
        console.error('Error al cargar solicitudes:', error);
    }
};