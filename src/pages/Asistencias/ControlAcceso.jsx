import { useState, useRef, useEffect, useCallback } from 'react';
import {
    Title,
    Text,
    Paper,
    Group,
    Stack,
    TextInput,
    Button,
    Avatar,
    Badge,
    Tabs,
    Card,
    ThemeIcon,
    SimpleGrid,
    LoadingOverlay,
    ActionIcon,
    Tooltip,
    Divider,
    Textarea,
    Modal,
    Alert,
    Progress
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
    IconIdBadge2,
    IconSearch,
    IconUserPlus,
    IconCircleCheck,
    IconCircleX,
    IconCalendar,
    IconClock,
    IconCheck,
    IconRefresh,
    IconPhone,
    IconMail,
    IconNotes,
    IconShieldCheck,
    IconHistory,
    IconQrcode,
    IconCamera,
    IconBarcode,
    IconAlertTriangle,
    IconVolume,
    IconVolumeOff
} from '@tabler/icons-react';
import { Html5Qrcode } from 'html5-qrcode';
import { useNavigate } from 'react-router-dom';
import { api } from '../../scripts/services/api.js';
import { cambioNombreWeb } from '../../scripts/globales.js';
import { resolverUrlImagen } from '../../scripts/constantes.js';
import { DrawerRegistrarVisita } from './DrawerRegistrarVisita.jsx';
import { HistorialAsistencias } from './HistorialAsistencias.jsx';
import { EncabezadoTabla } from '../../components/TablaRegistros/TablaRegistros.jsx';

/**
 * Emite sonido sintetizado de acceso autorizado o denegado mediante Web Audio API
 */
function reproducirSonidoAcceso(autorizado) {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        const audioCtx = new AudioContextClass();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (autorizado) {
            // Tono agudo de éxito (D5 -> A5)
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
            osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.35);
        } else {
            // Tono grave de denegación (A3 -> F3)
            osc.frequency.setValueAtTime(220, audioCtx.currentTime);
            osc.frequency.setValueAtTime(174.61, audioCtx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.45);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.45);
        }
    } catch {
        // Ignorar si el navegador restringe audio sin interacción previa
    }
}

