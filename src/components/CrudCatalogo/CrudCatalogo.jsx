import { useCallback, useEffect, useMemo, useState } from 'react';
import { notifications } from '@mantine/notifications';
import {
    Avatar,
    Button,
    Drawer,
    FileInput,
    Group,
    Modal,
    NativeSelect,
    NumberInput,
    SimpleGrid,
    Stack,
    Switch,
    Text,
    Textarea,
    TextInput,
    ThemeIcon,
    Divider,
    ActionIcon,
    Title,
} from '@mantine/core';
import {
    IconArrowRight,
    IconPlus, IconUpload,
    IconX,
    IconDeviceFloppy,
} from '@tabler/icons-react';
import { DropzoneImagen } from '../DropzoneImagen/DropzoneImagen.jsx';
import { ModalConfirmacion } from '../ModalConfirmacion/ModalConfirmacion.jsx';
import { TablaRegistros } from '../TablaRegistros/TablaRegistros.jsx';
import { BarraAcciones } from '../BarraAcciones/BarraAcciones.jsx';
import classes from './CrudCatalogo.module.css';

const identityFilter = (records) => records;
const EMPTY_FILTERS = [];
const EMPTY_QUERY = {};

function Field({ campo, value, options, error, onChange, form }) {
    const tipo = typeof campo.type === 'function' ? campo.type(form) : campo.type;
    const common = {
        label: campo.label,
        withAsterisk: campo.required,
        error,
        size: 'md',
        radius: 'md',
    };

    if (tipo === 'dropzone') {
        const handleDrop = (archivos) => {
            const archivo = archivos[0] ?? null;
            if (!archivo) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                onChange(e.target?.result ?? '');
            };
            reader.readAsDataURL(archivo);
        };
        const handleReject = () => {
            notifications.show({
                title: 'Imagen no válida',
                message: 'Selecciona una imagen válida de máximo 5 MB.',
                color: 'red',
            });
        };
        return (
            <DropzoneImagen
                archivo={null}
                preview={value || null}
                onDrop={handleDrop}
                onReject={handleReject}
            />
        );
    }

    if (tipo === 'file' || tipo === 'image') {
        const handleFileChange = (file) => {
            if (!file) {
                onChange(null);
                return;
            }
            onChange(file);
        };

        const previewSrc =
            value instanceof File
                ? URL.createObjectURL(value)
                : typeof value === 'string' && value
                    ? value
                    : null;

        return (
            <Stack gap="xs">
                <FileInput
                    {...common}
                    label={campo.label}
                    placeholder={campo.placeholder ?? 'Selecciona una imagen de tu equipo'}
                    accept={campo.accept ?? 'image/*'}
                    leftSection={<IconUpload size={18} />}
                    clearable
                    value={value instanceof File ? value : null}
                    onChange={handleFileChange}
                />
                {previewSrc ? (
                    <Group gap="sm" align="center">
                        <Avatar src={previewSrc} size="lg" radius="md" />
                        <Button variant="subtle" color="red" size="xs" onClick={() => onChange(null)}>
                            Quitar imagen
                        </Button>
                    </Group>
                ) : null}
            </Stack>
        );
    }

    if (tipo === 'textarea') {
        return <Textarea {...common} minRows={campo.minRows ?? 3} maxLength={campo.maxLength} description={campo.description} value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value)} />;
    }

    if (tipo === 'select') {
        const optionsForForm = options ?? campo.options ?? [];
        const filteredOptions = campo.filterOptions
            ? optionsForForm.filter((option) => campo.filterOptions(option, form))
            : optionsForForm;
        const data = [
            { value: '', label: campo.placeholder ?? `Selecciona ${campo.label.toLowerCase()}` },
            ...filteredOptions.map(({ value: optionValue, label, disabled }) => ({
                value: optionValue,
                label,
                ...(disabled !== undefined && { disabled }),
            })),
        ];
        return <NativeSelect {...common} data={data} value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value)} />;
    }

    if (tipo === 'number') {
        const step = typeof campo.step === 'function' ? campo.step(form) : campo.step;
        const decimalScale = typeof campo.decimalScale === 'function' ? campo.decimalScale(form) : campo.decimalScale;
        return <NumberInput {...common} value={value ?? ''} onChange={onChange} min={campo.min} max={campo.max} step={step} decimalScale={decimalScale} description={campo.description} />;
    }

    if (tipo === 'boolean') {
        return <Switch label={campo.label} error={error} size="md" color="apex" checked={value === true || value === 'true'} onChange={(event) => onChange(event.currentTarget.checked)} />;
    }

    return <TextInput {...common} type={campo.type} placeholder={campo.placeholder} maxLength={campo.maxLength} description={campo.description} value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value)} />;
}

