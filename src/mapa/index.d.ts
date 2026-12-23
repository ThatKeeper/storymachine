export type Place = { id: string; name: string; map: PlaceMap }
export type PlaceMap = { i?: number; x: number; y: number; tipo: string; oculto?: boolean }
export type Tap = { label: string; name: string; tipo: string; x: number; y: number; i: number | null; place: string | null }
export function mount(box: HTMLElement, o: { data: unknown; places: Place[]; save: (d: unknown, was: unknown) => Promise<unknown>; onPlaces: (l: { id: string; name: string; map: PlaceMap | null }[]) => Promise<void>; onTap: (t: Tap | null) => void; onPlace: (id: string, x: number, y: number) => void }): () => void
export function setData(d: unknown): boolean
export function setPlaces(p: Place[]): void
export function setPlacing(id: string | null): void
export function showPlace(id: string): void
export function isDm(): boolean
