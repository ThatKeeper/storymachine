/* tslint:disable */
/* eslint-disable */

export class Mundo {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Contenido completo del archivo `.arkenadia`.
     */
    bytes(): Uint8Array;
    call(cmd: string, args: string): string;
    /**
     * Cambia cada vez que se escribe algo.
     */
    cambios(): number;
    /**
     * Suma al mundo lo que contiene otro archivo, sin borrar nada.
     */
    mezclar(bytes: Uint8Array | number[], todo: boolean): number;
    /**
     * Abre un mundo guardado o, sin datos, crea uno con los documentos de Arkenadia.
     */
    constructor(bytes?: Uint8Array | number[] | null);
    /**
     * Notas en Markdown: lista JSON de `[ruta, texto]`.
     */
    notas(): string;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_mundo_free: (a: number, b: number) => void;
    readonly mundo_bytes: (a: number) => [number, number, number, number];
    readonly mundo_call: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mundo_cambios: (a: number) => number;
    readonly mundo_mezclar: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly mundo_new: (a: number, b: number) => [number, number, number];
    readonly mundo_notas: (a: number) => [number, number, number, number];
    readonly rust_sqlite_wasm_abort: () => void;
    readonly rust_sqlite_wasm_assert_fail: (a: number, b: number, c: number, d: number) => void;
    readonly rust_sqlite_wasm_calloc: (a: number, b: number) => number;
    readonly rust_sqlite_wasm_free: (a: number) => void;
    readonly rust_sqlite_wasm_getentropy: (a: number, b: number) => number;
    readonly rust_sqlite_wasm_localtime: (a: number) => number;
    readonly rust_sqlite_wasm_malloc: (a: number) => number;
    readonly rust_sqlite_wasm_realloc: (a: number, b: number) => number;
    readonly sqlite3_os_end: () => number;
    readonly sqlite3_os_init: () => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
