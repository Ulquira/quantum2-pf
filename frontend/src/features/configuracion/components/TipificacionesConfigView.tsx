// Etiqueta: Panel de administracion (ABM + Importacion Excel + Export CSV) de Tipificaciones
import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type * as XLSXTypes from 'xlsx';
import { apiClient } from '../../../lib/apiClient';
import { leerXlsxDesdeZipXml } from '../../clientes/utils/xlsxZipFallback';
import {
  claseBadgeDerivacion,
  etiquetaDerivacionOnt,
  type TipificacionItem,
} from '../../tickets/types/ticket.types';

const ROLES_DISPONIBLES = ['ATC', 'ASESOR', 'AT', 'PARTNER', 'SUPERVISOR', 'ADMIN'] as const;

interface TipificacionesResponse {
  data: TipificacionItem[];
  filtros: {
    areas: string[];
    medios: string[];
    tipos: string[];
  };
}

interface FormState {
  id_tipificacion?: number;
  area_destino: string;
  area_codigo: string;
  medio: string;
  tipo: string;
  motivo: string;
  derivacion: string;
  hashtags: string;
  roles_permitidos: string[];
  activo: boolean;
  orden: number;
}

const FORM_INICIAL: FormState = {
  area_destino: 'AT',
  area_codigo: 'AT',
  medio: 'Problemas con servicio',
  tipo: '',
  motivo: '',
  derivacion: 'VT LOS VERDE',
  hashtags: '',
  roles_permitidos: ['ATC', 'ASESOR'],
  activo: true,
  orden: 100,
};

const leerExcelTipificaciones = async (file: File): Promise<Record<string, unknown>[]> => {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) return [];

  const matrizAObjetos = (matriz: unknown[][]): Record<string, unknown>[] => {
    if (matriz.length < 2) return [];
    let idxCab = matriz.findIndex((fila) => {
      if (!Array.isArray(fila)) return false;
      const lower = fila.map((c) => String(c ?? '').trim().toLowerCase());
      return lower.includes('medio') && lower.includes('tipo') && lower.includes('motivo');
    });
    if (idxCab === -1) idxCab = 0;

    const cabeceras = (matriz[idxCab] || []).map((c, idx) => String(c ?? '').trim() || `col_${idx}`);
    const salida: Record<string, unknown>[] = [];
    for (let r = idxCab + 1; r < matriz.length; r++) {
      const fila = matriz[r] || [];
      const obj: Record<string, unknown> = {};
      let conDatos = false;
      cabeceras.forEach((cab, ci) => {
        const val = String(fila[ci] ?? '').trim();
        if (val) conDatos = true;
        obj[cab] = val;
      });
      if (conDatos) salida.push(obj);
    }
    return salida;
  };

  const mod = await import('xlsx');
  const XLSX: typeof XLSXTypes =
    typeof mod.read === 'function' ? mod : (mod as unknown as { default: typeof XLSXTypes }).default;

  const esZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  try {
    const wb = XLSX.read(bytes, { type: 'array' });
    for (const name of wb.SheetNames) {
      const sheet = wb.Sheets[name];
      if (!sheet) continue;
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
      const filas = matrizAObjetos(matriz);
      if (filas.length > 0) return filas;
    }
  } catch {
    // Fallback ZIP XML
  }

  if (esZip) {
    const matrizXml = await leerXlsxDesdeZipXml(buffer);
    return matrizAObjetos(matrizXml);
  }
  return [];
};

