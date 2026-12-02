/**
 * Issue: [CAJA-04] Frontend: Pantalla e interfaz operativa de Movimientos de Caja #89
 * Parent: Control Operativo de Caja, Auditoria Contable y Reporte de Corte en PDF #85
 *
 * Módulo rediseñado con Drawer moderno de creación y detalle según especificación visual.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    ActionIcon,
    Alert,
    Badge,
    Button,
    Divider,
    Drawer,
    Grid,
    Group,
    NativeSelect,
    NumberInput,
    Paper,
    SimpleGrid,
    Stack,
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
    IconCash,
    IconCheck,
    IconEye,
    IconInfoCircle,
    IconShieldCheck,
    IconUser,
    IconWallet,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { api } from '../../scripts/services/api.js';
import { CrudCatalogo } from '../../components/CrudCatalogo/CrudCatalogo.jsx';
import { EncabezadoTabla } from '../../components/TablaRegistros/TablaRegistros.jsx';
import { formatearFechaHora } from '../../scripts/cajaUtils.js';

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

/* ─── Catálogo oficial de tipos de concepto por movimiento ────────────────── */
const CATALOGO_CONCEPTOS = {
    ENTRADA: [
        'Ingreso manual de efectivo',
        'Dotación de cambio / morralla inicial',
        'Cobro de servicio extraordinario',
        'Reembolso / Devolución a caja',
        'Aporte extraordinario del encargado',
        'Otro concepto de ingreso',
    ],
    SALIDA: [
        'Retiro de seguridad',
        'Pago a proveedores',
        'Compra de insumos de limpieza y mantenimiento',
        'Pago de servicios básicos (agua, luz, internet)',
        'Gasto menor / Caja chica',
        'Anticipo de sueldo / Viáticos',
        'Otro concepto de retiro',
    ],
};

/* ─── Campos (para validación y payload) ─────────────────────────────────── */
const CAMPOS = [
    {
        key: 'aperturaCajaId',
        label: 'Apertura de Caja',
        required: true,
        loadOptions: async () => {
            try {
                const r = await api.aperturaCaja.obtenerAbiertas();
                return (r?.data ?? [])
                    .map((a) => ({
                        value: String(a.id),
                        label: `#${a.id} — ${a.caja?.nombre ?? 'Caja'} — Fondo: $${Number(a.montoInicial).toFixed(2)}`,
                    }));
            } catch (err) {
                console.error('Error cargando aperturas:', err);
                return [];
            }
        },
    },
    {
        key: 'empleadoId',
        label: 'Empleado',
        required: true,
        loadOptions: async () => {
            try {
                const r = await api.empleado.obtenerTodos();
                return (r?.data ?? []).map((e) => ({ value: String(e.id), label: `${e.nombre} ${e.apellidoPaterno}` }));
            } catch (err) {
                console.error('Error cargando empleados:', err);
                return [];
            }
        },
    },
    {
        key: 'tipo',
        label: 'Tipo',
        required: true,
        options: [
            { value: 'ENTRADA', label: 'Entrada' },
            { value: 'SALIDA', label: 'Salida' },
        ],
    },
    { key: 'monto',         label: 'Monto',            required: true, type: 'number', min: 0.01, max: 50000 },
    { key: 'concepto',      label: 'Concepto',         required: true, maxLength: 255 },
    { key: 'observaciones', label: 'Observaciones',    maxLength: 500 },
];

/* ─── Columnas de la tabla ───────────────────────────────────────────────── */
const COLUMNAS = [
    { key: 'numero',    label: '#',         sortable: true, filterable: true },
    { key: 'apertura',  label: 'Apertura',  sortable: true, filterable: true },
    { key: 'empleado',  label: 'Empleado',  sortable: true, filterable: true },
    { key: 'tipo',      label: 'Tipo',      sortable: true, filterable: true },
    { key: 'monto',     label: 'Monto',     sortable: true, filterable: true },
    { key: 'concepto',  label: 'Concepto',  sortable: true, filterable: true },
    { key: 'estado',    label: 'Estado',    sortable: true, filterable: true },
];

const INICIAL = {
    aperturaCajaId: '',
    empleadoId: '',
    tipo: 'ENTRADA',
    monto: '',
    concepto: '',
    observaciones: '',
};

