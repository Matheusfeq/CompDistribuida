import React, { useState } from 'react';
import clsx from 'clsx';

/**
 * Tokens visuais e componentes base do Design System centralizados.
 * Paleta: #000000 (Black), #14213D (Oxford Navy), #FCA311 (Amber), #E5E5E5 (Platinum), #FFFFFF (White)
 */
export const designTokens = {
  layout: {
    container: 'max-w-6xl mx-auto px-4',
    productGrid: 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5',
  },
  header: {
    bar: 'bg-brand-navy text-white shadow-sm',
    searchBox:
      'w-full bg-bg-surface rounded-md px-4 py-2.5 text-sm text-brand-black placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-brand-amber',
    navLink:
      'text-xs sm:text-sm text-white/80 hover:text-brand-amber transition-colors cursor-pointer font-normal',
    navLinkActive: 'text-brand-amber font-semibold',
  },
  surface: {
    card: 'bg-bg-surface rounded-lg shadow-xs border border-border-subtle',
    productCard:
      'group bg-bg-surface rounded-lg shadow-xs border border-border-subtle hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col',
  },
  badgeVariants: {
    neutral: 'bg-bg-muted text-ink-secondary',
    amber: 'bg-brand-amber-soft text-brand-navy border border-brand-amber/40',
    navy: 'bg-brand-navy text-white',
    success: 'bg-success-bg text-success-text',
    danger: 'bg-danger-bg text-danger-text',
  },
  buttonVariants: {
    primary: 'bg-brand-navy text-white hover:bg-brand-black border-transparent',
    accent: 'bg-brand-amber text-brand-black font-semibold hover:bg-brand-amber-hover border-transparent',
    secondary: 'bg-bg-surface text-brand-navy hover:bg-bg-muted border-border-strong',
    danger: 'bg-danger-bg text-danger-text hover:bg-red-200 border-transparent',
    ghost: 'bg-transparent text-ink-secondary hover:bg-black/5 border-transparent',
  },
} as const;

export type BadgeVariant = keyof typeof designTokens.badgeVariants;
export type ButtonVariant = keyof typeof designTokens.buttonVariants;

export function statusPedidoInfo(status: string): { label: string; variant: BadgeVariant } {
  switch (status) {
    case 'PAGO':
      return { label: 'Pagamento aprovado', variant: 'success' };
    case 'ENVIADO':
      return { label: 'Em transporte', variant: 'navy' };
    case 'ENTREGUE':
      return { label: 'Entregue', variant: 'success' };
    case 'PENDENTE':
      return { label: 'Processando compra', variant: 'amber' };
    case 'CANCELADO':
      return { label: 'Cancelada', variant: 'danger' };
    default:
      return { label: status, variant: 'neutral' };
  }
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => (
  <button
    className={clsx(
      'inline-flex items-center justify-center font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
      size === 'sm' && 'px-3 py-1.5 text-xs',
      size === 'md' && 'px-4 py-2.5 text-sm',
      size === 'lg' && 'px-5 py-3 text-base',
      designTokens.buttonVariants[variant],
      className
    )}
    {...props}
  >
    {children}
  </button>
);

export const Badge: React.FC<{
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}> = ({ variant = 'neutral', children, className }) => (
  <span
    className={clsx(
      'inline-flex items-center px-2.5 py-0.5 rounded-sm text-xs font-semibold',
      designTokens.badgeVariants[variant],
      className
    )}
  >
    {children}
  </span>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => <div className={clsx(designTokens.surface.card, 'p-5', className)}>{children}</div>;

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input: React.FC<InputProps> = ({ label, className, ...props }) => (
  <label className="block space-y-1">
    {label && <span className="block text-xs font-medium text-ink-secondary">{label}</span>}
    <input
      className={clsx(
        'w-full rounded-md border border-border-strong bg-bg-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-brand-navy focus:outline-none',
        className
      )}
      {...props}
    />
  </label>
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const Select: React.FC<SelectProps> = ({ label, className, children, ...props }) => (
  <label className="block space-y-1">
    {label && <span className="block text-xs font-medium text-ink-secondary">{label}</span>}
    <select
      className={clsx(
        'w-full rounded-md border border-border-strong bg-bg-surface px-3 py-2 text-sm text-ink-primary focus:border-brand-navy focus:outline-none',
        className
      )}
      {...props}
    >
      {children}
    </select>
  </label>
);

export const PriceTag: React.FC<{
  value: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ value, size = 'lg', className }) => {
  const [inteiro, centavos] = value.toFixed(2).split('.');
  const inteiroFormatado = Number(inteiro).toLocaleString('pt-BR');

  return (
    <span className={clsx('inline-flex items-start font-semibold text-brand-black leading-none', className)}>
      <span
        className={clsx(
          size === 'lg' && 'text-2xl',
          size === 'md' && 'text-lg',
          size === 'sm' && 'text-sm'
        )}
      >
        R$ {inteiroFormatado}
      </span>
      <span
        className={clsx(
          'ml-0.5 font-semibold',
          size === 'lg' && 'text-xs mt-0.5',
          size === 'md' && 'text-[11px] mt-0.5',
          size === 'sm' && 'text-[10px]'
        )}
      >
        {centavos}
      </span>
    </span>
  );
};

export const ProductImage: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
}> = ({ src, alt, className }) => {
  const [erro, setErro] = useState(false);

  if (!src || erro) {
    return (
      <div
        className={clsx(
          'bg-bg-muted flex items-center justify-center text-ink-muted text-xs select-none',
          className
        )}
      >
        Sem imagem
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setErro(true)}
      className={clsx('object-cover', className)}
    />
  );
};

export const QuantityStepper: React.FC<{
  value: number;
  max?: number;
  onChange: (next: number) => void;
}> = ({ value, max, onChange }) => (
  <div className="inline-flex items-center border border-border-strong rounded-md bg-bg-surface h-9">
    <button
      type="button"
      onClick={() => onChange(value - 1)}
      className="w-8 h-full text-brand-navy font-semibold hover:bg-bg-muted cursor-pointer rounded-l-md"
    >
      −
    </button>
    <span className="w-9 text-center text-sm font-medium select-none">{value}</span>
    <button
      type="button"
      disabled={max !== undefined && value >= max}
      onClick={() => onChange(value + 1)}
      className="w-8 h-full text-brand-navy font-semibold hover:bg-bg-muted disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer rounded-r-md"
    >
      +
    </button>
  </div>
);