export const TipificacionesConfigView: React.FC = () => {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [filtroArea, setFiltroArea] = useState('TODOS');
  const [filtroMedio, setFiltroMedio] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<'ACTIVAS' | 'INACTIVAS' | 'TODAS'>('TODAS');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [form, setForm] = useState<FormState>(FORM_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tipificaciones-admin'],
    queryFn: async () => {
      const res = await apiClient.get<TipificacionesResponse>('/tickets/tipificaciones', {
        params: { incluir_inactivas: '1' },
      });
      return res.data;
    },
  });

  const todas = data?.data || [];
  const medios = data?.filtros?.medios || [];
  const totalActivas = useMemo(() => todas.filter((t) => t.activo === 1).length, [todas]);

  const filtradas = useMemo(() => {
    const q = busqueda
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return todas.filter((item) => {
      if (filtroEstado === 'ACTIVAS' && item.activo !== 1) return false;
      if (filtroEstado === 'INACTIVAS' && item.activo !== 0) return false;
      if (
        filtroArea !== 'TODOS' &&
        item.area_destino !== filtroArea &&
        item.area_codigo !== filtroArea
      ) {
        return false;
      }
      if (filtroMedio !== 'TODOS' && item.medio !== filtroMedio) return false;
      if (tokens.length === 0) return true;
      const hashSin = (item.hashtags || '').replace(/#/g, ' ');
      const haystack = [
        item.area_destino,
        item.area_codigo,
        item.medio,
        item.tipo,
        item.motivo,
        item.derivacion,
        item.hashtags,
        hashSin,
      ]
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return tokens.every((tok) => {
        const tokSin = tok.replace(/^#+/, '');
        return haystack.includes(tok) || (tokSin.length > 0 && haystack.includes(tokSin));
      });
    });
  }, [todas, busqueda, filtroArea, filtroMedio, filtroEstado]);

  const refrescar = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['tipificaciones-activas'] });
  };

  const abrirNueva = () => {
    setForm(FORM_INICIAL);
    setModalAbierto(true);
  };

  const abrirEditar = (item: TipificacionItem) => {
    setForm({
      id_tipificacion: item.id_tipificacion,
      area_destino: item.area_destino,
      area_codigo: item.area_codigo,
      medio: item.medio,
      tipo: item.tipo,
      motivo: item.motivo,
      derivacion: item.derivacion,
      hashtags: item.hashtags || '',
      roles_permitidos: item.roles_permitidos || ['ATC', 'ASESOR'],
      activo: item.activo === 1,
      orden: item.orden ?? 100,
    });
    setModalAbierto(true);
  };

  const toggleRol = (rol: string) => {
    setForm((prev) => {
      const existe = prev.roles_permitidos.includes(rol);
      const next = existe
        ? prev.roles_permitidos.filter((r) => r !== rol)
        : [...prev.roles_permitidos, rol];
      return { ...prev, roles_permitidos: next };
    });
  };

  const guardarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const payload = {
        area_destino: form.area_destino,
        area_codigo: form.area_codigo,
        medio: form.medio.trim(),
        tipo: form.tipo.trim(),
        motivo: form.motivo.trim(),
        derivacion: form.derivacion.trim() || 'OTRO',
        hashtags: form.hashtags.trim(),
        roles_permitidos: form.roles_permitidos.length > 0 ? form.roles_permitidos : ['ATC', 'ASESOR'],
        activo: form.activo ? 1 : 0,
        orden: Number(form.orden) || 100,
      };
      if (form.id_tipificacion) {
        await apiClient.patch(`/tickets/tipificaciones/${form.id_tipificacion}`, payload);
        setMensaje('Tipificación actualizada.');
      } else {
        await apiClient.post('/tickets/tipificaciones', payload);
        setMensaje('Tipificación creada.');
      }
      setModalAbierto(false);
      await refrescar();
      window.setTimeout(() => setMensaje(''), 2500);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const toggleActivo = async (item: TipificacionItem) => {
    try {
      await apiClient.patch(`/tickets/tipificaciones/${item.id_tipificacion}`, {
        activo: item.activo === 1 ? 0 : 1,
      });
      await refrescar();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const eliminarItem = async (item: TipificacionItem) => {
    if (!window.confirm(`¿Eliminar o desactivar "${item.tipo} | ${item.motivo}"?`)) return;
    try {
      const { data: res } = await apiClient.delete<{ modo: 'ELIMINADA' | 'DESACTIVADA' }>(
        `/tickets/tipificaciones/${item.id_tipificacion}`
      );
      setMensaje(
        res.modo === 'DESACTIVADA'
          ? 'Tipificación desactivada (tiene tickets históricos asociados).'
          : 'Tipificación eliminada.'
      );
      await refrescar();
      window.setTimeout(() => setMensaje(''), 3000);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const manejarImportarExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportando(true);
    try {
      const registros = await leerExcelTipificaciones(file);
      if (registros.length === 0) {
        alert('No se encontraron filas válidas (se esperan columnas MEDIO, TIPO, MOTIVO).');
        return;
      }
      const { data: res } = await apiClient.post<{
        importados: number;
        deduplicados: number;
      }>('/tickets/tipificaciones/importar', { registros });
      setMensaje(
        `Importación lista: ${res.importados} tipificaciones procesadas (${res.deduplicados} duplicadas fusionadas).`
      );
      await refrescar();
      window.setTimeout(() => setMensaje(''), 4000);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setImportando(false);
      e.target.value = '';
    }
  };

  const exportarCsv = () => {
    if (filtradas.length === 0) return;
    const headers = [
      'ID',
      'AREA_DESTINO',
      'AREA_CODIGO',
      'MEDIO',
      'TIPO',
      'MOTIVO',
      'Motivo_Derivacion',
      'Hashtags_Busqueda',
      'DERIVACION',
      'ROLES_PERMITIDOS',
      'ACTIVO',
    ];
    const filas = filtradas.map((t) => [
      t.codigo_externo ?? t.id_tipificacion,
      t.area_destino,
      t.area_codigo,
      t.medio,
      t.tipo,
      t.motivo,
      t.motivo_derivacion,
      t.hashtags,
      t.derivacion,
      (t.roles_permitidos || []).join(' '),
      t.activo,
    ]);
    const csv = [headers, ...filas]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tipificaciones_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-5 lg:p-6 space-y-4 w-full pf-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Control de Tipificaciones</h1>
            <span className="font-mono tabular-nums bg-slate-900/5 border border-slate-200/80 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
              {totalActivas} activas / {todas.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Catálogo central para ATC, AT y VT (SOA unificado en AT). Soporta búsqueda por #hashtag.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarCsv}
            disabled={filtradas.length === 0}
            className="pf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>

          <label className="pf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer">
            {importando ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-pf-red" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            Importar Excel
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              disabled={importando}
              onChange={manejarImportarExcel}
            />
          </label>

          <button
            type="button"
            onClick={abrirNueva}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva Tipificación
          </button>
        </div>
      </div>

      {mensaje && (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {mensaje}
        </div>
      )}

      {/* Barra de filtros */}
      <div className="pf-card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar tipo, motivo, derivación o #hashtag..."
            className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <select
          value={filtroArea}
          onChange={(e) => setFiltroArea(e.target.value)}
          className="pf-input px-3 py-2 text-xs text-slate-800"
        >
          <option value="TODOS">Todas las áreas</option>
          <option value="AT">AT</option>
          <option value="VT">VT</option>
          <option value="POSTVENTA">POSTVENTA</option>
          <option value="MDA">MDA</option>
          <option value="NOC">NOC</option>
        </select>

        <select
          value={filtroMedio}
          onChange={(e) => setFiltroMedio(e.target.value)}
          className="pf-input px-3 py-2 text-xs text-slate-800"
        >
          <option value="TODOS">Todos los medios</option>
          {medios.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value as 'ACTIVAS' | 'INACTIVAS' | 'TODAS')}
          className="pf-input px-3 py-2 text-xs text-slate-800"
        >
          <option value="TODAS">Estado: Todas</option>
          <option value="ACTIVAS">Solo activas</option>
          <option value="INACTIVAS">Solo inactivas</option>
        </select>

        {(busqueda || filtroArea !== 'TODOS' || filtroMedio !== 'TODOS' || filtroEstado !== 'TODAS') && (
          <button
            type="button"
            onClick={() => {
              setBusqueda('');
              setFiltroArea('TODOS');
              setFiltroMedio('TODOS');
              setFiltroEstado('TODAS');
            }}
            className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-pf-red hover:bg-pf-red/8 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Limpiar
          </button>
        )}
      </div>

      {/* Tabla compacta */}
      <div className="pf-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200/80 text-[10.5px] font-bold uppercase tracking-[0.04em] text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Área</th>
                <th className="px-3 py-2.5">Medio / Tipo / Motivo</th>
                <th className="px-3 py-2.5">Derivación</th>
                <th className="px-3 py-2.5">Hashtags</th>
                <th className="px-3 py-2.5">Roles</th>
                <th className="px-3 py-2.5 text-center">Activo</th>
                <th className="px-3 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin text-pf-red mx-auto mb-1" />
                    Cargando tipificaciones...
                  </td>
                </tr>
              ) : filtradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No hay tipificaciones que coincidan con el filtro.
                  </td>
                </tr>
              ) : (
                filtradas.map((item) => (
                  <tr
                    key={item.id_tipificacion}
                    className={`hover:bg-slate-50/80 transition ${
                      item.activo === 0 ? 'opacity-55' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.area_destino === 'VT'
                              ? 'bg-pf-red/10 text-pf-red'
                              : item.area_destino === 'AT'
                              ? 'bg-pf-yellow/25 text-slate-900'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {item.area_destino}
                        </span>
                        {item.area_codigo !== item.area_destino && (
                          <span className="text-[9.5px] font-mono text-slate-500">
                            {item.area_codigo}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[340px]">
                      <div className="text-[10.5px] text-slate-400">{item.medio}</div>
                      <div className="font-semibold text-slate-900">{item.tipo}</div>
                      <div className="text-slate-600">{item.motivo}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-slate-700 font-medium">{item.derivacion}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold ${claseBadgeDerivacion(
                            item.tipo_derivacion_ont
                          )}`}
                        >
                          {etiquetaDerivacionOnt(item.tipo_derivacion_ont)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[220px]">
                      <span className="font-mono text-[10.5px] text-slate-500 break-words">
                        {item.hashtags || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1 max-w-[160px]">
                        {(item.roles_permitidos || []).map((rol) => (
                          <span
                            key={rol}
                            className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9.5px] font-semibold"
                          >
                            {rol}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleActivo(item)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                          item.activo === 1
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'
                        }`}
                      >
                        {item.activo === 1 ? 'Activa' : 'Inactiva'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => abrirEditar(item)}
                          title="Editar"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarItem(item)}
                          title="Eliminar / Desactivar"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-pf-red hover:bg-pf-red/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear / Editar */}
      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModalAbierto(false)}
        >
          <form
            onSubmit={guardarFormulario}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {form.id_tipificacion ? 'Editar Tipificación' : 'Nueva Tipificación'}
              </h2>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Área destino</label>
                  <select
                    value={form.area_destino}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        area_destino: val,
                        area_codigo: val === 'VT' && prev.area_codigo === 'POSTVENTA' ? 'POSTVENTA' : val,
                      }));
                    }}
                    className="pf-input w-full px-3 py-2 text-xs"
                  >
                    <option value="AT">AT (Atención Tecnológica)</option>
                    <option value="VT">VT (Visita Técnica)</option>
                    <option value="MDA">MDA</option>
                    <option value="NOC">NOC</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Sub-código</label>
                  <select
                    value={form.area_codigo}
                    onChange={(e) => setForm((prev) => ({ ...prev, area_codigo: e.target.value }))}
                    className="pf-input w-full px-3 py-2 text-xs"
                  >
                    <option value="AT">AT</option>
                    <option value="VT">VT</option>
                    <option value="POSTVENTA">POSTVENTA</option>
                    <option value="MDA">MDA</option>
                    <option value="NOC">NOC</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Medio / Categoría</label>
                  <input
                    required
                    type="text"
                    value={form.medio}
                    onChange={(e) => setForm((prev) => ({ ...prev, medio: e.target.value }))}
                    placeholder="Ej: Problemas con servicio"
                    className="pf-input w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Tipo</label>
                  <input
                    required
                    type="text"
                    value={form.tipo}
                    onChange={(e) => setForm((prev) => ({ ...prev, tipo: e.target.value }))}
                    placeholder="Ej: Conectividad WiFi"
                    className="pf-input w-full px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Motivo</label>
                <input
                  required
                  type="text"
                  value={form.motivo}
                  onChange={(e) => setForm((prev) => ({ ...prev, motivo: e.target.value }))}
                  placeholder="Ej: No aparece red - 5.0 Ghz"
                  className="pf-input w-full px-3 py-2 text-xs"
                />
                {(form.tipo || form.motivo) && (
                  <p className="mt-1 text-[10.5px] text-slate-400">
                    Vista previa Motivo Derivación:{' '}
                    <b className="text-slate-600">
                      {form.tipo.trim()} | {form.motivo.trim()}
                    </b>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Derivación</label>
                  <input
                    type="text"
                    value={form.derivacion}
                    onChange={(e) => setForm((prev) => ({ ...prev, derivacion: e.target.value }))}
                    placeholder="Ej: VT LOS VERDE / VT LOS ROJO / POSTVENTA - Mesh"
                    className="pf-input w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Orden</label>
                  <input
                    type="number"
                    value={form.orden}
                    onChange={(e) => setForm((prev) => ({ ...prev, orden: Number(e.target.value) }))}
                    className="pf-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Hashtags de búsqueda
                </label>
                <input
                  type="text"
                  value={form.hashtags}
                  onChange={(e) => setForm((prev) => ({ ...prev, hashtags: e.target.value }))}
                  placeholder="#wifi #sinred #at"
                  className="pf-input w-full px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1.5">
                  Roles permitidos
                </label>
                <div className="flex flex-wrap gap-2">
                  {ROLES_DISPONIBLES.map((rol) => {
                    const marcado = form.roles_permitidos.includes(rol);
                    return (
                      <label
                        key={rol}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          marcado
                            ? 'border-pf-red bg-pf-red/10 text-pf-red'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => toggleRol(rol)}
                          className="accent-[#D80319] cursor-pointer"
                        />
                        {rol}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.activo}
                  onChange={(e) => setForm((prev) => ({ ...prev, activo: e.target.checked }))}
                  className="accent-[#D80319] cursor-pointer"
                />
                Tipificación activa (visible al crear tickets)
              </label>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="pf-btn-secondary px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="pf-btn-primary px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
