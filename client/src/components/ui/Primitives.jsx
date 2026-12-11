import React from 'react';
import { X } from 'lucide-react';
export function Button({ variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...rest }) {
    const base = 'inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:opacity-50 disabled:cursor-not-allowed';
    const variants = {
        primary: 'bg-violet-500 text-white hover:bg-violet-600 shadow-sm',
        secondary: 'bg-navy text-white hover:bg-slate-800 dark:bg-slate-700',
        outline: 'border border-borderbrand bg-white text-navy hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800',
        ghost: 'text-slatebrand hover:text-navy hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-slate-300',
        danger: 'bg-red-600 text-white hover:bg-red-700',
    };
    const sizes = {
        sm: 'text-xs px-3 py-1.5',
        md: 'text-sm px-4 py-2.5',
        lg: 'text-base px-6 py-3',
    };
    return (<button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} disabled={disabled || loading} {...rest}>
      {loading && (<span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"/>)}
      {children}
    </button>);
}
export function Card({ className = '', children, ...rest }) {
    return (<div className={`rounded-2xl border border-borderbrand bg-white dark:bg-slate-900 dark:border-slate-800 shadow-card ${className}`} {...rest}>
      {children}
    </div>);
}
export function Badge({ variant = 'neutral', children, className = '', }) {
    const styles = {
        violet: 'bg-lavender text-violet-700 dark:bg-violet-950/60 dark:text-violet-200',
        success: 'bg-emerald-50 text-successbrand dark:bg-emerald-950/50 dark:text-emerald-300',
        warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
        error: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
        neutral: 'bg-slate-100 text-slatebrand dark:bg-slate-800 dark:text-slate-300',
    };
    return (<span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[variant]} ${className}`}>
      {children}
    </span>);
}
export function Input({ label, error, className = '', id, name, ...rest }) {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const derivedName = name ||
        (typeof label === 'string' && label
            ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
            : '') ||
        inputId;
    return (<div className="space-y-1.5">
      {label && (<label htmlFor={inputId} className="block text-xs font-semibold text-navy dark:text-slate-200">{label}</label>)}
      <input id={inputId} name={derivedName} className={`w-full rounded-[10px] border border-borderbrand bg-white dark:bg-slate-900 dark:border-slate-700 px-3.5 py-2.5 text-sm text-navy dark:text-white placeholder:text-slatebrand focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 ${className}`} {...rest}/>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>);
}
export function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg', }) {
    if (!open)
        return null;
    return (<div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`w-full ${maxWidth} rounded-2xl border border-borderbrand bg-white dark:bg-slate-900 dark:border-slate-800 shadow-elevated overflow-hidden`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-borderbrand dark:border-slate-800">
          <h3 className="font-display text-lg font-semibold text-navy dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slatebrand hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close modal">
            <X className="w-5 h-5"/>
          </button>
        </div>
        <div className="p-6 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>);
}
export function Skeleton({ className = '' }) {
    return (<div className={`animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800 ${className}`}/>);
}
export function EmptyState({ icon, title, description, action, }) {
    return (<Card className="p-12 text-center flex flex-col items-center justify-center">
      <div className="w-14 h-14 rounded-2xl bg-lavender text-violet-500 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="font-display text-lg font-semibold text-navy dark:text-white">{title}</h3>
      <p className="text-sm text-slatebrand dark:text-slate-400 max-w-md mt-1.5">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>);
}