export function ControlAcceso() {
    cambioNombreWeb('Control de Accesos y Visitas');
    const navigate = useNavigate();

    // Navegación de pestañas y modales
    const [tabActiva, setTabActiva] = useState('recepcion');
    const [drawerVisitaAbierto, setDrawerVisitaAbierto] = useState(false);
    const [modalCamaraAbierto, setModalCamaraAbierto] = useState(false);
    const [refreshHistorialKey, setRefreshHistorialKey] = useState(0);
    const [sonidoHabilitado, setSonidoHabilitado] = useState(true);

    // Entrada de búsqueda / lector rápido
    const [busqueda, setBusqueda] = useState('');
    const [buscando, setBuscando] = useState(false);
    const [resultadosBusqueda, setResultadosBusqueda] = useState([]);
    const [mostrarResultados, setMostrarResultados] = useState(false);

    // Estado del Semáforo Flash en vivo (resultado del último escaneo o validación)
    const [resultadoSemaforo, setResultadoSemaforo] = useState(null);
    // { acceso: boolean, codigo, mensaje, cliente, membresia, diasRestantes, fechaExpiracion, advertencia, tipoAcceso }
    const [temporizadorSemaforo, setTemporizadorSemaforo] = useState(null);

    // Observaciones opcionales para el ingreso inmediato
    const [observacionesIngreso, setObservacionesIngreso] = useState('');

    // Referencias
    const inputBusquedaRef = useRef(null);
    const html5QrCodeRef = useRef(null);
    const procesandoQrRef = useRef(false);

    const enfocarBusqueda = useCallback(() => {
        setTimeout(() => {
            if (inputBusquedaRef.current) {
                inputBusquedaRef.current.focus();
            }
        }, 100);
    }, []);

    useEffect(() => {
        enfocarBusqueda();
    }, [enfocarBusqueda, tabActiva]);

    // Limpieza de temporizadores al desmontar
    useEffect(() => {
        return () => {
            if (temporizadorSemaforo) clearTimeout(temporizadorSemaforo);
        };
    }, [temporizadorSemaforo]);

    const detenerTracksVideo = () => {
        try {
            const container = document.getElementById('qr-reader-container');
            if (!container) return;
            const videos = container.querySelectorAll('video');
            videos.forEach((video) => {
                const stream = video.srcObject;
                if (stream && typeof stream.getTracks === 'function') {
                    stream.getTracks().forEach((track) => track.stop());
                }
                video.srcObject = null;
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
            } catch (e) {
                console.warn('Aviso al detener escáner QR:', e);
            }
            try {
                if (document.getElementById('qr-reader-container')) {
                    await scanner.clear();
                }
            } catch {
                // Ignorar si el modal ya desmontó el contenedor DOM
            }
        }
        detenerTracksVideo();
    };

    const cerrarModalCamara = async () => {
        await detenerCamaraSegura();
        setModalCamaraAbierto(false);
    };

    // Control de la cámara Web para escaneo QR
    useEffect(() => {
        if (!modalCamaraAbierto) {
            procesandoQrRef.current = false;
            return;
        }

        procesandoQrRef.current = false;
        let isMounted = true;
        const startScanner = async () => {
            try {
                // Esperar a que el elemento DOM del modal exista
                await new Promise((r) => setTimeout(r, 300));
                if (!isMounted) return;

                const container = document.getElementById('qr-reader-container');
                if (!container) return;

                const scanner = new Html5Qrcode('qr-reader-container');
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
                        procesarEscaneoRapido(decodedText);
                    },
                    () => {}
                );

                // Si el modal se cerró mientras la cámara terminaba de inicializar, apagarla de inmediato
                if (!isMounted) {
                    await detenerCamaraSegura();
                }
            } catch (err) {
                console.error('Error al inicializar cámara QR:', err);
                notifications.show({
                    title: 'Cámara no disponible',
                    message: 'No se pudo acceder a la cámara web. Puedes usar el lector de código de barras o búsqueda rápida.',
                    color: 'orange'
                });
                cerrarModalCamara();
            }
        };

        startScanner();

        return () => {
            isMounted = false;
            detenerCamaraSegura();
        };
    }, [modalCamaraAbierto]);

    // Autocompletado de búsqueda con debounce para nombres
    useEffect(() => {
        const query = busqueda.trim();
        // Si parece un payload QR de ráfaga o ID exacto (#00001), no buscar en vivo por letras
        if (query.startsWith('APEXGYM|') || query.startsWith('APEXGYM-TICKET|') || query.startsWith('APX-')) {
            setResultadosBusqueda([]);
            setMostrarResultados(false);
            return;
        }

        if (query.length < 2) {
            setResultadosBusqueda([]);
            setMostrarResultados(false);
            return;
        }

        const timer = setTimeout(async () => {
            try {
                setBuscando(true);
                const res = await api.asistencia.buscarClientes(query);
                if (res.responseFlag === 0 && Array.isArray(res.data)) {
                    setResultadosBusqueda(res.data);
                    setMostrarResultados(true);
                }
            } catch (err) {
                console.error('Error buscando clientes:', err);
            } finally {
                setBuscando(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [busqueda]);

    // Activar semáforo visual con auto-ocultamiento programado
    const mostrarSemaforo = (datos) => {
        if (temporizadorSemaforo) clearTimeout(temporizadorSemaforo);
        setResultadoSemaforo(datos);

        if (sonidoHabilitado) {
            reproducirSonidoAcceso(datos.acceso);
        }

        // Si el acceso fue autorizado, limpiar en 5 segundos automáticamente
        // Si fue denegado, dejarlo 7 segundos para que el recepcionista atienda la incidencia
        const duracion = datos.acceso ? 5000 : 7000;
        const timer = setTimeout(() => {
            setResultadoSemaforo(null);
            enfocarBusqueda();
        }, duracion);
        setTemporizadorSemaforo(timer);
    };

    // Procesar código inmediato (Pistola Láser USB, Escáner QR, ID o búsqueda por nombre)
    const procesarEscaneoRapido = async (codigoOTexto) => {
        const valor = (codigoOTexto || busqueda).trim();
        if (!valor) return;

        const esCodigoOId =
            valor.startsWith('APEXGYM|') ||
            /^APX-/i.test(valor) ||
            /^#?\d+$/.test(valor);

        if (!esCodigoOId) {
            if (resultadosBusqueda.length === 1 && mostrarResultados) {
                await seleccionarSocio(resultadosBusqueda[0]);
                return;
            }

            try {
                setBuscando(true);
                const resBusqueda = await api.asistencia.buscarClientes(valor);
                const coincidencias =
                    resBusqueda.responseFlag === 0 && Array.isArray(resBusqueda.data)
                        ? resBusqueda.data
                        : [];

                if (coincidencias.length === 1) {
                    setBuscando(false);
                    await seleccionarSocio(coincidencias[0]);
                    return;
                }

                if (coincidencias.length > 1) {
                    setResultadosBusqueda(coincidencias);
                    setMostrarResultados(true);
                    notifications.show({
                        title: 'Varios socios encontrados',
                        message: 'Selecciona al socio de la lista para registrar su acceso.',
                        color: 'blue',
                    });
                    return;
                }

                mostrarSemaforo({
                    acceso: false,
                    codigo: 'NO_ENCONTRADO',
                    mensaje: `No se encontró ningún socio con "${valor}"`,
                    cliente: null,
                    membresia: null,
                });
            } catch (err) {
                console.error('Error buscando socio:', err);
                mostrarSemaforo({
                    acceso: false,
                    codigo: 'ERROR',
                    mensaje: err.message || 'Error al buscar socio por nombre',
                    cliente: null,
                    membresia: null,
                });
            } finally {
                setBuscando(false);
            }
            return;
        }

        setBusqueda('');
        setMostrarResultados(false);

        try {
            setBuscando(true);
            if (valor.toUpperCase().startsWith('APEXGYM-TICKET|')) {
                mostrarSemaforo({
                    acceso: false,
                    codigo: 'QR_TICKET_COMPRA',
                    mensaje: 'Este código corresponde a un ticket de compra/entrega. Para cobrarlo o entregarlo usa el módulo Entregas QR.',
                    cliente: null,
                    membresia: null
                });
                return;
            }

            const res = await api.asistencia.escanearAcceso(valor, observacionesIngreso);

            if (res.responseFlag === 0 && res.data) {
                const data = res.data;
                const diasRestantes = data.diasRestantes ?? 0;
                const advertencia = data.acceso && diasRestantes <= 3;

                mostrarSemaforo({
                    acceso: data.acceso,
                    codigo: data.codigo,
                    mensaje: data.mensaje || (data.acceso ? 'Acceso Autorizado' : 'Acceso Denegado'),
                    cliente: data.cliente,
                    membresia: data.membresia,
                    diasRestantes,
                    fechaExpiracion: data.fechaExpiracion,
                    advertencia,
                    metodo: valor.startsWith('APEXGYM|') || valor.startsWith('APX-') ? 'Pase QR' : 'Credencial / Código'
                });

                if (data.acceso) {
                    setRefreshHistorialKey((k) => k + 1);
                }
            } else {
                throw new Error(res.message || 'Error al validar código');
            }
        } catch (err) {
            console.error('Error en escaneo rápido:', err);
            mostrarSemaforo({
                acceso: false,
                codigo: 'ERROR',
                mensaje: err.message || 'Código no reconocido o socio inexistente',
                cliente: null,
                membresia: null
            });
        } finally {
            setBuscando(false);
            setObservacionesIngreso('');
            enfocarBusqueda();
        }
    };

    // Manejar presionar Enter en el input de búsqueda (pistola lectora o tecleo manual de ID)
    const handleKeyDownBusqueda = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const query = busqueda.trim();
            if (!query) return;

            // Si hay un solo resultado desplegado y coincide con la búsqueda
            if (resultadosBusqueda.length === 1 && mostrarResultados) {
                seleccionarSocio(resultadosBusqueda[0]);
            } else {
                // Procesar como escaneo rápido de código o ID
                procesarEscaneoRapido(query);
            }
        }
    };

    // Registrar acceso inmediato al seleccionar socio desde la barra de búsqueda (sin confirmación)
    const seleccionarSocio = async (cliente) => {
        if (!cliente) return;
        setMostrarResultados(false);
        setBusqueda('');

        try {
            setBuscando(true);
            const res = await api.asistencia.validarYRegistrar(
                cliente.id,
                observacionesIngreso
            );

            if (res.responseFlag === 0 && res.data) {
                const data = res.data;
                const diasRestantes = data.diasRestantes ?? 0;
                const advertencia = data.acceso && diasRestantes <= 3;
                const nombreSocio = `${cliente.nombre} ${cliente.apellidoPaterno} ${cliente.apellidoMaterno || ''}`.trim();

                mostrarSemaforo({
                    acceso: true,
                    codigo: 'ACCESO_AUTORIZADO',
                    mensaje: 'Acceso Registrado - Membresía Vigente',
                    cliente: data.cliente || cliente,
                    membresia: data.membresia,
                    diasRestantes,
                    fechaExpiracion: data.fechaExpiracion,
                    advertencia,
                    metodo: 'Búsqueda de Socio'
                });

                notifications.show({
                    title: 'Acceso Registrado',
                    message: `Bienvenido(a), ${nombreSocio}. Asistencia guardada.`,
                    color: 'green',
                    icon: <IconCheck size={18} />
                });

                setRefreshHistorialKey((k) => k + 1);
            } else {
                throw new Error(res.message || 'Membresía no vigente');
            }
        } catch (err) {
            console.error('Error registrando acceso de socio:', err);
            const dataError = err.data?.data ?? err.response?.data?.data;
            const mensajeError =
                err.data?.message ||
                err.response?.data?.message ||
                err.message ||
                'Acceso denegado: membresía no vigente o vencida';

            // Cuando el acceso es denegado, enriquecer el cliente con fotoUrl si viene en el error
            const clienteError = dataError?.cliente || null;
            // Si no hay foto en dataError.cliente, usar la del objeto de búsqueda original
            if (clienteError && !clienteError.usuario && cliente.usuario) {
                clienteError.usuario = cliente.usuario;
            }
            mostrarSemaforo({
                acceso: false,
                codigo: 'ACCESO_DENEGADO',
                mensaje: mensajeError,
                cliente: clienteError || cliente,
                membresia: dataError?.membresia || null,
                diasRestantes: 0,
                fechaExpiracion: dataError?.membresia?.fechaFin || null,
                advertencia: false,
                metodo: 'Búsqueda de Socio'
            });

            notifications.show({
                title: 'Acceso Denegado',
                message: mensajeError,
                color: 'red',
                icon: <IconCircleX size={18} />
            });
        } finally {
            setBuscando(false);
            setObservacionesIngreso('');
            enfocarBusqueda();
        }
    };

    const formatoIdentificador = (id) => `#${String(id || 0).padStart(5, '0')}`;

    return (
        <Stack gap="md">
            {/* Barra superior unificada estilo CRUD */}
            <EncabezadoTabla
                title="Control de Accesos y Visitas"
                icon={IconShieldCheck}
                rightContent={(
                    <Group gap="xs" wrap="wrap">
                        <Tooltip label={sonidoHabilitado ? 'Silenciar alertas de acceso' : 'Habilitar sonido de semáforo'} withArrow>
                            <ActionIcon
                                size={38}
                                radius="md"
                                variant="light"
                                color={sonidoHabilitado ? 'apex' : 'gray'}
                                onClick={() => setSonidoHabilitado(!sonidoHabilitado)}
                                aria-label={sonidoHabilitado ? 'Silenciar alertas de acceso' : 'Habilitar sonido de semáforo'}
                            >
                                {sonidoHabilitado ? <IconVolume size={19} /> : <IconVolumeOff size={19} />}
                            </ActionIcon>
                        </Tooltip>

                        <Button
                            variant="default"
                            size="sm"
                            radius="md"
                            leftSection={<IconQrcode size={17} />}
                            onClick={() => navigate('/ventas-caja/entregas-qr')}
                        >
                            Entregas QR
                        </Button>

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
                            color="apex"
                            size="sm"
                            radius="md"
                            leftSection={<IconUserPlus size={17} />}
                            onClick={() => setDrawerVisitaAbierto(true)}
                        >
                            Registrar Visita
                        </Button>
                    </Group>
                )}
            />

            {/* Pestañas: Recepción vs Historial y Aforo */}
            <Tabs value={tabActiva} onChange={setTabActiva} color="apex" variant="outline" radius="md">
                <Tabs.List style={{ marginBottom: 16 }}>
                    <Tabs.Tab value="recepcion" leftSection={<IconIdBadge2 size={18} />}>
                        Control de Entrada (Recepción & Semáforo)
                    </Tabs.Tab>
                    <Tabs.Tab value="historial" leftSection={<IconHistory size={18} />}>
                        Historial y Aforo
                    </Tabs.Tab>
                </Tabs.List>

                {/* ─── TAB 1: RECEPCIÓN Y ENTRADA ───────────────────────────────────── */}
                <Tabs.Panel value="recepcion">
                    <Stack gap="lg">
                        {/* Input Principal de Escaneo Rápido / Búsqueda */}
                        <Paper p="lg" radius="md" withBorder style={{ position: 'relative' }}>
                            <Group justify="space-between" align="center" mb="xs">
                                <div>
                                    <Text fw={700} size="md">
                                        Terminal de Entrada y Lector de Códigos
                                    </Text>
                                    <Text size="xs" c="dimmed">
                                        Escanea con la pistola lectora de código QR / barras o busca por nombre, correo o teléfono del socio.
                                    </Text>
                                </div>

                                <Group gap="xs">
                                    <Badge variant="outline" color="apex" leftSection={<IconBarcode size={14} />}>
                                        Lector USB Activo
                                    </Badge>
                                    <Badge variant="outline" color="blue" leftSection={<IconQrcode size={14} />}>
                                        QR Scan & Go
                                    </Badge>
                                </Group>
                            </Group>

                            <Group gap="sm" mt="sm">
                                <TextInput
                                    ref={inputBusquedaRef}
                                    placeholder="Escanea el código QR, credencial o escribe el nombre del socio..."
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.currentTarget.value)}
                                    onKeyDown={handleKeyDownBusqueda}
                                    leftSection={<IconSearch size={20} color="#FF6A00" />}
                                    rightSection={
                                        buscando ? (
                                            <IconRefresh size={18} className="mantine-rotate" />
                                        ) : busqueda ? (
                                            <ActionIcon size="sm" variant="subtle" onClick={() => setBusqueda('')}>
                                                ✕
                                            </ActionIcon>
                                        ) : null
                                    }
                                    size="lg"
                                    radius="md"
                                    style={{ flex: 1 }}
                                    autoFocus
                                />

                                <Button
                                    size="lg"
                                    color="apex"
                                    onClick={() => procesarEscaneoRapido(busqueda)}
                                    loading={buscando}
                                    disabled={!busqueda.trim()}
                                >
                                    Validar Entrada
                                </Button>
                            </Group>

                            {/* Campo opcional para observaciones del ingreso */}
                            <Group justify="space-between" align="center" mt="xs">
                                <TextInput
                                    placeholder="Observaciones de ingreso (opcional, ej. casillero asignado)..."
                                    value={observacionesIngreso}
                                    onChange={(e) => setObservacionesIngreso(e.currentTarget.value)}
                                    size="xs"
                                    leftSection={<IconNotes size={14} color="#868e96" />}
                                    style={{ flex: 1, maxWidth: 450 }}
                                />
                                <Text size="xs" c="dimmed">
                                    💡 Al hacer clic en un socio o escanear QR, el acceso se registra automáticamente.
                                </Text>
                            </Group>

                            {/* Lista desplegable de coincidencias */}
                            {mostrarResultados && (
                                <Paper
                                    withBorder
                                    shadow="md"
                                    radius="md"
                                    mt="xs"
                                    style={{
                                        maxHeight: 280,
                                        overflowY: 'auto',
                                        backgroundColor: '#ffffff'
                                    }}
                                >
                                    {resultadosBusqueda.length === 0 ? (
                                        <Text p="md" size="sm" c="dimmed" ta="center">
                                            No se encontraron socios con ese término. Puedes presionar [Enter] para validarlo como código directo.
                                        </Text>
                                    ) : (
                                        resultadosBusqueda.map((c) => {
                                            const nombreCompleto = `${c.nombre} ${c.apellidoPaterno} ${c.apellidoMaterno || ''}`.trim();
                                            const foto = c.usuario?.fotoUrl || null;
                                            const iniciales = `${c.nombre?.charAt(0) || ''}${c.apellidoPaterno?.charAt(0) || ''}`.toUpperCase();

                                            return (
                                                <Group
                                                    key={c.id}
                                                    justify="space-between"
                                                    p="sm"
                                                    style={{
                                                        cursor: 'pointer',
                                                        borderBottom: '1px solid #f1f3f5',
                                                        transition: 'background-color 0.15s ease'
                                                    }}
                                                    onClick={() => seleccionarSocio(c)}
                                                >
                                                    <Group gap="sm">
                                                        <Avatar src={foto} radius="xl" color="apex">
                                                            {iniciales}
                                                        </Avatar>
                                                        <div>
                                                            <Text size="sm" fw={600}>
                                                                {nombreCompleto}
                                                            </Text>
                                                            <Group gap="xs">
                                                                <Badge size="xs" variant="light" color="gray" leftSection={<IconMail size={11} />}>
                                                                    {c.correo || 'Sin correo'}
                                                                </Badge>
                                                                {c.telefono && (
                                                                    <Text size="xs" c="dimmed">
                                                                        Tel: {c.telefono}
                                                                    </Text>
                                                                )}
                                                            </Group>
                                                        </div>
                                                    </Group>

                                                    <Button size="xs" variant="light" color="green" leftSection={<IconCheck size={14} />}>
                                                        Registrar Acceso
                                                    </Button>
                                                </Group>
                                            );
                                        })
                                    )}
                                </Paper>
                            )}
                        </Paper>
                    </Stack>
                </Tabs.Panel>

                {/* ─── TAB 2: HISTORIAL Y AFORO ───────────────────────────────────────── */}
                <Tabs.Panel value="historial">
                    <HistorialAsistencias refreshKey={refreshHistorialKey} />
                </Tabs.Panel>
            </Tabs>

            {/* ══ MODAL SEMÁFORO — tamaño compacto con cabecera azul del sistema y foto ampliada ══ */}
            <Modal
                opened={Boolean(resultadoSemaforo)}
                onClose={() => {
                    if (temporizadorSemaforo) clearTimeout(temporizadorSemaforo);
                    setResultadoSemaforo(null);
                    enfocarBusqueda();
                }}
                centered
                size={520}
                radius="lg"
                zIndex={999999}
                title={
                    <Group gap="sm" align="center">
                        {resultadoSemaforo?.acceso ? (
                            <IconCircleCheck size={22} color="#4ade80" />
                        ) : (
                            <IconCircleX size={22} color="#f87171" />
                        )}
                        <div>
                            <Text fw={700} size="md" c="#ffffff" lh={1.2}>
                                {resultadoSemaforo?.acceso ? 'Acceso Autorizado' : 'Acceso Denegado'}
                            </Text>
                            <Text size="xs" c="rgba(255, 255, 255, 0.75)">
                                Control de Accesos y Visitas — ApexGym
                            </Text>
                        </div>
                    </Group>
                }
                styles={{
                    header: {
                        backgroundColor: 'var(--ag-color-secondary, #1B1F3A)',
                        padding: '14px 20px',
                    },
                    body: {
                        padding: '20px 24px',
                    },
                }}
            >
                {resultadoSemaforo && (() => {
                    const color = resultadoSemaforo.acceso ? '#15803d' : '#b91c1c';
                    const colorLight = resultadoSemaforo.acceso ? 'rgba(21,128,61,0.08)' : 'rgba(185,28,28,0.08)';
                    const fotoUrl = resolverUrlImagen(
                        resultadoSemaforo.cliente?.usuario?.fotoUrl ||
                        resultadoSemaforo.cliente?.fotoUrl ||
                        null
                    );
                    const iniciales = `${resultadoSemaforo.cliente?.nombre?.charAt(0) || ''}${resultadoSemaforo.cliente?.apellidoPaterno?.charAt(0) || ''}`.toUpperCase();

                    return (
                        <Stack align="center" gap="md">
                            {/* Foto / Avatar ampliado */}
                            <Avatar
                                src={fotoUrl}
                                size={200}
                                radius={200}
                                style={{
                                    border: `5px solid ${color}`,
                                    boxShadow: `0 0 30px ${resultadoSemaforo.acceso ? 'rgba(21,128,61,0.25)' : 'rgba(185,28,28,0.25)'}`,
                                }}
                            >
                                <Text size="4rem" fw={700} c={color}>{iniciales}</Text>
                            </Avatar>

                            {/* Badges de estado y método */}
                            <Group gap="xs" justify="center" wrap="wrap">
                                <Badge size="md" variant="filled" color={resultadoSemaforo.acceso ? 'green' : 'red'} radius="sm">
                                    {resultadoSemaforo.acceso ? 'ACCESO AUTORIZADO' : 'ACCESO DENEGADO'}
                                </Badge>
                                {resultadoSemaforo.metodo && (
                                    <Badge size="sm" variant="light" color="gray" radius="sm">
                                        {resultadoSemaforo.metodo}
                                    </Badge>
                                )}
                                {resultadoSemaforo.advertencia && (
                                    <Badge size="sm" variant="filled" color="yellow" radius="sm"
                                        leftSection={<IconAlertTriangle size={13} />}>
                                        ¡VENCE PRONTO!
                                    </Badge>
                                )}
                            </Group>

                            {/* Mensaje principal y Nombre del socio */}
                            <Stack gap={2} align="center">
                                <Title order={3} ta="center" c={color}>
                                    {resultadoSemaforo.mensaje}
                                </Title>
                                {resultadoSemaforo.cliente && (
                                    <Group gap="xs" align="center" justify="center">
                                        <Text size="md" fw={700} c="dark">
                                            {resultadoSemaforo.cliente.nombre} {resultadoSemaforo.cliente.apellidoPaterno} {resultadoSemaforo.cliente.apellidoMaterno || ''}
                                        </Text>
                                        <Badge size="xs" variant="outline" color="gray">
                                            {formatoIdentificador(resultadoSemaforo.cliente.id)}
                                        </Badge>
                                    </Group>
                                )}
                            </Stack>

                            {/* Tarjeta de membresía */}
                            {resultadoSemaforo.membresia && (
                                <Paper
                                    p="xs"
                                    px="md"
                                    radius="md"
                                    withBorder
                                    style={{
                                        width: '100%',
                                        backgroundColor: colorLight,
                                        borderColor: color
                                    }}
                                >
                                    <Group justify="space-between" wrap="nowrap">
                                        <div>
                                            <Text size="10px" c="dimmed" fw={700}>PLAN</Text>
                                            <Text size="sm" fw={700} c="dark">
                                                {resultadoSemaforo.membresia.tipoMembresia?.nombre || 'General'}
                                            </Text>
                                        </div>
                                        {resultadoSemaforo.fechaExpiracion && (
                                            <div style={{ textAlign: 'right' }}>
                                                <Text size="10px" c="dimmed" fw={700}>VENCE EL</Text>
                                                <Text size="sm" fw={700} c="dark">
                                                    {new Date(resultadoSemaforo.fechaExpiracion).toLocaleDateString('es-MX', { timeZone: 'UTC' })}
                                                </Text>
                                                <Text size="xs" c={resultadoSemaforo.advertencia ? 'orange' : 'dimmed'}>
                                                    {resultadoSemaforo.diasRestantes === 0
                                                        ? '⚠ Vence hoy'
                                                        : `${resultadoSemaforo.diasRestantes} días restantes`}
                                                </Text>
                                            </div>
                                        )}
                                    </Group>
                                </Paper>
                            )}

                            {/* Barra inferior: texto de auto-cierre y botón cerrar */}
                            <Group justify="space-between" align="center" style={{ width: '100%' }} mt="xs">
                                <Text size="xs" c="dimmed">
                                    {resultadoSemaforo.acceso
                                        ? '✓ Cerrando en 5 segundos...'
                                        : '⚠ Cerrando en 7 segundos...'}
                                </Text>
                                <Button
                                    size="xs"
                                    variant="subtle"
                                    color="gray"
                                    onClick={() => {
                                        if (temporizadorSemaforo) clearTimeout(temporizadorSemaforo);
                                        setResultadoSemaforo(null);
                                        enfocarBusqueda();
                                    }}
                                >
                                    Cerrar
                                </Button>
                            </Group>
                        </Stack>
                    );
                })()}
            </Modal>

            {/* Modal de Cámara Web para Escaneo de Códigos QR */}
            <Modal
                opened={modalCamaraAbierto}
                onClose={cerrarModalCamara}
                title={
                    <Group gap="xs">
                        <IconQrcode size={22} color="#ffffff" />
                        <Text fw={700} size="md" c="#ffffff">Escanear Pase QR con Cámara</Text>
                    </Group>
                }
                size="md"
                centered
            >
                <Stack gap="md" align="center">
                    <Text size="xs" c="dimmed" ta="center">
                        Coloca el código QR frente a la cámara web. El sistema lo detectará automáticamente.
                    </Text>

                    <style>{`#qr-reader-container video { transform: scaleX(-1); }`}</style>
                    <div
                        id="qr-reader-container"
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

            {/* Modal Drawer para registro de visitas temporales */}
            <DrawerRegistrarVisita
                opened={drawerVisitaAbierto}
                onClose={() => {
                    setDrawerVisitaAbierto(false);
                    enfocarBusqueda();
                }}
                onVisitaRegistrada={() => {
                    setRefreshHistorialKey((k) => k + 1);
                    enfocarBusqueda();
                }}
            />
        </Stack>
    );
}

export default ControlAcceso;
