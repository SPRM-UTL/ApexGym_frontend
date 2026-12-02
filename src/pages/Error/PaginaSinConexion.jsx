import { useState } from 'react';
import {
    Badge,
    Button,
    Group,
    Paper,
    Text,
    Title,
} from '@mantine/core';
import {
    IconHeadset,
    IconRefresh,
    IconWifiOff,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { UserButton } from '../../components/UserButton/UserButton.jsx';
import { useOffline } from '../../context/OfflineContext.jsx';
import { obtenerUsuarioActual } from '../../scripts/constantes.js';
import { cambioNombreWeb } from '../../scripts/globales.js';
import classes from './PaginaError.module.css';

/**
 * Pantalla de bloqueo sin conexión para usuarios sin permiso de ventas offline.
 * Impide navegar por otros módulos mientras no haya conexión con el servidor.
 */
export function PaginaSinConexion() {
    cambioNombreWeb('Sin conexión');
    const usuarioActual = obtenerUsuarioActual();
    const { verificarConexionApi } = useOffline();
    const [reintentando, setReintentando] = useState(false);

    const manejarReintento = async () => {
        setReintentando(true);
        try {
            const conectado = await verificarConexionApi();
            if (!conectado) {
                notifications.show({
                    color: 'orange',
                    title: 'Sigue sin conexión',
                    message: 'No se pudo establecer conexión con el servidor. Si el problema persiste, contacta a soporte técnico.',
                });
            }
        } finally {
            setReintentando(false);
        }
    };

    return (
        <div className={classes.shell}>
            <header className={classes.header}>
                <div className={classes.logo}>
                    Apex<span className={classes.logoAccent}>Gym</span>
                </div>

                <div className={classes.headerActions}>
                    {usuarioActual && (
                        <Group gap="sm" wrap="nowrap">
                            <UserButton usuario={usuarioActual} />
                        </Group>
                    )}
                </div>
            </header>

            <main className={classes.content}>
                <Paper className={classes.card}>
                    <div className={classes.cardContent}>
                        <div>
                            <Badge
                                size="lg"
                                radius="sm"
                                className={classes.badge}
                                leftSection={<IconWifiOff size={15} />}
                            >
                                SIN CONEXIÓN
                            </Badge>
                        </div>

                        <Title order={1} className={classes.title}>
                            Error de conexión con el servidor
                        </Title>

                        <Text size="md" className={classes.subtitle}>
                            En este momento no hay conexión a internet o el servidor no responde.
                            Tu cuenta requiere conexión activa para navegar en el sistema.
                            Comunícate con soporte técnico o reintenta cuando se restablezca la red.
                        </Text>

                        <Group justify="center" gap="xs" c="dimmed">
                            <IconHeadset size={18} />
                            <Text size="sm" fw={500}>
                                Si el problema persiste, llama a soporte técnico.
                            </Text>
                        </Group>

                        <div className={classes.actionsGroup}>
                            <Button
                                size="md"
                                radius="md"
                                className={classes.btnPrimary}
                                loading={reintentando}
                                leftSection={<IconRefresh size={18} />}
                                onClick={manejarReintento}
                            >
                                Reintentar conexión
                            </Button>
                        </div>
                    </div>
                </Paper>
            </main>
        </div>
    );
}

export default PaginaSinConexion;
