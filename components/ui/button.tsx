import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

// `press` (globals.css) gives the ink border, the hard shadow and the pressed state.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm text-[15px] font-bold whitespace-nowrap select-none max-sm:min-h-11 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'press bg-primary text-primary-foreground hover:bg-primary-hover',
        outline: 'press bg-card text-foreground hover:bg-accent aria-expanded:bg-accent',
        secondary: 'press bg-secondary text-secondary-foreground hover:bg-card aria-expanded:bg-card',
        ghost: 'underline underline-offset-4 hover:bg-accent disabled:opacity-60',
        destructive: 'press bg-card text-destructive hover:bg-destructive hover:text-destructive-foreground',
        link: 'underline underline-offset-4 hover:decoration-2 disabled:opacity-60',
      },
      size: {
        default: 'h-10 gap-2 px-4',
        xs: "h-8 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-12 gap-2 px-6 text-base',
        icon: 'size-10 max-sm:min-w-11',
        'icon-xs': "size-8 max-sm:min-w-11 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-9 max-sm:min-w-11',
        'icon-lg': 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
