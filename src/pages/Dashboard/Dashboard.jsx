import { useEffect, useMemo, useRef } from 'react';
import {
    Alert,
    Anchor,
    Badge,
    Breadcrumbs,
    Button,
    Group,
    Image,
    Loader,
    Menu,
    Paper,
    SimpleGrid,
    Space,
    Text,
    ThemeIcon,
    Tooltip,
    UnstyledButton,
} from '@mantine/core';
import {
    IconAlertCircle,
    IconBuildingStore,
    IconBuildingWarehouse,
    IconChartBar,
    IconChevronDown,
    IconChevronRight,
    IconClipboardList,
    IconHome,
    IconLayoutGrid,
    IconLogout,
    IconQrcode,
    IconRefresh,
    IconUsers,
} from '@tabler/icons-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UserButton } from '../../components/UserButton/UserButton.jsx';
import { ModuloCard } from '../../components/ModuloCard/ModuloCard.jsx';
import { SeccionCard } from '../../components/SeccionCard/SeccionCard.jsx';
import { SucursalCard } from '../../components/SucursalCard/SucursalCard.jsx';
import { notifications } from '@mantine/notifications';
import { useSecciones } from '../../context/SeccionesContext.jsx';
import { useSucursal } from '../../context/SucursalContext.jsx';
import { useOffline } from '../../context/OfflineContext.jsx';
import { obtenerUsuarioActual, esUsuarioCliente } from '../../scripts/constantes.js';
import { PortalClienteInicio } from './PortalClienteInicio.jsx';
import { cambioNombreWeb } from '../../scripts/globales.js';
import {
    obtenerRutaVentasPermitida,
    resolverModuloPorRuta,
    resolverSeccionPorRuta,
    rutaModulo,
    rutaSeccion,
    slugSeccion,
    tieneAccesoModulo,
} from '../../scripts/modulosRutas.js';
import classes from './Dashboard.module.css';
import logoImg from '../../assets/apex_gym_large.png';
import imgEntregasQr from '../../assets/modulo_entregas_qr.jpg';
import OfflineStatusBar from '../../components/OfflineStatusBar/OfflineStatusBar.jsx';
import NotificacionesFab from '../../components/NavbarNotificaciones/NotificacionesFab.jsx';

const iconoModulo = (nombre) => {
    if (nombre === 'Usuarios') {
        return IconUsers;
    }
    if (nombre === 'Dashboard y Reportes') {
        return IconChartBar;
    }
    if (nombre === 'Almacenes') {
        return IconBuildingWarehouse;
    }
    if (nombre === 'Pedidos de Compra') {
        return IconClipboardList;
    }
    if (nombre === 'Entregas QR') {
        return IconQrcode;
    }
    return IconLayoutGrid;
};

/**
 * Dashboard:
 * - Barra permanente de estado offline / sincronización
 * - Grid de secciones según permisos del usuario y acceso directo a Dashboard y Reportes
 * - Módulos navegables por ruta
 * - Breadcrumbs coherentes en inicio, sección y módulo hijo
 */
