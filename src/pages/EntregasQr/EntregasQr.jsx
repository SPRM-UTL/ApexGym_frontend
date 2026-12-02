import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Alert,
    Badge,
    Button,
    Divider,
    Group,
    Modal,
    NumberInput,
    Paper,
    SegmentedControl,
    SimpleGrid,
    Stack,
    Table,
    Text,
    TextInput,
    ThemeIcon,
    Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
    IconAlertCircle,
    IconBarcode,
    IconCamera,
    IconCash,
    IconCheck,
    IconCircleCheck,
    IconCircleX,
    IconPackage,
    IconQrcode,
    IconRefresh,
    IconSearch,
} from '@tabler/icons-react';
import { Html5Qrcode } from 'html5-qrcode';
import { api } from '../../scripts/services/api.js';
import { cambioNombreWeb } from '../../scripts/globales.js';
import { EncabezadoTabla } from '../../components/TablaRegistros/TablaRegistros.jsx';

const ETIQUETAS_ENTREGA = {
    PENDIENTE_ENTREGA: { label: 'Pendiente de entrega', color: 'orange' },
    ENTREGADO: { label: 'Ya entregada', color: 'green' },
    NO_APLICA: { label: 'Sin entrega física', color: 'gray' },
};

export function EntregasQr() {
    const [codigo, setCodigo] = useState('');
    const [validando, setValidando] = useState(false);
    const [confirmando, setConfirmando] = useState(false);
    const [resultado, setResultado] = useState(null);
    const [errorBusqueda, setErrorBusqueda] = useState('');
    const [pendientes, setPendientes] = useState([]);
    const [cargandoPendientes, setCargandoPendientes] = useState(false);
    const [modalCamaraAbierto, setModalCamaraAbierto] = useState(false);
    const [metodoCobroEntrega, setMetodoCobroEntrega] = useState('EFECTIVO');
    const [montoRecibidoEntrega, setMontoRecibidoEntrega] = useState('');
    const [referenciaCobroEntrega, setReferenciaCobroEntrega] = useState('');

    const inputRef = useRef(null);
    const html5QrCodeRef = useRef(null);
    const procesandoQrRef = useRef(false);

    cambioNombreWeb('Entregas QR');

    useEffect(() => {
        const t = setTimeout(() => inputRef.current?.focus(), 120);
        return () => clearTimeout(t);
    }, []);

    const cargarPendientes = useCallback(async () => {
        try {
            setCargandoPendientes(true);
            const res = await api.venta.obtenerTodos({
                estadoEntrega: 'PENDIENTE_ENTREGA',
                pagina: 1,
                limite: 30,
            });
            if (res?.responseFlag === 0) {
                const lista = (res.data?.registros ?? []).filter((v) => {
                    const est = String(v.estado ?? '').trim().toLowerCase();
                    if (est === 'cancelada' || est === 'cancelado') return false;
                    if (est === 'pendiente_pago') return Boolean(v.esReservaMostrador);
                    return true;
                });
                setPendientes(lista);
            }
        } catch {
            setPendientes([]);
        } finally {
            setCargandoPendientes(false);
        }
    }, []);

    useEffect(() => {
        cargarPendientes();
    }, [cargarPendientes]);

    const detenerTracksVideo = () => {
        try {
            const el = document.getElementById('qr-reader-entregas');
            if (!el) return;
            const videos = el.querySelectorAll('video');
            videos.forEach((v) => {
                const stream = v.srcObject;
                if (stream && typeof stream.getTracks === 'function') {
                    stream.getTracks().forEach((t) => {
                        try { t.stop(); } catch { /* noop */ }
                    });
                }
                v.srcObject = null;
            });
        } catch {
            // Ignorar errores al liberar tracks manualmente
        }
    };

    const detenerCamaraSegura = async () => {
        const scanner = html5QrCodeRef.current;
        html5QrCodeRef.current = null;
        if (scanner) {
            try {
                if (scanner.isScanning) {
                    await scanner.stop();
                }
            } catch {
                // Ignorar si ya estaba detenida
            }
            try {
                if (document.getElementById('qr-reader-entregas')) {
                    await scanner.clear();
                }
            } catch {
                // Ignorar si ya fue desmontada
            }
        }
        detenerTracksVideo();
    };

    const cerrarModalCamara = () => {
        detenerTracksVideo();
        setModalCamaraAbierto(false);
        detenerCamaraSegura();
    };

    const validarCodigo = async (valorRaw) => {
        const valor = String(valorRaw ?? codigo).trim();
        if (!valor) return;

        setCodigo('');
        setErrorBusqueda('');

        if (valor.toUpperCase().startsWith('APEXGYM|') || /^APX-[A-F0-9]{8,32}$/i.test(valor)) {
            setResultado(null);
            setErrorBusqueda('Este código corresponde a un pase de membresía/acceso de socio. Para validar entradas usa Control de Accesos.');
            return;
        }

        try {
            setValidando(true);
            const res = await api.venta.validarEntregaQr(valor);
            if (res?.responseFlag === 0 && res.data) {
                setResultado(res.data);
                setMetodoCobroEntrega('EFECTIVO');
                setMontoRecibidoEntrega('');
                setReferenciaCobroEntrega('');
            } else {
                throw new Error(res?.message || 'No se pudo validar el código de ticket.');
            }
        } catch (err) {
            setResultado(null);
            setErrorBusqueda(err.message || 'Código QR de ticket inválido o venta no encontrada.');
        } finally {
            setValidando(false);
            setTimeout(() => inputRef.current?.focus(), 80);
        }
    };

    useEffect(() => {
        if (!modalCamaraAbierto) {
            procesandoQrRef.current = false;
            return;
        }

        procesandoQrRef.current = false;
        let isMounted = true;

        const iniciarEscaneo = async () => {
            try {
                // Esperar lo mínimo necesario a que el contenedor DOM del modal esté montado y visible
                let el = null;
                for (let intento = 0; intento < 15 && isMounted; intento += 1) {
                    el = document.getElementById('qr-reader-entregas');
                    if (el && el.clientWidth > 0) break;
                    await new Promise((r) => setTimeout(r, 30));
                }
                if (!isMounted || !el) return;

                const scanner = new Html5Qrcode('qr-reader-entregas');
                html5QrCodeRef.current = scanner;

                await scanner.start(
                    { facingMode: 'environment' },
                    {
                        fps: 15,
                        disableFlip: false,
                        qrbox: (vw, vh) => {
                            const s = Math.floor(Math.min(vw, vh) * 0.82);
                            return { width: Math.max(220, s), height: Math.max(220, s) };
                        },
                    },
                    (decodedText) => {
                        if (procesandoQrRef.current) return;
                        procesandoQrRef.current = true;
                        cerrarModalCamara();
                        validarCodigo(decodedText);
                    },
                    () => {}
                );

                if (!isMounted) {
                    await detenerCamaraSegura();
                }
            } catch {
                notifications.show({
                    title: 'Cámara no disponible',
                    message: 'No se pudo acceder a la cámara web. Puedes escanear con pistola USB o escribir el folio.',
                    color: 'orange',
                });
                cerrarModalCamara();
            }
        };

        iniciarEscaneo();
        return () => {
            isMounted = false;
            detenerCamaraSegura();
        };
    }, [modalCamaraAbierto]);

    const handleConfirmarEntrega = async () => {
        const ventaId = resultado?.venta?.id;
        if (!ventaId) return;

        const requiereCobro = Boolean(resultado?.requiereCobro);
        const totalVenta = Number(resultado?.venta?.total ?? 0);
        if (requiereCobro && metodoCobroEntrega === 'EFECTIVO') {
            if (montoRecibidoEntrega === '' || Number(montoRecibidoEntrega) < totalVenta) {
                notifications.show({
                    title: 'Efectivo recibido requerido',
                    message: `Ingresa el efectivo recibido (mínimo $${totalVenta.toFixed(2)}) para cobrar y entregar.`,
                    color: 'orange',
                });
                return;
            }
        }

        const datosCobro = requiereCobro
            ? {
                codigoMetodoPago: metodoCobroEntrega,
                ...(metodoCobroEntrega === 'EFECTIVO'
                    ? { montoRecibido: montoRecibidoEntrega === '' ? totalVenta : Number(montoRecibidoEntrega) }
                    : {}),
                ...(referenciaCobroEntrega.trim()
                    ? { referencia: referenciaCobroEntrega.trim(), folioVoucher: referenciaCobroEntrega.trim() }
                    : {}),
            }
            : null;

        try {
            setConfirmando(true);
            const res = await api.venta.confirmarEntrega(ventaId, datosCobro);
            if (res?.responseFlag === 0) {
                const folioNum = resultado?.venta?.folioVenta?.id ?? ventaId;
                notifications.show({
                    title: requiereCobro ? 'Cobro y entrega confirmados' : 'Entrega confirmada',
                    message: requiereCobro
                        ? `La reserva #${folioNum} fue cobrada en caja y marcada como entregada.`
                        : `La compra #${folioNum} quedó marcada como entregada.`,
                    color: 'green',
                    icon: <IconCircleCheck size={18} />,
                });
                setResultado((prev) => (
                    prev
                        ? {
                            ...prev,
                            puedeEntregar: false,
                            requiereCobro: false,
                            yaEntregada: true,
                            estadoVenta: 'completada',
                            estadoEntrega: 'ENTREGADO',
                            venta: res.data || { ...prev.venta, estado: 'completada', estadoEntrega: 'ENTREGADO' },
                        }
                        : null
                ));
                cargarPendientes();
            } else {
                throw new Error(res?.message || 'No se pudo confirmar la entrega.');
            }
        } catch (err) {
            notifications.show({
                title: 'Error al confirmar entrega',
                message: err.message || 'No se pudo confirmar la entrega.',
                color: 'red',
                icon: <IconCircleX size={18} />,
            });
        } finally {
            setConfirmando(false);
        }
    };

    const ventaResultado = resultado?.venta;
    const folioResultado = ventaResultado?.folioVenta?.id ?? ventaResultado?.folioVentaId ?? ventaResultado?.id;
    const requiereCobroResultado = Boolean(resultado?.requiereCobro);
    const totalResultado = Number(ventaResultado?.total ?? 0);
    const cambioEfectivo = metodoCobroEntrega === 'EFECTIVO' && montoRecibidoEntrega !== ''
        ? Math.max(0, Number(montoRecibidoEntrega) - totalResultado)
        : 0;
    const estadoEntregaInfo = requiereCobroResultado
        ? { label: 'Reserva · Por cobrar y entregar', color: 'blue' }
        : (ETIQUETAS_ENTREGA[resultado?.estadoEntrega] ?? { label: resultado?.estadoEntrega || '—', color: 'gray' });
    const clienteNombre = ventaResultado?.cliente
        ? `${ventaResultado.cliente.nombre || ''} ${ventaResultado.cliente.apellidoPaterno || ''} ${ventaResultado.cliente.apellidoMaterno || ''}`.trim()
        : 'Cliente de mostrador';

    return (
        <Stack gap="md">
            <EncabezadoTabla
                title="Entregas QR"
                icon={IconQrcode}
                rightContent={(
                    <Group gap="xs">
                        <Button
                            variant="default"
                            size="sm"
                            radius="md"
                            leftSection={<IconCamera size={17} />}
                            onClick={() => setModalCamaraAbierto(true)}
                        >
                            Escanear QR
                        </Button>
                        <Button
                            variant="light"
                            color="gray"
                            size="sm"
                            radius="md"
                            leftSection={<IconRefresh size={16} />}
                            onClick={cargarPendientes}
                            loading={cargandoPendientes}
                        >
                            Actualizar
                        </Button>
                    </Group>
                )}
            />

            <Paper p="lg" radius="md" withBorder>
                <Stack gap="sm">
                    <Group justify="space-between" wrap="wrap" gap="xs">
                        <div>
                            <Text fw={700} size="sm">Validar ticket de compra</Text>
                            <Text size="xs" c="dimmed">
                                Escanea el código QR del ticket del cliente o escribe el folio (ej. 33) para confirmar la entrega.
                            </Text>
                        </div>
                        <Badge variant="outline" color="apex" leftSection={<IconBarcode size={13} />}>
                            Lector USB / Folio
                        </Badge>
                    </Group>

                    <Group gap="sm" align="stretch">
                        <TextInput
                            ref={inputRef}
                            style={{ flex: 1 }}
                            size="md"
                            radius="md"
                            placeholder="Escanea el código QR del ticket o ingresa el número de folio…"
                            leftSection={<IconSearch size={17} />}
                            value={codigo}
                            onChange={(e) => setCodigo(e.currentTarget.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    validarCodigo(codigo);
                                }
                            }}
                        />
                        <Button
                            color="apex"
                            size="md"
                            radius="md"
                            loading={validando}
                            disabled={!codigo.trim()}
                            onClick={() => validarCodigo(codigo)}
                        >
                            Validar
                        </Button>
                    </Group>
                </Stack>
            </Paper>

            {errorBusqueda && (
                <Alert color="red" variant="light" radius="md" icon={<IconAlertCircle size={18} />} title="No se pudo validar el ticket">
                    {errorBusqueda}
                </Alert>
            )}

            {ventaResultado && (
                <Paper p="lg" radius="md" withBorder>
                    <Stack gap="md">
                        <Group justify="space-between" align="flex-start" wrap="wrap">
                            <Group gap="sm">
                                <ThemeIcon size={40} radius="md" variant="light" color={estadoEntregaInfo.color}>
                                    <IconPackage size={22} />
                                </ThemeIcon>
                                <div>
                                    <Group gap="xs">
                                        <Title order={4}>Compra #{folioResultado}</Title>
                                        <Badge color={estadoEntregaInfo.color} variant="light" size="md">
                                            {estadoEntregaInfo.label}
                                        </Badge>
                                    </Group>
                                    <Text size="sm" c="dimmed">
                                        Cliente: <b>{clienteNombre}</b>
                                        {ventaResultado.aperturaCaja?.caja?.nombre ? ` · Caja: ${ventaResultado.aperturaCaja.caja.nombre}` : ''}
                                        {ventaResultado.createdAt
                                            ? ` · ${new Date(ventaResultado.createdAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}`
                                            : ''}
                                    </Text>
                                </div>
                            </Group>

                            {resultado.puedeEntregar && !requiereCobroResultado && (
                                <Button
                                    color="apex"
                                    size="md"
                                    radius="md"
                                    leftSection={<IconCheck size={17} />}
                                    loading={confirmando}
                                    onClick={handleConfirmarEntrega}
                                >
                                    Confirmar entrega
                                </Button>
                            )}
                        </Group>

                        {resultado.puedeEntregar && requiereCobroResultado && (
                            <Paper p="md" radius="md" withBorder style={{ backgroundColor: '#F8FAFC', borderColor: '#BFDBFE' }}>
                                <Stack gap="sm">
                                    <Group justify="space-between" wrap="wrap" gap="xs">
                                        <Group gap="xs">
                                            <ThemeIcon size={28} radius="md" color="blue" variant="light">
                                                <IconCash size={16} />
                                            </ThemeIcon>
                                            <div>
                                                <Text fw={700} size="sm" c="#1E293B">Cobrar reserva en mostrador</Text>
                                                <Text size="xs" c="dimmed">
                                                    Esta orden aún no ha sido pagada. Selecciona el método de pago real para registrarla en caja y entregarla.
                                                </Text>
                                            </div>
                                        </Group>
                                        <Badge color="blue" variant="light" size="md">
                                            Total a cobrar: ${totalResultado.toFixed(2)}
                                        </Badge>
                                    </Group>

                                    <SegmentedControl
                                        value={metodoCobroEntrega}
                                        onChange={(val) => {
                                            setMetodoCobroEntrega(val);
                                            setMontoRecibidoEntrega('');
                                            setReferenciaCobroEntrega('');
                                        }}
                                        data={[
                                            { value: 'EFECTIVO', label: 'Efectivo' },
                                            { value: 'TARJETA', label: 'Tarjeta' },
                                            { value: 'TRANSFERENCIA', label: 'Transferencia' },
                                        ]}
                                    />

                                    {metodoCobroEntrega === 'EFECTIVO' ? (
                                        <Group align="flex-end" wrap="wrap" gap="sm">
                                            <NumberInput
                                                label="Efectivo recibido"
                                                withAsterisk
                                                prefix="$"
                                                min={0}
                                                decimalScale={2}
                                                hideControls
                                                placeholder={totalResultado.toFixed(2)}
                                                value={montoRecibidoEntrega}
                                                onChange={(val) => setMontoRecibidoEntrega(val === '' || val === null ? '' : val)}
                                                style={{ flex: 1, minWidth: 180 }}
                                            />
                                            {montoRecibidoEntrega !== '' && Number(montoRecibidoEntrega) >= totalResultado && (
                                                <Paper px="md" py={8} radius="md" withBorder style={{ backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }}>
                                                    <Text size="xs" c="teal.8" fw={600}>Cambio a devolver</Text>
                                                    <Text size="sm" c="teal.9" fw={800}>${cambioEfectivo.toFixed(2)}</Text>
                                                </Paper>
                                            )}
                                            <Button
                                                color="apex"
                                                size="md"
                                                radius="md"
                                                leftSection={<IconCheck size={17} />}
                                                loading={confirmando}
                                                disabled={montoRecibidoEntrega === '' || Number(montoRecibidoEntrega) < totalResultado}
                                                onClick={handleConfirmarEntrega}
                                            >
                                                Cobrar y entregar
                                            </Button>
                                        </Group>
                                    ) : (
                                        <Group align="flex-end" wrap="wrap" gap="sm">
                                            <TextInput
                                                label={metodoCobroEntrega === 'TARJETA' ? 'Folio / Voucher de terminal' : 'Referencia de transferencia'}
                                                description={metodoCobroEntrega === 'TARJETA'
                                                    ? 'Dato de respaldo opcional tras cobrar en terminal física'
                                                    : 'Dato de respaldo opcional tras confirmar el depósito'}
                                                placeholder={metodoCobroEntrega === 'TARJETA' ? 'Ej. AUTH-1234' : 'Ej. SPEI-98765'}
                                                value={referenciaCobroEntrega}
                                                onChange={(e) => setReferenciaCobroEntrega(e.currentTarget.value)}
                                                style={{ flex: 1, minWidth: 220 }}
                                            />
                                            <Button
                                                color="apex"
                                                size="md"
                                                radius="md"
                                                leftSection={<IconCheck size={17} />}
                                                loading={confirmando}
                                                onClick={handleConfirmarEntrega}
                                            >
                                                Cobrar y entregar
                                            </Button>
                                        </Group>
                                    )}
                                </Stack>
                            </Paper>
                        )}

                        <Divider />

                        <Table withTableBorder striped>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Artículo / Servicio</Table.Th>
                                    <Table.Th style={{ textAlign: 'center', width: 100 }}>Cantidad</Table.Th>
                                    <Table.Th style={{ textAlign: 'right', width: 130 }}>Subtotal</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {(ventaResultado.detalleVenta ?? []).map((det) => (
                                    <Table.Tr key={det.id}>
                                        <Table.Td>
                                            <Text size="sm" fw={500}>
                                                {det.producto?.nombre || det.servicio?.nombre || det.tipoMembresia?.nombre || det.descripcion || 'Concepto'}
                                            </Text>
                                        </Table.Td>
                                        <Table.Td style={{ textAlign: 'center' }}>{det.cantidad}</Table.Td>
                                        <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>
                                            ${Number(det.subtotal ?? 0).toFixed(2)}
                                        </Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>

                        <Group justify="flex-end">
                            <Text size="sm" c="dimmed">Total de la compra:</Text>
                            <Text size="lg" fw={800}>${Number(ventaResultado.total ?? 0).toFixed(2)}</Text>
                        </Group>
                    </Stack>
                </Paper>
            )}

            <Paper p="lg" radius="md" withBorder>
                <Group justify="space-between" mb="sm">
                    <Text fw={700} size="sm">Entregas pendientes en sucursal ({pendientes.length})</Text>
                </Group>

                {pendientes.length === 0 ? (
                    <Text size="sm" c="dimmed" py="sm">
                        No hay compras pendientes de entrega en esta sucursal.
                    </Text>
                ) : (
                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
                        {pendientes.map((v) => {
                            const folio = v.folioVenta?.id ?? v.folioVentaId ?? v.id;
                            const nombreCli = v.cliente
                                ? `${v.cliente.nombre || ''} ${v.cliente.apellidoPaterno || ''}`.trim()
                                : 'Cliente';
                            return (
                                <Paper
                                    key={v.id}
                                    p="sm"
                                    radius="md"
                                    withBorder
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => validarCodigo(v.codigoQrEntrega || String(folio))}
                                >
                                    <Group justify="space-between" mb={4}>
                                        <Text fw={700} size="sm">Folio #{folio}</Text>
                                        <Badge color={v.requiereCobro ? 'blue' : 'orange'} variant="light" size="xs">
                                            {v.requiereCobro ? 'Por cobrar y entregar' : 'Por entregar'}
                                        </Badge>
                                    </Group>
                                    <Text size="xs" c="dark">{nombreCli}</Text>
                                    <Text size="xs" c="dimmed" mt={4}>
                                        {(v.detalleVenta ?? []).length} artículo(s) · ${Number(v.total ?? 0).toFixed(2)}
                                    </Text>
                                </Paper>
                            );
                        })}
                    </SimpleGrid>
                )}
            </Paper>

            {/* Modal de Cámara Web para Escaneo de Códigos QR */}
            <Modal
                opened={modalCamaraAbierto}
                onClose={cerrarModalCamara}
                title={
                    <Group gap="xs">
                        <IconQrcode size={22} color="#ffffff" />
                        <Text fw={700} size="md" c="#ffffff">Escanear QR de Ticket con Cámara</Text>
                    </Group>
                }
                size="md"
                centered
            >
                <Stack gap="md" align="center">
                    <Text size="xs" c="dimmed" ta="center">
                        Coloca el código QR del ticket frente a la cámara web. El sistema lo detectará automáticamente.
                    </Text>

                    <style>{`#qr-reader-entregas video { transform: scaleX(-1); }`}</style>
                    <div
                        id="qr-reader-entregas"
                        style={{
                            width: '100%',
                            minHeight: 280,
                            borderRadius: 8,
                            overflow: 'hidden',
                            backgroundColor: '#000000'
                        }}
                    />

                    <Button variant="default" onClick={cerrarModalCamara} fullWidth>
                        Cancelar Escaneo
                    </Button>
                </Stack>
            </Modal>
        </Stack>
    );
}

export default EntregasQr;
