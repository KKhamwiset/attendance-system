// Class helpers for the shadcn-svelte components in lib/components/ui (dialog, sheet, button).
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// the type scale in layout.css: without it tailwind-merge reads `text-body` as a colour and drops `text-ink` beside it
const twMerge = extendTailwindMerge({
	extend: { theme: { text: ['micro', 'caption', 'small', 'body', 'lead', 'title', 'display'] } }
});

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