export function Dashboard({ children, onLogout }) {
    const navigate = useNavigate();
    const location = useLocation();
    const usuarioActual = obtenerUsuarioActual();
    const esCliente = esUsuarioCliente(usuarioActual);
    const contentRef = useRef(null);
    const {
        sucursalActiva,
        sucursales,
        seleccionarSucursal,
        sucursalConfirmada,
        confirmarSucursal,
        desconfirmarSucursal,
    } = useSucursal();

    const { secciones, cargandoSecciones: cargando, errorSecciones: errorCarga } = useSecciones();
    const { isOnline, verificarConexionApi } = useOffline();

    const rutaVentasPermitida = useMemo(
        () => (!esCliente ? obtenerRutaVentasPermitida(secciones) : null),
        [esCliente, secciones]
    );
    const rutaVentasOffline = !isOnline ? rutaVentasPermitida : null;
    const modoSoloVentasOffline = Boolean(rutaVentasOffline);

    const tieneDashboardReportes = useMemo(
        () => tieneAccesoModulo(secciones, 'administracion', 'dashboard-reportes'),
        [secciones]
    );

    const seccionActiva = useMemo(
        () => resolverSeccionPorRuta(secciones, location.pathname),
        [secciones, location.pathname]
    );

    useEffect(() => {
        contentRef.current?.scrollTo(0, 0);
    }, [location.pathname]);

    const moduloEnRuta = useMemo(
        () => resolverModuloPorRuta(secciones, location.pathname),
        [secciones, location.pathname]
    );
    const esEntregasQr = location.pathname.replace(/\/+$/, '') === '/ventas-caja/entregas-qr';
    const puedeEntregasQr = useMemo(
        () => tieneAccesoModulo(secciones, 'ventas-caja', 'ventas')
            || tieneAccesoModulo(secciones, 'ventas-caja', 'registro-ventas')
            || tieneAccesoModulo(secciones, 'gestion-clientes', 'accesos-visitas'),
        [secciones]
    );

    const mostrarChildren = !!children;
    const enInicio = location.pathname === '/' || Boolean(seccionActiva);

    cambioNombreWeb(
        !sucursalConfirmada && !esCliente
            ? 'Seleccionar Sucursal'
            : !mostrarChildren
            ? seccionActiva?.nombre || 'Inicio'
            : (esEntregasQr ? 'Entregas QR' : moduloEnRuta?.modulo?.nombre || null)
    );

    const irInicio = () => {
        if (modoSoloVentasOffline && rutaVentasOffline) {
            navigate(sucursalConfirmada ? rutaVentasOffline : '/seleccionar-sucursal');
            return;
        }
        navigate('/');
    };

    const abrirSeccion = (seccion) => {
        const ruta = rutaSeccion(seccion?.nombre);
        if (ruta) {
            navigate(ruta);
        }
    };

    const abrirModulo = (modulo) => {
        const ruta = rutaModulo(modulo.nombre, seccionActiva?.nombre);
        if (ruta) {
            navigate(ruta);
        }
    };

    const seccionEntregasQr = useMemo(
        () => (esEntregasQr ? (secciones.find((s) => slugSeccion(s.nombre) === 'ventas-caja') ?? { nombre: 'Ventas y Caja' }) : null),
        [esEntregasQr, secciones]
    );
    const seccionContexto = moduloEnRuta?.seccion ?? seccionActiva ?? seccionEntregasQr;

    const migas = modoSoloVentasOffline
        ? !sucursalConfirmada
            ? [
                {
                    label: 'Modo sin conexión',
                    onClick: null,
                },
                {
                    label: 'Seleccionar Sucursal',
                    onClick: null,
                },
            ]
            : [
                {
                    label: 'Modo sin conexión',
                    onClick: null,
                },
                location.pathname.startsWith('/registro-de-ventas/nueva')
                    ? {
                        label: 'Ventas',
                        onClick: () => navigate(rutaVentasOffline),
                    }
                    : {
                        label: 'Ventas',
                        onClick: null,
                    },
                ...(location.pathname.startsWith('/registro-de-ventas/nueva')
                    ? [{ label: 'Nueva venta', onClick: null }]
                    : []),
            ]
        : [
            {
                label: 'Inicio',
                icon: <IconHome size={14} />,
                onClick: irInicio,
            },
        ];

    if (!sucursalConfirmada && !esCliente) {
        migas.push({
            label: 'Seleccionar Sucursal',
        });
    } else if (seccionContexto && (seccionActiva || moduloEnRuta || esEntregasQr)) {
        const rutaSec = rutaSeccion(seccionContexto.nombre);
        migas.push({
            label: seccionContexto.nombre,
            onClick: (moduloEnRuta || esEntregasQr) && rutaSec
                ? () => navigate(rutaSec)
                : null,
        });
    }

    if (sucursalConfirmada && (moduloEnRuta?.modulo || esEntregasQr)) {
        migas.push({ label: esEntregasQr ? 'Entregas QR' : moduloEnRuta.modulo.nombre, onClick: null });
    }

    const breadcrumbItems = migas.map((m, i) =>
        m.onClick ? (
            <Anchor
                key={i}
                component="button"
                type="button"
                onClick={m.onClick}
                size="sm"
                className={classes.breadcrumbLink}
            >
                <span className={classes.breadcrumbInner}>
                    {m.icon}
                    {m.label}
                </span>
            </Anchor>
        ) : (
            <Text key={i} size="sm" className={classes.breadcrumbCurrent}>
                {m.label}
            </Text>
        )
    );

    const renderContenidoPrincipal = () => {
        if (!mostrarChildren && esCliente) {
            return <PortalClienteInicio usuario={usuarioActual} />;
        }

        if (!sucursalConfirmada) {
            return (
                <>
                    <Text className={classes.pageTitle}>Seleccionar Sucursal de Operación</Text>
                    <Text className={classes.pageSubtitle}>
                        {modoSoloVentasOffline
                            ? 'Sin conexión: selecciona la sucursal con la que vas a operar para continuar al módulo de Ventas.'
                            : 'Cada sucursal cuenta con diferentes empleados, productos, cajas e inventario. Elige la sede con la que deseas operar hoy:'}
                    </Text>
                    <Space h={16} />
                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
                        {sucursales.map((suc) => (
                            <SucursalCard
                                key={suc.id}
                                sucursal={suc}
                                esActiva={suc.id === sucursalActiva?.id}
                                onClick={async (s) => {
                                    // Si el usuario tiene permiso de ventas, confirmamos primero
                                    // de forma síncrona: así, si verificarConexionApi detecta caída
                                    // y pone isOnline=false en mitad del clic, RutasApp ya ve
                                    // sucursalConfirmada=true y no rebota a /seleccionar-sucursal.
                                    if (rutaVentasPermitida) {
                                        confirmarSucursal(s.id);
                                        notifications.show({
                                            title: 'Sucursal seleccionada',
                                            message: `Operando en ${s.nombre}`,
                                            color: 'orange',
                                        });
                                        const conectado = isOnline
                                            ? await verificarConexionApi({ timeoutMs: 2000 })
                                            : false;
                                        if (!conectado) {
                                            navigate(rutaVentasPermitida, { replace: true });
                                        }
                                        return;
                                    }

                                    const conectado = isOnline
                                        ? await verificarConexionApi({ timeoutMs: 2000 })
                                        : false;

                                    if (!conectado) {
                                        return;
                                    }

                                    confirmarSucursal(s.id);
                                    notifications.show({
                                        title: 'Sucursal seleccionada',
                                        message: `Operando en ${s.nombre}`,
                                        color: 'orange',
                                    });
                                }}
                            />
                        ))}
                    </SimpleGrid>
                </>
            );
        }

        if (mostrarChildren) {
            return children;
        }

        if (cargando) {
            return (
                <Group justify="center" mt="xl">
                    <Loader color="apex" />
                    <Text c="var(--ag-text-muted)">Cargando secciones…</Text>
                </Group>
            );
        }

        if (errorCarga) {
            return (
                <Alert
                    icon={<IconAlertCircle size={18} />}
                    title="Error al cargar"
                    color="red"
                    variant="light"
                    mt="md"
                >
                    {errorCarga}
                </Alert>
            );
        }

        if (!seccionActiva) {
            return (
                <>
                    {secciones.length === 0 ? (
                        <div className={classes.emptyState}>
                            <ThemeIcon
                                size={64}
                                variant="light"
                                color="apex"
                                radius="xl"
                                mx="auto"
                                mb="md"
                                className={classes.emptyIcon}
                            >
                                <IconLayoutGrid size={32} stroke={1.2} />
                            </ThemeIcon>
                            <Text fw={600} size="lg" c="var(--ag-text-primary)">
                                Sin acceso a secciones
                            </Text>
                            <Text size="sm" c="var(--ag-text-muted)" mt={4}>
                                No tienes permisos asignados. Contacta al administrador.
                            </Text>
                        </div>
                    ) : (
                        <>
                            {tieneDashboardReportes && (
                                <Paper className={classes.reportsHero} p="md" radius="md" mb="md">
                                    <Group justify="space-between" align="center" wrap="wrap" gap="md">
                                        <Group gap="md" wrap="nowrap" align="center">
                                            <ThemeIcon size={46} radius="md" className={classes.reportsIcon}>
                                                <IconChartBar size={24} stroke={1.9} />
                                            </ThemeIcon>
                                            <div>
                                                <Text fw={800} size="md" className={classes.reportsTitle}>
                                                    Dashboard y Reportes Ejecutivos
                                                </Text>
                                                <Text size="xs" className={classes.reportsSubtitle}>
                                                    Consulta KPIs de ventas, rendimiento operativo, cortes de caja y top de productos en {sucursalActiva?.nombre || 'la sucursal activa'}.
                                                </Text>
                                            </div>
                                        </Group>
                                        <Button
                                            size="sm"
                                            radius="md"
                                            className={classes.reportsBtn}
                                            rightSection={<IconChevronRight size={16} />}
                                            onClick={() => navigate('/administracion/dashboard-reportes')}
                                        >
                                            Abrir Dashboard y Reportes
                                        </Button>
                                    </Group>
                                </Paper>
                            )}

                            <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
                                {secciones.map((sec) => {
                                    const modsVisibles = (sec.modulos ?? []).filter((m) => (
                                        !['pagos', 'simulador de pagos'].includes(
                                            String(m?.nombre ?? '').trim().toLocaleLowerCase()
                                        )
                                    ));
                                    const seccionConConteo = slugSeccion(sec.nombre) === 'ventas-caja' && puedeEntregasQr
                                        ? {
                                            ...sec,
                                            modulos: [
                                                ...modsVisibles,
                                                { id: 'entregas-qr-virtual', nombre: 'Entregas QR' },
                                            ],
                                        }
                                        : { ...sec, modulos: modsVisibles };
                                    return (
                                        <SeccionCard
                                            key={sec.id}
                                            seccion={seccionConConteo}
                                            onClick={abrirSeccion}
                                        />
                                    );
                                })}
                            </SimpleGrid>
                        </>
                    )}
                </>
            );
        }

        const modulosBase = (seccionActiva.modulos ?? []).filter((modulo) => (
            !['pagos', 'simulador de pagos'].includes(
                String(modulo?.nombre ?? '').trim().toLocaleLowerCase()
            )
        ));
        const modulosVisibles = slugSeccion(seccionActiva.nombre) === 'ventas-caja' && puedeEntregasQr
            ? [
                ...modulosBase,
                {
                    id: 'entregas-qr-virtual',
                    nombre: 'Entregas QR',
                    descripcion: 'Validar códigos QR de tickets y entregar pedidos.',
                    imagenUrl: imgEntregasQr,
                    rutaDirecta: '/ventas-caja/entregas-qr',
                },
            ]
            : modulosBase;

        return (
            <>
                <Text className={classes.pageTitle}>{seccionActiva.nombre}</Text>
                {seccionActiva.descripcion && (
                    <Text className={classes.pageSubtitle}>{seccionActiva.descripcion}</Text>
                )}
                {modulosVisibles.length === 0 ? (
                    <Text c="var(--ag-text-muted)">Esta sección no tiene módulos disponibles.</Text>
                ) : (
                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
                        {modulosVisibles.map((mod) => {
                            const Icono = iconoModulo(mod.nombre);
                            const rutaDestino = mod.rutaDirecta || rutaModulo(mod.nombre, seccionActiva.nombre);

                            return (
                                <ModuloCard
                                    key={mod.id}
                                    modulo={mod}
                                    icon={Icono}
                                    onClick={() => (mod.rutaDirecta ? navigate(mod.rutaDirecta) : abrirModulo(mod))}
                                    disabled={!rutaDestino}
                                />
                            );
                        })}
                    </SimpleGrid>
                )}
            </>
        );
    };

    return (
        <div className={classes.shell}>
            <header className={classes.header}>
                <UnstyledButton
                    className={classes.logo}
                    onClick={irInicio}
                    aria-label="Ir al inicio de ApexGym"
                >
                    <Image
                        radius="md"
                        h={60}
                        w="auto"
                        fit="contain"
                        src={logoImg}
                        alt="ApexGym"
                        className={classes.logoImg}
                    />
                </UnstyledButton>

                <Group gap="xs" wrap="nowrap" className={classes.headerActions}>
                    {!esCliente && sucursales && sucursales.length > 0 && (
                        <Menu shadow="md" width={240} position="bottom-end">
                            <Menu.Target>
                                <Button
                                    className={classes.sucursalBtn}
                                    size="xs"
                                    radius="md"
                                    leftSection={<IconBuildingStore size={16} stroke={1.6} color="#ffffff" />}
                                    rightSection={<IconChevronDown size={14} stroke={1.6} color="#ffffff" />}
                                >
                                    <span className={classes.sucursalNombre}>
                                        {sucursalActiva?.nombre || 'Sucursal Matriz'}
                                    </span>
                                </Button>
                            </Menu.Target>
                            <Menu.Dropdown>
                                <Menu.Label>Sucursal en sesión</Menu.Label>
                                {sucursales.map((s) => {
                                    const esActiva = s.id === sucursalActiva?.id;
                                    return (
                                        <Menu.Item
                                            key={s.id}
                                            onClick={() => {
                                                if (s.id !== sucursalActiva?.id) {
                                                    seleccionarSucursal(s.id);
                                                    notifications.show({
                                                        title: 'Sucursal cambiada',
                                                        message: `Cargando datos de ${s.nombre}...`,
                                                        color: 'orange',
                                                        autoClose: 2500,
                                                    });
                                                }
                                            }}
                                            leftSection={<IconBuildingStore size={14} />}
                                            color={esActiva ? 'orange' : undefined}
                                        >
                                            <Group justify="space-between" wrap="nowrap" gap="xs">
                                                <span>{s.nombre}</span>
                                                {esActiva && (
                                                    <Badge size="xs" color="orange" variant="light">
                                                        Activa
                                                    </Badge>
                                                )}
                                            </Group>
                                        </Menu.Item>
                                    );
                                })}
                                <Menu.Divider />
                                <Menu.Item
                                    leftSection={<IconRefresh size={14} />}
                                    onClick={() => {
                                        desconfirmarSucursal();
                                        navigate(modoSoloVentasOffline ? '/seleccionar-sucursal' : '/');
                                    }}
                                >
                                    Cambiar de sucursal...
                                </Menu.Item>
                            </Menu.Dropdown>
                        </Menu>
                    )}

                    <OfflineStatusBar />
                    <NotificacionesFab />

                    <UserButton usuario={usuarioActual} />

                    <Tooltip
                        label="No puedes cerrar sesión sin conexión"
                        disabled={isOnline}
                        withArrow
                    >
                        <Button
                            variant="subtle"
                            color="gray"
                            size="xs"
                            leftSection={<IconLogout size={15} stroke={1.7} />}
                            disabled={!isOnline}
                            onClick={() => {
                                if (isOnline) onLogout();
                            }}
                            className={classes.logoutBtn}
                            aria-label="Cerrar sesión"
                        >
                            <span className={classes.logoutLabel}>Cerrar sesión</span>
                        </Button>
                    </Tooltip>
                </Group>
            </header>

            <main ref={contentRef} className={classes.content}>
                {(enInicio || mostrarChildren) && (
                    <>
                        <Space h={6} />
                        <Breadcrumbs
                            className={classes.breadcrumb}
                            separator={<IconChevronRight size={14} color="var(--ag-color-secondary)" />}
                        >
                            {breadcrumbItems}
                        </Breadcrumbs>
                    </>
                )}

                <div key={`sucursal-${sucursalActiva?.id || 1}`} className={classes.pageBody}>
                    {renderContenidoPrincipal()}
                </div>
            </main>
        </div>
    );
}

export default Dashboard;
