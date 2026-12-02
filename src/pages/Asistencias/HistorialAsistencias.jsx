import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Paper,
    SimpleGrid,
    Group,
    Text,
    ThemeIcon,
    Badge,
    TextInput,
    Stack,
    Card
} from '@mantine/core';
import {
    IconUsersGroup,
    IconIdBadge2,
    IconTicket,
    IconCalendar,
    IconCheck,
    IconClock
} from '@tabler/icons-react';
import { api } from '../../scripts/services/api.js';
import { TablaRegistros } from '../../components/TablaRegistros/TablaRegistros.jsx';

const COLUMNAS_HISTORIAL = [
    { key: 'nombre', label: 'Nombre Completo', sortable: true, filterable: true },
    { key: 'hora', label: 'Hora', sortable: true, filterable: true },
    { key: 'tipoBadge', label: 'Tipo', sortable: true, filterable: true },
    { key: 'detalle', label: 'Membresía / Pase', sortable: true, filterable: true },
    { key: 'estatus', label: 'Estatus', sortable: true, filterable: true },
    { key: 'observaciones', label: 'Observaciones', sortable: false, filterable: true },
];

const FILTROS_HISTORIAL = [
    {
        key: 'tipo',
        label: 'Tipo de acceso',
        type: 'select',
        placeholder: 'Todos los tipos',
        options: [
            { value: 'SOCIO', label: 'Solo Socios' },
            { value: 'VISITA', label: 'Solo Visitas' },
        ],
        getValue: (registro) => registro.tipo,
    },
];

