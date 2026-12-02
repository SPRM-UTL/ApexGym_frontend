/**
 * Sistema: ApexGym Frontend
 * Issue: [CAJA-05] Frontend: Validaciones, arqueo fisico y modales en pantalla de Corte de Caja #90
 * Parent: Control Operativo de Caja, Auditoria Contable y Reporte de Corte en PDF #85
 *
 * Módulo rediseñado con Drawer moderno de creación y detalle según especificación visual.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActionIcon,
    Alert,
    Badge,
    Button,
    Divider,
    Drawer,
    Group,
    Menu,
    NativeSelect,
    NumberInput,
    Paper,
    SegmentedControl,
    SimpleGrid,
    Stack,
    Table,
    Tabs,
    Text,
    Textarea,
    ThemeIcon,
    Title,
    Tooltip,
} from '@mantine/core';
import {
    IconAlertCircle,
    IconArrowLeft,
    IconArrowsExchange,
    IconCalculator,
    IconCalendar,
    IconCash,
    IconCheck,
    IconCopy,
    IconEye,
    IconFileCheck,
    IconFileDownload,
    IconFileText,
    IconReportAnalytics,
    IconScale,
    IconShieldCheck,
    IconUser,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { api } from '../../scripts/services/api.js';
import { CrudCatalogo } from '../../components/CrudCatalogo/CrudCatalogo.jsx';
import { generarPdfCorte } from '../../scripts/generarPdfCorte.js';
import { desglosarMonto } from '../../scripts/cajaUtils.js';
import { EncabezadoTabla } from '../../components/TablaRegistros/TablaRegistros.jsx';
import classes from './CorteCaja.module.css';

function SectionCard({ icon, title, rightAmount, rightAmountColor, children }) {
    const IconComp = icon?.type ?? null;
    return (
        <Stack gap="sm">
            <EncabezadoTabla
                title={title}
                icon={IconComp}
                rightContent={rightAmount ? (
                    <Badge
                        variant="light"
                        size="lg"
                        radius="sm"
                        style={rightAmountColor ? { color: rightAmountColor } : undefined}
                    >
                        {rightAmount}
                    </Badge>
                ) : undefined}
            />
            {children}
        </Stack>
    );
}

const ETIQUETAS_METODO_PAGO = {
    EFECTIVO: 'Efectivo',
    MERCADO_PAGO: 'Mercado Pago',
    TARJETA: 'Tarjeta',
    TERMINAL_MANUAL: 'Tarjeta',
    TRANSFERENCIA: 'Transferencia',
};

function obtenerEtiquetaMetodoPagoMovimiento(movimiento) {
    const metodoPago = movimiento?.venta?.metodoPago ?? movimiento?.devolucion?.metodoPago;
    const codigo = String(
        metodoPago?.codigo ??
            movimiento?.visita?.metodoPago ??
            movimiento?.transaccionPago?.proveedor ??
            ''
    )
        .trim()
        .toUpperCase();
    return ETIQUETAS_METODO_PAGO[codigo]
        ?? metodoPago?.nombre
        ?? (movimiento?.afectaEfectivo ? 'Efectivo' : 'Sin método');
}

/* ─── Campos (para validación y payload) ────────────────────────────────────── */
const CAMPOS = [
    {
        key: 'aperturaCajaId',
        label: 'Apertura de Caja',
        required: true,
        loadOptions: async () => {
            const r = await api.aperturaCaja.obtenerAbiertas();
            return (r.data ?? [])
                .map((a) => ({
                    value: String(a.id),
                    label: `${a.caja?.nombre ?? 'Caja'} — Fondo: $${Number(a.montoInicial).toFixed(2)}`,
                }));
        },
    },
    {
        key: 'empleadoId',
        label: 'Empleado',
        required: true,
        loadOptions: async () => {
            const r = await api.empleado.obtenerTodos();
            return (r.data ?? []).map((e) => ({
                value: String(e.id),
                label: `${e.nombre} ${e.apellidoPaterno}`,
            }));
        },
    },
    { key: 'efectivoContado', label: 'Efectivo Contado', required: true, type: 'number', min: 0, max: 200000 },
    { key: 'observaciones',   label: 'Observaciones', maxLength: 500 },
];

/* ─── Columnas de la tabla ──────────────────────────────────────────────────── */
const COLUMNAS = [
    { key: 'numero',          label: '#',                sortable: true, filterable: true },
    { key: 'apertura',        label: 'Caja',             sortable: true, filterable: true },
    { key: 'empleado',        label: 'Cajero / Empleado', sortable: true, filterable: true },
    { key: 'fechaCorte',      label: 'Fecha Corte',       sortable: true, filterable: true },
    { key: 'fondoInicial',    label: 'Fondo Inicial',     sortable: true, filterable: true },
    { key: 'entradas',        label: 'Entradas',          sortable: true, filterable: true },
    { key: 'salidas',         label: 'Salidas',           sortable: true, filterable: true },
    { key: 'ventas',          label: 'Ventas',            sortable: true, filterable: true },
    { key: 'efectivoContado', label: 'Efectivo Contado',  sortable: true, filterable: true },
    { key: 'diferencia',      label: 'Diferencia',        sortable: true, filterable: true },
    { key: 'estado',          label: 'Estado Auditoría',  sortable: true, filterable: true },
];

const INICIAL = {
    aperturaCajaId: '',
    empleadoId: '',
    efectivoContado: '',
    observaciones: '',
};

