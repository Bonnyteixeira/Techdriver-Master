import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

const toastVariants = cva(
  'group pointer-events-auto relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-xl border p-4 shadow-lg transition-all',
  {
    variants: {
      variant: {
        default: 'border-neutral-700 bg-neutral-900 text-white',
        success: 'border-green-800 bg-green-900/40 text-green-200',
        destructive: 'border-red-800 bg-red-900/40 text-red-200',
        warning: 'border-yellow-800 bg-yellow-900/40 text-yellow-200',
      },
    },
    defaultVariants: { variant: 'default' },
  }
);

const ICONS = {
  default: <Info size={18} className="text-blue-400 shrink-0" />,
  success: <CheckCircle size={18} className="text-green-400 shrink-0" />,
  destructive: <AlertCircle size={18} className="text-red-400 shrink-0" />,
  warning: <AlertCircle size={18} className="text-yellow-400 shrink-0" />,
};

interface ToastProps extends VariantProps<typeof toastVariants> {
  title?: string;
  description?: string;
  onClose?: () => void;
  className?: string;
}

export function Toast({ variant = 'default', title, description, onClose, className }: ToastProps) {
  return (
    <div className={cn(toastVariants({ variant }), className)}>
      {ICONS[variant ?? 'default']}
      <div className="flex-1 min-w-0">
        {title && <p className="text-sm font-medium">{title}</p>}
        {description && <p className="text-xs opacity-80 mt-0.5">{description}</p>}
      </div>
      {onClose && (
        <button onClick={onClose} className="opacity-60 hover:opacity-100 transition-opacity">
          <X size={14} />
        </button>
      )}
    </div>
  );
}

// ── Toaster provider simples ─────────────────────────────────────────────────
type ToastItem = ToastProps & { id: string };

interface ToasterContextValue {
  toast: (props: Omit<ToastProps, 'onClose'>) => void;
}

const ToasterContext = React.createContext<ToasterContextValue | null>(null);

export function ToasterProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback((props: Omit<ToastProps, 'onClose'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(prev => [...prev, { ...props, id }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  const remove = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  return (
    <ToasterContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80">
        {toasts.map(t => (
          <Toast key={t.id} {...t} onClose={() => remove(t.id)} />
        ))}
      </div>
    </ToasterContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToasterContext);
  if (!ctx) throw new Error('useToast must be inside ToasterProvider');
  return ctx;
}