function obtenerFechaLocalISO() {
    const ahora = new Date();
    const anio = ahora.getFullYear();
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const dia = String(ahora.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

export function HistorialAsistencias({ refreshKey = 0 }) {
    const [cargando, setCargando] = useState(true);
    const [asistencias, setAsistencias] = useState([]);
    const [visitas, setVisitas] = useState([]);
    const [fechaSeleccionada, setFechaSeleccionada] = useState(obtenerFechaLocalISO);

    const cargarDatos = useCallback(async () => {
        try {
            setCargando(true);
            const fechaConsulta = fechaSeleccionada || obtenerFechaLocalISO();
            const [resAsis, resVis] = await Promise.all([
                api.asistencia.obtenerHoy(fechaConsulta),
                api.visita.obtenerPorPeriodo(fechaConsulta, fechaConsulta)
            ]);

            if (resAsis.responseFlag === 0 && resAsis.data) {
                setAsistencias(resAsis.data.asistencias || []);
            }
            if (resVis.responseFlag === 0 && Array.isArray(resVis.data)) {
                setVisitas(resVis.data);
            }
        } catch (err) {
            console.error('Error al cargar historial y aforo:', err);
        } finally {
            setCargando(false);
        }
    }, [fechaSeleccionada]);

    useEffect(() => {
        cargarDatos();
    }, [cargarDatos, refreshKey]);

    // Combinar accesos (Socios + Visitas) ordenados por fechaHora descendente
    const accesosCombinados = useMemo(() => {
        const listaSocios = asistencias.map((a) => ({
            id: `socio-${a.id}`,
            tipo: 'SOCIO',
            fechaHora: new Date(a.fechaHora),
            nombre: a.cliente
                ? `${a.cliente.nombre} ${a.cliente.apellidoPaterno} ${a.cliente.apellidoMaterno || ''}`.trim()
                : 'Socio no identificado',
            detalle: a.clienteMembresia?.tipoMembresia?.nombre || 'Membresía activa',
            estatusTexto: 'Acceso Autorizado',
            estatusColor: 'green',
            observaciones: a.observaciones || '—'
        }));

        const listaVisitas = visitas.map((v) => ({
            id: `visita-${v.id}`,
            tipo: 'VISITA',
            fechaHora: new Date(v.fechaHora),
            nombre: v.nombreVisitante,
            detalle: `${v.tipoVisita?.nombre || 'Visita general'} ($${Number(v.costo || 0).toFixed(2)})`,
            estatusTexto: 'Pase Temporal',
            estatusColor: 'apex',
            observaciones: v.observaciones || '—'
        }));

        const todos = [...listaSocios, ...listaVisitas];
        todos.sort((a, b) => b.fechaHora - a.fechaHora);

        return todos.map((item) => {
            const horaStr = item.fechaHora.toLocaleTimeString('es-MX', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });

            return {
                id: item.id,
                tipo: item.tipo,
                nombre: item.nombre,
                hora: (
                    <Group gap={4} wrap="nowrap">
                        <IconClock size={14} color="#868e96" />
                        <Text size="sm" fw={600}>{horaStr}</Text>
                    </Group>
                ),
                tipoBadge: (
                    <Badge
                        variant="light"
                        color={item.tipo === 'SOCIO' ? 'blue' : 'apex'}
                        size="sm"
                    >
                        {item.tipo}
                    </Badge>
                ),
                detalle: item.detalle,
                estatus: (
                    <Badge
                        variant="filled"
                        color={item.estatusColor}
                        size="sm"
                        leftSection={<IconCheck size={12} />}
                    >
                        {item.estatusTexto}
                    </Badge>
                ),
                observaciones: item.observaciones,
            };
        });
    }, [asistencias, visitas]);

    // Métricas del aforo
    const totalSocios = asistencias.length;
    const totalVisitas = visitas.length;
    const totalAforo = totalSocios + totalVisitas;

    return (
        <Stack gap="lg">

            {/* Tarjetas de métricas superiores */}
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                <Card shadow="xs" p="md" radius="md" withBorder style={{ borderLeft: '4px solid #FF6A00' }}>
                    <Group justify="space-between" align="center">
                        <div>
                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Total de accesos hoy</Text>
                            <Text size="xl" fw={800} c="dark">{totalAforo}</Text>
                        </div>
                        <ThemeIcon color="apex" variant="light" size={48} radius="md">
                            <IconUsersGroup size={28} stroke={1.8} />
                        </ThemeIcon>
                    </Group>
                    <Text size="xs" c="dimmed" mt="xs">Aforo total del establecimiento</Text>
                </Card>

                <Card shadow="xs" p="md" radius="md" withBorder style={{ borderLeft: '4px solid #2b8a3e' }}>
                    <Group justify="space-between" align="center">
                        <div>
                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Socios con Membresía</Text>
                            <Text size="xl" fw={800} c="green.8">{totalSocios}</Text>
                        </div>
                        <ThemeIcon color="green" variant="light" size={48} radius="md">
                            <IconIdBadge2 size={28} stroke={1.8} />
                        </ThemeIcon>
                    </Group>
                    <Text size="xs" c="dimmed" mt="xs">Ingresos validados con membresía vigente</Text>
                </Card>

                <Card shadow="xs" p="md" radius="md" withBorder style={{ borderLeft: '4px solid #e8590c' }}>
                    <Group justify="space-between" align="center">
                        <div>
                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Visitas Temporales</Text>
                            <Text size="xl" fw={800} c="orange.8">{totalVisitas}</Text>
                        </div>
                        <ThemeIcon color="orange" variant="light" size={48} radius="md">
                            <IconTicket size={28} stroke={1.8} />
                        </ThemeIcon>
                    </Group>
                    <Text size="xs" c="dimmed" mt="xs">Pases por día o accesos temporales</Text>
                </Card>
            </SimpleGrid>

            {/* Selector de fecha */}
            <Paper p="md" radius="md" withBorder>
                <Group justify="space-between" align="center" wrap="wrap" gap="md">
                    <TextInput
                        type="date"
                        label="Fecha de consulta"
                        value={fechaSeleccionada}
                        onChange={(e) => setFechaSeleccionada(e.currentTarget.value)}
                        leftSection={<IconCalendar size={16} stroke={1.5} />}
                        style={{ width: 200 }}
                    />
                    <Text size="xs" c="dimmed">
                        Mostrando accesos registrados el {fechaSeleccionada || obtenerFechaLocalISO()}
                    </Text>
                </Group>
            </Paper>

            {/* Datatable adaptativo */}
            <TablaRegistros
                data={accesosCombinados}
                columns={COLUMNAS_HISTORIAL}
                filters={FILTROS_HISTORIAL}
                loading={cargando}
                onReload={cargarDatos}
                headerVariant="neutral"
                entityLabel="acceso"
                pageSizeOptions={[10, 25, 50]}
            />
        </Stack>
    );
}