/* ─── Modal Auxiliar: Detalle de Ventas y Movimientos ──────────────────────── */
function DrawerDetalleVentas({ opened, onClose, resumenApertura }) {
    const [filtroMovimientos, setFiltroMovimientos] = useState('TODOS');

    const totales = resumenApertura?.totales;
    const totalVentas = Number(totales?.totalVentas ?? resumenApertura?.totalVentas ?? 0);
    const transacciones = Number(totales?.transaccionesVentas ?? resumenApertura?.cantidadVentas ?? 0);
    const totalVentasCanceladas = Number(totales?.totalVentasCanceladas ?? resumenApertura?.totalVentasCanceladas ?? 0);
    const cantidadVentasCanceladas = Number(totales?.cantidadVentasCanceladas ?? 0);

    const totalVentasEfectivo = Number(totales?.totalVentasEfectivo ?? resumenApertura?.totalVentasEfectivo ?? 0);
    const totalVentasTarjeta = Number(totales?.totalVentasTarjeta ?? resumenApertura?.totalVentasTarjeta ?? 0);
    const totalVentasTransferencia = Number(totales?.totalVentasTransferencia ?? resumenApertura?.totalVentasTransferencia ?? 0);
    const totalVentasMercadoPago = Number(totales?.totalVentasMercadoPago ?? resumenApertura?.totalVentasMercadoPago ?? 0);

    const totalVisitas = Number(totales?.totalVisitas ?? resumenApertura?.totalVisitas ?? 0);
    const cantidadVisitas = Number(totales?.cantidadVisitas ?? resumenApertura?.cantidadVisitas ?? 0);
    const visitasEfectivo = Number(totales?.visitasEfectivo ?? resumenApertura?.visitasEfectivo ?? 0);
    const visitasTarjeta = Number(totales?.visitasTarjeta ?? resumenApertura?.visitasTarjeta ?? 0);
    const visitasTransferencia = Number(totales?.visitasTransferencia ?? resumenApertura?.visitasTransferencia ?? 0);

    const totalIngresosDia = Number(
        totales?.totalIngresosDia
        ?? resumenApertura?.totalIngresosDia
        ?? (totalVentas + totalVisitas)
    );
    const totalCobrosDigitales = Number(
        totales?.totalCobrosDigitales
        ?? resumenApertura?.totalCobrosDigitales
        ?? (totalVentasTarjeta + totalVentasTransferencia + totalVentasMercadoPago + visitasTarjeta + visitasTransferencia)
    );

    const totalEntradasEfectivo = Number(resumenApertura?.totalEntradasEfectivo ?? resumenApertura?.totalEntradas ?? 0);
    const totalSalidasEfectivo = Number(resumenApertura?.totalSalidasEfectivo ?? resumenApertura?.totalSalidas ?? 0);
    const flujoEfectivo = totalEntradasEfectivo - totalSalidasEfectivo;

    const metodosRaw = totales?.ventasPorMetodoPago ?? resumenApertura?.ventasPorMetodoPago ?? [];
    const visitasPorMetodo = totales?.visitasPorMetodo ?? resumenApertura?.visitasPorMetodo ?? [];

    const contarVentasCanal = (filtro) => metodosRaw
        .filter((m) => filtro(String(m.codigo ?? '').toUpperCase(), String(m.nombre ?? '').toUpperCase()))
        .reduce((acc, m) => acc + Number(m.cantidad ?? m.transacciones ?? 0), 0);
    const contarVisitasCanal = (metodo) => visitasPorMetodo
        .filter((v) => String(v.metodoPago ?? '').toUpperCase() === metodo)
        .reduce((acc, v) => acc + Number(v.cantidad ?? 0), 0);

    const canales = [
        {
            nombre: 'Efectivo',
            ventasCant: contarVentasCanal((c, n) => c === 'EFECTIVO' || n.includes('EFECTIVO')),
            visitasCant: contarVisitasCanal('EFECTIVO'),
            total: totalVentasEfectivo + visitasEfectivo,
        },
        {
            nombre: 'Tarjeta',
            ventasCant: contarVentasCanal((c, n) => c === 'TERMINAL_MANUAL' || c === 'TARJETA' || n.includes('TARJETA')),
            visitasCant: contarVisitasCanal('TARJETA'),
            total: totalVentasTarjeta + visitasTarjeta,
        },
        {
            nombre: 'Transferencia',
            ventasCant: contarVentasCanal((c, n) => c === 'TRANSFERENCIA' || n.includes('TRANSFERENCIA')),
            visitasCant: contarVisitasCanal('TRANSFERENCIA'),
            total: totalVentasTransferencia + visitasTransferencia,
        },
        {
            nombre: 'Mercado Pago',
            ventasCant: contarVentasCanal((c, n) => c === 'MERCADO_PAGO' || n.includes('MERCADO')),
            visitasCant: 0,
            total: totalVentasMercadoPago,
        },
    ].filter((c) => c.total > 0 || c.ventasCant > 0 || c.visitasCant > 0);

    const movimientos = resumenApertura?.movimientos ?? [];
    const entradas = movimientos.filter((m) => m.tipo === 'ENTRADA');
    const salidas = movimientos.filter((m) => m.tipo === 'SALIDA');
    const movimientosVisibles = filtroMovimientos === 'ENTRADAS'
        ? entradas
        : filtroMovimientos === 'SALIDAS'
            ? salidas
            : movimientos;

    const formatearHora = (fecha) => {
        if (!fecha) return '—';
        try {
            return new Date(fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '—';
        }
    };

    const describirOperaciones = (ventasCant, visitasCant) => {
        const partes = [];
        if (ventasCant > 0) partes.push(`${ventasCant} venta${ventasCant === 1 ? '' : 's'}`);
        if (visitasCant > 0) partes.push(`${visitasCant} visita${visitasCant === 1 ? '' : 's'}`);
        return partes.length > 0 ? partes.join(' · ') : '0';
    };

    return (
        <Drawer
            opened={opened}
            onClose={onClose}
            position="right"
            size={680}
            zIndex={1000000}
            title={
                <Group gap="sm">
                    <ThemeIcon size={36} radius="md" variant="light" color="gray">
                        <IconReportAnalytics size={20} stroke={1.8} />
                    </ThemeIcon>
                    <div>
                        <Title order={4} fw={700} c="#1E293B">Detalle de Ventas y Movimientos</Title>
                        <Text size="xs" c="dimmed">Ingresos por método de pago y movimientos de la apertura</Text>
                    </div>
                </Group>
            }
            styles={{
                header: {
                    borderBottom: '1px solid #E2E8F0',
                    paddingBottom: 14,
                    marginBottom: 0,
                },
                body: {
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '18px 20px',
                    minHeight: 'calc(100vh - 80px)',
                },
            }}
        >
            <div style={{ flex: 1, paddingBottom: 16 }}>
                <Stack gap="lg">
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                        <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={600} tt="uppercase">Ingresos totales</Text>
                            <Text fw={800} size="xl" c="#1E293B" mt={4}>
                                ${totalIngresosDia.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed" mt={2}>
                                {transacciones} venta{transacciones === 1 ? '' : 's'} · {cantidadVisitas} visita{cantidadVisitas === 1 ? '' : 's'}
                            </Text>
                        </Paper>

                        <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={600} tt="uppercase">Cobros digitales</Text>
                            <Text fw={800} size="xl" c="blue.7" mt={4}>
                                ${totalCobrosDigitales.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed" mt={2}>
                                Tarjeta · Transf. · MP
                            </Text>
                        </Paper>

                        <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={600} tt="uppercase">Flujo en efectivo</Text>
                            <Text fw={800} size="xl" c={flujoEfectivo >= 0 ? 'teal.8' : 'red.7'} mt={4}>
                                {flujoEfectivo >= 0 ? '+' : '-'}${Math.abs(flujoEfectivo).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed" mt={2}>
                                +${totalEntradasEfectivo.toFixed(2)} / -${totalSalidasEfectivo.toFixed(2)}
                            </Text>
                        </Paper>
                    </SimpleGrid>

                    {totalVentasCanceladas > 0 && (
                        <Alert color="red" variant="light" radius="md" py="xs">
                            <Group justify="space-between" wrap="wrap" gap="xs">
                                <Text size="xs" fw={600}>
                                    {cantidadVentasCanceladas} venta{cantidadVentasCanceladas === 1 ? '' : 's'} cancelada{cantidadVentasCanceladas === 1 ? '' : 's'} (no sumadas a ingresos)
                                </Text>
                                <Text size="xs" fw={700}>-${totalVentasCanceladas.toFixed(2)}</Text>
                            </Group>
                        </Alert>
                    )}

                    <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                        <Group justify="space-between" mb="sm">
                            <Text size="xs" fw={700} c="dimmed" tt="uppercase">Desglose por método de pago</Text>
                            <Text size="xs" fw={700} c="#1E293B">${totalIngresosDia.toFixed(2)}</Text>
                        </Group>

                        {canales.length > 0 ? (
                            <Table withTableBorder style={{ fontSize: 13 }}>
                                <Table.Thead>
                                    <Table.Tr style={{ backgroundColor: '#F8FAFC' }}>
                                        <Table.Th>Método</Table.Th>
                                        <Table.Th>Operaciones</Table.Th>
                                        <Table.Th style={{ textAlign: 'right' }}>Total</Table.Th>
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {canales.map((c) => (
                                        <Table.Tr key={c.nombre}>
                                            <Table.Td fw={600}>{c.nombre}</Table.Td>
                                            <Table.Td c="dimmed">{describirOperaciones(c.ventasCant, c.visitasCant)}</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                                ${c.total.toFixed(2)}
                                            </Table.Td>
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        ) : (
                            <Text size="sm" c="dimmed" ta="center" py="sm">
                                Sin ventas ni visitas registradas en esta apertura.
                            </Text>
                        )}
                    </Paper>

                    <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                        <Group justify="space-between" align="center" mb="sm" wrap="wrap" gap="xs">
                            <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                                Movimientos ({movimientosVisibles.length})
                            </Text>
                            <SegmentedControl
                                size="xs"
                                value={filtroMovimientos}
                                onChange={setFiltroMovimientos}
                                data={[
                                    { value: 'TODOS', label: `Todos (${movimientos.length})` },
                                    { value: 'ENTRADAS', label: `Entradas (${entradas.length})` },
                                    { value: 'SALIDAS', label: `Salidas (${salidas.length})` },
                                ]}
                            />
                        </Group>

                        {movimientosVisibles.length > 0 ? (
                            <Table withTableBorder striped style={{ fontSize: 12.5 }}>
                                <Table.Thead>
                                    <Table.Tr style={{ backgroundColor: '#F8FAFC' }}>
                                        <Table.Th style={{ width: 68 }}>Hora</Table.Th>
                                        <Table.Th>Concepto</Table.Th>
                                        <Table.Th style={{ width: 115 }}>Método</Table.Th>
                                        <Table.Th style={{ textAlign: 'right', width: 105 }}>Monto</Table.Th>
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {movimientosVisibles.map((m) => {
                                        const esEnt = m.tipo === 'ENTRADA';
                                        const metodoPago = obtenerEtiquetaMetodoPagoMovimiento(m);
                                        return (
                                            <Table.Tr key={m.id}>
                                                <Table.Td c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                                                    {formatearHora(m.createdAt)}
                                                </Table.Td>
                                                <Table.Td>{m.concepto}</Table.Td>
                                                <Table.Td>
                                                    <Badge color="gray" size="xs" variant="light">
                                                        {metodoPago}
                                                    </Badge>
                                                </Table.Td>
                                                <Table.Td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    <Text fw={700} size="xs" c={esEnt ? 'teal.8' : 'red.7'}>
                                                        {esEnt ? '+' : '-'}${Number(m.monto ?? 0).toFixed(2)}
                                                    </Text>
                                                </Table.Td>
                                            </Table.Tr>
                                        );
                                    })}
                                </Table.Tbody>
                            </Table>
                        ) : (
                            <Text size="sm" c="dimmed" ta="center" py="sm">
                                Sin movimientos para este filtro.
                            </Text>
                        )}
                    </Paper>
                </Stack>
            </div>

            <Group
                justify="flex-start"
                pt="md"
                style={{
                    borderTop: '1px solid #E2E8F0',
                    backgroundColor: 'var(--ag-color-surface, #ffffff)',
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 10,
                }}
            >
                <Button
                    variant="default"
                    radius="md"
                    leftSection={<IconArrowLeft size={16} />}
                    onClick={onClose}
                >
                    Volver al corte
                </Button>
            </Group>
        </Drawer>
    );
}

/* ─── Formulario de Arqueo (Drawer de Creación con Cards) ──────────────────── */
function CorteForm({ form, errors, onChange, fieldOptions }) {
    const [modalVentasAbierto, setModalVentasAbierto] = useState(false);
    const [resumenApertura, setResumenApertura] = useState(null);
    const onChangeRef = useRef(onChange);

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    // Cargar datos de la apertura cuando cambia
    useEffect(() => {
        if (!form.aperturaCajaId) {
            setResumenApertura(null);
            return;
        }

        api.movimientoCaja
            .obtenerResumenApertura(form.aperturaCajaId)
            .then((r) => {
                if (r.responseFlag === 0) setResumenApertura(r.data);
            })
            .catch(() => setResumenApertura(null));
    }, [form.aperturaCajaId]);

    // Desglose de inicio del turno
    const desgloseInicio = useMemo(() => {
        if (resumenApertura?.apertura?.desgloseInicio) {
            try {
                const parsed = typeof resumenApertura.apertura.desgloseInicio === 'string'
                    ? JSON.parse(resumenApertura.apertura.desgloseInicio)
                    : resumenApertura.apertura.desgloseInicio;
                if (parsed && typeof parsed === 'object') return parsed;
            } catch {
                // Continuar con fallback
            }
        }
        const monto = resumenApertura
            ? Number(resumenApertura.montoInicial ?? resumenApertura.apertura?.montoInicial ?? 0)
            : 0;
        return desglosarMonto(monto);
    }, [resumenApertura]);

    useEffect(() => {
        if (desgloseInicio) {
            onChangeRef.current('desgloseInicio', desgloseInicio);
        }
    }, [desgloseInicio]);

    const fondoInicial = resumenApertura
        ? Number(resumenApertura.montoInicial ?? resumenApertura.apertura?.montoInicial ?? 0)
        : 0;
    const totalEntradasEfectivo = resumenApertura
        ? Number(resumenApertura.totalEntradasEfectivo ?? resumenApertura.totalVentasEfectivo ?? 0)
        : 0;
    const totalSalidasEfectivo = resumenApertura
        ? Number(resumenApertura.totalSalidasEfectivo ?? 0)
        : 0;

    const totalVentasEfectivo = resumenApertura ? Number(resumenApertura.totalVentasEfectivo ?? 0) : 0;
    const totalVentasTarjeta = resumenApertura ? Number(resumenApertura.totalVentasTarjeta ?? 0) : 0;
    const totalVentasTransferencia = resumenApertura ? Number(resumenApertura.totalVentasTransferencia ?? 0) : 0;
    const totalVentasMercadoPago = resumenApertura ? Number(resumenApertura.totalVentasMercadoPago ?? 0) : 0;
    const totalVisitas = resumenApertura ? Number(resumenApertura.totalVisitas ?? 0) : 0;
    const cantidadVisitas = resumenApertura ? Number(resumenApertura.cantidadVisitas ?? 0) : 0;
    const totalIngresosDia = resumenApertura
        ? Number(
            resumenApertura.totalIngresosDia
            ?? (totalVentasEfectivo + totalVentasTarjeta + totalVentasTransferencia + totalVentasMercadoPago + totalVisitas)
        )
        : 0;

    const efectivoEsperado = resumenApertura?.saldoDisponible !== undefined
        ? Number(resumenApertura.saldoDisponible)
        : fondoInicial + totalEntradasEfectivo - totalSalidasEfectivo;
    const tieneMontoContado = form.efectivoContado !== '' && form.efectivoContado !== null && form.efectivoContado !== undefined;
    const efectivoContado = tieneMontoContado ? Number(form.efectivoContado) : 0;
    const diferencia = efectivoContado - efectivoEsperado;

    return (
        <Stack gap="md">
            <DrawerDetalleVentas
                opened={modalVentasAbierto}
                onClose={() => setModalVentasAbierto(false)}
                resumenApertura={resumenApertura}
            />

            {resumenApertura?.movimientosPendientes > 0 && (
                <Alert
                    color="red"
                    variant="light"
                    radius="md"
                    icon={<IconAlertCircle size={18} />}
                    title="Movimientos pendientes de validación"
                >
                    Hay <b>{resumenApertura.movimientosPendientes} movimiento(s)</b> en estado pendiente. Valídalos antes de cerrar el corte.
                </Alert>
            )}

            {/* ── Bloque 1: Caja y responsable ── */}
            <SectionCard
                icon={<IconFileText size={20} stroke={1.8} />}
                title="Caja y responsable"
            >
                <Stack gap="sm">
                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                        <NativeSelect
                            label="Caja abierta"
                            withAsterisk
                            value={form.aperturaCajaId ?? ''}
                            error={errors.aperturaCajaId}
                            size="md"
                            radius="md"
                            leftSection={<IconCalendar size={16} stroke={1.5} />}
                            data={[{ value: '', label: 'Selecciona una caja abierta' }, ...(fieldOptions.aperturaCajaId ?? [])]}
                            onChange={(e) => onChange('aperturaCajaId', e.currentTarget.value)}
                        />
                        <NativeSelect
                            label="Empleado que realiza el corte"
                            withAsterisk
                            value={form.empleadoId ?? ''}
                            error={errors.empleadoId}
                            size="md"
                            radius="md"
                            leftSection={<IconUser size={16} stroke={1.5} />}
                            data={[{ value: '', label: 'Selecciona un empleado' }, ...(fieldOptions.empleadoId ?? [])]}
                            onChange={(e) => onChange('empleadoId', e.currentTarget.value)}
                        />
                    </SimpleGrid>

                    <Group justify="flex-start">
                        <Button
                            variant="light"
                            color="orange"
                            size="xs"
                            radius="md"
                            leftSection={<IconReportAnalytics size={15} />}
                            onClick={() => setModalVentasAbierto(true)}
                            disabled={!form.aperturaCajaId}
                        >
                            Ver detalle de ventas
                        </Button>
                    </Group>
                </Stack>
            </SectionCard>

            {/* ── Bloque 2: Ventas y cobros del día ── */}
            {form.aperturaCajaId && (
                <SectionCard
                    icon={<IconReportAnalytics size={20} stroke={1.8} />}
                    title="Ventas y cobros del día"
                    rightAmount={`$${totalIngresosDia.toFixed(2)}`}
                    rightAmountColor="#1E293B"
                >
                    <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }}>
                        <Stack gap={8}>
                            <Group justify="space-between">
                                <Text size="sm" c="dimmed">Efectivo</Text>
                                <Text size="sm" fw={600}>${totalVentasEfectivo.toFixed(2)}</Text>
                            </Group>
                            <Group justify="space-between">
                                <Text size="sm" c="dimmed">Tarjeta</Text>
                                <Text size="sm" fw={600}>${totalVentasTarjeta.toFixed(2)}</Text>
                            </Group>
                            <Group justify="space-between">
                                <Text size="sm" c="dimmed">Transferencia</Text>
                                <Text size="sm" fw={600}>${totalVentasTransferencia.toFixed(2)}</Text>
                            </Group>
                            <Group justify="space-between">
                                <Text size="sm" c="dimmed">Mercado Pago</Text>
                                <Text size="sm" fw={600}>${totalVentasMercadoPago.toFixed(2)}</Text>
                            </Group>
                            {(totalVisitas > 0 || cantidadVisitas > 0) && (
                                <Group justify="space-between">
                                    <Text size="sm" c="dimmed">Visitas ({cantidadVisitas})</Text>
                                    <Text size="sm" fw={600}>${totalVisitas.toFixed(2)}</Text>
                                </Group>
                            )}
                            <Divider my={2} />
                            <Group justify="space-between">
                                <Text size="sm" fw={700} c="#1E293B">Total vendido del día</Text>
                                <Text size="md" fw={800} c="#FF6A00">${totalIngresosDia.toFixed(2)}</Text>
                            </Group>
                        </Stack>
                    </Paper>
                </SectionCard>
            )}

            {/* ── Bloque 3: Arqueo de efectivo en cajón ── */}
            <SectionCard
                icon={<IconCash size={20} stroke={1.8} />}
                title="Arqueo de efectivo en cajón"
            >
                <Stack gap="sm">
                    <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }}>
                        <Stack gap={6}>
                            <Group justify="space-between">
                                <Text size="xs" c="dimmed">Fondo inicial</Text>
                                <Text fw={600} size="xs">${fondoInicial.toFixed(2)}</Text>
                            </Group>
                            <Group justify="space-between">
                                <Text size="xs" c="dimmed">(+) Entradas en efectivo</Text>
                                <Text fw={600} size="xs" c="green">+${totalEntradasEfectivo.toFixed(2)}</Text>
                            </Group>
                            <Group justify="space-between">
                                <Text size="xs" c="dimmed">(-) Salidas en efectivo</Text>
                                <Text fw={600} size="xs" c="red">-${totalSalidasEfectivo.toFixed(2)}</Text>
                            </Group>
                            <Divider my={2} />
                            <Group justify="space-between">
                                <Text fw={700} size="sm">Efectivo esperado en caja</Text>
                                <Text fw={800} size="sm">${efectivoEsperado.toFixed(2)}</Text>
                            </Group>
                        </Stack>
                    </Paper>

                    <NumberInput
                        label="Efectivo físico contado en caja"
                        description="Escribe directamente el total de dinero en efectivo contado al cerrar"
                        placeholder="0.00"
                        withAsterisk
                        prefix="$"
                        decimalScale={2}
                        thousandSeparator=","
                        min={0}
                        max={200000}
                        size="md"
                        radius="md"
                        hideControls
                        value={form.efectivoContado ?? ''}
                        error={errors.efectivoContado}
                        onChange={(val) => {
                            const limpio = val === '' || val === null || val === undefined ? '' : Math.max(0, Number(val));
                            onChange('efectivoContado', limpio);
                            onChange('desgloseFin', null);
                        }}
                    />

                    {tieneMontoContado && (
                        <Group justify="space-between" align="center" px={2}>
                            <Text size="sm" fw={600} c="#475569">Resultado del arqueo</Text>
                            <Badge
                                size="lg"
                                radius="sm"
                                variant="light"
                                color={Math.abs(diferencia) < 0.01 ? 'green' : (diferencia > 0 ? 'teal' : 'red')}
                            >
                                {Math.abs(diferencia) < 0.01
                                    ? 'Caja cuadrada ($0.00)'
                                    : (diferencia > 0 ? `Sobrante +$${diferencia.toFixed(2)}` : `Faltante -$${Math.abs(diferencia).toFixed(2)}`)}
                            </Badge>
                        </Group>
                    )}

                    {tieneMontoContado && Math.abs(diferencia) >= 0.01 && (
                        <Alert
                            icon={<IconAlertCircle size={16} />}
                            color={diferencia < 0 ? 'red' : 'yellow'}
                            variant="light"
                            p="xs"
                            radius="md"
                        >
                            <Text size="xs" fw={600}>
                                {diferencia < 0
                                    ? `Faltante de $${Math.abs(diferencia).toFixed(2)}. Justifica el motivo en observaciones.`
                                    : `Sobrante de $${diferencia.toFixed(2)}. Justifica el motivo en observaciones.`}
                            </Text>
                        </Alert>
                    )}
                </Stack>
            </SectionCard>

            {/* Observaciones */}
            <Textarea
                label="Observaciones del corte"
                placeholder="Notas o justificación de diferencias (obligatorio si hay faltante o sobrante)"
                value={form.observaciones ?? ''}
                error={errors.observaciones}
                maxLength={500}
                description="Máximo 500 caracteres"
                size="md"
                radius="md"
                minRows={2}
                onChange={(e) => onChange('observaciones', e.currentTarget.value)}
            />

            {Object.keys(errors).length > 0 && Object.values(errors).some(Boolean) && (
                <Alert
                    icon={<IconAlertCircle size={18} />}
                    title="Campos que requieren atención"
                    color="red"
                    variant="light"
                    radius="md"
                >
                    <Stack gap={2}>
                        {Object.entries(errors)
                            .filter(([, msg]) => Boolean(msg))
                            .map(([key, msg]) => (
                                <Text size="xs" key={key} fw={600} c="red">
                                    • {msg}
                                </Text>
                            ))}
                    </Stack>
                </Alert>
            )}
        </Stack>
    );
}

/* ─── Drawer de Detalle y Auditoría del Corte de Caja ──────────────────────── */
function DrawerDetalleCorte({ corte, opened, onClose, onValidar, onDescargarPdf }) {
    const [detalleCorte, setDetalleCorte] = useState(null);
    const [movimientos, setMovimientos] = useState([]);
    const [cargando, setCargando] = useState(false);

    const aperturaId = corte?.aperturaCajaId ?? corte?.aperturaCaja?.id;

    useEffect(() => {
        if (!corte?.id || !opened) {
            setDetalleCorte(null);
            return;
        }
        api.corteCaja
            .obtenerPorId(corte.id)
            .then((r) => {
                if (r.responseFlag === 0 && r.data) {
                    setDetalleCorte(r.data);
                }
            })
            .catch(() => setDetalleCorte(null));
    }, [corte?.id, opened]);

    useEffect(() => {
        if (!aperturaId || !opened) return;
        setCargando(true);
        api.movimientoCaja
            .obtenerPorApertura(aperturaId)
            .then((r) => {
                if (r.responseFlag === 0) setMovimientos(r.data ?? []);
            })
            .catch(() => setMovimientos([]))
            .finally(() => setCargando(false));
    }, [aperturaId, opened]);

    if (!corte) return null;

    const corteActual = detalleCorte || corte;
    const montoInicial = Number(corteActual.aperturaCaja?.montoInicial ?? 0);
    const totalEntradasEfectivo = Number(
        corteActual.totalEntradasEfectivo ?? corteActual.totalVentasEfectivo ?? 0
    );
    const totalSalidasEfectivo = Number(corteActual.totalSalidasEfectivo ?? 0);

    const esCorteSinDatosVentas = corteActual.totalVentas === null || corteActual.totalVentas === undefined;

    const totalVentasEfectivo = Number(corteActual.totalVentasEfectivo ?? 0);
    const totalVentasTarjeta = Number(corteActual.totalVentasTarjeta ?? 0);
    const totalVentasTransferencia = Number(corteActual.totalVentasTransferencia ?? 0);
    const totalVentasMercadoPago = Number(corteActual.totalVentasMercadoPago ?? 0);
    const totalVisitas = Number(corteActual.totalVisitas ?? 0);
    const cantidadVisitas = Number(corteActual.cantidadVisitas ?? 0);
    const totalVentasCanceladas = Number(corteActual.totalVentasCanceladas ?? 0);
    const totalCobradoDia = Number(
        corteActual.totalIngresosDia
        ?? (totalVentasEfectivo + totalVentasTarjeta + totalVentasTransferencia + totalVentasMercadoPago + totalVisitas)
    );

    const efectivoContado = Number(corteActual.efectivoContado ?? 0);
    const efectivoEsperado = corteActual.efectivoEsperado !== null && corteActual.efectivoEsperado !== undefined
        ? Number(corteActual.efectivoEsperado)
        : efectivoContado - Number(corteActual.diferencia ?? 0);
    const diferencia = Number(corteActual.diferencia ?? (efectivoContado - efectivoEsperado));
    const esValidado = corteActual.estado === 'VALIDADO';

    const movimientosLimpios = movimientos.filter((m) => {
        const est = String(m?.venta?.estado ?? '').trim().toLowerCase();
        return !['cancelada', 'cancelado'].includes(est);
    });
    const totalEntradasMovs = movimientosLimpios.filter((m) => m.tipo === 'ENTRADA').reduce((acc, m) => acc + Number(m.monto || 0), 0);
    const totalSalidasMovs = movimientosLimpios.filter((m) => m.tipo === 'SALIDA').reduce((acc, m) => acc + Number(m.monto || 0), 0);

    return (
        <Drawer
            opened={opened}
            onClose={onClose}
            position="right"
            size={680}
            zIndex={999999}
            title={
                <Group gap="sm">
                    <ThemeIcon size={36} radius="md" variant="light" color="orange">
                        <IconReportAnalytics size={20} stroke={1.8} />
                    </ThemeIcon>
                    <div>
                        <Title order={4} fw={700} c="#1E293B">Corte de Caja #{corteActual.id}</Title>
                        <Text size="xs" c="dimmed">
                            {corteActual.aperturaCaja?.caja?.nombre ?? 'Caja'} · {corteActual.empleado ? `${corteActual.empleado.nombre} ${corteActual.empleado.apellidoPaterno}` : '—'}
                        </Text>
                    </div>
                </Group>
            }
            styles={{
                header: { borderBottom: '1px solid #E2E8F0', paddingBottom: 14, marginBottom: 0 },
                body: { display: 'flex', flexDirection: 'column', padding: '16px 20px', minHeight: 'calc(100vh - 80px)' },
            }}
        >
            <div style={{ flex: 1, paddingBottom: 16 }}>
                <Group justify="space-between" mb="md" wrap="wrap" gap="xs">
                    <Text size="xs" c="dimmed">
                        Fecha de cierre: <b>{corteActual.fechaCorte ? new Date(corteActual.fechaCorte).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</b>
                    </Text>
                    <Badge color={esValidado ? 'green' : 'yellow'} variant="light" size="sm" radius="sm">
                        {esValidado ? 'Validado' : 'Pendiente de validar'}
                    </Badge>
                </Group>

                <Tabs defaultValue="resumen" color="orange">
                    <Tabs.List mb="md">
                        <Tabs.Tab value="resumen">Resumen</Tabs.Tab>
                        <Tabs.Tab value="movimientos">Movimientos ({movimientosLimpios.length})</Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="resumen">
                        <Stack gap="md">
                            {/* Bloque 1: Arqueo de efectivo */}
                            <Paper p="md" radius="md" withBorder>
                                <Text fw={700} size="sm" c="#1E293B" mb="xs">Arqueo de efectivo en cajón</Text>
                                <Table withRowBorders verticalSpacing="xs">
                                    <Table.Tbody>
                                        <Table.Tr>
                                            <Table.Td c="dimmed">Fondo inicial</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${montoInicial.toFixed(2)}</Table.Td>
                                        </Table.Tr>
                                        <Table.Tr>
                                            <Table.Td c="dimmed">(+) Entradas en efectivo</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 600, color: '#2B8A3E' }}>+${totalEntradasEfectivo.toFixed(2)}</Table.Td>
                                        </Table.Tr>
                                        <Table.Tr>
                                            <Table.Td c="dimmed">(-) Salidas en efectivo</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 600, color: '#C92A2A' }}>-${totalSalidasEfectivo.toFixed(2)}</Table.Td>
                                        </Table.Tr>
                                        <Table.Tr>
                                            <Table.Td fw={700}>Efectivo esperado en caja</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 700 }}>${efectivoEsperado.toFixed(2)}</Table.Td>
                                        </Table.Tr>
                                        <Table.Tr>
                                            <Table.Td fw={700}>Efectivo físico contado</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 800, color: '#EA580C' }}>${efectivoContado.toFixed(2)}</Table.Td>
                                        </Table.Tr>
                                        <Table.Tr>
                                            <Table.Td fw={700}>Diferencia</Table.Td>
                                            <Table.Td style={{ textAlign: 'right', fontWeight: 800, color: Math.abs(diferencia) < 0.01 ? '#2B8A3E' : (diferencia > 0 ? '#2B8A3E' : '#C92A2A') }}>
                                                {Math.abs(diferencia) < 0.01
                                                    ? '$0.00 (Cuadrada)'
                                                    : `${diferencia > 0 ? '+' : '-'}$${Math.abs(diferencia).toFixed(2)} (${diferencia > 0 ? 'Sobrante' : 'Faltante'})`}
                                            </Table.Td>
                                        </Table.Tr>
                                    </Table.Tbody>
                                </Table>
                            </Paper>

                            {/* Bloque 2: Ventas y cobros por método */}
                            <Paper p="md" radius="md" withBorder>
                                <Group justify="space-between" mb="xs">
                                    <Text fw={700} size="sm" c="#1E293B">Ventas por método de pago</Text>
                                    {!esCorteSinDatosVentas && (
                                        <Text fw={800} size="sm" c="#FF6A00">Total: ${totalCobradoDia.toFixed(2)}</Text>
                                    )}
                                </Group>

                                {esCorteSinDatosVentas ? (
                                    <Text size="xs" c="dimmed">Métricas detalladas no disponibles para este corte histórico.</Text>
                                ) : (
                                    <Table withRowBorders verticalSpacing="xs">
                                        <Table.Tbody>
                                            <Table.Tr>
                                                <Table.Td c="dimmed">Efectivo</Table.Td>
                                                <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${totalVentasEfectivo.toFixed(2)}</Table.Td>
                                            </Table.Tr>
                                            <Table.Tr>
                                                <Table.Td c="dimmed">Tarjeta</Table.Td>
                                                <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${totalVentasTarjeta.toFixed(2)}</Table.Td>
                                            </Table.Tr>
                                            <Table.Tr>
                                                <Table.Td c="dimmed">Transferencia</Table.Td>
                                                <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${totalVentasTransferencia.toFixed(2)}</Table.Td>
                                            </Table.Tr>
                                            <Table.Tr>
                                                <Table.Td c="dimmed">Mercado Pago</Table.Td>
                                                <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${totalVentasMercadoPago.toFixed(2)}</Table.Td>
                                            </Table.Tr>
                                            {(totalVisitas > 0 || cantidadVisitas > 0) && (
                                                <Table.Tr>
                                                    <Table.Td c="dimmed">Visitas registradas ({cantidadVisitas})</Table.Td>
                                                    <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>${totalVisitas.toFixed(2)}</Table.Td>
                                                </Table.Tr>
                                            )}
                                            <Table.Tr>
                                                <Table.Td fw={700}>Total cobrado</Table.Td>
                                                <Table.Td style={{ textAlign: 'right', fontWeight: 800, color: '#1E293B' }}>${totalCobradoDia.toFixed(2)}</Table.Td>
                                            </Table.Tr>
                                        </Table.Tbody>
                                    </Table>
                                )}

                                {totalVentasCanceladas > 0 && (
                                    <Text size="xs" c="dimmed" mt="xs">
                                        Ventas canceladas excluidas del total: ${totalVentasCanceladas.toFixed(2)}
                                    </Text>
                                )}
                            </Paper>

                            {corteActual.observaciones && (
                                <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#F8FAFC' }}>
                                    <Text size="xs" c="dimmed" fw={600} mb={2}>Observaciones</Text>
                                    <Text size="sm">{corteActual.observaciones}</Text>
                                </Paper>
                            )}
                        </Stack>
                    </Tabs.Panel>

                    <Tabs.Panel value="movimientos">
                        <Stack gap="sm">
                            <Group justify="space-between" px={2}>
                                <Text size="xs" c="green.8" fw={700}>Entradas: +${totalEntradasMovs.toFixed(2)}</Text>
                                <Text size="xs" c="red.8" fw={700}>Salidas: -${totalSalidasMovs.toFixed(2)}</Text>
                            </Group>

                            <Table striped highlightOnHover withTableBorder style={{ fontSize: 12 }}>
                                <Table.Thead>
                                    <Table.Tr>
                                        <Table.Th>#</Table.Th>
                                        <Table.Th>Tipo</Table.Th>
                                        <Table.Th>Concepto</Table.Th>
                                        <Table.Th>Método</Table.Th>
                                        <Table.Th>Hora</Table.Th>
                                        <Table.Th style={{ textAlign: 'right' }}>Monto</Table.Th>
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {movimientosLimpios.length > 0 ? (
                                        movimientosLimpios.map((m, idx) => (
                                            <Table.Tr key={m.id}>
                                                <Table.Td>{idx + 1}</Table.Td>
                                                <Table.Td>
                                                    <Badge color={m.tipo === 'ENTRADA' ? 'green' : 'red'} size="xs" variant="light">
                                                        {m.tipo}
                                                    </Badge>
                                                </Table.Td>
                                                <Table.Td>
                                                    <Text size="xs">{m.concepto}</Text>
                                                </Table.Td>
                                                <Table.Td>
                                                    <Text size="xs" c="dimmed">{obtenerEtiquetaMetodoPagoMovimiento(m)}</Text>
                                                </Table.Td>
                                                <Table.Td>
                                                    {(m.createdAt || m.created_at) ? new Date(m.createdAt || m.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '—'}
                                                </Table.Td>
                                                <Table.Td style={{ textAlign: 'right' }}>
                                                    <Text size="xs" c={m.tipo === 'ENTRADA' ? 'green' : 'red'} fw={700}>
                                                        {m.tipo === 'ENTRADA' ? '+' : '-'}${Number(m.monto).toFixed(2)}
                                                    </Text>
                                                </Table.Td>
                                            </Table.Tr>
                                        ))
                                    ) : (
                                        <Table.Tr>
                                            <Table.Td colSpan={6} style={{ textAlign: 'center', color: '#868e96' }}>
                                                {cargando ? 'Cargando movimientos…' : 'No se registraron movimientos.'}
                                            </Table.Td>
                                        </Table.Tr>
                                    )}
                                </Table.Tbody>
                            </Table>
                        </Stack>
                    </Tabs.Panel>
                </Tabs>
            </div>

            {/* Footer sticky del Drawer */}
            <Group
                justify="space-between"
                pt="md"
                style={{
                    borderTop: '1px solid #E2E8F0',
                    backgroundColor: 'var(--ag-color-surface, #ffffff)',
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 10,
                }}
            >
                <Button
                    variant="default"
                    radius="md"
                    leftSection={<IconArrowLeft size={16} />}
                    onClick={onClose}
                >
                    Volver
                </Button>
                <Group gap="xs">
                    {!esValidado && (
                        <Button
                            color="green"
                            radius="md"
                            leftSection={<IconShieldCheck size={16} />}
                            onClick={() => {
                                onValidar(corteActual);
                                onClose();
                            }}
                        >
                            Validar corte
                        </Button>
                    )}
                    <Button
                        color="orange"
                        radius="md"
                        disabled={!esValidado}
                        leftSection={<IconFileDownload size={16} />}
                        onClick={() => onDescargarPdf(corteActual, false)}
                    >
                        Descargar PDF
                    </Button>
                </Group>
            </Group>
        </Drawer>
    );
}

