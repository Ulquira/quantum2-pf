// Etiqueta: Item de navegacion con fila completa clicable para abrir y retraer el acordeon
import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SubItemSidebar {
  id: string;
  label: string;
  count?: number;
  activo: boolean;
  dotClass?: string;
  separadorArriba?: boolean;
  segmento?: boolean;
  onClick: () => void;
}

interface Props {
  label: string;
  icon: React.FC<{ className?: string }>;
  activoPadre: boolean;
  abierto: boolean;
  colapsado: boolean;
  total?: number;
  onToggle: () => void;
  subItems: SubItemSidebar[];
}

export const SidebarGroup: React.FC<Props> = ({
  label,
  icon: Icon,
  activoPadre,
  abierto,
  colapsado,
  total,
  onToggle,
  subItems,
}) => {
  return (
    <div className="space-y-1">
      <button
        type="button"
        title={colapsado ? label : undefined}
        onClick={onToggle}
        className={`w-full flex items-center rounded-xl py-2.5 text-[13px] transition-all cursor-pointer ${
          colapsado ? 'justify-center px-2.5' : 'gap-2.5 px-3'
        } ${
          activoPadre
            ? 'bg-pf-red text-white font-semibold shadow-[0_4px_14px_-4px_rgba(216,3,25,0.65)]'
            : 'text-neutral-400 hover:text-white hover:bg-white/[0.06] font-medium'
        }`}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />

        {!colapsado && (
          <>
            <span className="truncate text-left flex-1">{label}</span>

            {total !== undefined && (
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activoPadre ? 'bg-black/20 text-white' : 'bg-white/[0.06] text-neutral-400'
                }`}
              >
                {total}
              </span>
            )}

            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                abierto ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </button>

      {!colapsado && abierto && subItems.length > 0 && (
        <div className="ml-5 pl-2.5 border-l border-white/[0.08] space-y-0.5 py-0.5">
          {subItems.map((sub) => (
            <React.Fragment key={sub.id}>
              {sub.separadorArriba && (
                <div className="my-1.5 border-t border-white/[0.08]" />
              )}
              <button
                type="button"
                onClick={sub.onClick}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] transition cursor-pointer ${
                  sub.segmento ? 'bg-white/[0.03] border border-white/[0.06]' : ''
                } ${
                  sub.activo
                    ? 'bg-white/[0.12] text-white font-semibold border-white/[0.14]'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  {sub.dotClass && (
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sub.dotClass}`} />
                  )}
                  <span className="truncate">{sub.label}</span>
                </span>
                {sub.count !== undefined && (
                  <span
                    className={`text-[10px] font-mono tabular-nums shrink-0 ${
                      sub.activo ? 'text-pf-yellow font-bold' : 'text-neutral-500'
                    }`}
                  >
                    {sub.count}
                  </span>
                )}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};