export function CrudCatalogo({
    titulo,
    singular,
    servicio,
    columnas,
    campos,
    valoresIniciales,
    icon: IconoHeader,
    mapRecordToForm = (record) => record,
    mapFormToPayload = (form) => form,
    mapRecordToRow = (record) => record,
    renderFormExtra,
    renderForm,
    validateForm,
    formLayout = 'stack',
    permitirAgregar = true,
    permitirEditar = true,
    permitirEliminar = true,
    renderAccionesFila,
    filterRecords = identityFilter,
    filters = EMPTY_FILTERS,
    initialSortBy,
    initialSortDirection,
    modalFullScreen = true,
    modalSize = 'lg',
    formMode = 'modal',
    drawerSize = 640,
    headerVariant = 'classic',
    tableHeaderVariant = 'classic',
    pageSizeOptions,
    tableMinWidth,
    serverPagination,
    createPersonalized = null,
    createButtonLabel = null,
    createSubmitLabel = 'Guardar',
    updatePersonalized = null,
    onCreateSuccess,
    onFetchError,
    topContent,
    headerRightContent,
}) {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(valoresIniciales);
    const [errors, setErrors] = useState({});
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [fieldOptions, setFieldOptions] = useState({});
    const [loadedFilterOptions, setLoadedFilterOptions] = useState({});
    const [serverTotal, setServerTotal] = useState(0);

    const fieldsWithLoader = useMemo(() => campos.filter((campo) => campo.loadOptions), [campos]);

    const serverQuery = serverPagination?.query ?? EMPTY_QUERY;
    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const response = await servicio.obtenerTodos(serverPagination
                ? {
                    ...serverQuery,
                    pagina: serverPagination.page,
                    limite: serverPagination.pageSize,
                }
                : undefined);
            if (response.responseFlag !== 0) throw new Error(response.message);
            if (serverPagination) {
                const resultado = response.data;
                if (
                    !Array.isArray(resultado?.registros) ||
                    resultado.total === null ||
                    resultado.total === undefined ||
                    !Number.isSafeInteger(Number(resultado.total))
                ) {
                    throw new Error('El servidor devolvió un historial paginado no válido.');
                }
                const total = Number(resultado.total);
                const paginas = Math.max(1, Math.ceil(total / serverPagination.pageSize));
                if (serverPagination.page > paginas) {
                    serverPagination.onPageChange(paginas);
                    return;
                }
                setRecords(resultado.registros);
                setServerTotal(total);
            } else {
                setRecords(response.data ?? []);
            }
            setError(null);
        } catch (err) {
            if (onFetchError) {
                onFetchError(err);
                setError(null);
            } else {
                setError(err.message || `Error al cargar ${titulo.toLowerCase()}`);
            }
            setRecords([]);
            if (serverPagination) setServerTotal(0);
        } finally {
            setLoading(false);
        }
    }, [servicio, serverPagination, serverQuery, titulo, onFetchError]);

    const fetchOptions = useCallback(async () => {
        const loaded = await Promise.all(fieldsWithLoader.map(async (campo) => {
            try {
                return [campo.key, await campo.loadOptions()];
            } catch (err) {
                notifications.show({
                    title: `No se pudo cargar ${campo.label.toLowerCase()}`,
                    message: err.message || `Error al cargar las opciones de ${campo.label.toLowerCase()}.`,
                    color: 'red',
                });
                return [campo.key, []];
            }
        }));
        setFieldOptions(Object.fromEntries(loaded));
    }, [fieldsWithLoader]);

    useEffect(() => {
        fetchData();
        fetchOptions();
    }, [fetchData, fetchOptions]);

    useEffect(() => {
        let activo = true;
        const cargarOpcionesFiltros = async () => {
            const filtrosConCarga = filters.filter((filtro) => filtro.loadOptions);
            if (filtrosConCarga.length === 0) {
                setLoadedFilterOptions({});
                return;
            }

            const opciones = await Promise.all(filtrosConCarga.map(async (filtro) => {
                try {
                    return [filtro.key, await filtro.loadOptions()];
                } catch (err) {
                    notifications.show({
                        title: `No se pudo cargar ${filtro.label.toLowerCase()}`,
                        message: err.message || `Error al cargar opciones para el filtro ${filtro.label.toLowerCase()}.`,
                        color: 'red',
                    });
                    return [filtro.key, []];
                }
            }));

            if (activo) setLoadedFilterOptions(Object.fromEntries(opciones));
        };

        cargarOpcionesFiltros();
        return () => {
            activo = false;
        };
    }, [filters]);

    const resetForm = () => {
        setForm(valoresIniciales);
        setErrors({});
        setEditingId(null);
    };

    const openCreate = () => {

        resetForm();

        setModalOpen(true);
    };

    const openEdit = useCallback((record) => {
        setEditingId(record.id);
        setForm(mapRecordToForm(records.find((item) => item.id === record.id) ?? record));
        setErrors({});
        setModalOpen(true);
    }, [mapRecordToForm, records]);

    const updateField = (key, value) => {
        const dependentFields = campos.filter((campo) => campo.dependsOn === key);
        setForm((previous) => ({
            ...previous,
            [key]: value,
            ...Object.fromEntries(dependentFields.map((campo) => [campo.key, ''])),
        }));
        setErrors((previous) => ({
            ...previous,
            [key]: null,
            ...Object.fromEntries(dependentFields.map((campo) => [campo.key, null])),
        }));
    };

    const save = async () => {

        const nextErrors = {};

        for (const campo of campos) {
            const value = form[campo.key];
            
            if (campo.required && (value === undefined || value === null || String(value).trim() === '')) {
                nextErrors[campo.key] = `${campo.label} es requerido`;
                continue;
            }
            if (value !== undefined && value !== null && value !== '' && !(value instanceof File)) {
                if (campo.maxLength && String(value).length > campo.maxLength) {
                    nextErrors[campo.key] = `${campo.label} no puede exceder ${campo.maxLength} caracteres`;
                }
                if (campo.type === 'number' || typeof value === 'number') {
                    const num = Number(value);
                    if (campo.min !== undefined && num < campo.min) {
                        nextErrors[campo.key] = `${campo.label} no puede ser menor a ${campo.min}`;
                    }
                    if (campo.max !== undefined && num > campo.max) {
                        nextErrors[campo.key] = `${campo.label} no puede exceder ${campo.max}`;
                    }
                }
            }
        }

        const customErrors = (await validateForm?.(form, { editingId, fieldOptions })) ?? {};

        Object.assign(nextErrors, customErrors);

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);

            const errorList = Object.values(nextErrors).filter(Boolean);
            const msg = errorList.length === 1 ? errorList[0] : errorList.join(' — ');
            notifications.show({ title: 'Formulario incompleto', message: msg, color: 'red', autoClose: 7000 });
            return;
        }

        try {
            setLoading(true);

            const payload = mapFormToPayload(form);
            const callback = editingId ? updatePersonalized : createPersonalized

            if (typeof callback === 'function'){
                await callback ({
                    form, 
                    payload,
                    editingId,
                });
                setModalOpen(false);
                return;
            }
            
            const response = editingId
                ? await servicio.actualizar(editingId, payload)
                : await servicio.crear(payload);
            if (response.responseFlag !== 0) throw new Error(response.message);
            
            notifications.show({ title: editingId ? 'Actualizado' : 'Agregado', message: `${singular} guardado correctamente.`, color: 'green' });

            await fetchData();
            if (!editingId) onCreateSuccess?.(response.data);
            setModalOpen(false);
            resetForm();
        } catch (err) {
            notifications.show({ title: 'Error', message: err.message || `No se pudo guardar ${singular.toLowerCase()}.`, color: 'red' });
        } finally {
            setLoading(false);
        }
    };

    const confirmDelete = async () => {
        if (!pendingDelete) return;
        try {
            setDeleting(true);
            const response = await servicio.eliminar(pendingDelete.id);
            if (response.responseFlag !== 0) throw new Error(response.message);
            await fetchData();
            notifications.show({ title: 'Eliminado', message: `${singular} eliminado correctamente.`, color: 'green' });
            setPendingDelete(null);
        } catch (err) {
            notifications.show({ title: 'Error', message: err.message || `No se pudo eliminar ${singular.toLowerCase()}.`, color: 'red' });
        } finally {
            setDeleting(false);
        }
    };

    const tableData = useMemo(() => filterRecords(records).map((record) => {
        const row = mapRecordToRow(record);
        return {
            ...row,
            _recordOriginal: record,
        };
    }), [records, mapRecordToRow, filterRecords]);

    const filtrosTabla = useMemo(() => filters.map((filtro) => {
        const opcionesPorRegistro = filtro.optionsFromRecords?.(records) ?? [];
        const opciones = [
            ...(filtro.options ?? []),
            ...(loadedFilterOptions[filtro.key] ?? []),
            ...opcionesPorRegistro,
        ];
        const opcionesUnicas = [...new Map(
            opciones.map((opcion) => [String(opcion.value), opcion])
        ).values()];
        return { ...filtro, options: opcionesUnicas };
    }), [filters, records, loadedFilterOptions]);

    const handleRenderAcciones = useMemo(() => {
        if (!renderAccionesFila) return undefined;
        return (fila) => {
            const recordOriginal = fila?._recordOriginal ?? records.find((r) => r.id === fila?.id) ?? fila;
            const helpers = {
                reload: () => Promise.all([fetchData(), fetchOptions()]),
                openEdit: (rec = recordOriginal) => openEdit(rec),
                setPendingDelete: (rec = recordOriginal) => setPendingDelete(rec),
                deleteRecord: (rec = recordOriginal) => setPendingDelete(rec),
            };

            const segundoArg = {
                ...recordOriginal,
                ...helpers,
            };

            return renderAccionesFila(fila, segundoArg, helpers);
        };
    }, [renderAccionesFila, records, fetchData, fetchOptions, openEdit]);

    const leftFields = useMemo(() => campos.filter((c) => c.side !== 'right'), [campos]);
    const rightFields = useMemo(() => campos.filter((c) => c.side === 'right'), [campos]);

    return (
        <>
            <ModalConfirmacion
                opened={Boolean(pendingDelete)}
                onClose={() => !deleting && setPendingDelete(null)}
                onConfirm={confirmDelete}
                loading={deleting}
                title="Eliminar estado de cliente"
                message={`¿Deseas eliminar el registro de '${pendingDelete?.nombreTexto ??
                    (typeof pendingDelete?.nombre === 'string'
                        ? pendingDelete.nombre
                        : null) ??
                    pendingDelete?.clave ??
                    singular.toLowerCase()
                    }'? Esta acción no se puede deshacer.`}
            />

            {formMode === 'drawer' ? (
                <Drawer
                    opened={modalOpen}
                    onClose={() => !loading && setModalOpen(false)}
                    position="right"
                    size={drawerSize}
                    title={
                        <Group gap="sm">
                            {
                                IconoHeader &&
                                <>
                                    <IconoHeader
                                        size={32}
                                        stroke={1.8}
                                        color="var(--ag-color-secondary)"
                                    />
                                    <Divider orientation="vertical" color="secondary.9" size="2" />
                                </>
                            }
                            <div>
                                <Title order={4} fw={700} c="#1E293B">
                                    {editingId
                                        ? `Editar ${singular.toLowerCase()}`
                                        : ['caja', 'membresía', 'área de trabajo', 'configuración', 'apertura'].some((w) => singular.toLowerCase().includes(w))
                                            ? `Nueva ${singular.toLowerCase()}`
                                            : `Nuevo ${singular.toLowerCase()}`}
                                </Title>
                                <Text size="xs" c="dimmed">
                                    {editingId
                                        ? ['caja', 'membresía', 'área de trabajo', 'configuración', 'apertura'].some((w) => singular.toLowerCase().includes(w))
                                            ? `Modifica los datos de la ${singular.toLowerCase()} y guarda los cambios.`
                                            : `Modifica los datos del ${singular.toLowerCase()} y guarda los cambios.`
                                        : ['caja', 'membresía', 'área de trabajo', 'configuración', 'apertura'].some((w) => singular.toLowerCase().includes(w))
                                            ? `Completa los campos para registrar una nueva ${singular.toLowerCase()}.`
                                            : `Completa los campos para registrar un nuevo ${singular.toLowerCase()}.`}
                                </Text>
                            </div>
                        </Group>
                    }
                    overlayProps={{ backgroundOpacity: 0.35, blur: 2 }}
                    zIndex={999999}
                    styles={{
                        content: {
                            display: 'flex',
                            flexDirection: 'column',
                            overflowY: 'auto',
                        },
                        header: {
                            borderBottom: '1px solid #E2E8F0',
                            paddingBottom: 16,
                            marginBottom: 0,
                        },
                        body: {
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            padding: '20px 24px 0 24px',
                        },
                    }}
                >
                    <div style={{ flex: 1, paddingBottom: 20 }}>
                        {renderForm ? (
                            renderForm({ form, errors, onChange: updateField, fieldOptions })
                        ) : formLayout === 'columns' ? (
                            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl" verticalSpacing="xs">
                                <Stack gap="xs">
                                    {leftFields.map((campo) => (
                                        <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                    ))}
                                </Stack>
                                <Stack gap="xs">
                                    {rightFields.map((campo) => (
                                        <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                    ))}
                                    {renderFormExtra && renderFormExtra({ form, errors, onChange: updateField })}
                                </Stack>
                            </SimpleGrid>
                        ) : (
                            <Stack gap="md">
                                {campos.map((campo) => (
                                    <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                ))}
                                {renderFormExtra && renderFormExtra({ form, errors, onChange: updateField })}
                            </Stack>
                        )}
                    </div>
                    <Group
                        justify="flex-end"
                        gap="sm"
                        py="md"
                        style={{
                            borderTop: '1px solid #E2E8F0',
                            backgroundColor: 'var(--ag-color-surface-elevated, #ffffff)',
                            position: 'sticky',
                            bottom: 0,
                            zIndex: 10,
                            marginTop: 'auto',
                        }}
                    >
                        <Button
                            variant="default"
                            onClick={() => setModalOpen(false)}
                            disabled={loading}
                            radius="md"
                            leftSection={<IconX size={16} />}
                        >
                            Cancelar
                        </Button>
                        <Button
                            color="apex"
                            onClick={save}
                            loading={loading}
                            radius="md"
                            styles={{ label: { color: '#ffffff', fontWeight: 600 } }}
                            leftSection={!editingId && createSubmitLabel !== 'Guardar'
                                ? <IconArrowRight size={16} />
                                : <IconDeviceFloppy size={16} />}
                        >
                            {editingId ? 'Actualizar' : createSubmitLabel}
                        </Button>
                    </Group>
                </Drawer>
            ) : (
                <Modal
                    opened={modalOpen}
                    onClose={() => !loading && setModalOpen(false)}
                    title={
                        <Group gap="sm">
                            {IconoHeader && <IconoHeader size={22} stroke={1.8} />}
                            <Title order={4} className={classes.modalTitle}>
                                {editingId ? `Editar ${singular.toLowerCase()}` : `Agregar ${singular.toLowerCase()}`}
                            </Title>
                        </Group>
                    }
                    fullScreen={modalFullScreen}
                    size={modalFullScreen ? undefined : modalSize}
                    centered={!modalFullScreen}
                    radius={modalFullScreen ? 0 : 'md'}
                    zIndex={999999}
                    transitionProps={{ transition: 'slide-up', duration: 200 }}
                >
                    <Stack maw={modalFullScreen ? (renderForm ? 1200 : formLayout === 'columns' ? 980 : 780) : '100%'} mx="auto" mt={modalFullScreen ? 'md' : 'xs'} gap="md" className={classes.form}>
                        {renderForm ? (
                            renderForm({ form, errors, onChange: updateField, fieldOptions })
                        ) : formLayout === 'columns' ? (
                            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl" verticalSpacing="xs">
                                <Stack gap="xs">
                                    {leftFields.map((campo) => (
                                        <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                    ))}
                                </Stack>
                                <Stack gap="xs">
                                    {rightFields.map((campo) => (
                                        <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                    ))}
                                    {renderFormExtra && renderFormExtra({ form, errors, onChange: updateField })}
                                </Stack>
                            </SimpleGrid>
                        ) : (
                            <Stack gap="md">
                                {campos.map((campo) => (
                                    <Field key={campo.key} campo={campo} form={form} value={form[campo.key]} options={fieldOptions[campo.key]} error={errors[campo.key]} onChange={(value) => updateField(campo.key, value)} />
                                ))}
                                {renderFormExtra && renderFormExtra({ form, errors, onChange: updateField })}
                            </Stack>
                        )}
                        <Group grow mt="sm">
                            <Button variant="default" onClick={() => setModalOpen(false)} disabled={loading}>Cancelar</Button>
                            <Button onClick={save} loading={loading}>{editingId ? 'Actualizar' : createSubmitLabel}</Button>
                        </Group>
                    </Stack>
                </Modal>
            )}

            <div className={classes.layout}>
                {headerVariant === 'unified' ? (
                    <div className={classes.unifiedHeader}>
                        <Group gap="sm" align="center">
                            {IconoHeader && (
                                <>
                                    <IconoHeader
                                        size={38}
                                        stroke={1.8}
                                        color="var(--mantine-color-secondary-6)"
                                    />
                                    <Divider orientation="vertical" color="secondary.9" size="2" />
                                </>
                            )}
                            <Title order={2} className={classes.unifiedTitle}>
                                {titulo}
                            </Title>
                        </Group>
                        <Group gap="sm" align="center" wrap="wrap">
                            {headerRightContent}
                            {permitirAgregar && (
                                createButtonLabel ? (
                                    <Button
                                        onClick={openCreate}
                                        color="apex"
                                        size="sm"
                                        radius="md"
                                        leftSection={<IconPlus size={18} stroke={2.5} />}
                                    >
                                        {createButtonLabel}
                                    </Button>
                                ) : (
                                    <ActionIcon
                                        className={classes.addButtonUnified}
                                        onClick={openCreate}
                                        aria-label={`Agregar ${singular.toLowerCase()}`}
                                        size={42}
                                        radius="xl"
                                        color="apex"
                                        variant="filled"
                                    >
                                        <IconPlus size={20} stroke={2.5} />
                                    </ActionIcon>
                                )
                            )}
                        </Group>
                    </div>
                ) : (
                    <BarraAcciones onAdd={openCreate} title={titulo} entityLabel={titulo.toLowerCase()} icon={IconoHeader} />
                )}
                {error && <div className={classes.error}>{error}</div>}
                {topContent}
                <TablaRegistros
                        data={tableData}
                        columns={columnas}
                        onEditar={permitirEditar ? openEdit : undefined}
                        onEliminar={permitirEliminar ? setPendingDelete : undefined}
                        renderAcciones={handleRenderAcciones}
                        entityLabel={singular.toLowerCase()}
                        loading={loading}
                        onReload={() => {
                            fetchData();
                            fetchOptions();
                        }}
                        initialSortBy={initialSortBy}
                        initialSortDirection={initialSortDirection}
                        headerVariant={tableHeaderVariant}
                        pageSizeOptions={pageSizeOptions}
                        filters={filtrosTabla}
                        tableMinWidth={tableMinWidth}
                        serverPagination={serverPagination ? {
                            page: serverPagination.page,
                            pageSize: serverPagination.pageSize,
                            total: serverTotal,
                            onPageChange: serverPagination.onPageChange,
                            onPageSizeChange: serverPagination.onPageSizeChange,
                            onFiltersChange: serverPagination.onFiltersChange,
                            onSearchChange: serverPagination.onSearchChange,
                        } : undefined}
                />
            </div>
        </>
    );
}

export default CrudCatalogo;
