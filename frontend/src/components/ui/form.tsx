import * as React from 'react';
import { useFormContext, Controller, type ControllerProps, type FieldPath, type FieldValues } from 'react-hook-form';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '../../lib/utils';

// ── FormField ────────────────────────────────────────────────────────────────
function FormField<TFieldValues extends FieldValues = FieldValues, TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>>(
  props: ControllerProps<TFieldValues, TName>
) {
  return <Controller {...props} />;
}

// ── FormItem ─────────────────────────────────────────────────────────────────
const FormItemContext = React.createContext<{ id: string }>({ id: '' });

const FormItem = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const id = React.useId();
    return (
      <FormItemContext.Provider value={{ id }}>
        <div ref={ref} className={cn('space-y-1.5', className)} {...props} />
      </FormItemContext.Provider>
    );
  }
);
FormItem.displayName = 'FormItem';

// ── FormLabel ────────────────────────────────────────────────────────────────
const FormLabel = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => {
  const { id } = React.useContext(FormItemContext);
  return (
    <LabelPrimitive.Root
      ref={ref}
      className={cn('text-sm font-medium text-neutral-300', className)}
      htmlFor={id}
      {...props}
    />
  );
});
FormLabel.displayName = 'FormLabel';

// ── FormControl ──────────────────────────────────────────────────────────────
const FormControl = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ ...props }, ref) => {
    const { id } = React.useContext(FormItemContext);
    return <div ref={ref} id={id} {...props} />;
  }
);
FormControl.displayName = 'FormControl';

// ── FormDescription ──────────────────────────────────────────────────────────
const FormDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('text-xs text-neutral-500', className)} {...props} />
  )
);
FormDescription.displayName = 'FormDescription';

// ── FormMessage ──────────────────────────────────────────────────────────────
const FormMessage = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, children, ...props }, ref) => {
    const { id } = React.useContext(FormItemContext);
    const { formState } = useFormContext();
    const fieldName = id;
    const error = (formState.errors as Record<string, { message?: string }>)[fieldName];
    const body = error ? String(error.message) : children;
    if (!body) return null;
    return (
      <p ref={ref} className={cn('text-xs text-red-400', className)} {...props}>
        {body}
      </p>
    );
  }
);
FormMessage.displayName = 'FormMessage';

// ── Form (wrapper with FormProvider semantics) ───────────────────────────────
export { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage };
