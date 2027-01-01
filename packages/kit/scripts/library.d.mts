export const designs: string[];
export const builtIn: string[];
export function designFiles(design: string): Record<string, Uint8Array>;
export function templatesOf(design: string): string[];
export function templateFiles(design: string, template: string): Record<string, Uint8Array>;