/* ─── Formulario de Registro (Drawer con SectionCards) ───────────────────── */
function MovimientoForm({ form, errors, onChange, fieldOptions }) {
    const [resumen, setResumen] = useState(null);

    useEffect(() => {
        if (!form.aperturaCajaId) {
            setResumen(null);
            return;
        }

        let isMounted = true;
        api.movimientoCaja
            .obtenerResumenApertura(form.aperturaCajaId)
            .then((res) => {
                if (isMounted && res.responseFlag === 0) {
                    setResumen(res.data);
                }
            })
            .catch(() => {
                if (isMounted) setResumen(null);
            });

        return () => {
            isMounted = false;
        };
    }, [form.aperturaCajaId]);

    const saldoDisponible = resumen ? Number(resumen.saldoDisponible ?? 0) : null;
    const esSalida = form.tipo === 'SALIDA';
    const montoUsuario = Number(form.monto || 0);
    const superaSaldo = esSalida && saldoDisponible !== null && montoUsuario > saldoDisponible;

    const opcionesConceptos = (CATALOGO_CONCEPTOS[form.tipo] || CATALOGO_CONCEPTOS.ENTRADA).map((c) => ({
        value: c,
        label: c,
    }));

    return (
        <Stack gap="md">
            <SectionCard
                icon={<IconArrowsExchange size={22} stroke={1.8} />}
                title="Detalle del movimiento"
            >
                <Stack gap="sm">
                    {resumen && (
                        <Paper
                            p="sm"
                            radius="md"
                            withBorder
                            style={{
                                backgroundColor: superaSaldo ? '#fff5f5' : '#f8f9fa',
                                borderColor: superaSaldo ? '#fa5252' : '#dee2e6',
                            }}
                        >
                            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                                <Group gap="xs">
                                    <ThemeIcon color={superaSaldo ? 'red' : 'blue'} variant="light" radius="md">
                                        <IconWallet size={18} />
                                    </ThemeIcon>
                                    <div>
                                        <Text size="xs" c="dimmed">Efectivo disponible actual en caja</Text>
                                        <Text fw={700} size="md" c={superaSaldo ? 'red' : 'dark'}>
                                            ${saldoDisponible.toFixed(2)}
                                        </Text>
                                    </div>
                                </Group>
                                <Group gap="xs">
                                    <Badge variant="outline" color="gray" size="sm">Fondo: ${Number(resumen.montoInicial ?? 0).toFixed(2)}</Badge>
                                    <Badge variant="outline" color="green" size="sm">Entradas ef.: +${Number(resumen.totalEntradasEfectivo ?? resumen.totalEntradas ?? 0).toFixed(2)}</Badge>
                                    <Badge variant="outline" color="red" size="sm">Salidas ef.: -${Number(resumen.totalSalidasEfectivo ?? resumen.totalSalidas ?? 0).toFixed(2)}</Badge>
                                </Group>
                            </Group>
                        </Paper>
                    )}

                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" verticalSpacing="xs">
                        <NativeSelect
                            label="Apertura de Caja"
                            withAsterisk
                            value={form.aperturaCajaId ?? ''}
                            error={errors.aperturaCajaId}
                            size="md"
                            radius="md"
                            leftSection={<IconCash size={16} stroke={1.5} />}
                            data={[{ value: '', label: 'Selecciona una apertura' }, ...(fieldOptions.aperturaCajaId ?? [])]}
                            onChange={(e) => onChange('aperturaCajaId', e.currentTarget.value)}
                        />

                        <NativeSelect
                            label="Empleado"
                            withAsterisk
                            value={form.empleadoId ?? ''}
                            error={errors.empleadoId}
                            size="md"
                            radius="md"
                            leftSection={<IconUser size={16} stroke={1.5} />}
                            data={[{ value: '', label: 'Selecciona un empleado' }, ...(fieldOptions.empleadoId ?? [])]}
                            onChange={(e) => onChange('empleadoId', e.currentTarget.value)}
                        />

                        <NativeSelect
                            label="Tipo de Movimiento"
                            withAsterisk
                            value={form.tipo ?? 'ENTRADA'}
                            error={errors.tipo}
                            size="md"
                            radius="md"
                            leftSection={<IconArrowsExchange size={16} stroke={1.5} />}
                            data={[
                                { value: 'ENTRADA', label: 'Entrada (Ingreso manual)' },
                                { value: 'SALIDA',  label: 'Salida (Retiro / Gasto menor)' },
                            ]}
                            onChange={(e) => {
                                const nuevoTipo = e.currentTarget.value;
                                onChange('tipo', nuevoTipo);
                                onChange('concepto', '');
                            }}
                        />

                        <NumberInput
                            label="Monto"
                            withAsterisk
                            prefix="$"
                            min={0.01}
                            max={50000}
                            decimalScale={2}
                            clampBehavior="strict"
                            placeholder="Ej. 500.00 (Máx. $50,000.00)"
                            description="Monto total en efectivo del movimiento"
                            value={form.monto ?? ''}
                            error={
                                superaSaldo
                                    ? `Supera el efectivo disponible ($${saldoDisponible.toFixed(2)})`
                                    : errors.monto
                            }
                            size="md"
                            radius="md"
                            leftSection={<IconCash size={16} stroke={1.5} />}
                            onChange={(v) => onChange('monto', v)}
                        />

                        {superaSaldo && (
                            <Alert
                                icon={<IconAlertCircle size={16} />}
                                title="Operación no permitida"
                                color="red"
                                radius="md"
                                style={{ gridColumn: '1 / -1' }}
                            >
                                No puedes retirar más efectivo del disponible en caja. El saldo actual es de <b>${saldoDisponible.toFixed(2)}</b>.
                            </Alert>
                        )}

                        <NativeSelect
                            label="Concepto"
                            withAsterisk
                            value={form.concepto ?? ''}
                            error={errors.concepto}
                            size="md"
                            radius="md"
                            leftSection={<IconInfoCircle size={16} stroke={1.5} />}
                            style={{ gridColumn: '1 / -1' }}
                            data={[
                                { value: '', label: 'Selecciona un concepto' },
                                ...opcionesConceptos,
                                ...(form.concepto && !opcionesConceptos.some((o) => o.value === form.concepto)
                                    ? [{ value: form.concepto, label: form.concepto }]
                                    : []),
                            ]}
                            onChange={(e) => onChange('concepto', e.currentTarget.value)}
                        />

                        <Textarea
                            label="Observaciones"
                            placeholder="Observaciones adicionales del movimiento"
                            value={form.observaciones ?? ''}
                            error={errors.observaciones}
                            maxLength={500}
                            description="Máximo 500 caracteres"
                            size="md"
                            radius="md"
                            minRows={2}
                            style={{ gridColumn: '1 / -1' }}
                            onChange={(e) => onChange('observaciones', e.currentTarget.value)}
                        />
                    </SimpleGrid>
                </Stack>
            </SectionCard>

            <Alert
                icon={<IconInfoCircle size={18} />}
                color="blue"
                variant="light"
                radius="md"
            >
                <Text size="xs">
                    <b>Nota de control contable:</b> Una vez registrado el movimiento no se podrá editar ni eliminar. En caso de error, registra un nuevo movimiento de ajuste especificando el motivo en observaciones.
                </Text>
            </Alert>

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

const ETIQUETAS_ORIGEN = {
    COBRO_VENTA: 'Cobro de venta',
    VISITA: 'Cobro de visita',
    DEVOLUCION: 'Devolución',
    MANUAL: 'Movimiento manual',
};

function formatearMetodoPagoMovimiento(movimiento) {
    if (!movimiento) return '—';
    const nombreVenta = movimiento.venta?.metodoPago?.nombre;
    if (nombreVenta) return nombreVenta;
    const nombreDev = movimiento.devolucion?.metodoPago?.nombre;
    if (nombreDev) return nombreDev;
    const metodoVisita = String(movimiento.visita?.metodoPago || '').trim().toUpperCase();
    if (metodoVisita === 'EFECTIVO') return 'Efectivo';
    if (metodoVisita === 'TARJETA') return 'Tarjeta';
    if (metodoVisita === 'TRANSFERENCIA') return 'Transferencia';
    const proveedor = String(movimiento.transaccionPago?.proveedor || '').trim().toUpperCase();
    if (proveedor === 'EFECTIVO') return 'Efectivo';
    if (proveedor === 'TERMINAL_MANUAL' || proveedor === 'TARJETA') return 'Tarjeta';
    if (proveedor === 'TRANSFERENCIA') return 'Transferencia';
    if (proveedor === 'MERCADO_PAGO') return 'Mercado Pago';
    if (movimiento.afectaEfectivo === false) return 'Cobro digital';
    return 'Efectivo';
}

function limpiarObservacionesMovimiento(observaciones) {
    if (!observaciones) return '';
    return String(observaciones)
        .split('|')
        .map((parte) => parte.trim())
        .filter((parte) => parte && !/^m[ée]todo\s*:\s*(efectivo|tarjeta|transferencia|mercado\s*pago)$/i.test(parte))
        .join(' · ')
        .trim();
}

/* ─── Drawer para Detalle de Movimiento de Caja ───────────────────────────── */
function DrawerDetalleMovimiento({ movimiento, opened, onClose, onValidar }) {
    const montoTotal = Number(movimiento?.monto ?? 0);
    const esEntrada = movimiento?.tipo === 'ENTRADA';
    const esValidado = movimiento?.estado === 'VALIDADO';
    const esPendiente = movimiento?.estado === 'PENDIENTE';
    const cajaAbierta = movimiento?.aperturaCaja?.estado === 'ABIERTA';
    const puedeValidar = esPendiente && cajaAbierta;

    if (!movimiento) return null;

    const origenEtiqueta = ETIQUETAS_ORIGEN[movimiento.origen] ?? movimiento.origen ?? 'Movimiento manual';
    const metodoPagoEtiqueta = formatearMetodoPagoMovimiento(movimiento);
    const empleadoNombre = movimiento.empleado
        ? `${movimiento.empleado.nombre} ${movimiento.empleado.apellidoPaterno || ''}`.trim()
        : '—';
    const aperturaTexto = movimiento.aperturaCaja
        ? `${movimiento.aperturaCaja.caja?.nombre ?? 'Caja'} · Apertura #${movimiento.aperturaCaja.id}`
        : '—';

    let referenciaTexto = null;
    if (movimiento.venta) {
        referenciaTexto = `Venta folio #${movimiento.venta.folioVentaId ?? movimiento.venta.id}`;
    } else if (movimiento.devolucionId != null) {
        referenciaTexto = `Devolución #${movimiento.devolucionId}`;
    }

    const voucherTexto = movimiento.transaccionPago?.folioVoucher || null;
    const observacionesLimpias = limpiarObservacionesMovimiento(movimiento.observaciones);
    const montoFormateado = `${esEntrada ? '+' : '-'}$${montoTotal.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

    const filasDetalle = [
        { label: 'Fecha y hora', value: formatearFechaHora(movimiento.createdAt) },
        { label: 'Caja', value: aperturaTexto },
        { label: 'Registrado por', value: empleadoNombre },
        { label: 'Origen', value: origenEtiqueta },
        { label: 'Método de pago', value: metodoPagoEtiqueta },
        ...(referenciaTexto ? [{ label: 'Referencia', value: referenciaTexto }] : []),
        ...(voucherTexto ? [{ label: 'Voucher / Folio', value: voucherTexto }] : []),
    ];

    return (
        <Drawer
            opened={opened}
            onClose={onClose}
            position="right"
            size={520}
            zIndex={999999}
            title={
                <Group gap="sm">
                    <ThemeIcon size={36} radius="md" variant="light" color="gray">
                        <IconArrowsExchange size={20} stroke={1.8} />
                    </ThemeIcon>
                    <div>
                        <Title order={4} fw={700} c="#1E293B">Movimiento #{movimiento.id}</Title>
                        <Text size="xs" c="dimmed">{origenEtiqueta}</Text>
                    </div>
                </Group>
            }
            styles={{
                header: { borderBottom: '1px solid #E2E8F0', paddingBottom: 14, marginBottom: 0 },
                body: { display: 'flex', flexDirection: 'column', padding: '18px 20px', minHeight: 'calc(100vh - 80px)' },
            }}
        >
            <div style={{ flex: 1, paddingBottom: 16 }}>

                <Stack gap="md">
                    <Paper
                        p="md"
                        radius="md"
                        withBorder
                        style={{
                            backgroundColor: '#F8FAFC',
                            borderColor: '#E2E8F0',
                        }}
                    >
                        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
                            <Stack gap={6} style={{ minWidth: 0, flex: 1 }}>
                                <Group gap={6}>
                                    <Badge color={esEntrada ? 'green' : 'red'} variant="light" size="sm" radius="sm">
                                        {movimiento.tipo ?? '—'}
                                    </Badge>
                                    <Badge color={esValidado ? 'teal' : 'yellow'} variant="light" size="sm" radius="sm">
                                        {movimiento.estado ?? 'PENDIENTE'}
                                    </Badge>
                                </Group>
                                <Text fw={650} size="md" c="#1E293B" style={{ lineHeight: 1.35 }}>
                                    {movimiento.concepto ?? 'Concepto no especificado'}
                                </Text>
                            </Stack>

                            <Text
                                fw={800}
                                size="xl"
                                c={esEntrada ? 'teal.8' : 'red.7'}
                                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                            >
                                {montoFormateado}
                            </Text>
                        </Group>
                    </Paper>

                {/* Header chips */}
                <Group gap="xs" wrap="wrap" mb="md">
                    <Badge variant="light" color="gray" leftSection={<IconCalendar size={13} />} size="md" radius="sm">
                        Fecha: {formatearFechaHora(movimiento.createdAt)}
                    </Badge>
                    <Badge variant="light" color="gray" leftSection={<IconUser size={13} />} size="md" radius="sm">
                        Empleado: {movimiento.empleado ? `${movimiento.empleado.nombre} ${movimiento.empleado.apellidoPaterno}` : '—'}
                    </Badge>
                    <Badge variant="light" color="gray" leftSection={<IconCash size={13} />} size="md" radius="sm">
                        Apertura: {movimiento.aperturaCaja ? `${movimiento.aperturaCaja.caja?.nombre ?? 'Caja'} — ${formatearFechaHora(movimiento.aperturaCaja.fechaApertura)}` : '—'}
                    </Badge>
                    <Badge color={esEntrada ? 'green' : 'red'} variant="light" size="md" radius="sm">
                        {movimiento.tipo ?? '—'}
                    </Badge>
                    <Badge color={esValidado ? 'green' : esPendiente ? 'yellow' : 'gray'} variant="light" size="md" radius="sm">
                        {movimiento.estado ?? 'PENDIENTE'}
                    </Badge>
                </Group>

                {/* Tabs de navegación */}
                <Tabs defaultValue="resumen" color="orange">
                    <Tabs.List mb="md">
                        <Tabs.Tab value="resumen">Resumen</Tabs.Tab>
                        <Tabs.Tab value="billetes">Billetes y Monedas</Tabs.Tab>
                    </Tabs.List>

                    {/* ─── Tab: Resumen ─── */}
                    <Tabs.Panel value="resumen">
                        <Stack gap="md">
                            {/* Card 1: Monto y Concepto */}
                            <SectionCard
                                icon={<IconArrowsExchange size={22} stroke={1.8} />}
                                iconBg={esEntrada ? '#EBFBEE' : '#FFF5F5'}
                                iconColor={esEntrada ? '#2B8A3E' : '#E03131'}
                                title={movimiento.concepto ?? 'Concepto no especificado'}
                                subtitle={`Movimiento de ${esEntrada ? 'ingreso' : 'egreso'} registrado`}
                                rightAmount={`${esEntrada ? '+' : '-'}$${montoTotal.toFixed(2)}`}
                                rightAmountColor={esEntrada ? '#2B8A3E' : '#E03131'}
                                collapsible={false}
                            />

                            {/* Card 2: Conteo de efectivo registrado */}
                            <SectionCard
                                icon={<IconCash size={22} stroke={1.8} />}
                                iconBg="#FFF4EC"
                                iconColor="#FF6A00"
                                title={`Conteo de efectivo (${esEntrada ? 'ingreso' : 'egreso'})`}
                                subtitle="Desglose físico registrado en este movimiento"
                                rightAmount={`$${montoTotal.toFixed(2)}`}
                                rightAmountColor="#FF6A00"
                                collapsible={true}
                                defaultOpen={true}
                            >
                                <Table withTableBorder withColumnBorders style={{ fontSize: 13 }}>
                                    <Table.Thead>
                                        <Table.Tr style={{ backgroundColor: '#F8FAFC' }}>
                                            <Table.Th>Denominación</Table.Th>
                                            <Table.Th style={{ textAlign: 'center', width: 100 }}>Cantidad</Table.Th>
                                            <Table.Th style={{ textAlign: 'right', width: 120 }}>Subtotal</Table.Th>
                                        </Table.Tr>
                                    </Table.Thead>
                                    <Table.Tbody>
                                        {DENOMINACIONES.map((d) => {
                                            const cant = Number(desgloseFinal[d.valor] ?? 0);
                                            if (cant === 0) return null;
                                            return (
                                                <Table.Tr key={d.valor}>
                                                    <Table.Td fw={600}>{d.label}</Table.Td>
                                                    <Table.Td style={{ textAlign: 'center' }}>{cant}</Table.Td>
                                                    <Table.Td style={{ textAlign: 'right', fontWeight: 600 }}>
                                                        ${(d.valor * cant).toFixed(2)}
                                                    </Table.Td>
                                                </Table.Tr>
                                            );
                                        })}
                                    </Table.Tbody>
                                </Table>
                            </SectionCard>

                            {/* Card 3: Resumen de Composición */}
                            <SectionCard
                                icon={<IconCoins size={22} stroke={1.8} />}
                                iconBg="#E7F5FF"
                                iconColor="#1C7ED6"
                                title="Resumen del Movimiento"
                                subtitle="Composición del efectivo y piezas físicas"
                                collapsible={true}
                                defaultOpen={true}
                            >
                                <Stack gap="xs">
                                    <Group justify="space-between">
                                        <Text size="xs" c="dimmed">Total en Billetes:</Text>
                                        <Text fw={700} size="xs">${totalBilletes.toFixed(2)}</Text>
                                    </Group>
                                    <Divider my={2} />
                                    <Group justify="space-between">
                                        <Text size="xs" c="dimmed">Total en Monedas:</Text>
                                        <Text fw={700} size="xs">${totalMonedas.toFixed(2)}</Text>
                                    </Group>
                                    <Divider my={2} />
                                    <Group justify="space-between">
                                        <Text size="xs" c="dimmed">Piezas físicas totales:</Text>
                                        <Text fw={700} size="xs">{totalPiezas} piezas</Text>
                                    </Group>
                                </Stack>
                            </SectionCard>

                            {/* Observaciones registradas */}
                            {movimiento.observaciones && (
                                <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#F8FAFC' }}>
                                    <Text size="xs" c="dimmed" fw={600} mb={2}>Observaciones registradas:</Text>
                                    <Text size="sm">{movimiento.observaciones}</Text>
                                </Paper>
                            )}

                            {/* Alerta de Auditoría */}
                            <Alert
                                icon={<IconInfoCircle size={18} />}
                                color="blue"
                                variant="light"
                                radius="md"
                            >
                                <Text size="xs">
                                    Por control de auditoría contable, los movimientos registrados no se pueden editar ni eliminar. <b>En caso de haberse equivocado, debes abrir otro movimiento</b> y corregir ese movimiento en ese nuevo registro especificando el motivo en las observaciones.
                                
                                </Text>
                            </Alert>
                        </Stack>
                    </Tabs.Panel>
                </Tabs>
                    <Paper p="md" radius="md" withBorder style={{ borderColor: '#E2E8F0' }}>
                        <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">
                            Detalles de la operación
                        </Text>
                        <Stack gap={10}>
                            {filasDetalle.map((fila, idx) => (
                                <div key={fila.label}>
                                    {idx > 0 && <Divider mb={10} color="#F1F5F9" />}
                                    <Group justify="space-between" align="flex-start" gap="md" wrap="nowrap">
                                        <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
                                            {fila.label}
                                        </Text>
                                        <Text size="sm" fw={600} c="#1E293B" ta="right">
                                            {fila.value}
                                        </Text>
                                    </Group>
                                </div>
                            ))}
                        </Stack>
                    </Paper>

                    {observacionesLimpias && (
                        <Paper p="md" radius="md" withBorder style={{ backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={4}>
                                Observaciones
                            </Text>
                            <Text size="sm" c="#1E293B">{observacionesLimpias}</Text>
                        </Paper>
                    )}

                    <Alert
                        icon={<IconInfoCircle size={16} />}
                        color="gray"
                        variant="light"
                        radius="md"
                    >
                        <Text size="xs" c="dimmed">
                            Por auditoría contable, los movimientos registrados no se editan ni eliminan. Para corregir un error, registra un movimiento de ajuste.
                        </Text>
                    </Alert>
                </Stack>
            </div>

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

                {puedeValidar && (
                    <Button
                        color="green"
                        radius="md"
                        leftSection={<IconShieldCheck size={18} />}
                        onClick={() => {
                            onValidar?.(movimiento);
                            onClose();
                        }}
                    >
                        Validar Movimiento
                    </Button>
                )}
            </Group>
        </Drawer>
    );
}

/* ─── Componente principal ───────────────────────────────────────────────── */
export function MovimientosCaja() {
    const [searchParams, setSearchParams] = useSearchParams();
    const aperturaParam = searchParams.get('aperturaId');

    const [movimientoDetalle, setMovimientoDetalle] = useState(null);
    const recargarTablaRef = useRef(null);

    const [aperturasAbiertas, setAperturasAbiertas] = useState([]);
    const [aperturaSeleccionadaId, setAperturaSeleccionadaId] = useState(aperturaParam || '');
    const [resumenApertura, setResumenApertura] = useState(null);

    // Cargar sesiones de caja abiertas
    const cargarAperturas = async () => {
        try {
            const resp = await api.aperturaCaja.obtenerTodos();
            const abiertas = (resp?.data || []).filter((a) => a.estado === 'ABIERTA');
            setAperturasAbiertas(abiertas);

            setAperturaSeleccionadaId((prev) => {
                if (prev) return prev;
                if (aperturaParam) return aperturaParam;
                if (abiertas.length > 0) return String(abiertas[0].id);
                return 'TODAS';
            });
        } catch (err) {
            console.error('Error cargando aperturas:', err);
        }
    };

    useEffect(() => {
        cargarAperturas();
    }, []);

    // Sincronizar si cambia el parámetro de búsqueda en URL
    useEffect(() => {
        if (aperturaParam && aperturaParam !== aperturaSeleccionadaId) {
            setAperturaSeleccionadaId(aperturaParam);
        }
    }, [aperturaParam]);

    // Cargar resumen financiero y de arqueo del turno seleccionado
    const cargarResumen = async (idApertura) => {
        if (!idApertura || idApertura === 'TODAS') {
            setResumenApertura(null);
            return;
        }
        try {
            const resp = await api.movimientoCaja.obtenerResumenApertura(idApertura);
            if (resp.responseFlag === 0) {
                setResumenApertura(resp.data);
            }
        } catch (err) {
            console.error('Error cargando resumen de apertura:', err);
            setResumenApertura(null);
        }
    };

    useEffect(() => {
        cargarResumen(aperturaSeleccionadaId);
    }, [aperturaSeleccionadaId]);

    const handleCambiarApertura = (nuevoId) => {
        setAperturaSeleccionadaId(nuevoId);
        if (nuevoId === 'TODAS') {
            const params = new URLSearchParams(searchParams);
            params.delete('aperturaId');
            setSearchParams(params, { replace: true });
        } else {
            setSearchParams({ aperturaId: nuevoId }, { replace: true });
        }
    };

    const aperturaActiva = useMemo(() => {
        if (aperturaSeleccionadaId === 'TODAS') return null;
        return aperturasAbiertas.find((a) => String(a.id) === String(aperturaSeleccionadaId)) || null;
    }, [aperturasAbiertas, aperturaSeleccionadaId]);

    const filterRecords = useMemo(() => {
        if (aperturaSeleccionadaId === 'TODAS' || !aperturaSeleccionadaId) {
            return (records) => records;
        }
        return (records) => records.filter((r) => {
            const idApertura = r.aperturaCajaId ?? r.aperturaCaja?.id;
            return String(idApertura) === String(aperturaSeleccionadaId);
        });
    }, [aperturaSeleccionadaId]);

    const mapRecordToForm = useMemo(() => (record) => {
        const obsLimpia = record.observaciones ? String(record.observaciones).trim() : '';

        return {
            aperturaCajaId: record.aperturaCaja?.id
                ? String(record.aperturaCaja.id)
                : String(record.aperturaCajaId ?? ''),
            empleadoId: record.empleado?.id
                ? String(record.empleado.id)
                : String(record.empleadoId ?? ''),
            tipo:          record.tipo          ?? 'ENTRADA',
            monto:         record.monto         ?? '',
            concepto:      record.concepto      ?? '',
            observaciones: obsLimpia,
        };
    }, []);

    const mapFormToPayload = (form) => {
        const obsFinal = form.observaciones ? String(form.observaciones).trim() : '';

        return {
            aperturaCajaId: Number(form.aperturaCajaId),
            empleadoId:     Number(form.empleadoId),
            tipo:           form.tipo,
            monto:          Number(form.monto),
            concepto:       form.concepto,
            observaciones:  obsFinal || null,
        };
    };

    const mapRecordToRow = (record) => {
        const apertura = record.aperturaCaja;
        const aperturaLabel = apertura
            ? `${apertura.caja?.nombre ?? 'Caja'} — ${formatearFechaHora(apertura.fechaApertura)}`
            : '—';
        const colorEstado = record.estado === 'VALIDADO'
            ? 'green'
            : record.estado === 'PENDIENTE'
                ? 'yellow'
                : 'gray';

        return {
            id:       record.id,
            numero: (
                <Badge variant="light" color="gray" size="sm" radius="sm">
                    #{record.id}
                </Badge>
            ),
            apertura: aperturaLabel,
            empleado: record.empleado
                ? `${record.empleado.nombre} ${record.empleado.apellidoPaterno}`
                : '—',
            tipo: (
                <Badge color={record.tipo === 'ENTRADA' ? 'green' : 'red'} variant="light">
                    {record.tipo ?? '—'}
                </Badge>
            ),
            monto:    `$${Number(record.monto ?? 0).toFixed(2)}`,
            concepto: (
                <Group gap="xs" wrap="nowrap">
                    <Text size="sm">{record.concepto ?? '—'}</Text>
                    {record.devolucionId != null && (
                        <Badge color="orange" variant="light" size="xs">
                            Devolución #{record.devolucionId}
                        </Badge>
                    )}
                </Group>
            ),
            estado: (
                <Badge color={colorEstado} variant="light">
                    {record.estado ?? 'PENDIENTE'}
                </Badge>
            ),
        };
    };

    const handleValidar = async (movimiento, helpers = {}) => {
        const reload = helpers?.reload || recargarTablaRef.current;
        if (!movimiento?.id) return;
        try {
            const res = await api.movimientoCaja.validar(movimiento.id);
            if (res.responseFlag === 0) {
                notifications.show({
                    title: 'Movimiento Validado',
                    message: `El movimiento #${movimiento.id} ha sido validado correctamente.`,
                    color: 'green',
                    icon: <IconShieldCheck size={18} />,
                });
                reload?.();
                cargarResumen(aperturaSeleccionadaId);
            } else {
                throw new Error(res.message);
            }
        } catch (e) {
            notifications.show({
                title: 'Error al validar',
                message: e.message || 'No se pudo validar el movimiento de caja.',
                color: 'red',
            });
        }
    };

    const validateForm = async (form) => {
        const errors = {};
        if (!form.aperturaCajaId) errors.aperturaCajaId = 'Selecciona una apertura';
        if (!form.empleadoId) errors.empleadoId = 'Selecciona un empleado';
        if (!form.monto || Number(form.monto) <= 0) errors.monto = 'El monto debe ser mayor a 0';
        if (Number(form.monto) > 50000) errors.monto = 'El monto no puede exceder el límite de $50,000.00';
        if (!form.concepto?.trim()) errors.concepto = 'El concepto es requerido';
        if (form.concepto?.trim().length > 255) errors.concepto = 'El concepto no puede exceder 255 caracteres';
        if (form.observaciones?.trim().length > 500) errors.observaciones = 'Las observaciones no pueden exceder 500 caracteres';

        // Validar saldo si es salida
        if (form.tipo === 'SALIDA' && form.aperturaCajaId && Number(form.monto) > 0) {
            try {
                const res = await api.movimientoCaja.obtenerResumenApertura(form.aperturaCajaId);
                if (res.responseFlag === 0) {
                    const saldo = Number(res.data?.saldoDisponible ?? 0);
                    if (Number(form.monto) > saldo) {
                        errors.monto = `Saldo insuficiente en caja ($${saldo.toFixed(2)})`;
                    }
                }
            } catch {
                // Validación final en backend
            }
        }

        return errors;
    };

    const renderTopContent = (
        <Stack gap="md" mb="md">
            {/* Indicador de Caja Activa y Selector de Turno */}
            {aperturasAbiertas.length > 0 ? (
                <Paper
                    p="sm"
                    radius="md"
                    withBorder
                    style={{
                        backgroundColor: '#F8FAFC',
                        borderColor: '#E2E8F0',
                    }}
                >
                    <Group justify="space-between" wrap="wrap" gap="sm">
                        <Group gap="sm">
                            <ThemeIcon size={36} radius="md" color="teal" variant="light">
                                <IconCash size={20} stroke={1.8} />
                            </ThemeIcon>
                            <div>
                                <Group gap="xs" align="center">
                                    <Text fw={700} size="sm" c="#1E293B">
                                        {aperturaActiva
                                            ? `${aperturaActiva?.caja?.nombre || 'Caja'}`
                                            : 'Historial de Movimientos'}
                                    </Text>
                                    {aperturaActiva ? (
                                        <Badge color="green" variant="light" size="sm" radius="sm">
                                            Caja abierta
                                        </Badge>
                                    ) : (
                                        <Badge color="gray" variant="light" size="sm" radius="sm">
                                            Todas las cajas
                                        </Badge>
                                    )}
                                </Group>
                                <Text size="xs" c="dimmed">
                                    {aperturaActiva
                                        ? `Apertura #${aperturaActiva.id} · Cajero: ${aperturaActiva.empleado ? `${aperturaActiva.empleado.nombre} ${aperturaActiva.empleado.apellidoPaterno || ''}`.trim() : 'Asignado'} · Fondo inicial: $${Number(aperturaActiva.montoInicial || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`
                                        : 'Entradas y salidas registradas en todas las cajas'}
                                </Text>
                            </div>
                        </Group>

                        <NativeSelect
                            size="xs"
                            data={[
                                ...aperturasAbiertas.map((a) => ({
                                    value: String(a.id),
                                    label: `${a.caja?.nombre || 'Caja'} (Apertura #${a.id})`,
                                })),
                                { value: 'TODAS', label: 'Todas las cajas' },
                            ]}
                            value={aperturaSeleccionadaId || 'TODAS'}
                            onChange={(e) => handleCambiarApertura(e.currentTarget.value)}
                            style={{ minWidth: 230 }}
                        />
                    </Group>
                </Paper>
            ) : null}

            {aperturaActiva && (
                <Grid gutter="sm">
                    <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
                        <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }}>
                            <Text size="xs" c="teal.9" fw={700} tt="uppercase">
                                Efectivo en caja
                            </Text>
                            <Text size="lg" fw={800} c="teal.9">
                                ${Number(resumenApertura?.saldoDisponible ?? (
                                    Number(aperturaActiva.montoInicial || 0)
                                    + Number(resumenApertura?.totalEntradasEfectivo || 0)
                                    - Number(resumenApertura?.totalSalidasEfectivo || 0)
                                )).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="teal.8">
                                Fondo ${Number(resumenApertura?.montoInicial || aperturaActiva.montoInicial || 0).toFixed(2)} + movimientos ef.
                            </Text>
                        </Paper>
                    </Grid.Col>

                    <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
                        <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#ffffff', borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Entradas en efectivo
                            </Text>
                            <Text size="lg" fw={800} c="teal.7">
                                +${Number(resumenApertura?.totalEntradasEfectivo ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed">
                                Ventas, visitas y entradas ef.
                            </Text>
                        </Paper>
                    </Grid.Col>

                    <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
                        <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#ffffff', borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Salidas en efectivo
                            </Text>
                            <Text size="lg" fw={800} c="red.7">
                                -${Number(resumenApertura?.totalSalidasEfectivo ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed">
                                Gastos y retiros
                            </Text>
                        </Paper>
                    </Grid.Col>

                    <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
                        <Paper p="sm" radius="md" withBorder style={{ backgroundColor: '#ffffff', borderColor: '#E2E8F0' }}>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Cobros digitales
                            </Text>
                            <Text size="lg" fw={800} c="blue.7">
                                ${Number(
                                    resumenApertura?.totalCobrosDigitales
                                    ?? (
                                        Number(resumenApertura?.totalVentasTarjeta ?? 0)
                                        + Number(resumenApertura?.visitasTarjeta ?? 0)
                                        + Number(resumenApertura?.totalVentasTransferencia ?? 0)
                                        + Number(resumenApertura?.visitasTransferencia ?? 0)
                                        + Number(resumenApertura?.totalVentasMercadoPago ?? 0)
                                    )
                                ).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </Text>
                            <Text size="xs" c="dimmed">
                                Tarj. ${(Number(resumenApertura?.totalVentasTarjeta ?? 0) + Number(resumenApertura?.visitasTarjeta ?? 0)).toFixed(2)} · Transf. ${(Number(resumenApertura?.totalVentasTransferencia ?? 0) + Number(resumenApertura?.visitasTransferencia ?? 0)).toFixed(2)} · MP ${Number(resumenApertura?.totalVentasMercadoPago ?? 0).toFixed(2)}
                            </Text>
                        </Paper>
                    </Grid.Col>
                </Grid>
            )}
        </Stack>
    );

    return (
        <>
            <CrudCatalogo
                titulo="Movimientos de Caja"
                singular="Movimiento"
                icon={IconArrowsExchange}
                headerVariant="unified"
                tableHeaderVariant="neutral"
                formMode="drawer"
                drawerSize={740}
                servicio={api.movimientoCaja}
                columnas={COLUMNAS}
                filters={[
                    {
                        key: 'estado',
                        label: 'Estado',
                        type: 'select',
                        options: [
                            { value: 'PENDIENTE', label: 'Pendiente' },
                            { value: 'VALIDADO', label: 'Validado' },
                            { value: 'ANULADO', label: 'Anulado' },
                        ],
                        getValue: (movimiento) => movimiento.estado,
                        normalizeValue: (valor) => String(valor ?? '').toUpperCase(),
                    },
                ]}
                campos={CAMPOS}
                valoresIniciales={useMemo(() => ({
                    ...INICIAL,
                    aperturaCajaId: aperturaActiva ? String(aperturaActiva.id) : '',
                }), [aperturaActiva])}
                filterRecords={filterRecords}
                topContent={renderTopContent}
                mapRecordToForm={mapRecordToForm}
                mapFormToPayload={mapFormToPayload}
                mapRecordToRow={mapRecordToRow}
                renderForm={(props) => <MovimientoForm {...props} />}
                validateForm={validateForm}
                pageSizeOptions={[6, 12, 18, 24]}
                initialSortBy="numero"
                initialSortDirection="desc"
                permitirEditar={false}
                permitirEliminar={false}
                renderAccionesFila={(fila, recordOriginal, helpers = {}) => {
                    const reload = helpers?.reload;
                    if (helpers?.reload) {
                        recargarTablaRef.current = helpers.reload;
                    }
                    const mov = recordOriginal ?? fila?._recordOriginal ?? fila;
                    const esValidado = mov?.estado === 'VALIDADO';
                    const esPendiente = mov?.estado === 'PENDIENTE';
                    const cajaAbierta = mov?.aperturaCaja?.estado === 'ABIERTA';

                    const puedeValidar = esPendiente && cajaAbierta;
                    const tooltipValidar = esValidado
                        ? 'Movimiento ya validado y auditado'
                        : mov?.estado === 'ANULADO'
                            ? 'Movimiento anulado; no se puede validar'
                            : (!cajaAbierta
                            ? 'No se puede validar si la caja no está abierta'
                            : 'Validar movimiento de caja');

                    return (
                        <Group gap={6} wrap="nowrap">
                            {/* 1. Botón Ver Detalle del Movimiento */}
                            <Tooltip label="Ver detalle del movimiento" withArrow openDelay={200}>
                                <ActionIcon
                                    variant="light"
                                    color="blue"
                                    size="lg"
                                    aria-label="Ver detalle del movimiento"
                                    onClick={() => setMovimientoDetalle(mov)}
                                >
                                    <IconEye size={18} stroke={1.8} />
                                </ActionIcon>
                            </Tooltip>

                            {/* 2. Botón Validar Movimiento */}
                            <Tooltip label={tooltipValidar} withArrow openDelay={200}>
                                <span style={{ display: 'inline-block' }}>
                                    <ActionIcon
                                        variant={esValidado ? 'subtle' : 'light'}
                                        color={puedeValidar ? 'green' : 'gray'}
                                        size="lg"
                                        disabled={!puedeValidar}
                                        onClick={() => puedeValidar && handleValidar(mov, { reload })}
                                    >
                                        {esValidado ? <IconCheck size={18} stroke={2} /> : <IconShieldCheck size={18} stroke={1.8} />}
                                    </ActionIcon>
                                </span>
                            </Tooltip>
                        </Group>
                    );
                }}
            />

            <DrawerDetalleMovimiento
                movimiento={movimientoDetalle}
                opened={Boolean(movimientoDetalle)}
                onClose={() => setMovimientoDetalle(null)}
                onValidar={handleValidar}
            />
        </>
    );
}

export default MovimientosCaja;
