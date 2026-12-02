import { useState, useEffect } from 'react';
import {
    Divider,
    Drawer,
    Stack,
    TextInput,
    NativeSelect,
    Textarea,
    Button,
    Group,
    Text,
    Title,
    Badge,
    Paper,
    ScrollArea,
    LoadingOverlay,
    SegmentedControl
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconUserPlus, IconCash, IconNotes, IconUser, IconCreditCard, IconBuildingBank } from '@tabler/icons-react';
import { api } from '../../scripts/services/api.js';

export function DrawerRegistrarVisita({ opened, onClose, onVisitaRegistrada }) {
    const [nombreVisitante, setNombreVisitante] = useState('');
    const [tipoVisitaId, setTipoVisitaId] = useState('');
    const [metodoPago, setMetodoPago] = useState('EFECTIVO');
    const [observaciones, setObservaciones] = useState('');
    const [tiposVisita, setTiposVisita] = useState([]);
    const [guardando, setGuardando] = useState(false);
    const [cargandoTipos, setCargandoTipos] = useState(false);
    const [errores, setErrores] = useState({});

    // Cargar catálogo de tipos de visita
    useEffect(() => {
        if (!opened) return;
        const cargarTipos = async () => {
            try {
                setCargandoTipos(true);
                const res = await api.tipoVisita.obtenerTodos();
                if (res.responseFlag === 0 && Array.isArray(res.data)) {
                    setTiposVisita(res.data);
                    if (res.data.length > 0 && !tipoVisitaId) {
                        setTipoVisitaId(String(res.data[0].id));
                    }
                }
            } catch (err) {
                notifications.show({
                    title: 'Error de catálogo',
                    message: err.message || 'No se pudieron cargar los tipos de visita',
                    color: 'red'
                });
            } finally {
                setCargandoTipos(false);
            }
        };
        cargarTipos();
    }, [opened]);

    // Obtener costo del tipo de visita seleccionado
    const tipoSeleccionado = tiposVisita.find((t) => String(t.id) === String(tipoVisitaId));
    const costoActual = tipoSeleccionado ? Number(tipoSeleccionado.costo || 0).toFixed(2) : '0.00';

    const limpiarFormulario = () => {
        setNombreVisitante('');
        setObservaciones('');
        setMetodoPago('EFECTIVO');
        setErrores({});
        if (tiposVisita.length > 0) {
            setTipoVisitaId(String(tiposVisita[0].id));
        }
    };

    const handleClose = () => {
        if (guardando) return;
        limpiarFormulario();
        onClose();
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const nuevosErrores = {};
        if (!nombreVisitante.trim()) {
            nuevosErrores.nombreVisitante = 'El nombre del visitante es requerido';
        }
        if (!tipoVisitaId) {
            nuevosErrores.tipoVisitaId = 'Selecciona un tipo de visita';
        }

        if (Object.keys(nuevosErrores).length > 0) {
            setErrores(nuevosErrores);
            return;
        }

        try {
            setGuardando(true);
            const res = await api.visita.crear({
                nombreVisitante: nombreVisitante.trim(),
                tipoVisitaId: Number(tipoVisitaId),
                metodoPago,
                observaciones: observaciones.trim() || null
            });

            if (res.responseFlag === 0) {
                notifications.show({
                    title: 'Visita registrada',
                    message: `Se registró la visita de ${nombreVisitante.trim()} ($${costoActual} MXN en ${metodoPago.toLowerCase()}) y se ingresó a caja.`,
                    color: 'green'
                });
                limpiarFormulario();
                onClose();
                if (onVisitaRegistrada) onVisitaRegistrada(res.data);
            } else {
                throw new Error(res.message);
            }
        } catch (err) {
            notifications.show({
                title: 'Error al registrar visita',
                message: err.message || 'No se pudo guardar la visita',
                color: 'red'
            });
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Drawer
            opened={opened}
            onClose={handleClose}
            position="right"
            size="md"
            zIndex={999999}
            title={
                <Group gap="sm">
                    <IconUserPlus size={28} stroke={1.8} color="var(--ag-color-secondary)" />
                    <Divider orientation="vertical" color="secondary.9" size="2" />
                    <div>
                        <Title order={4} fw={700} c="#1E293B">Registrar Visita Temporal</Title>
                        <Text size="xs" c="dimmed">Acceso por pase diario o visitante externo</Text>
                    </div>
                </Group>
            }
            scrollAreaComponent={ScrollArea.Autosize}
            lockScroll
            styles={{
                header: {
                    borderBottom: '1px solid #e9ecef',
                    paddingBottom: 16
                },
                body: {
                    paddingTop: 16
                }
            }}
        >
            <LoadingOverlay visible={guardando || cargandoTipos} overlayProps={{ blur: 2 }} />

            <form onSubmit={handleSubmit}>
                <Stack gap="md">
                    <TextInput
                        label="Nombre completo del visitante"
                        placeholder="Ej. Carlos Mendoza Sánchez"
                        required
                        value={nombreVisitante}
                        onChange={(e) => {
                            setNombreVisitante(e.currentTarget.value);
                            setErrores((prev) => ({ ...prev, nombreVisitante: null }));
                        }}
                        error={errores.nombreVisitante}
                        leftSection={<IconUser size={18} stroke={1.5} />}
                        autoFocus
                    />

                    <NativeSelect
                        label="Tipo de Visita"
                        description="Selecciona la modalidad de pase temporal"
                        required
                        data={tiposVisita.map((t) => ({
                            value: String(t.id),
                            label: `${t.nombre} ($${Number(t.costo || 0).toFixed(2)})`
                        }))}
                        value={tipoVisitaId}
                        onChange={(e) => {
                            setTipoVisitaId(e.currentTarget.value);
                            setErrores((prev) => ({ ...prev, tipoVisitaId: null }));
                        }}
                        error={errores.tipoVisitaId}
                    />

                    <Stack gap={4}>
                        <Text size="sm" fw={500}>Método de Pago</Text>
                        <SegmentedControl
                            value={metodoPago}
                            onChange={setMetodoPago}
                            color="apex"
                            fullWidth
                            data={[
                                { label: 'Efectivo', value: 'EFECTIVO' },
                                { label: 'Tarjeta', value: 'TARJETA' },
                                { label: 'Transferencia', value: 'TRANSFERENCIA' },
                            ]}
                        />
                    </Stack>

                    <Paper p="md" withBorder radius="md" style={{ backgroundColor: '#fff9f4', borderColor: '#ffd8be' }}>
                        <Group justify="space-between" align="center">
                            <Group gap="xs">
                                <IconCash size={24} color="#e55f00" />
                                <div>
                                    <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Total a cobrar</Text>
                                    <Text size="sm" fw={600} c="dark">Tarifa vigente del pase</Text>
                                </div>
                            </Group>
                            <Badge size="xl" variant="filled" color="apex">
                                ${costoActual} MXN
                            </Badge>
                        </Group>
                        <Text size="xs" c="dimmed" mt="xs">
                            {metodoPago === 'EFECTIVO'
                                ? '💡 El cobro en efectivo se registrará automáticamente como entrada en el cajón de la caja abierta.'
                                : `💡 El cobro con ${metodoPago === 'TARJETA' ? 'tarjeta' : 'transferencia'} se contabilizará en el turno y corte de caja sin sumar al efectivo físico.`}
                        </Text>
                    </Paper>

                    <Textarea
                        label="Observaciones"
                        placeholder="Anotaciones adicionales o incidencias (opcional)"
                        value={observaciones}
                        onChange={(e) => setObservaciones(e.currentTarget.value)}
                        minRows={3}
                        leftSection={<IconNotes size={18} stroke={1.5} />}
                    />

                    <Group justify="flex-end" mt="xl" gap="sm">
                        <Button variant="default" onClick={handleClose} disabled={guardando}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            color="apex"
                            loading={guardando}
                            leftSection={<IconUserPlus size={18} />}
                        >
                            Registrar y Cobrar Visita
                        </Button>
                    </Group>
                </Stack>
            </form>
        </Drawer>
    );
}