/* ─── Componente Principal ──────────────────────────────────────────────────── */
export function CorteCaja() {
    const [corteSeleccionado, setCorteSeleccionado] = useState(null);
    const [drawerDetalleAbierto, setDrawerDetalleAbierto] = useState(false);
    const reloadTablaRef = useRef(null);

    const mapRecordToForm = useMemo(() => (record) => ({
        aperturaCajaId: record.aperturaCaja?.id
            ? String(record.aperturaCaja.id)
            : String(record.aperturaCajaId ?? ''),
        empleadoId: record.empleado?.id
            ? String(record.empleado.id)
            : String(record.empleadoId ?? ''),
        efectivoContado: record.efectivoContado ?? 0,
        observaciones:   record.observaciones   ?? '',
        desgloseInicio:  record.desgloseInicio  ?? null,
        desgloseFin:     record.desgloseFin     ?? null,
    }), []);

    const mapFormToPayload = (form) => ({
        aperturaCajaId:  Number(form.aperturaCajaId),
        empleadoId:      Number(form.empleadoId),
        efectivoContado: Number(form.efectivoContado),
        desgloseInicio:  form.desgloseInicio ?? null,
        desgloseFin:     form.desgloseFin    ?? null,
        observaciones:   form.observaciones  || null,
    });

    const mapRecordToRow = (record) => {
        const diferencia = Number(record.diferencia ?? 0);
        const esValidado = record.estado === 'VALIDADO';
        const esCorteSinDatosVentas = record.totalVentas === null || record.totalVentas === undefined;

        return {
            id:              record.id,
            numero: (
                <Badge variant="light" color="gray" size="sm" radius="sm">
                    #{record.id}
                </Badge>
            ),
            apertura:        record.aperturaCaja?.caja?.nombre ?? '—',
            empleado:        record.empleado
                ? `${record.empleado.nombre} ${record.empleado.apellidoPaterno}`
                : '—',
            fechaCorte:      record.fechaCorte
                ? new Date(record.fechaCorte).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
                : '—',
            fondoInicial:    `$${Number(record.aperturaCaja?.montoInicial ?? 0).toFixed(2)}`,
            entradas:        `+$${Number(record.totalEntradas ?? 0).toFixed(2)}`,
            salidas:         `-$${Number(record.totalSalidas ?? 0).toFixed(2)}`,
            ventas:          esCorteSinDatosVentas ? (
                <Badge variant="subtle" color="gray" size="sm">No disponible</Badge>
            ) : (
                <Text fw={600} size="xs" c="#FF6A00">
                    ${Number(record.totalVentas).toFixed(2)}
                </Text>
            ),
            efectivoContado: `$${Number(record.efectivoContado ?? 0).toFixed(2)}`,
            diferencia: (
                <Text fw={700} c={diferencia >= 0 ? 'green' : 'red'}>
                    {diferencia >= 0 ? '+' : ''}${diferencia.toFixed(2)}
                </Text>
            ),
            estado: (
                <Badge color={esValidado ? 'green' : 'yellow'} variant="light">
                    {record.estado ?? 'PENDIENTE'}
                </Badge>
            ),
        };
    };

    const handleDescargarPdf = async (corte, esReimpresion = false) => {
        if (!corte) return;
        let corteEnriquecido = corte;
        if (corte?.id && corte?.totalEntradasEfectivo === undefined) {
            try {
                const rDetalle = await api.corteCaja.obtenerPorId(corte.id);
                if (rDetalle.responseFlag === 0 && rDetalle.data) {
                    corteEnriquecido = rDetalle.data;
                }
            } catch {
                corteEnriquecido = corte;
            }
        }
        let movs = [];
        let resumenApertura = null;
        const aperturaId = corteEnriquecido?.aperturaCajaId ?? corteEnriquecido?.aperturaCaja?.id;
        if (aperturaId) {
            try {
                const r = await api.movimientoCaja.obtenerPorApertura(aperturaId);
                if (r.responseFlag === 0) movs = r.data ?? [];
            } catch {
                movs = [];
            }
            try {
                const rRes = await api.movimientoCaja.obtenerResumenApertura(aperturaId);
                if (rRes.responseFlag === 0) resumenApertura = rRes.data;
            } catch {
                resumenApertura = null;
            }
        }

        let desglose = null;
        try {
            if (corteEnriquecido?.desgloseFin) {
                desglose = typeof corteEnriquecido.desgloseFin === 'string'
                    ? JSON.parse(corteEnriquecido.desgloseFin)
                    : corteEnriquecido.desgloseFin;
            }
        } catch {
            desglose = null;
        }

        let configuraciones = [];
        try {
            const resConfig = await api.configuracionSistema.obtenerTodos();
            if (resConfig.responseFlag === 0) configuraciones = resConfig.data ?? [];
        } catch {
            configuraciones = [];
        }

        generarPdfCorte(corteEnriquecido, movs, desglose, configuraciones, {
            esReimpresion,
            totales: resumenApertura?.totales,
        });
    };

    const handleValidar = async (corte, helpers = {}) => {
        const reload = helpers?.reload;
        if (!corte?.id) return;
        try {
            const res = await api.corteCaja.validar(corte.id);
            if (res.responseFlag === 0) {
                notifications.show({
                    title: 'Corte Validado',
                    message: `El corte #${corte.id} ha sido validado y auditado correctamente.`,
                    color: 'green',
                    icon: <IconShieldCheck size={18} />,
                });
                if (typeof reload === 'function') {
                    reload();
                }
            } else {
                throw new Error(res.message);
            }
        } catch (e) {
            notifications.show({
                title: 'Error al validar',
                message: e.message || 'No se pudo validar el corte de caja.',
                color: 'red',
            });
        }
    };

    const validateForm = async (form) => {
        const errors = {};
        if (!form.aperturaCajaId) errors.aperturaCajaId = 'Selecciona una caja abierta';
        if (!form.empleadoId) errors.empleadoId = 'Selecciona un empleado';
        if (form.efectivoContado === '' || form.efectivoContado === undefined || form.efectivoContado === null) {
            errors.efectivoContado = 'Ingresa el efectivo físico contado en caja';
        } else if (Number(form.efectivoContado) < 0) {
            errors.efectivoContado = 'El efectivo contado debe ser mayor o igual a 0';
        }
        if (Number(form.efectivoContado) > 200000) {
            errors.efectivoContado = 'El efectivo contado físico no puede exceder el límite de $200,000.00';
        }

        // Validación de movimientos pendientes y balance contable
        if (form.aperturaCajaId) {
            try {
                const res = await api.movimientoCaja.obtenerResumenApertura(form.aperturaCajaId);
                if (res.responseFlag === 0 && res.data) {
                    const data = res.data;
                    const movPendientes = Number(data.movimientosPendientes ?? 0);
                    if (movPendientes > 0) {
                        errors.aperturaCajaId = `No se puede realizar el corte: existen ${movPendientes} movimiento(s) pendientes de validar.`;
                    }

                    const fondo = Number(data.montoInicial ?? data.apertura?.montoInicial ?? 0);
                    const entradas = Number(data.totalEntradasEfectivo ?? data.totalVentasEfectivo ?? 0);
                    const salidas = Number(data.totalSalidasEfectivo ?? 0);
                    const esperado = data.saldoDisponible !== undefined
                        ? Number(data.saldoDisponible)
                        : fondo + entradas - salidas;
                    const contado = Number(form.efectivoContado || 0);
                    const diff = contado - esperado;

                    // Justificación obligatoria si hay diferencia
                    if (Math.abs(diff) >= 0.01) {
                        if (!form.observaciones || !form.observaciones.trim()) {
                            errors.observaciones = `Existe una diferencia de ${diff < 0 ? 'faltante' : 'sobrante'} ($${Math.abs(diff).toFixed(2)}). Debe ingresar obligatoriamente una justificación detallada en las observaciones.`;
                        }
                    }
                }
            } catch {
                // Validación respaldada en backend
            }
        }

        if (form.observaciones?.trim().length > 500) {
            errors.observaciones = 'Las observaciones no pueden exceder 500 caracteres';
        }

        return errors;
    };

    return (
        <div className={classes.corteCajaWrapper}>
            <DrawerDetalleCorte
                corte={corteSeleccionado}
                opened={drawerDetalleAbierto}
                onClose={() => setDrawerDetalleAbierto(false)}
                onValidar={(corte) => handleValidar(corte, { reload: () => reloadTablaRef.current?.() })}
                onDescargarPdf={handleDescargarPdf}
            />

            <CrudCatalogo
                titulo="Corte de Caja"
                singular="Corte"
                icon={IconCalculator}
                headerVariant="unified"
                tableHeaderVariant="neutral"
                formMode="drawer"
                drawerSize={740}
                servicio={api.corteCaja}
                columnas={COLUMNAS}
                campos={CAMPOS}
                valoresIniciales={INICIAL}
                mapRecordToForm={mapRecordToForm}
                mapFormToPayload={mapFormToPayload}
                mapRecordToRow={mapRecordToRow}
                renderForm={(props) => <CorteForm {...props} />}
                validateForm={validateForm}
                pageSizeOptions={[5, 10, 15, 20]}
                initialSortBy="numero"
                initialSortDirection="desc"
                permitirEditar={false}
                permitirEliminar={false}
                renderAccionesFila={(fila, recordOriginal, helpers = {}) => {
                    const reload = helpers?.reload;
                    if (typeof reload === 'function') {
                        reloadTablaRef.current = reload;
                    }
                    const corte = recordOriginal ?? fila?._recordOriginal ?? fila;
                    const esValidado = corte?.estado === 'VALIDADO';

                    return (
                        <Group gap={6} wrap="nowrap">
                            {/* 1. Ver Detalle y Auditoría en Drawer */}
                            <Tooltip label="Ver detalle y auditoría" withArrow openDelay={200}>
                                <ActionIcon
                                    variant="light"
                                    color="blue"
                                    size="lg"
                                    onClick={() => {
                                        setCorteSeleccionado(corte);
                                        setDrawerDetalleAbierto(true);
                                    }}
                                >
                                    <IconEye size={18} stroke={1.8} />
                                </ActionIcon>
                            </Tooltip>

                            {/* 2. Validar Corte */}
                            <Tooltip
                                label={esValidado ? 'Corte ya validado' : 'Validar corte de caja'}
                                withArrow
                                openDelay={200}
                            >
                                <span style={{ display: 'inline-block' }}>
                                    <ActionIcon
                                        variant={esValidado ? 'subtle' : 'light'}
                                        color={esValidado ? 'gray' : 'green'}
                                        size="lg"
                                        disabled={esValidado}
                                        onClick={() => handleValidar(corte, { reload })}
                                    >
                                        {esValidado ? <IconCheck size={18} stroke={2} /> : <IconShieldCheck size={18} stroke={1.8} />}
                                    </ActionIcon>
                                </span>
                            </Tooltip>

                            {/* 3. Descargar PDF con menú de Original vs Copia */}
                            <Menu
                                shadow="md"
                                width={240}
                                position="bottom-end"
                                radius="md"
                                withArrow
                                withinPortal
                                disabled={!esValidado}
                            >
                                <Menu.Target>
                                    <Tooltip
                                        label={!esValidado ? 'Debe validar el corte para descargar el comprobante en PDF' : 'Descargar comprobante en PDF'}
                                        withArrow
                                        openDelay={200}
                                    >
                                        <ActionIcon
                                            variant="light"
                                            color={esValidado ? 'orange' : 'gray'}
                                            size="lg"
                                            disabled={!esValidado}
                                        >
                                            <IconFileDownload size={18} stroke={1.8} />
                                        </ActionIcon>
                                    </Tooltip>
                                </Menu.Target>
                                <Menu.Dropdown>
                                    <Menu.Label>Formato de Comprobante</Menu.Label>
                                    <Menu.Item
                                        leftSection={<IconFileCheck size={16} stroke={1.8} color="#FF6A00" />}
                                        onClick={() => handleDescargarPdf(corte, false)}
                                    >
                                        Original (Sin marca de agua)
                                    </Menu.Item>
                                    <Menu.Item
                                        leftSection={<IconCopy size={16} stroke={1.8} color="#868e96" />}
                                        onClick={() => handleDescargarPdf(corte, true)}
                                    >
                                        Copia / Reimpresión
                                    </Menu.Item>
                                </Menu.Dropdown>
                            </Menu>
                        </Group>
                    );
                }}
            />
        </div>
    );
}

export default CorteCaja;
